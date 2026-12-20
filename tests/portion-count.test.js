'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/portion');

test('angka setelah nama makanan terbaca: telur dua, es teh 3 botol', () => {
  assert.deepEqual(P.countAfterName('telur dua', 'Telur Rebus'), { qty: 2, unit: null });
  assert.deepEqual(P.countAfterName('es teh 3 botol', 'Es Teh Manis'), { qty: 3, unit: 'botol' });
  assert.deepEqual(P.countAfterName('nasi goreng 2 piring, telur 1', 'Nasi Goreng'), { qty: 2, unit: 'piring' });
  assert.deepEqual(P.countAfterName('telur setengah butir', 'Telur'), { qty: 0.5, unit: 'butir' });
});

test('tanpa angka di teks: tidak mengubah apa pun', () => {
  assert.equal(P.countAfterName('ayam goreng', 'Ayam Goreng'), null);
  assert.equal(P.countAfterName('', 'Telur'), null);
  assert.equal(P.countAfterName('telur dua', ''), null);
});

test('fillCountsFromText mengisi porsi dengan satuan dari item bila teks tidak menyebut satuan', () => {
  const items = [{ food_name: 'Telur Dadar', portion: '1 butir', qty: 1, unit: 'butir' }];
  P.fillCountsFromText(items, 'telur dua');
  assert.equal(items[0].qty, 2);
  assert.equal(items[0].unit, 'butir');
  assert.equal(items[0].portion, '2 butir');
});
