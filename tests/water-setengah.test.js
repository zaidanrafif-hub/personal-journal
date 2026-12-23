'use strict';
// "setengah liter" dan "1 setengah liter" dibaca sebagai liter, bukan sebagai gelas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { toDaily } = require('../lib/rapor-data.js');

test('1 setengah liter = 1,5 liter, gelas teh tidak ikut dihitung sebagai air', () => {
  assert.equal(toDaily('2026-12-22', { minuman: 'Air 1 setengah liter, teh manis sedikit 1 gelas' }).water_l, 1.5);
});
test('setengah liter = 0,5 liter', () => {
  assert.equal(toDaily('2026-12-22', { minuman: 'air setengah liter' }).water_l, 0.5);
});
test('contoh yang sudah benar tetap benar', () => {
  assert.equal(toDaily('2026-12-22', { minuman: '1,8 l air putih' }).water_l, 1.8);
  assert.equal(toDaily('2026-12-22', { air: 8 }).water_l, 2);
});
