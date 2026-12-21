'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitize, sanitizeMakan, schema, FIELDS } = require('../lib/daily-parse');

test('sanitize: hanya kolom form harian, nilai dibatasi', () => {
  const out = sanitize({
    tidur_malam: ' 00.20-04.00 ', air: 2.4, energi: 9, gula: '1', gorengan: 3,
    olahraga: 'lari 2 km', hacker: 'x', minuman: '', catatan: null, pagi: 'nasi uduk',
  });
  // gula sudah dihapus dari form (migrasi 019): nilainya dibuang, tidak ikut tersimpan.
  assert.equal(out.gula, undefined);
  assert.deepEqual(out, { tidur_malam: '00.20-04.00', air: 2.4, olahraga: 'lari 2 km' });
});

test('sanitize: air dan energi di luar batas dibuang, teks dipotong', () => {
  const out = sanitize({ air: 45, energi: 0, catatan: 'a'.repeat(900) });
  assert.equal(out.air, undefined);
  assert.equal(out.energi, undefined);
  assert.equal(out.catatan.length, 500);
});

test('makan: daftar makanan dan minuman, maksimal 12 item, kosong dibuang', () => {
  const list = sanitizeMakan({ makan: ['nasi uduk', '', 'es teh', 5, ...Array.from({ length: 20 }, (_, i) => 'x' + i)] });
  assert.equal(list[0], 'nasi uduk');
  assert.equal(list[1], 'es teh');
  assert.equal(list.length, 12);
  assert.deepEqual(sanitizeMakan(null), []);
});

test('skema: form harian tanpa kolom makan, plus daftar makan', () => {
  const props = Object.keys(schema().properties).sort();
  assert.deepEqual(props, [...Object.keys(FIELDS), 'makan', 'olahraga_dari', 'olahraga_ke'].sort());
  assert.equal(FIELDS.pagi, undefined);
  assert.equal(FIELDS.siang, undefined);
  assert.equal(FIELDS.sore_malam, undefined);
  assert.equal(FIELDS.lainnya, undefined);
});
