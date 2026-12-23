'use strict';
/* Mengambil data satu pengguna untuk satu periode lalu menghitung rapor.
   auth: { token } untuk pengguna yang sedang masuk (aturan akses database berlaku),
         { service: true } untuk cron di server. */
const R = require('./rapor');
const supa = require('./supa');
const FC = require('./food-catalog');

const opts = auth => (auth.service ? { service: true } : { token: auth.token });

// Air putih: pakai kolom gelas; kalau kosong, baca tulisan seperti "air putih 2 gelas" atau "air 1,5 liter"
// dari kolom minum dan makan. Angka bahasa biasa (satu, dua, ...) juga dikenali.
const WORDS = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, setengah: 0.5 };
const WATER_TEXT_KEYS = ['minuman', 'lainnya', 'pagi', 'siang', 'sore_malam', 'catatan'];

function waterFromText(texts) {
  const UNIT = '(gelas|gls|botol|liter|ltr|ml|l)';
  const NUM = '(\\d+(?:[.,]\\d+)?|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|setengah)';
  const qRe = new RegExp(NUM + '\\s*' + UNIT + '?\\b', 'i');
  const toLiter = (n, unit) => {
    if (unit === 'ml') return n / 1000;
    if (unit === 'liter' || unit === 'ltr' || unit === 'l') return n;
    if (unit === 'botol') return n * 0.6;
    return n * R.GELAS_L;
  };
  let total = null;
  for (const t of texts) {
    if (typeof t !== 'string' || !/air/i.test(t)) continue;
    // "air putih 2 gelas" / "air 2 L": angka sesudah kata air. "2 gelas air": angka sebelum kata air.
    const segs = [];
    const after = /air(?:\s+putih|\s+mineral)?\b([^.;\n]{0,30})/gi;
    const before = new RegExp(NUM + '\\s*' + UNIT + '?\\s*air\\b', 'gi');
    let m;
    while ((m = after.exec(t))) segs.push(m[1]);
    while ((m = before.exec(t))) segs.push(m[1] + ' ' + (m[2] || ''));
    for (const seg0 of segs) {
      // "1 setengah liter" = 1,5 liter; "setengah liter" = 0,5 liter. Diubah dulu supaya tidak terbaca sebagai "1" gelas.
      const seg = seg0
        .replace(/(\d+(?:[.,]\d+)?)\s+setengah\s*(liter|ltr|l)\b/gi, (_, n, u) => String(parseFloat(n.replace(',', '.')) + 0.5).replace('.', ',') + ' ' + u)
        .replace(/setengah\s*(liter|ltr|l)\b/gi, '0,5 $1');
      const q = qRe.exec(seg);
      if (!q) continue;
      const raw = q[1].toLowerCase();
      const n = WORDS[raw] !== undefined ? WORDS[raw] : Number(raw.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) continue;
      total = (total || 0) + toLiter(n, (q[2] || 'gelas').toLowerCase());
    }
  }
  return total === null ? null : Math.round(total * 100) / 100;
}

// Minuman selain air (es teh, jus, kopi, soda, ...): jumlah botol/gelas/cup yang disebut, untuk dicatat di rapor.
const DRINK_RE = /(es\s+[a-z]+|teh\s+manis|jus|kopi|soda|sirup|minuman\s+manis|susu|boba|smoothie)/i;
function drinkMentions(texts) {
  const items = [];
  let count = 0;
  for (const t of texts) {
    if (typeof t !== 'string') continue;
    for (const part of t.split(/[,;\n]+/)) {
      if (!DRINK_RE.test(part) || /air\s+putih/i.test(part)) continue;
      const q = /(\d+(?:[.,]\d+)?|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)/i.exec(part);
      const n = q ? (WORDS[q[1].toLowerCase()] !== undefined ? WORDS[q[1].toLowerCase()] : Number(q[1].replace(',', '.'))) : 1;
      items.push(part.trim().slice(0, 80));
      count += Number.isFinite(n) && n > 0 ? n : 1;
    }
  }
  return { count, items };
}

function waterLiter(d) {
  // Kolom "air" kadang tersimpan sebagai teks ("4"), jadi angka teks juga dihitung.
  const air = typeof d.air === 'number' ? d.air
    : (typeof d.air === 'string' && d.air.trim() !== '' && Number.isFinite(Number(d.air)) ? Number(d.air) : null);
  if (air !== null && air > 0) return air * R.GELAS_L;
  const fromText = waterFromText(WATER_TEXT_KEYS.map(k => d[k]));
  if (fromText !== null) return fromText;
  return air !== null ? 0 : null;
}

// Kolom form harian (modul "harian") dipetakan ke bentuk yang dibaca rapor.
// Minuman manis dari tulisan minuman (es teh, jus, soda, ...). Skala sama seperti dulu: 0 tidak, 1 sedikit, 2 banyak.
// Tanpa tulisan minuman: null (tidak dinilai), bukan 0.
const SUGAR_RE = /(teh\s+manis|es\s+teh|teh\s+botol|\bjus\b|\bsoda\b|sirup|minuman\s+manis|boba|kopi\s+manis|es\s+kopi|coklat|cokelat|\bcola\b|limun|bersoda|susu\s+kental)/i;
const QTY_WORDS = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5 };
function sugarDrinks(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let servings = 0;
  for (const part of text.split(/[,;\n]+/)) {
    if (!SUGAR_RE.test(part)) continue;
    const m = part.match(/(\d+(?:[.,]\d+)?|satu|dua|tiga|empat|lima)\s*(botol|gelas|cup|kotak|sachet|bungkus|kaleng|cangkir)?/i);
    const q = m ? (QTY_WORDS[m[1].toLowerCase()] ?? parseFloat(m[1].replace(',', '.'))) : 1;
    servings += Number.isFinite(q) && q > 0 ? Math.min(q, 10) : 1;
  }
  return Math.min(2, Math.round(servings));
}

