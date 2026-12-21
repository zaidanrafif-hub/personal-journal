'use strict';
/* Susun draf form harian dari catatan bebas (Gemini). Hanya menghasilkan draf:
   hasil AI langsung disimpan lewat POST /api/custom-entries oleh halaman form (custom.js). */
const { callGemini } = require('./ai');
const { ApiError } = require('./errors');

// Kolom form harian (setelah migrasi 017: makan tidak lagi ada di form ini; makan dicatat di tab Makan).
const FIELDS = {
  minuman: 'text', air: 'count',
  tidur_malam: 'text', tidur_siang: 'text', olahraga: 'text',
  mood: 'text', energi: 'scale', bab: 'text',
  gorengan: 'choice', sayur: 'text', fase_haid: 'text', catatan: 'text',
};
const TEXT_MAX = 500;
const MAKAN_MAX = 12;

const SYSTEM = `Kamu mengisi form harian dari catatan bebas pengguna (bahasa Indonesia, bisa santai atau disingkat).
Aturan:
- Isi hanya yang benar-benar disebutkan. Kolom yang tidak disebut dibiarkan kosong (null). Jangan mengarang.
- makan: SEMUA makanan padat yang disebut sebagai daftar teks pendek, satu item per entri, dengan porsi jika disebut. Ini dicatat ke tab Makan, bukan ke form.
- minuman: SEMUA minuman selain air putih (es teh, jus, kopi, soda, dan sejenisnya) beserta jumlahnya, misalnya "es teh 3 botol". Jangan memasukkannya ke makan.
- air: jumlah air putih dalam GELAS (1 gelas = 250 ml = 0,25 L), boleh desimal. Pakai acuan ini:
  gelas (termasuk gelas kaca dan gelas belimbing) = 250 ml (1 gelas); kemasan gelas air mineral = 220 ml (0,88 gelas);
  mug sedang / cangkir = 300 ml (1,2 gelas); mug besar = 375 ml (1,5 gelas); botol 600 ml = 2,4 gelas.
  Ukuran lain yang tidak ada di daftar ini (misalnya gelas tanggung): pakai angka yang ditulis pengguna dalam ml atau L; kalau tidak ada, anggap 1 gelas.
  Kalau ditulis dalam ml atau L, hitung dari situ. Contoh: "air putih 2 L" berarti air = 8; "500 ml" berarti air = 2.
- Minuman lain (teh, kopi, jus): tulis jenis dan jumlah wadah saja di minuman, misalnya "teh gelas kaca coklat 1 gelas". Jangan menulis angka ml di kolom minuman.
- tidur_malam dan tidur_siang: jam tidur seperti yang ditulis, misalnya "00.20-04.00".
- fase_haid: hanya kalau disebut dengan jelas. Jangan menebak.
- catatan: apa pun yang tidak cocok dengan kolom lain (perasaan, kejadian, keluhan, hal random). Jangan dibuang.
- olahraga: jenis dan jarak atau durasi, misalnya "lari 2 km" atau "jalan kaki 30 menit".
- olahraga_dari dan olahraga_ke: kalau olahraga berpindah tempat dan titik awal serta tujuan disebut, isi nama tempatnya saja, misalnya "Masjid Raya Al Falah Sragen" dan "Kebab Arabians Taman Asri". Kosongkan kalau tidak disebut.
- air: jumlah gelas air putih sebagai angka bulat.
- energi: angka 1 sampai 5.
- gorengan: "0" tidak ada, "1" sedikit, "2" banyak.
- sayur: sayur dan buah yang disebut.
- catatan: keluhan atau catatan lain.
- Porsi sebagian: "telur setengah butir" ditulis apa adanya di makan, dengan porsinya (setengah butir), bukan satu butir penuh.
- Foto makanan: masukkan setiap makanan dan minuman yang terlihat ke makan atau minuman, dengan perkiraan porsi dari tampilan. Jangan anggap satu porsi penuh kalau yang terlihat hanya sebagian.
- Foto catatan (tulisan tangan atau layar): baca isinya seperti catatan teks.
Balas HANYA dengan JSON sesuai skema.`;

function schema() {
  const properties = {};
  for (const [k, t] of Object.entries(FIELDS)) {
    if (k === 'air') properties[k] = { type: 'NUMBER', nullable: true };
    else if (t === 'count' || t === 'scale') properties[k] = { type: 'INTEGER', nullable: true };
    else if (t === 'choice') properties[k] = { type: 'STRING', nullable: true, enum: ['0', '1', '2'] };
    else properties[k] = { type: 'STRING', nullable: true };
  }
  properties.makan = { type: 'ARRAY', items: { type: 'STRING' } };
  properties.olahraga_dari = { type: 'STRING', nullable: true };
  properties.olahraga_ke = { type: 'STRING', nullable: true };
  return { type: 'OBJECT', properties };
}

