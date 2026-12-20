'use strict';
/* Info umum per kondisi kesehatan (Gemini). Dibuat sekali, lalu disimpan per pengguna.
   Bukan diagnosis, tidak memberi dosis atau nama obat. Tidak memakai data pribadi selain nama kondisi. */
const { callGemini } = require('./ai');
const supa = require('./supa');
const { ApiError } = require('./errors');

const BATCH = 10;

const SYSTEM = `Kamu menulis informasi umum tentang kondisi kesehatan untuk aplikasi catatan pribadi.
Bahasa Indonesia, sederhana, hangat, tidak menakut-nakuti.
Aturan keras:
- Jangan mendiagnosis. Jangan menyebut dosis, nama obat, atau rencana pengobatan.
- "summary": 2 sampai 3 kalimat tentang apa kondisi itu secara umum.
- "tips": paling banyak 4 saran gaya hidup yang umum dan aman (pola makan, minum, tidur, aktivitas).
- "doctor": satu kalimat tentang kapan sebaiknya bertanya ke dokter.
- Field "name" harus sama persis dengan nama yang diberikan.
Balas HANYA JSON sesuai skema.`;

const schema = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          summary: { type: 'STRING' },
          tips: { type: 'ARRAY', items: { type: 'STRING' } },
          doctor: { type: 'STRING' },
        },
      },
    },
  },
};

const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

/* Membersihkan keluaran AI: teks dipotong, daftar dibatasi, entri yang tidak cocok dibuang. */
function sanitize(raw, names) {
  const want = new Set(names);
  const out = {};
  const items = raw && Array.isArray(raw.items) ? raw.items : [];
  for (const it of items) {
    const name = clip(it && it.name, 80);
    if (!want.has(name)) continue;
    const summary = clip(it.summary, 600);
    if (!summary) continue;
    const tips = (Array.isArray(it.tips) ? it.tips : []).map(t => clip(t, 200)).filter(Boolean).slice(0, 4);
    out[name] = { summary, tips, doctor: clip(it.doctor, 250) };
  }
  return out;
}

const keyOf = name => name.trim().toLowerCase();

/* Membuat info untuk kondisi yang belum punya info, per kelompok BATCH. */
async function generate(names) {
  const result = {};
  for (let i = 0; i < names.length; i += BATCH) {
    const group = names.slice(i, i + BATCH);
    const raw = await callGemini({
      system: SYSTEM,
      parts: [{ text: 'Kondisi: ' + JSON.stringify(group) }],
      schema, timeoutMs: 25000,
    });
    Object.assign(result, sanitize(raw, group));
  }
  return result;
}

async function loadNotes(ctx) {
  const r = await supa.rest('/rest/v1/condition_notes?select=cond_key,name,info', { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Info kondisi belum bisa dimuat.');
  const map = {};
  for (const x of r.json || []) map[x.cond_key] = { name: x.name, ...x.info };
  return map;
}

/* Buat dan simpan info untuk kondisi yang belum punya info. Yang sudah ada tidak dibuat ulang. */
async function ensureNotes(ctx, names) {
  const have = await loadNotes(ctx);
  const missing = names.filter(n => !have[keyOf(n)]);
  if (!missing.length) return { notes: have, created: 0, pending: 0 };
  // Satu permintaan membuat paling banyak BATCH kondisi; sisanya dibuat di permintaan berikutnya.
  const now = missing.slice(0, BATCH);
  const fresh = await generate(now);
  const rows = Object.entries(fresh).map(([name, info]) => ({
    user_id: ctx.userId, cond_key: keyOf(name), name, info: { summary: info.summary, tips: info.tips, doctor: info.doctor },
  }));
  if (rows.length) {
    const ins = await supa.rest('/rest/v1/condition_notes', {
      method: 'POST', token: ctx.token, prefer: 'resolution=merge-duplicates,return=minimal', body: rows,
    });
    if (!ins.ok) throw new ApiError(502, 'Info kondisi belum bisa disimpan.');
  }
  for (const r of rows) have[r.cond_key] = { name: r.name, ...r.info };
  return { notes: have, created: rows.length, pending: missing.length - now.length };
}

module.exports = { sanitize, generate, loadNotes, ensureNotes, keyOf, BATCH };