function toDaily(date, d) {
  const num = v => (typeof v === 'number' ? v : null);
  const numStr = v => num(v) ?? (typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    date,
    sleep_night: d.tidur_malam || '',
    sleep_nap: d.tidur_siang || '',
    activity: d.olahraga || '',
    water_l: waterLiter(d),
    veg_count: R.parseVeg(d.sayur),
    sugar: sugarDrinks(d.minuman),
    gorengan: numStr(d.gorengan),
    mood: d.mood || '',
    energi: num(d.energi),
    bab: d.bab || '',
    complaint: '',
    notes: d.catatan || '',
  };
}

async function loadPeriod({ userId, from, to, auth }) {
  const logsR = await supa.rest(
    `/rest/v1/food_logs?select=date,meal_type,food_items(food_name,nutrients)&user_id=eq.${userId}&date=gte.${from}&date=lte.${to}`,
    opts(auth));
  if (!logsR.ok) throw new Error('catatan makan belum bisa dibaca');
  const items = [];
  const extraTotal = {};
  const foodDays = new Set();
  for (const log of logsR.json || []) {
    if ((log.food_items || []).length) foodDays.add(log.date);
    for (const it of log.food_items || []) {
      items.push({ date: log.date, meal_type: log.meal_type, food_name: it.food_name });
      for (const [k, v] of Object.entries(it.nutrients || {})) extraTotal[k] = (extraTotal[k] || 0) + (Number(v) || 0);
    }
  }
  // Rata-rata kolom tambahan per hari yang ada catatan makannya (tidak ikut skor).
  const extra_nutrients = foodDays.size ? FC.extraKeys()
    .filter(x => extraTotal[x.key] > 0)
    .map(x => ({ key: x.key, label: x.label, unit: x.unit, avg: Math.round((extraTotal[x.key] / foodDays.size) * 10) / 10 })) : [];

  const modR = await supa.rest(`/rest/v1/custom_modules?select=id&key=eq.harian&limit=1`, opts(auth));
  const mod = modR.ok && modR.json && modR.json[0];
  let daily = [];
  if (mod) {
    const eR = await supa.rest(
      `/rest/v1/custom_module_entries?select=entry_date,data&module_id=eq.${mod.id}&user_id=eq.${userId}&entry_date=gte.${from}&entry_date=lte.${to}`,
      opts(auth));
    if (!eR.ok) throw new Error('form harian belum bisa dibaca');
    daily = (eR.json || []).map(e => toDaily(e.entry_date, e.data || {}));
  }

  // Target milik pemilik rapor (diatur di Evaluasi). Belum diatur = angka bawaan.
  const tR = await supa.rest(`/rest/v1/rapor_targets?select=targets&user_id=eq.${userId}&limit=1`, opts(auth));
  const targets = tR.ok && tR.json && tR.json[0] && tR.json[0].targets ? tR.json[0].targets : {};

  // Kolom gizi tambahan dengan target dari admin: rata-rata per hari yang ada catatan makannya.
  const nutrients = FC.extraKeys().filter(x => x.target !== null && x.target_kind).map(x => ({
    key: x.key, label: x.label, unit: x.unit, target: x.target, kind: x.target_kind,
    avg: foodDays.size ? (extraTotal[x.key] || 0) / foodDays.size : null,
  }));

  const rapor = R.buildRapor({ from, to, items, daily, targets, nutrients });
  const harian = daily
    .filter(x => x.mood || x.bab || x.energi !== null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(x => ({ date: x.date, mood: x.mood, energi: x.energi, bab: x.bab }));
  return { ...rapor, harian, extra_nutrients };
}

// Tanggal (YYYY-MM-DD) yang punya catatan makan atau form harian, untuk penanda kalender dan isi otomatis.
async function dataDays({ userId, from, to, auth }) {
  const logsR = await supa.rest(`/rest/v1/food_logs?select=date,food_items(id)&user_id=eq.${userId}&date=gte.${from}&date=lte.${to}`, opts(auth));
  if (!logsR.ok) throw new Error('catatan makan belum bisa dibaca');
  const set = new Set();
  for (const l of logsR.json || []) if ((l.food_items || []).length) set.add(l.date);
  const modR = await supa.rest(`/rest/v1/custom_modules?select=id&key=eq.harian&limit=1`, opts(auth));
  const mod = modR.ok && modR.json && modR.json[0];
  if (mod) {
    const eR = await supa.rest(`/rest/v1/custom_module_entries?select=entry_date&module_id=eq.${mod.id}&user_id=eq.${userId}&entry_date=gte.${from}&entry_date=lte.${to}`, opts(auth));
    if (!eR.ok) throw new Error('form harian belum bisa dibaca');
    for (const e of eR.json || []) set.add(e.entry_date);
  }
  return [...set].sort();
}

module.exports = { sugarDrinks, waterFromText, drinkMentions, loadPeriod, dataDays, toDaily };
