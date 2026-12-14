'use strict';
/* Daftar makanan dari database (food_catalog, diatur admin). Dibaca dari server dengan kunci service,
   disimpan sementara 60 detik. Kalau gagal atau kosong, dipakai daftar bawaan di lib/nutridb.js. */
const supa = require('./supa');
const N = require('./nutridb');

const TTL_MS = 60 * 1000;
let loadedAt = 0;
let EXTRAS = [];

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Baris database -> bentuk tabel bawaan: [nama, alias[], kkal, protein, karbo, lemak, satuan, {satuan: gram}]
function toRow(x) {
  const units = { ...(x.units || {}) };
  const unit = x.unit_default || 'porsi';
  if (!Number.isFinite(Number(units[unit]))) units[unit] = 100; // satuan utama belum punya berat: anggap 100 g
  const p = x.per100 || {};
  const extra = {};
  for (const [k, v] of Object.entries(p)) {
    if (['kcal', 'protein', 'carbs', 'fat'].includes(k) || !Number.isFinite(Number(v))) continue;
    extra[k] = Number(v);
  }
  return [x.name, Array.isArray(x.aliases) ? x.aliases : [], num(p.kcal), num(p.protein), num(p.carbs), num(p.fat), unit, units, extra];
}

/* Kolom gizi tambahan (non-dasar, aktif) dari Admin. Dipakai aplikasi, bot, dan AI. */
async function loadExtras() {
  const r = await supa.rest(
    '/rest/v1/food_nutrients?select=key,label,unit,target,target_kind&active=eq.true&core=eq.false&order=sort_order.asc&limit=50',
    { service: true });
  if (r.ok && Array.isArray(r.json)) {
    EXTRAS = r.json.filter(x => x && /^[a-z][a-z0-9_]{1,31}$/.test(String(x.key)))
      .map(x => ({ key: String(x.key), label: String(x.label || x.key), unit: x.unit ? String(x.unit) : '',
        target: x.target !== null && x.target !== undefined && Number.isFinite(Number(x.target)) ? Number(x.target) : null,
        target_kind: x.target_kind === 'min' || x.target_kind === 'max' ? x.target_kind : null }));
  }
}

function extraKeys() { return EXTRAS.slice(); }

async function refresh() {
  const r = await supa.rest(
    '/rest/v1/food_catalog?select=name,aliases,unit_default,units,per100&active=eq.true&order=sort_order.asc,name.asc&limit=2000',
    { service: true });
  if (!r.ok || !Array.isArray(r.json)) return false;
  const rows = r.json.filter(x => x && x.name && x.per100 && Number.isFinite(Number(x.per100.kcal))).map(toRow);
  N.useRows(rows);
  try { await loadExtras(); } catch (e) { /* daftar kolom lama tetap dipakai */ }
  return rows.length >= 10;
}

/* Dipanggil di awal setiap permintaan. Tidak pernah melempar galat: kalau database gagal, tabel bawaan dipakai. */
async function ensure() {
  if (Date.now() - loadedAt < TTL_MS) return;
  loadedAt = Date.now();
  try { await refresh(); } catch (e) { N.useRows(null); }
}

/* Untuk uji: kosongkan cache waktu muat. */
function reset() { loadedAt = 0; }

function setExtras(list) { EXTRAS = list.slice(); }

module.exports = { ensure, refresh, toRow, reset, extraKeys, setExtras };
