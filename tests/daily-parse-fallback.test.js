'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyTextFallback } = require('../lib/daily-parse');

test('catatan pengguna: air putih 2 L dan es teh 3 botol terisi walau AI kosong', () => {
  const d = { air: 0 };
  applyTextFallback(d, 'air putih 2 L, es teh 3 botol');
  assert.equal(d.air, 8); // 2 liter = 8 gelas
  assert.equal(d.minuman, 'es teh 3 botol');
});

test('isian AI yang sudah ada tidak ditimpa', () => {
  const d = { air: 5, minuman: 'jus jeruk' };
  applyTextFallback(d, 'air putih 2 L, es teh 3 botol');
  assert.equal(d.air, 5);
  assert.equal(d.minuman, 'jus jeruk');
});

test('teks tanpa air atau minuman tidak mengubah apa pun', () => {
  const d = { air: 0 };
  applyTextFallback(d, 'tidur 00.20-04.00, lari 2 km');
  assert.equal(d.air, 0);
  assert.equal(d.minuman, undefined);
});

test('teks kosong aman', () => {
  const d = { air: 0 };
  applyTextFallback(d, '');
  assert.deepEqual(d, { air: 0 });
});
