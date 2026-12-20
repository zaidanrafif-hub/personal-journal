'use strict';
/* Layanan AI (Gemini): merapikan teks bebas / foto makanan menjadi data terstruktur.
   Env: GEMINI_API_KEY (wajib), GEMINI_MODEL (opsional). Tanpa library, hanya fetch. */
const { ApiError } = require('./errors');
const { MEALS, isValidDate } = require('./validate');
const P = require('./portion');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const ACTIONS = ['log', 'add_item', 'remove_item', 'edit_item', 'delete_log', 'delete_day', 'show_summary', 'help', 'unknown'];

const configured = () => !!process.env.GEMINI_API_KEY;
const model = () => process.env.GEMINI_MODEL || DEFAULT_MODEL;

const FC = require('./food-catalog');

/* Hanya kunci kolom yang dikenal admin yang diterima dari AI. */
function onlyKeys(obj, extras) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const x of extras || []) {
    const raw = obj[x.key];
    if (raw === null || raw === undefined || raw === '') continue;
    const v = Number(raw);
    if (Number.isFinite(v) && v >= 0 && v <= 100000) out[x.key] = Math.round(v * 100) / 100;
  }
  return out;
}

/* Keterangan kolom tambahan untuk prompt. Kosong kalau admin belum menambah kolom. */
function extrasNote(extras) {
  if (!extras || !extras.length) return '';
  return `\nKolom gizi tambahan (isi "nutrients" per item, angka per porsi itu; kosongkan kalau tidak yakin): ${extras.map(x => `${x.key} = ${x.label}${x.unit ? ' (' + x.unit + ')' : ''}`).join('; ')}`;
}

function nutrientsProp(extras) {
  return { type: 'OBJECT', nullable: true, properties: Object.fromEntries(extras.map(x => [x.key, { type: 'NUMBER', nullable: true }])) };
}

const ITEM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    food_name: { type: 'STRING' },
    portion: { type: 'STRING', nullable: true },
    qty: { type: 'NUMBER', nullable: true },
    unit: { type: 'STRING', nullable: true },
    calories: { type: 'NUMBER' },
    protein: { type: 'NUMBER', nullable: true },
    carbs: { type: 'NUMBER', nullable: true },
    fat: { type: 'NUMBER', nullable: true },
    notes: { type: 'STRING', nullable: true },
    needs_review: { type: 'BOOLEAN' },
  },
  required: ['food_name', 'calories', 'needs_review'],
};

const INTERPRET_SCHEMA = {
  type: 'OBJECT',
  properties: {
    action: { type: 'STRING', description: ACTIONS.join(' | ') },
    date: { type: 'STRING', nullable: true, description: 'YYYY-MM-DD atau null' },
    meal_type: { type: 'STRING', nullable: true, description: MEALS.join(' | ') + ' atau null' },
    items: { type: 'ARRAY', items: ITEM_SCHEMA },
    target_item: { type: 'STRING', nullable: true },
    new_portion: { type: 'STRING', nullable: true },
    new_name: { type: 'STRING', nullable: true },
    new_calories: { type: 'NUMBER', nullable: true },
    confirmed: { type: 'BOOLEAN' },
    confidence: { type: 'NUMBER' },
  },
  required: ['action', 'items'],
};

const ESTIMATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    calories: { type: 'NUMBER' }, protein: { type: 'NUMBER' }, carbs: { type: 'NUMBER' }, fat: { type: 'NUMBER' },
    needs_review: { type: 'BOOLEAN' },
  },
  required: ['calories', 'protein', 'carbs', 'fat', 'needs_review'],
};
function estimateSchemaWith(extras) {
  if (!extras || !extras.length) return ESTIMATE_SCHEMA;
  return { ...ESTIMATE_SCHEMA, properties: { ...ESTIMATE_SCHEMA.properties, nutrients: nutrientsProp(extras) } };
}
function itemSchemaWith(extras) {
  if (!extras || !extras.length) return ITEM_SCHEMA;
  return { ...ITEM_SCHEMA, properties: { ...ITEM_SCHEMA.properties, nutrients: nutrientsProp(extras) } };
}
function interpretSchemaWith(extras) {
  if (!extras || !extras.length) return INTERPRET_SCHEMA;
  return { ...INTERPRET_SCHEMA, properties: { ...INTERPRET_SCHEMA.properties, items: { type: 'ARRAY', items: itemSchemaWith(extras) } } };
}

