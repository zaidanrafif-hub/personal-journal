'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rapor');
const { toDaily, sugarDrinks } = require('../lib/rapor-data');

test('sayur dihitung per jenis yang ditulis', () => {
  assert.equal(R.parseVeg('Tomat, timun'), 2);
  assert.equal(R.parseVeg('brokoli dan buncis'), 2);
  assert.equal(R.parseVeg('  '), null);
  assert.equal(R.parseVeg(undefined), null);
});

test('form harian dipetakan ke kolom rapor', () => {
  const d = toDaily('2026-12-10', { air: 8, sayur: 'tomat, timun', minuman: 'es teh 3 botol', gorengan: '0', tidur_malam: '00.20-04.00', energi: 4, mood: 'ok' });
  assert.equal(d.water_l, 2);
  assert.equal(d.veg_count, 2);
  assert.equal(d.sugar, 2); // 3 botol, dibatasi ke 2 (banyak)
  assert.equal(d.gula, undefined);
  assert.equal(d.gorengan, 0);
  assert.equal(d.energi, 4);
});

test('minuman manis dan sayur dari form harian dipakai bila ada', () => {
  const daily = [
    toDaily('2026-12-07', { minuman: 'es teh 2 botol, jus', sayur: 'a, b, c' }),
    toDaily('2026-12-08', { minuman: 'air putih 2 L', sayur: 'a' }),
  ];
  const r = R.buildRapor({ from: '2026-12-07', to: '2026-12-08', items: [], daily });
  const sweet = r.components.find(c => c.id === 'sweet');
  const veg = r.components.find(c => c.id === 'veg');
  assert.equal(sweet.value, 1);
  assert.equal(veg.value, 2);
  assert.match(sweet.note, /minuman/);
});

test('sugarDrinks: tanpa tulisan minuman tidak dinilai, air putih tidak dihitung manis', () => {
  assert.equal(sugarDrinks(undefined), null);
  assert.equal(sugarDrinks('   '), null);
  assert.equal(sugarDrinks('air putih 2 L'), 0);
  assert.equal(sugarDrinks('es teh 1 botol'), 1);
  assert.equal(sugarDrinks('kopi hitam, teh tawar'), 0);
});

test('air kosong tidak dihitung sebagai 0 gelas', () => {
  const daily = [toDaily('2026-12-07', { tidur_malam: '23-06' }), toDaily('2026-12-08', { air: 4 })];
  const r = R.buildRapor({ from: '2026-12-07', to: '2026-12-08', items: [], daily });
  const water = r.components.find(c => c.id === 'water');
  assert.equal(water.value, 1);
});
