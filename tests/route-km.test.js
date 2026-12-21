'use strict';
// Jarak olahraga dari posisi (garis lurus): nama tempat -> koordinat -> jarak. Uji memakai fetch palsu (tanpa jaringan).
const test = require('node:test');
const assert = require('node:assert/strict');
const { routeKm, haversineKm } = require('../lib/route-km.js');

function fakeFetch(handler) {
  const orig = global.fetch;
  global.fetch = async (url) => handler(String(url));
  return () => { global.fetch = orig; };
}
const json = body => ({ ok: true, json: async () => body });

test('jarak garis lurus dari dua koordinat', () => {
  // 0,05 derajat lintang dan bujur di sekitar -7,4: sekitar 7,8 km
  const km = haversineKm({ lat: -7.4, lon: 111.0 }, { lat: -7.45, lon: 111.05 });
  assert.ok(Math.abs(km - 7.8) < 0.2, String(km));
  assert.equal(haversineKm({ lat: -7.4, lon: 111 }, { lat: -7.4, lon: 111 }), 0);
});

test('nama tempat dicari lalu jaraknya dihitung, tanpa layanan rute', async () => {
  const seen = [];
  const restore = fakeFetch(u => {
    seen.push(u);
    if (u.includes('nominatim')) return json(u.includes('Al+Falah') || u.includes('Al%20Falah') ? [{ lat: '-7.4', lon: '111.0' }] : [{ lat: '-7.45', lon: '111.05' }]);
    throw new Error('url tak terduga ' + u);
  });
  try {
    const km = await routeKm('Masjid Raya Al Falah Sragen', 'Kebab Arabians Taman Asri');
    assert.ok(km > 7 && km < 9, String(km));
    assert.ok(seen.every(u => u.includes('nominatim')), 'hanya pencarian tempat, tanpa layanan rute');
  } finally { restore(); }
});

test('tempat tidak ketemu: null, tidak melempar error', async () => {
  const restore = fakeFetch(() => json([]));
  try {
    assert.equal(await routeKm('Tempat fiktif', 'Tempat fiktif lain'), null);
  } finally { restore(); }
});

test('layanan gagal: null', async () => {
  const restore = fakeFetch(() => ({ ok: false, status: 503, json: async () => ({}) }));
  try {
    assert.equal(await routeKm('A', 'B'), null);
  } finally { restore(); }
});
