'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { waterFromText, toDaily } = require('../lib/rapor-data');
const { cleanConditions } = require('../lib/rapor-conditions');
const { sanitize } = require('../lib/rapor-analysis');

test('air: dibaca dari tulisan di kolom lain', () => {
  assert.equal(waterFromText(['air putih 2 gelas']), 0.5);
  assert.equal(waterFromText(['dua gelas air putih']), 0.5);
  assert.equal(waterFromText(['minum air 1,5 liter']), 1.5);
  assert.equal(waterFromText(['jus mangga, air 500 ml']), 0.5);
  assert.equal(waterFromText(['tidak ada']), null);
});

test('air: kolom gelas diutamakan, lalu tulisan, lalu 0 jika kolom ada', () => {
  assert.equal(toDaily('2026-12-01', { air: 3, lainnya: 'air 1 liter' }).water_l, 0.75);
  assert.equal(toDaily('2026-12-01', { air: 0, lainnya: 'air putih 2 gelas' }).water_l, 0.5);
  assert.equal(toDaily('2026-12-01', { air: 0 }).water_l, 0);
  assert.equal(toDaily('2026-12-01', {}).water_l, null);
});

test('kondisi: nama dirapikan, duplikat dibuang, maksimal 15', () => {
  const out = cleanConditions([{ name: '  Diabetes  ' }, { name: 'diabetes' }, { name: 'Asam   urat' }, { name: '' }]);
  assert.deepEqual(out, [{ name: 'Diabetes' }, { name: 'Asam urat' }]);
  assert.throws(() => cleanConditions(new Array(16).fill({ name: 'x' }).map((x, i) => ({ name: 'k' + i }))), /Maksimal 15/);
  assert.throws(() => cleanConditions([{ name: 'a'.repeat(81) }]), /maksimal 80/);
});

test('analisis: catatan kondisi hanya untuk nama yang diberikan', () => {
  const out = sanitize({ analysis: 'ok', conditions: [{ name: 'Diabetes', note: 'Perlu dibicarakan dengan dokter.' }, { name: 'Lain', note: 'x' }] }, ['Diabetes']);
  assert.deepEqual(out.conditions, [{ name: 'Diabetes', note: 'Perlu dibicarakan dengan dokter.' }]);
});
