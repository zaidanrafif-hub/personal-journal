'use strict';
// Kolom "air" yang tersimpan sebagai teks ("4") tetap dihitung di rapor.
const test = require('node:test');
const assert = require('node:assert/strict');
const { toDaily } = require('../lib/rapor-data.js');
const R = require('../lib/rapor.js');

test('air tersimpan sebagai teks tetap terhitung', () => {
  const d = toDaily('2026-12-21', { air: '4' });
  assert.ok(Math.abs(d.water_l - 4 * R.GELAS_L) < 1e-9);
});

test('air kosong tetap null dan air angka tetap jalan', () => {
  assert.equal(toDaily('2026-12-21', { air: '' }).water_l, null);
  assert.ok(Math.abs(toDaily('2026-12-21', { air: 2 }).water_l - 2 * R.GELAS_L) < 1e-9);
});