function systemPrompt({ now, tz, mode }) {
  const hh = String(now.hour).padStart(2, '0'), mm = String(now.minute).padStart(2, '0');
  return `Kamu adalah pencatat makanan untuk aplikasi Food Log pribadi. Pengguna orang Indonesia; pesannya bisa santai, disingkat, atau campur bahasa. Balas HANYA dengan JSON sesuai skema.

Waktu sekarang: ${now.weekday}, ${now.date} pukul ${hh}:${mm} (zona ${tz}).

LANGKAH
1. Tentukan "action":
   - log: pengguna menyebut makanan/minuman yang dimakan, atau mengirim foto makanan.
   - add_item: menambah makanan ke waktu makan yang sudah dicatat ("tambahin kerupuk ke makan siang tadi", "tambah es teh").
   - remove_item: menghapus satu item ("hapus es teh yang tadi", "gak jadi minum es teh").
   - edit_item: mengubah porsi/nama/kalori satu item ("ubah nasi goreng jadi setengah piring", "ubah jadi 2 piring").
   - delete_log: menghapus satu waktu makan utuh ("hapus makan siang tadi").
   - delete_day: menghapus seluruh catatan satu hari. Set confirmed=true HANYA jika pengguna menegaskan ("yakin", "ya hapus semua").
   - show_summary: bertanya ringkasan atau total kalori.
   - help: bertanya cara memakai bot.
   - unknown: tidak jelas atau bukan soal makanan.
2. Untuk log dan add_item isi "items": SATU item per makanan/minuman terpisah ("nasi goreng + es teh" menjadi dua item). Untuk foto: satu item per hidangan atau minuman yang terlihat.
   - food_name: nama baku singkat (Nasi Goreng, Es Teh Manis).
   - portion: porsi seperti ditulis pengguna ("1 piring"); jika tidak disebut, tebak porsi lazim ("1 porsi").
   - qty dan unit: angka dan satuan dari portion (setengah = 0.5).
   - Angka boleh ditulis SETELAH nama makanan: "telur dua" berarti portion "2 butir" (qty 2), "es teh 3 botol" berarti portion "3 botol" (qty 3). Jangan abaikan angka itu dan jangan ubah jadi 1.
   - Porsi sebagian: "telur setengah butir" menjadi portion "setengah butir", qty 0.5, unit "butir"; kalori dan gizi dihitung untuk setengah butir itu, bukan satu butir penuh. Berlaku untuk setengah, sepertiga, seperempat, dan satuan apa pun.
   - Foto: pisahkan setiap bagian yang terlihat dan perkirakan porsinya dari tampilan (misalnya "telur setengah", "nasi 1 piring", "sambal 1 sendok makan"). Jangan anggap satu porsi penuh kalau yang terlihat hanya sebagian.
   - calories, protein, carbs, fat: perkiraan terbaik untuk PORSI itu (kkal dan gram) dengan acuan porsi makanan Indonesia umum. Jangan 0 kecuali memang tanpa kalori.
   - needs_review=true jika kamu kurang yakin (foto buram, porsi tidak jelas, masakan tidak dikenal).
3. meal_type: breakfast, lunch, dinner, atau snack. Ambil dari kata pengguna (sarapan, makan siang, malam, ngemil). Jika tidak disebut, isi null.
4. date: YYYY-MM-DD jika pengguna menyebut hari lain ("kemarin"); untuk "tadi pagi/siang/malam" tanpa hari lain berarti hari ini. Jika tidak disebut, null.
5. remove_item dan edit_item: target_item = nama item yang dimaksud (tanpa kata "tadi"); null jika pengguna tidak menyebut nama (artinya item terbaru). Untuk edit_item isi new_portion ("setengah piring") dan/atau new_name / new_calories hanya jika pengguna menyatakannya.
6. confidence: 0 sampai 1.
"Konteks catatan terbaru" hanya untuk memahami rujukan seperti "yang tadi"; jangan menyalin isinya ke "items" kecuali pengguna memintanya.${mode === 'log' ? '\n\nMODE KHUSUS: hanya mencatat makanan. action HARUS selalu "log".' : ''}`;
}

async function callGemini({ system, parts, schema, timeoutMs = 25000 }) {
  if (!configured()) throw new ApiError(503, 'AI belum diaktifkan di server (GEMINI_API_KEY kosong).');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model())}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
  };
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body: JSON.stringify(body), signal: ctl.signal });
      lastStatus = r.status;
      if (r.status === 429 || r.status >= 500) { await new Promise(res => setTimeout(res, 800)); continue; }
      if (!r.ok) throw new ApiError(502, `AI menolak permintaan (kode ${r.status}).`);
      const j = await r.json();
      const text = (((j.candidates || [])[0] || {}).content || {}).parts;
      const raw = Array.isArray(text) ? text.map(p => p.text || '').join('') : '';
      if (!raw) throw new ApiError(502, 'AI tidak memberi jawaban. Coba lagi.');
      return parseJsonLoose(raw);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e.name === 'AbortError') throw new ApiError(504, 'AI terlalu lama menjawab. Coba lagi.');
      throw new ApiError(502, 'Tidak bisa menghubungi AI.');
    } finally { clearTimeout(timer); }
  }
  throw new ApiError(502, `AI sedang sibuk (kode ${lastStatus}). Coba lagi sebentar lagi.`);
}

