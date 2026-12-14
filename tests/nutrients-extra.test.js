'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../lib/nutridb');
const FC = require('../lib/food-catalog');
const P = require('../lib/portion');
const R = require('../lib/rapor');
const supa = require('../lib/supa');

test('lookup membawa kolom gizi tambahan dari database, dihitung per porsi', async () => {
  const row = { name: 'Tempe uji', aliases: ['tempe uji'], unit_default: 'potong', units: { potong: 50 },
    per100: { kcal: 200, protein: 20, carbs: 10, fat: 10, serat: 8, natrium: 40 } };
  const rows = [FC.toRow(row)].concat(Array.from({ length: 10 }, (_, i) => FC.toRow({ name: 'Uji ' + i, aliases: ['uji' + i], unit_default: 'porsi', units: { porsi: 100 }, per100: { kcal: 50 + i, protein: 1, carbs: 1, fat: 1 } })));
  N.useRows(rows);
  try {
    const r = N.lookup('tempe uji', '2 potong');
    assert.equal(r.grams, 100);
    assert.equal(r.calories, 200);
    assert.deepEqual(r.nutrients, { serat: 8, natrium: 40 });
  } finally { N.useRows(null); }
});

test('makanan bawaan tanpa kolom tambahan memberi nutrients kosong', () => {
  const r = N.lookup('nasi putih', '1 piring');
  assert.deepEqual(r.nutrients, {});
});

test('cleanNutrients: buang kunci aneh, angka tidak wajar, dan batas 30 kunci', () => {
  const v = P.normalizeItem({ food_name: 'X', calories: 100, nutrients: { serat: '3.456', 'Bad Key': 5, natrium: -1, kalium: 'abc', zat_besi: 2 } });
  assert.deepEqual(v.nutrients, { serat: 3.46, zat_besi: 2 });
  const many = {};
  for (let i = 0; i < 40; i++) many['k' + String.fromCharCode(97 + (i % 26)) + i] = 1;
  const w = P.normalizeItem({ food_name: 'Y', calories: 1, nutrients: many });
  assert.ok(Object.keys(w.nutrients).length <= 30);
});

test('totals: kolom tambahan dijumlah; tanpa kolom tambahan bentuk lama tetap', () => {
  const t = P.totals([
    { calories: 100, protein: 5, carbs: 10, fat: 2, nutrients: { serat: 2 } },
    { calories: 50, protein: 1, carbs: 5, fat: 1, nutrients: { serat: 1.5, natrium: 10 } },
  ]);
  assert.deepEqual(t.nutrients, { serat: 3.5, natrium: 10 });
  const lama = P.totals([{ calories: 100, protein: 5, carbs: 10, fat: 2 }]);
  assert.equal('nutrients' in lama, false);
});

test('toDbItem membawa kolom tambahan ke tabel', () => {
  const d = P.toDbItem({ food_name: 'A', calories: 1, nutrients: { serat: 2 } }, 0);
  assert.deepEqual(d.nutrients, { serat: 2 });
  assert.deepEqual(P.toDbItem({ food_name: 'A', calories: 1 }, 0).nutrients, {});
});

test('cleanTargets: menerima angka dalam batas, menolak selain itu', () => {
  assert.deepEqual(R.cleanTargets({ veg_portions: 4, water_l: 2.345 }), { veg_portions: 4, water_l: 2.3 });
  assert.throws(() => R.cleanTargets({ tidak_ada: 1 }), /tidak dikenal/);
  assert.throws(() => R.cleanTargets({ veg_portions: 99 }), /antara/);
  assert.throws(() => R.cleanTargets({ sleep_min: 'tujuh' }), /harus angka/);
  assert.throws(() => R.cleanTargets({ sleep_min: '' }), /harus angka/);
  assert.throws(() => R.cleanTargets([]), /tidak valid/);
  assert.throws(() => R.cleanTargets(null), /tidak valid/);
});

test('api/rapor-targets: GET membaca target tersimpan dengan angka bawaan untuk sisanya', async () => {
  const real = supa.rest;
  const http = require('../lib/http');
  const realSession = require('../lib/api-common').session;
  const api = require('../lib/api-common');
  let sent = null;
  supa.rest = async (p) => { sent = p; return { ok: true, json: [{ targets: { veg_portions: 5 } }] }; };
  api.session = async () => ({ ctx: { userId: 'u1', token: 't' }, svc: null });
  try {
    const mod = require('../api/rapor-targets/index.js');
    const out = await invoke(mod, 'GET');
    assert.equal(out.status, 200);
    assert.equal(out.body.targets.veg_portions, 5);
    assert.equal(out.body.targets.water_l, R.DEFAULT_TARGETS.water_l);
    assert.ok(sent.includes('user_id=eq.u1'));
    assert.deepEqual(out.body.limits.veg_portions, [1, 10]);
  } finally { supa.rest = real; api.session = realSession; void http; }
});

test('api/rapor-targets: PUT menolak nilai di luar batas tanpa menyentuh database', async () => {
  const real = supa.rest;
  const api = require('../lib/api-common');
  const realSession = api.session;
  let called = false;
  supa.rest = async () => { called = true; return { ok: true, json: null }; };
  api.session = async () => ({ ctx: { userId: 'u1', token: 't' }, svc: null });
  try {
    const mod = require('../api/rapor-targets/index.js');
    const out = await invoke(mod, 'PUT', { targets: { veg_portions: 50 } });
    assert.equal(out.status, 400);
    assert.match(out.body.error || out.body.message || JSON.stringify(out.body), /antara/);
    assert.equal(called, false);
  } finally { supa.rest = real; api.session = realSession; }
});

// Pemanggil sederhana untuk handler http (req/res tiruan).
async function invoke(handler, method, body) {
  const req = { method, headers: { authorization: 'Bearer x' }, url: '/api/rapor-targets', body: body === undefined ? undefined : body, query: {} };
  let status = 200, data = null;
  const res = {
    statusCode: 200,
    setHeader() {}, getHeader() { return undefined; }, end(x) { data = x; }, write() {},
    status(c) { status = c; return this; },
    json(o) { data = o; return this; },
    send(x) { data = x; return this; },
  };
  await handler(req, res);
  const st = status !== 200 ? status : (res.statusCode || 200);
  let parsed = data;
  if (typeof data === 'string') { try { parsed = JSON.parse(data); } catch (e) { /* biarkan */ } }
  return { status: st, body: parsed };
}
