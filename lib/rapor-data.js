'use strict';
/* Mengambil data satu pengguna untuk satu periode lalu menghitung rapor.
   auth: { token } untuk pengguna yang sedang masuk (aturan akses database berlaku),
         { service: true } untuk cron di server. */
const R = require('./rapor');
const supa = require('./supa');
const FC = require('./food-catalog');

const opts = auth => (auth.service ? { service: true } : { token: auth.token });

// Kolom form harian (modul "harian") dipetakan ke bentuk yang dibaca rapor.
function toDaily(date, d) {
  const num = v => (typeof v === 'number' ? v : null);
  const numStr = v => num(v) ?? (typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    date,
    sleep_night: d.tidur_malam || '',
    sleep_nap: d.tidur_siang || '',
    activity: d.olahraga || '',
    water_l: typeof d.air === 'number' ? d.air * R.GELAS_L : null,
    veg_count: R.parseVeg(d.sayur),
    gula: numStr(d.gula),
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

module.exports = { loadPeriod, toDaily };
