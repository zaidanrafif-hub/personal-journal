'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rapor');
const { toDaily } = require('../lib/rapor-data');

test('sayur dihitung per jenis yang ditulis', () => {
  assert.equal(R.parseVeg('Tomat, timun'), 2);
  assert.equal(R.parseVeg('brokoli dan buncis'), 2);
  assert.equal(R.parseVeg('  '), null);
  assert.equal(R.parseVeg(undefined), null);
});

test('form harian dipetakan ke kolom rapor', () => {
  const d = toDaily('2026-12-10', { air: 8, sayur: 'tomat, timun', gula: '1', gorengan: '0', tidur_malam: '00.20-04.00', energi: 4, mood: 'ok' });
  assert.equal(d.water_l, 2);
  assert.equal(d.veg_count, 2);
  assert.equal(d.gula, 1);
  assert.equal(d.gorengan, 0);
  assert.equal(d.energi, 4);
});

test('gula dan sayur dari form harian dipakai bila ada', () => {
  const daily = [
    toDaily('2026-12-07', { gula: '2', sayur: 'a, b, c' }),
    toDaily('2026-12-08', { gula: '0', sayur: 'a' }),
  ];
  const r = R.buildRapor({ from: '2026-12-07', to: '2026-12-08', items: [], daily });
  const sweet = r.components.find(c => c.id === 'sweet');
  const veg = r.components.find(c => c.id === 'veg');
  assert.equal(sweet.value, 1);
  assert.equal(veg.value, 2);
  assert.match(sweet.note, /form harian/);
});

test('air kosong tidak dihitung sebagai 0 gelas', () => {
  const daily = [toDaily('2026-12-07', { tidur_malam: '23-06' }), toDaily('2026-12-08', { air: 4 })];
  const r = R.buildRapor({ from: '2026-12-07', to: '2026-12-08', items: [], daily });
  const water = r.components.find(c => c.id === 'water');
  assert.equal(water.value, 1);
});
