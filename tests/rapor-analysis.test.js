'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitize, input, draftAnalysis } = require('../lib/rapor-analysis');

test('sanitize: teks dipotong, focus maksimal dua dan berupa teks', () => {
  const out = sanitize({ analysis: '  ok  ', focus: ['a', '', 3, 'b', 'c'] });
  assert.equal(out.analysis, 'ok');
  assert.deepEqual(out.focus, ['a', 'b']);
  assert.deepEqual(sanitize(null), { analysis: '', focus: [], conditions: [] });
});

test('input: hanya angka komponen, tanpa catatan pribadi', () => {
  const r = input({ period: {}, components: [{ label: 'Tidur', value: 5, score: 2, status: 'Waspada', note: 'n', extra: 'x' }], focus: [{ label: 'Tidur', tip: 't' }], notes: { catatan: [{ text: 'rahasia' }] } });
  assert.equal(JSON.stringify(r).includes('rahasia'), false);
  assert.equal(r.components[0].extra, undefined);
  assert.deepEqual(r.focus_terbaca, ['Tidur']);
});

test('draftAnalysis: tanpa catatan tidak memanggil AI', async () => {
  const out = await draftAnalysis({ coverage: { food_days: 0, daily_days: 0 } });
  assert.match(out.analysis, /Belum ada catatan/);
  assert.deepEqual(out.focus, []);
  assert.deepEqual(out.conditions, []);
});
