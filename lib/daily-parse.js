'use strict';
/* Susun draf form harian dari catatan bebas (Gemini). Hanya menghasilkan draf:
   penyimpanan tetap lewat POST /api/custom-entries setelah pengguna memeriksa dan menekan Simpan. */
const { callGemini } = require('./ai');
const { ApiError } = require('./errors');

// Kunci dan jenis kolom harus sama dengan form harian (migrasi 009_daily_form).
const FIELDS = {
  pagi: 'text', siang: 'text', sore_malam: 'text', lainnya: 'text',
  tidur_malam: 'text', tidur_siang: 'text', olahraga: 'text',
  air: 'count', mood: 'text', energi: 'scale', bab: 'text',
  gula: 'choice', gorengan: 'choice', sayur: 'text', catatan: 'text',
};
const TEXT_MAX = 500;

const SYSTEM = `Kamu mengisi form harian dari catatan bebas pengguna (bahasa Indonesia, bisa santai atau disingkat).
Aturan:
- Isi hanya yang benar-benar disebutkan. Kolom yang tidak disebut dibiarkan kosong (null). Jangan mengarang.
- pagi, siang, sore_malam, lainnya: makanan dan minuman pada waktu itu, ditulis apa adanya.
- tidur_malam dan tidur_siang: jam tidur seperti yang ditulis, misalnya "00.20-04.00".
- olahraga: jenis dan jarak atau durasi, misalnya "lari 2 km" atau "jalan kaki 30 menit".
- air: jumlah gelas air putih sebagai angka bulat.
- energi: angka 1 sampai 5.
- gula dan gorengan: "0" tidak ada, "1" sedikit, "2" banyak.
- sayur: sayur dan buah yang disebut.
- catatan: keluhan atau catatan lain.
Balas HANYA dengan JSON sesuai skema.`;

function schema() {
  const properties = {};
  for (const [k, t] of Object.entries(FIELDS)) {
    if (t === 'count' || t === 'scale') properties[k] = { type: 'INTEGER', nullable: true };
    else if (t === 'choice') properties[k] = { type: 'STRING', nullable: true, enum: ['0', '1', '2'] };
    else properties[k] = { type: 'STRING', nullable: true };
  }
  return { type: 'OBJECT', properties };
}

// Membersihkan hasil AI: hanya kunci yang dikenal, dengan batas nilai yang benar.
function sanitize(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, t] of Object.entries(FIELDS)) {
    const v = raw[k];
    if (v === null || v === undefined) continue;
    if (t === 'count') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 0 && n <= 20) out[k] = n; }
    else if (t === 'scale') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 1 && n <= 5) out[k] = n; }
    else if (t === 'choice') { const s = String(v).trim(); if (['0', '1', '2'].includes(s)) out[k] = s; }
    else { const s = String(v).trim().slice(0, TEXT_MAX); if (s) out[k] = s; }
  }
  return out;
}

async function draftDaily(text) {
  if (typeof text !== 'string' || !text.trim()) throw new ApiError(400, 'Tulis catatan harian dulu.');
  if (text.length > 2000) throw new ApiError(400, 'Catatan terlalu panjang (maksimal 2000 karakter).');
  const raw = await callGemini({ system: SYSTEM, parts: [{ text: 'Catatan: ' + text.trim() }], schema: schema(), timeoutMs: 20000 });
  return sanitize(raw);
}

module.exports = { draftDaily, sanitize, schema, FIELDS };
