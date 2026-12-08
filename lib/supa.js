'use strict';
/* Klien Supabase tanpa library (REST). Kunci rahasia hanya dibaca dari environment, tidak pernah dikirim ke browser. */
const { ApiError } = require('./errors');

// URL dan kunci publishable memang publik (sama dengan config.js di browser); boleh ditimpa lewat env.
const DEFAULT_URL = 'https://xmbzsmynoqosfjwoiuyu.supabase.co';
const DEFAULT_ANON = 'sb_publishable_FYq1ln7QEgb5-1MH3wTelA_-jun87WV';

const baseUrl = () => String(process.env.SUPABASE_URL || DEFAULT_URL).replace(/\/+$/, '');
const anonKey = () => process.env.SUPABASE_ANON_KEY || DEFAULT_ANON;
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const hasService = () => !!serviceKey();

function authHeaders({ token, service }) {
  const key = service ? serviceKey() : anonKey();
  if (service && !key) throw new ApiError(503, 'Server belum dikonfigurasi (SUPABASE_SERVICE_ROLE_KEY kosong).');
  const h = { apikey: key };
  // Kunci lama (JWT, awalan eyJ) boleh juga di Authorization; kunci baru (sb_...) hanya di header apikey.
  const bearer = service ? (/^eyJ/.test(key) ? key : null) : token;
  if (bearer) h.Authorization = 'Bearer ' + bearer;
  return h;
}

async function rest(path, { method = 'GET', body, token, service = false, prefer, headers = {} } = {}) {
  const h = { ...authHeaders({ token, service }), 'Content-Type': 'application/json', ...headers };
  if (prefer) h.Prefer = prefer;
  let r;
  try {
    r = await fetch(baseUrl() + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(502, 'Tidak bisa menghubungi database.');
  }
  const text = await r.text();
  let json = null;
  if (text) { try { json = JSON.parse(text); } catch (e) { json = text; } }
  return { ok: r.ok, status: r.status, json };
}

/** Validasi token pengguna ke Supabase Auth. Mengembalikan {id,email} atau null. */
async function getUser(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  let r;
  try {
    r = await fetch(baseUrl() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: 'Bearer ' + token } });
  } catch (e) { throw new ApiError(502, 'Tidak bisa menghubungi layanan masuk.'); }
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && j.id ? { id: j.id, email: String(j.email || '').toLowerCase() } : null;
}

const encPath = p => p.split('/').map(encodeURIComponent).join('/');

/** Unggah foto ke bucket privat food-photos (butuh kunci service). */
async function uploadPhoto(path, buffer, contentType) {
  const h = { ...authHeaders({ service: true }), 'Content-Type': contentType, 'x-upsert': 'true' };
  const r = await fetch(`${baseUrl()}/storage/v1/object/food-photos/${encPath(path)}`, { method: 'POST', headers: h, body: buffer });
  if (!r.ok) throw new ApiError(502, 'Foto gagal disimpan.');
  return path;
}

async function signedPhotoUrl(path, expiresIn = 3600) {
  const h = { ...authHeaders({ service: true }), 'Content-Type': 'application/json' };
  const r = await fetch(`${baseUrl()}/storage/v1/object/sign/food-photos/${encPath(path)}`, { method: 'POST', headers: h, body: JSON.stringify({ expiresIn }) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && j.signedURL ? baseUrl() + '/storage/v1' + j.signedURL : null;
}

const PHOTO_PATH_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]{1,100}\.(jpg|png|webp)$/i;
const isPhotoPath = (path, ownerId) => typeof path === 'string' && PHOTO_PATH_RE.test(path) && (!ownerId || path.startsWith(ownerId + '/'));

/** Tambahkan photo_signed_url ke log yang punya foto. Hanya path foto milik pemilik log yang ditandatangani
 *  (kunci service melewati RLS, jadi path dari data pengguna tidak boleh dipercaya begitu saja).
 *  Diam-diam dilewati jika kunci service belum ada. */
async function attachPhotoUrls(logs) {
  if (!hasService()) return logs;
  await Promise.all(logs.map(async l => {
    if (!l.photo_url) return;
    if (!isPhotoPath(l.photo_url, l.user_id)) { l.photo_signed_url = null; return; }
    try { l.photo_signed_url = await signedPhotoUrl(l.photo_url); } catch (e) { l.photo_signed_url = null; }
  }));
  return logs;
}

module.exports = { rest, getUser, uploadPhoto, signedPhotoUrl, attachPhotoUrls, isPhotoPath, hasService, baseUrl };
