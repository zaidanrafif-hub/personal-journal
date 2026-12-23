'use strict';
/* Jarak olahraga dari nama tempat, memakai OpenStreetMap (gratis, tanpa kunci).
   - Nominatim: nama tempat -> koordinat (dibatasi Indonesia)
   - Jarak dihitung dari posisi saja: garis lurus antara dua koordinat (bukan rute jalan).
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

// Jarak garis lurus (haversine) dalam km, dua desimal.
function haversineKm(a, b) {
  const R = 6371, rad = d => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)) * 100) / 100;
}

// Jarak dalam km (garis lurus dari posisi), atau null.
async function routeKm(from, to) {
  const a = await geocode(from);
  if (!a) return null;
  const b = await geocode(to);
  if (!b) return null;
  const km = haversineKm(a, b);
  return km > 0 ? km : null;
}

module.exports = { routeKm, geocode, haversineKm };
