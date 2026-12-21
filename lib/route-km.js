'use strict';
/* Jarak olahraga dari nama tempat, memakai OpenStreetMap (gratis, tanpa kunci).
   - Nominatim: nama tempat -> koordinat (dibatasi Indonesia)
   - OSRM: koordinat -> jarak rute jalan (profil mobil; untuk lari/jalan bisa sedikit berbeda)
   Gagal atau tidak ketemu: mengembalikan null, dan catatan olahraga tetap apa adanya. */
const UA = 'PersonalJournal/1.0 (personal use)';
const TIMEOUT_MS = 6000;

function clean(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

async function geocode(place) {
  const q = clean(place);
  if (!q) return null;
  const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'id' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) return null;
  const j = await r.json();
  if (!Array.isArray(j) || !j[0]) return null;
  const lat = Number(j[0].lat), lon = Number(j[0].lon);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

// Jarak rute dalam km (dua desimal), atau null.
async function routeKm(from, to) {
  const a = await geocode(from);
  if (!a) return null;
  const b = await geocode(to);
  if (!b) return null;
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`;
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) return null;
  const j = await r.json();
  const m = j && j.routes && j.routes[0] && j.routes[0].distance;
  if (!Number.isFinite(m) || m <= 0) return null;
  return Math.round(m / 10) / 100;
}

module.exports = { routeKm, geocode };
