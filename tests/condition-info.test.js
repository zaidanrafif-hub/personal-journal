'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const CI = require('../lib/condition-info');

test('info AI dibersihkan: nama harus cocok, teks dipotong, saran dibatasi', () => {
  const raw = { items: [
    { name: 'Diabetes', summary: 'Ringkasan  ' + 'x'.repeat(700), tips: ['a', 'b', 'c', 'd', 'e', '', 'f'], doctor: 'Tanyakan ke dokter.' },
    { name: 'Tidak diminta', summary: 'abc', tips: [], doctor: '' },
    { name: 'Asam urat', summary: '   ', tips: [], doctor: '' },
  ] };
  const out = CI.sanitize(raw, ['Diabetes', 'Asam urat']);
  assert.deepEqual(Object.keys(out), ['Diabetes']);
  assert.ok(out.Diabetes.summary.length <= 600);
  assert.equal(out.Diabetes.tips.length, 4);
  assert.equal(out.Diabetes.doctor, 'Tanyakan ke dokter.');
});

test('keluaran kosong atau rusak tidak menghasilkan info', () => {
  assert.deepEqual(CI.sanitize(null, ['A']), {});
  assert.deepEqual(CI.sanitize({ items: 'bukan daftar' }, ['A']), {});
});

test('kunci kondisi tidak peka huruf besar dan spasi', () => {
  assert.equal(CI.keyOf('  Asam Urat '), 'asam urat');
});
