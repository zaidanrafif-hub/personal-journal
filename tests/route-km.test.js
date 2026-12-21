'use strict';
// Jarak olahraga: nama tempat -> koordinat -> jarak rute. Uji memakai fetch palsu (tanpa jaringan).
const test = require('node:test');
const assert = require('node:assert/strict');
const { routeKm } = require('../lib/route-km.js');

function fakeFetch(handler) {
  const orig = global.fetch;
  global.fetch = async (url) => handler(String(url));
  return () => { global.fetch = orig; };
}
const json = body => ({ ok: true, json: async () => body });

test('jarak rute dalam km dengan dua desimal', async () => {
  const restore = fakeFetch(u => {
    if (u.includes('nominatim')) return json(u.includes('Al+Falah') || u.includes('Al%20Falah') ? [{ lat: '-7.4', lon: '111.0' }] : [{ lat: '-7.45', lon: '111.05' }]);
    if (u.includes('router.project-osrm.org')) return json({ routes: [{ distance: 4237 }] });
    throw new Error('url tak terduga ' + u);
  });
  try {
    assert.equal(await routeKm('Masjid Raya Al Falah Sragen', 'Kebab Arabians Taman Asri'), 4.24);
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
