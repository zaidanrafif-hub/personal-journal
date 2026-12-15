'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitize, schema, FIELDS } = require('../lib/daily-parse');

test('sanitize: hanya kunci form harian, nilai dibatasi', () => {
  const out = sanitize({
    tidur_malam: ' 00.20-04.00 ', air: 2.4, energi: 9, gula: '1', gorengan: 3,
    olahraga: 'lari 2 km', hacker: 'x', pagi: '', catatan: null,
  });
  assert.deepEqual(out, { tidur_malam: '00.20-04.00', air: 2, gula: '1', olahraga: 'lari 2 km' });
});

test('sanitize: air dan energi di luar batas dibuang, teks dipotong', () => {
  const out = sanitize({ air: 25, energi: 0, siang: 'a'.repeat(900) });
  assert.equal(out.air, undefined);
  assert.equal(out.energi, undefined);
  assert.equal(out.siang.length, 500);
});

test('sanitize: masukan bukan objek menghasilkan draf kosong', () => {
  assert.deepEqual(sanitize(null), {});
  assert.deepEqual(sanitize('teks'), {});
});

test('skema mencakup semua kunci form harian', () => {
  const props = Object.keys(schema().properties).sort();
  assert.deepEqual(props, Object.keys(FIELDS).sort());
  assert.equal(props.length, 15);
});
