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

test('kondisi: nama dirapikan, duplikat dibuang, tanpa batas kecil (batas teknis 300)', () => {
  const out = cleanConditions([{ name: '  Diabetes  ' }, { name: 'diabetes' }, { name: 'Asam   urat' }, { name: '' }]);
  assert.deepEqual(out, [{ name: 'Diabetes' }, { name: 'Asam urat' }]);
  assert.equal(cleanConditions(Array.from({ length: 40 }, (_, i) => ({ name: 'k' + i }))).length, 40);
  assert.throws(() => cleanConditions(Array.from({ length: 301 }, (_, i) => ({ name: 'k' + i }))), /Terlalu banyak/);
  assert.throws(() => cleanConditions([{ name: 'a'.repeat(81) }]), /maksimal 80/);
});

test('analisis: catatan kondisi hanya untuk nama yang diberikan', () => {
  const out = sanitize({ analysis: 'ok', conditions: [{ name: 'Diabetes', note: 'Perlu dibicarakan dengan dokter.' }, { name: 'Lain', note: 'x' }] }, ['Diabetes']);
  assert.deepEqual(out.conditions, [{ name: 'Diabetes', note: 'Perlu dibicarakan dengan dokter.' }]);
});

test('minuman: "air putih 2 L, es teh 3 botol" -> air 2 L, minuman lain 3 botol', () => {
  const { drinkMentions } = require('../lib/rapor-data');
  assert.equal(waterFromText(['air putih 2 L, es teh 3 botol']), 2);
  assert.equal(waterFromText(['air putih 2 gelas', 'minum air 1 liter']), 1.5);
  const d = drinkMentions(['air putih 2 L, es teh 3 botol', 'jus mangga']);
  assert.equal(d.count, 4);
  assert.ok(d.items.some(x => /es teh/.test(x)));
  assert.equal(toDaily('2026-12-01', { air: 0, minuman: 'air putih 2 L, es teh 3 botol' }).water_l, 2);
});

test('analisis: isian harian dan minuman tercatat ikut dikirim (tanpa catatan pasangan)', () => {
  const { input } = require('../lib/rapor-analysis');
  const r = input({ period: {}, coverage: {}, components: [] }, { harian: [{ date: '2026-12-01', minuman: 'es teh 3 botol' }] });
  assert.equal(r.isian_harian.length, 1);
  assert.equal(r.minuman_tercatat.jumlah, 3);
});