// Membersihkan hasil AI: hanya kunci yang dikenal, dengan batas nilai yang benar.
function sanitizeMakan(raw) {
  if (!raw || !Array.isArray(raw.makan)) return [];
  return raw.makan
    .filter(x => typeof x === 'string' && x.trim())
    .map(x => x.trim().slice(0, 200))
    .slice(0, MAKAN_MAX);
}

// Hasil: { data: isi form harian, makan: daftar makanan untuk tab Makan }
function sanitize(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, t] of Object.entries(FIELDS)) {
    const v = raw[k];
    if (v === null || v === undefined) continue;
    if (k === 'air') { const n = Math.round(Number(v) * 20) / 20; if (Number.isFinite(n) && n >= 0 && n <= 40) out[k] = n; }
    else if (t === 'count') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 0 && n <= 20) out[k] = n; }
    else if (t === 'scale') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 1 && n <= 5) out[k] = n; }
    else if (t === 'choice') { const s = String(v).trim(); if (['0', '1', '2'].includes(s)) out[k] = s; }
    else { const s = String(v).trim().slice(0, TEXT_MAX); if (s) out[k] = s; }
  }
  return out;
}

const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMG_MAX_CHARS = 3000000; // base64, sekitar 2 MB gambar

function cleanImage(img) {
  if (!img || typeof img !== 'object') return null;
  const mimeType = String(img.mimeType || '').toLowerCase();
  const data = typeof img.data === 'string' ? img.data.replace(/^data:[^;]+;base64,/, '') : '';
  if (!data) return null;
  if (!IMG_TYPES.includes(mimeType)) throw new ApiError(400, 'Foto harus JPG, PNG, atau WebP.');
  if (data.length > IMG_MAX_CHARS) throw new ApiError(413, 'Foto terlalu besar. Coba foto yang lebih kecil.');
  return { mimeType, data };
}

// Hasil: { data: isi form harian, makan: daftar makanan untuk tab Makan }. Teks atau foto, minimal salah satu.
async function draftDaily(text, image) {
  const t = typeof text === 'string' ? text.trim() : '';
  const img = cleanImage(image);
  if (!t && !img) throw new ApiError(400, 'Tulis catatan harian atau tambahkan foto dulu.');
  if (t.length > 2000) throw new ApiError(400, 'Catatan terlalu panjang (maksimal 2000 karakter).');
  const parts = [{ text: 'Catatan: ' + (t || '(hanya foto, tanpa teks)') }];
  if (img) parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
  const raw = await callGemini({ system: SYSTEM, parts, schema: schema(), timeoutMs: img ? 30000 : 20000 });
  const data = sanitize(raw);
  applyTextFallback(data, t);
  // Jarak rute dari nama tempat (OpenStreetMap). Kalau gagal, catatan olahraga tetap apa adanya.
  const dari = raw && typeof raw.olahraga_dari === 'string' ? raw.olahraga_dari.trim() : '';
  const ke = raw && typeof raw.olahraga_ke === 'string' ? raw.olahraga_ke.trim() : '';
  if (dari && ke) {
    let km = null;
    try { km = await require('./route-km').routeKm(dari, ke); } catch (e) { km = null; }
    if (km) data.olahraga = `${data.olahraga ? data.olahraga + ' · ' : ''}±${String(km).replace('.', ',')} km (garis lurus ${dari} → ${ke}, OpenStreetMap)`.slice(0, TEXT_MAX);
  }
  return { data, makan: sanitizeMakan(raw) };
}

// Pengaman: kalau AI melewatkan air atau minuman yang jelas tertulis di teks,
// isi dari pembacaan teks yang sudah teruji (lihat lib/rapor-data.js).
// Hanya mengisi kolom yang kosong atau 0; tidak pernah menimpa isian AI.
function applyTextFallback(data, text) {
  if (!text) return data;
  const RD = require('./rapor-data'); // dimuat malas agar tidak ada efek samping saat modul dibaca
  const R = require('./rapor');
  if (!(typeof data.air === 'number' && data.air > 0)) {
    const liter = RD.waterFromText([text]);
    if (liter !== null && liter > 0) data.air = Math.round(liter / R.GELAS_L);
  }
  if (!data.minuman) {
    const dm = RD.drinkMentions([text]);
    if (dm && dm.count > 0) data.minuman = dm.items.join(', ');
  }
  // Tidur: rentang jam yang ditulis dekat kata "tidur", misalnya "tidur 00.20-04.00". Rapor hanya bisa menghitung rentang.
  if (!data.tidur_malam) {
    const m = /tidur\D{0,15}(\d{1,2}[.:]\d{2})\s*[-–]\s*(\d{1,2}[.:]\d{2})/i.exec(text);
    if (m) data.tidur_malam = m[1].replace(':', '.') + '-' + m[2].replace(':', '.');
  }
  return data;
}

module.exports = { draftDaily, applyTextFallback, sanitize, sanitizeMakan, schema, FIELDS };
