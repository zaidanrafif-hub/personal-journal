'use strict';
/* Aksi API yang butuh lebih dari sekadar menyimpan: input teks/foto lewat AI, validasi foto.
   Dipisah dari file endpoint supaya bisa diuji tanpa HTTP. */
const crypto = require('crypto');
const { ApiError } = require('./errors');
const P = require('./portion');
const R = require('./rules');

const MAX_IMAGE_BYTES = 3.4 * 1024 * 1024; // batas isi permintaan Vercel 4,5 MB, base64 menambah ~33%
const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Cek foto kiriman: tipe diizinkan, ukuran wajar, dan isi berkas benar-benar sesuai tipenya. */
function parseImage(img) {
  if (!img || typeof img !== 'object') throw new ApiError(400, 'Foto tidak valid.');
  const mimeType = String(img.mimeType || '').toLowerCase();
  if (!MIME_EXT[mimeType]) throw new ApiError(400, 'Foto harus berformat JPG, PNG, atau WebP.');
  if (typeof img.data !== 'string' || !img.data || img.data.length > MAX_IMAGE_BYTES * 1.4) throw new ApiError(413, 'Foto terlalu besar. Kecilkan ukurannya lalu coba lagi.');
  const buffer = Buffer.from(img.data, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new ApiError(413, 'Foto terlalu besar. Kecilkan ukurannya lalu coba lagi.');
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.slice(0, 4).toString('latin1') === 'RIFF' && buffer.slice(8, 12).toString('latin1') === 'WEBP';
  const ok = (mimeType === 'image/jpeg' && isJpg) || (mimeType === 'image/png' && isPng) || (mimeType === 'image/webp' && isWebp);
  if (!ok) throw new ApiError(400, 'Isi berkas tidak cocok dengan format fotonya.');
  return { buffer, mimeType, ext: MIME_EXT[mimeType], base64: buffer.toString('base64') };
}

/**
 * POST /api/food-log
 *  - body.items (form manual)      -> disimpan langsung, source "manual"
 *  - body.text / body.image (AI)   -> AI merapikan, source "app"
 */
async function createEntry({ svc, ai, body, userId, uploadPhoto = null, now = new Date(), tz = 'Asia/Jakarta' }) {
  if (Array.isArray(body.items) && body.items.length) {
    const out = await svc.addToMeal({ date: body.date, meal_type: body.meal_type, items: body.items, source: 'manual', notes: body.notes });
    return { ...out, ai: null };
  }
  const text = P.clean(body.text, 1000);
  if (!text && !body.image) throw new ApiError(400, 'Tulis makanannya, kirim foto, atau isi item makanan.');
  const aiOn = !!(ai && ai.configured());
  if (!aiOn && !text) throw new ApiError(503, 'Foto saja belum bisa dikenali karena AI belum aktif. Tulis juga nama makanannya, atau isi lewat form manual.');

  const image = body.image ? parseImage(body.image) : null;
  const t = P.nowInTz(tz, now);
  // Tanpa AI (atau AI error tapi ada teks): teks dibaca dengan aturan sederhana, angka gizi dari tabel bawaan.
  let it = null, usedAi = false;
  if (aiOn) {
    try { it = await ai.interpret({ text, image: image && { data: image.base64, mimeType: image.mimeType }, context: [], now: t, tz, mode: 'log' }); usedAi = true; }
    catch (e) { if (!text) throw e; }
  }
  if (!it) it = R.interpret({ text, now: t, tz });
  if (!it.items.length) throw new ApiError(422, 'Makanannya belum terbaca. Coba tulis lebih jelas, misalnya "nasi goreng 1 piring".');

  const date = body.date || it.date || t.date;
  let photo = null;
  if (image && uploadPhoto) {
    try { photo = await uploadPhoto(`${userId}/${date}/${crypto.randomUUID()}.${image.ext}`, image.buffer, image.mimeType); }
    catch (e) { photo = null; }
  }
  const out = await svc.addToMeal({ date, meal_type: body.meal_type || it.meal_type, items: it.items, source: 'app', photo_url: photo });
  return { ...out, ai: usedAi ? { confidence: it.confidence } : null, photo_saved: !!photo };
}

/** PATCH /api/food-log/:id/add-item — item lengkap, atau cukup teks ("es teh") yang diperkirakan AI. */
async function addItemEntry({ svc, ai, logId, body }) {
  if (body.item && typeof body.item === 'object') return svc.addItems(logId, [body.item]);
  if (Array.isArray(body.items) && body.items.length) return svc.addItems(logId, body.items);
  const text = P.clean(body.text || body.food_name, 200);
  if (!text) throw new ApiError(400, 'Sebutkan item yang mau ditambah.');
  let items = null;
  if (ai && ai.configured()) {
    try { items = (await ai.interpret({ text, context: [], mode: 'log' })).items; } catch (e) { items = null; }
  }
  if (!items) items = R.parseItems(text); // tanpa AI: nama + porsi dibaca aturan sederhana, gizi dari tabel bawaan
  if (!items.length) throw new ApiError(422, 'Itemnya belum terbaca. Coba tulis lebih jelas.');
  return svc.addItems(logId, items);
}

module.exports = { parseImage, createEntry, addItemEntry, MAX_IMAGE_BYTES };
