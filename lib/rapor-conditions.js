'use strict';
/* Kondisi kesehatan dan pengaturan rapor. Hanya milik pemilik akun (aturan akses di database).
   Pasangan tidak bisa membaca kondisi atau fase haid. */
const supa = require('./supa');
const { ApiError } = require('./errors');

// Tidak ada batas jumlah kondisi untuk pengguna. Batas teknis ini hanya melindungi database dan permintaan.
const MAX_CONDITIONS = 300;

function cleanConditions(list) {
  if (!Array.isArray(list)) throw new ApiError(400, 'Daftar kondisi tidak valid.');
  if (list.length > MAX_CONDITIONS) throw new ApiError(400, 'Terlalu banyak kondisi dalam satu simpanan. Simpan bertahap.');
  const seen = new Set();
  const out = [];
  for (const x of list) {
    const name = x && typeof x.name === 'string' ? x.name.trim().replace(/\s+/g, ' ') : '';
    if (!name) continue;
    if (name.length > 80) throw new ApiError(400, 'Nama kondisi maksimal 80 karakter.');
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name });
  }
  return out;
}

async function loadConditions(ctx) {
  const r = await supa.rest('/rest/v1/user_conditions?select=name&order=created_at.asc', { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Kondisi belum bisa dimuat.');
  return (r.json || []).map(x => ({ name: x.name }));
}

async function saveConditions(ctx, list) {
  const clean = cleanConditions(list);
  const del = await supa.rest(`/rest/v1/user_conditions?user_id=eq.${ctx.userId}`, { method: 'DELETE', token: ctx.token });
  if (!del.ok) throw new ApiError(502, 'Kondisi belum bisa disimpan.');
  if (clean.length) {
    const ins = await supa.rest('/rest/v1/user_conditions', {
      method: 'POST', token: ctx.token, prefer: 'return=minimal',
      body: clean.map(c => ({ user_id: ctx.userId, name: c.name })),
    });
    if (!ins.ok) throw new ApiError(400, 'Kondisi tidak bisa disimpan.');
  }
  return clean;
}

async function getSettings(ctx) {
  const r = await supa.rest(`/rest/v1/rapor_settings?select=show_cycle&user_id=eq.${ctx.userId}&limit=1`, { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Pengaturan belum bisa dimuat.');
  return { show_cycle: !!(r.json && r.json[0] && r.json[0].show_cycle) };
}

async function saveSettings(ctx, body) {
  const show = body.show_cycle === true;
  const r = await supa.rest('/rest/v1/rapor_settings', {
    method: 'POST', token: ctx.token, prefer: 'resolution=merge-duplicates,return=minimal',
    body: { user_id: ctx.userId, show_cycle: show, updated_at: new Date().toISOString() },
  });
  if (!r.ok) throw new ApiError(502, 'Pengaturan belum bisa disimpan.');
  return { show_cycle: show };
}

// Catatan fase haid dalam rentang tanggal, hanya jika pemilik mengaktifkannya.
async function cycleNotes(ctx, from, to) {
  const s = await getSettings(ctx);
  if (!s.show_cycle) return [];
  const m = await supa.rest('/rest/v1/custom_modules?select=id&key=eq.harian&limit=1', { token: ctx.token });
  const id = m.json && m.json[0] && m.json[0].id;
  if (!id) return [];
  const r = await supa.rest(
    `/rest/v1/custom_module_entries?select=entry_date,data&module_id=eq.${id}&user_id=eq.${ctx.userId}&entry_date=gte.${from}&entry_date=lte.${to}&order=entry_date.asc`,
    { token: ctx.token });
  if (!r.ok) return [];
  return (r.json || [])
    .filter(x => x.data && typeof x.data.fase_haid === 'string' && x.data.fase_haid.trim())
    .map(x => ({ date: x.entry_date, fase: x.data.fase_haid.trim().slice(0, 80) }));
}

// Semua isian harian dalam periode (teks dan angka), supaya analisis membaca minuman dan catatan apa pun yang kamu tulis.
// Fase haid ikut hanya kalau pengaturannya aktif. Hanya untuk pemilik akun.
const TEXT_KEYS = ['minuman', 'catatan', 'olahraga', 'mood', 'bab', 'sayur', 'tidur_malam', 'tidur_siang'];
const NUM_KEYS = ['air', 'gorengan', 'energi'];
async function dailyTexts(ctx, from, to) {
  const s = await getSettings(ctx);
  const m = await supa.rest('/rest/v1/custom_modules?select=id&key=eq.harian&limit=1', { token: ctx.token });
  const id = m.json && m.json[0] && m.json[0].id;
  if (!id) return [];
  const r = await supa.rest(
    `/rest/v1/custom_module_entries?select=entry_date,data&module_id=eq.${id}&user_id=eq.${ctx.userId}&entry_date=gte.${from}&entry_date=lte.${to}&order=entry_date.asc&limit=62`,
    { token: ctx.token });
  if (!r.ok) return [];
  const out = [];
  for (const x of r.json || []) {
    const d = x.data || {};
    const row = { date: x.entry_date };
    for (const k of TEXT_KEYS) if (typeof d[k] === 'string' && d[k].trim()) row[k] = d[k].trim().slice(0, 300);
    for (const k of NUM_KEYS) if (typeof d[k] === 'number') row[k] = d[k];
    if (s.show_cycle && typeof d.fase_haid === 'string' && d.fase_haid.trim()) row.fase_haid = d.fase_haid.trim().slice(0, 80);
    if (Object.keys(row).length > 1) out.push(row);
  }
  return out;
}

module.exports = { cleanConditions, loadConditions, saveConditions, getSettings, saveSettings, cycleNotes, dailyTexts };