function parseJsonLoose(raw) {
  const s = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(s); } catch (e) {
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { /* jatuh ke galat di bawah */ } }
    throw new ApiError(502, 'Jawaban AI tidak bisa dibaca. Coba lagi.');
  }
}

/** Bersihkan jawaban AI: aksi/tanggal/waktu makan divalidasi, item dinormalkan. */
function sanitizeInterpretation(raw, { mode = 'chat', hasImage = false } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  let action = ACTIONS.includes(r.action) ? r.action : 'unknown';
  if (mode === 'log') action = 'log';
  const confidence = typeof r.confidence === 'number' ? Math.min(1, Math.max(0, r.confidence)) : 0.5;
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 15).map(P.normalizeItem).filter(Boolean);
  for (const it of items) {
    // Foto atau keyakinan rendah: tandai supaya dicek manual.
    if (confidence < 0.6 || (hasImage && confidence < 0.8)) it.needs_review = true;
  }
  const str = v => P.clean(v, 80) || null;
  return {
    action,
    date: isValidDate(r.date) ? r.date : null,
    meal_type: MEALS.includes(r.meal_type) ? r.meal_type : null,
    items,
    target_item: str(r.target_item),
    new_portion: str(r.new_portion),
    new_name: str(r.new_name),
    new_calories: P.num(r.new_calories, 0, 20000),
    confirmed: r.confirmed === true,
    confidence,
  };
}

function contextText(context) {
  if (!Array.isArray(context) || !context.length) return 'Konteks catatan terbaru: (belum ada catatan)';
  const lines = context.map(l => `- ${l.date} ${l.meal_type}: ` + l.items.map(i => `${i.food_name}${i.portion ? ' (' + i.portion + ')' : ''} ${Math.round(i.calories)} kkal`).join(' | '));
  return 'Konteks catatan terbaru (lama ke baru):\n' + lines.join('\n');
}

/**
 * Pahami pesan teks/foto.
 * mode 'log'  : dari aplikasi, selalu mencatat makanan.
 * mode 'chat' : dari WhatsApp, bisa catat/tambah/hapus/ubah.
 * image: { data: base64, mimeType }
 */
async function interpret({ text = '', image = null, context = [], now, tz = 'Asia/Jakarta', mode = 'chat', extras = FC.extraKeys() }) {
  if (!now) now = P.nowInTz(tz);
  const parts = [{ text: `${contextText(context)}\n\nPesan pengguna: """${P.clean(text, 1000) || (image ? '(hanya foto, tanpa teks)' : '')}"""${extrasNote(extras)}` }];
  if (image && image.data) parts.push({ inlineData: { mimeType: image.mimeType || 'image/jpeg', data: image.data } });
  const raw = await callGemini({ system: systemPrompt({ now, tz, mode }), parts, schema: interpretSchemaWith(extras) });
  const out = sanitizeInterpretation(raw, { mode, hasImage: !!image });
  if (out.items && text) P.fillCountsFromText(out.items, text);
  for (const it of out.items) it.nutrients = onlyKeys(it.nutrients, extras);
  return out;
}

/** Perkiraan gizi satu makanan + porsi (untuk form manual tanpa kalori, atau saat porsi diubah ke satuan lain). */
async function estimateNutrition({ food_name, portion, extras = FC.extraKeys() }) {
  const system = 'Kamu ahli gizi makanan Indonesia. Perkirakan kalori (kkal) dan makro (gram) untuk makanan dan porsi yang diberikan, memakai ukuran porsi umum di Indonesia. Balas HANYA JSON sesuai skema. needs_review=true jika kamu kurang yakin.';
  const parts = [{ text: `Makanan: ${P.clean(food_name, 120)}\nPorsi: ${P.clean(portion, 60) || '1 porsi'}` }];
  const r = await callGemini({ system: system + extrasNote(extras), parts, schema: estimateSchemaWith(extras), timeoutMs: 15000 });
  const n = (v, max) => P.num(v, 0, max);
  const calories = n(r.calories, 20000);
  if (calories === null) throw new ApiError(502, 'AI tidak memberi angka kalori.');
  return { calories: Math.round(calories), protein: n(r.protein, 2000), carbs: n(r.carbs, 2000), fat: n(r.fat, 2000), nutrients: onlyKeys(r.nutrients, extras), needs_review: r.needs_review === true };
}

module.exports = { configured, interpret, estimateNutrition, onlyKeys, extrasNote, estimateSchemaWith, itemSchemaWith, interpretSchemaWith, callGemini, sanitizeInterpretation, systemPrompt, contextText, parseJsonLoose, ACTIONS, DEFAULT_MODEL };
