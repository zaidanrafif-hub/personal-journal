'use strict';
// Olahraga di Rapor: jarak dibaca dari catatan (termasuk tanda ±, koma desimal).
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseKm } = require('../lib/rapor.js');

test('jarak dibaca dari catatan olahraga', () => {
  assert.equal(parseKm('lari dari Masjid Raya Al Falah Sragen ke Kebab Arabians · ±4,24 km (rute ..., OpenStreetMap)'), 4.24);
  assert.equal(parseKm('lari 2 km'), 2);
  assert.equal(parseKm('jalan kaki 30 menit'), null);
  assert.equal(parseKm(''), null);
});
