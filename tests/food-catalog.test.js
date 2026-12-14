'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const realSupa = require('../lib/supa');
const N = require('../lib/nutridb');
const FC = require('../lib/food-catalog');

const realRest = realSupa.rest;
// Timpa fungsi pada objek yang sama, karena food-catalog sudah menyimpan referensinya.
function stubRest(impl) { realSupa.rest = impl; }
function restore() { realSupa.rest = realRest; }

const dbRow = (name, kcal, aliases = [], extra = {}) => ({
  name, aliases, unit_default: 'porsi', units: { porsi: 100 },
  per100: { kcal, protein: 1, carbs: 2, fat: 3 }, ...extra,
});
// 12 baris agar lolos ambang minimum (10)
const many = Array.from({ length: 11 }, (_, i) => dbRow('Makanan uji ' + i, 100 + i, ['uji' + i]));

test('toRow: satuan utama tanpa berat diberi 100 g', () => {
  const r = FC.toRow({ name: 'X', aliases: ['x'], unit_default: 'butir', units: {}, per100: { kcal: 70, protein: 6, carbs: 0.6, fat: 5 } });
  assert.equal(r[6], 'butir');
  assert.equal(r[7].butir, 100);
  assert.equal(r[2], 70);
});

test('ensure memuat katalog dari database dan makanan baru terbaca', async () => {
  FC.reset();
  const calls = [];
  stubRest(async (p, opt) => { calls.push({ p, opt }); return { ok: true, json: [dbRow('Gado gado kampung', 555, ['gado kampung'])].concat(many) }; });
  try {
    await FC.refresh();
    assert.ok(calls[0].p.includes('/rest/v1/food_catalog'), 'pakai tabel food_catalog');
    assert.ok(calls[0].p.includes('active=eq.true'), 'hanya yang aktif');
    assert.equal(calls[0].opt.service, true, 'pakai kunci service');
    const r = N.lookup('gado kampung', '1 porsi');
    assert.ok(r, 'makanan baru ditemukan');
    assert.equal(r.calories, 555);
  } finally { N.useRows(null); restore(); }
});

test('database gagal: kembali ke daftar bawaan tanpa melempar galat', async () => {
  FC.reset();
  stubRest(async () => { throw new Error('jaringan putus'); });
  try {
    await FC.ensure();
    const r = N.lookup('nasi putih', '1 piring');
    assert.ok(r, 'nasi putih masih ada dari daftar bawaan');
    assert.equal(r.matched, 'Nasi putih');
  } finally { N.useRows(null); restore(); }
});

test('database kosong atau terlalu sedikit: pakai daftar bawaan', async () => {
  stubRest(async () => ({ ok: true, json: [dbRow('Satu saja', 1)] }));
  try {
    const hasil = await FC.refresh();
    assert.equal(hasil, false);
    assert.ok(N.lookup('nasi putih', '1 piring'));
    assert.equal(N.lookup('satu saja', '1 porsi'), null, 'baris tunggal tidak dipakai');
  } finally { N.useRows(null); restore(); }
});

test('baris tanpa kalori atau per100 dibuang', async () => {
  let seen = null;
  stubRest(async () => ({ ok: true, json: [dbRow('Rusak', NaN), { name: 'Tanpa gizi', aliases: [] }].concat(many) }));
  try {
    await FC.refresh();
    seen = N.lookup('rusak', '1 porsi');
    assert.equal(seen, null, 'makanan rusak tidak masuk');
  } finally { N.useRows(null); restore(); }
});

test('ensure hanya membaca database sekali per 60 detik', async () => {
  let n = 0;
  FC.reset();
  stubRest(async (p) => { if (p.includes('food_catalog')) n++; return { ok: true, json: many }; });
  try {
    await FC.ensure(); await FC.ensure(); await FC.ensure();
    assert.equal(n, 1);
  } finally { N.useRows(null); restore(); }
});
