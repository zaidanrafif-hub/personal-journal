'use strict';
/* Mengambil data satu pengguna untuk satu periode lalu menghitung rapor.
   auth: { token } untuk pengguna yang sedang masuk (aturan akses database berlaku),
         { service: true } untuk cron di server. */
const R = require('./rapor');
const supa = require('./supa');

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
    `/rest/v1/food_logs?select=date,meal_type,food_items(food_name)&user_id=eq.${userId}&date=gte.${from}&date=lte.${to}`,
    opts(auth));
  if (!logsR.ok) throw new Error('catatan makan belum bisa dibaca');
  const items = [];
  for (const log of logsR.json || []) {
    for (const it of log.food_items || []) items.push({ date: log.date, meal_type: log.meal_type, food_name: it.food_name });
  }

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

  const rapor = R.buildRapor({ from, to, items, daily });
  const harian = daily
    .filter(x => x.mood || x.bab || x.energi !== null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(x => ({ date: x.date, mood: x.mood, energi: x.energi, bab: x.bab }));
  return { ...rapor, harian };
}

module.exports = { loadPeriod, toDaily };
