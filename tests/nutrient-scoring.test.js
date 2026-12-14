'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rapor');

test('scoreNutrient: minimal dan maksimal', () => {
  const S = R.buildRapor; void S;
  const sc = (avg, t, k) => { const r = R.buildRapor({ from: '2026-12-10', to: '2026-12-10', nutrients: [{ key: 'x', label: 'X', unit: 'g', avg, target: t, kind: k }] }); return r.components.find(c => c.id === 'nut_x').score; };
  assert.equal(sc(25, 25, 'min'), 5);
  assert.equal(sc(20, 25, 'min'), 4);
  assert.equal(sc(15, 25, 'min'), 3);
  assert.equal(sc(1, 25, 'min'), 1);
  assert.equal(sc(2000, 2000, 'max'), 5);
  assert.equal(sc(2300, 2000, 'max'), 4);
  assert.equal(sc(4000, 2000, 'max'), 2);
  assert.equal(sc(6000, 2000, 'max'), 1);
});

test('kolom bertarget ikut skor keseluruhan; tanpa target tidak', () => {
  const base = R.buildRapor({ from: '2026-12-10', to: '2026-12-10', items: [{ date: '2026-12-10', meal_type: 'lunch', food_name: 'nasi' }] });
  const withN = R.buildRapor({ from: '2026-12-10', to: '2026-12-10', items: [{ date: '2026-12-10', meal_type: 'lunch', food_name: 'nasi' }],
    nutrients: [{ key: 'serat', label: 'Serat', unit: 'g', avg: 1, target: 25, kind: 'min' }] });
  assert.ok(withN.components.some(c => c.id === 'nut_serat'));
  assert.equal(base.components.some(c => c.id === 'nut_serat'), false);
  assert.notEqual(withN.overall, undefined);
});

test('kolom tanpa catatan makan belum dinilai', () => {
  const r = R.buildRapor({ from: '2026-12-10', to: '2026-12-10', nutrients: [{ key: 'serat', label: 'Serat', unit: 'g', avg: null, target: 25, kind: 'min' }] });
  const c = r.components.find(x => x.id === 'nut_serat');
  assert.equal(c.score, null);
  assert.match(c.note, /Belum ada catatan makan/);
});
