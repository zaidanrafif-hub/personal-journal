'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/portion');
const AI = require('../lib/ai');
const FC = require('../lib/food-catalog');
const N = require('../lib/nutridb');
const supa = require('../lib/supa');
const api = require('../lib/api-common');
const R = require('../lib/rapor-data');

const EXTRAS = [{ key: 'serat', label: 'Serat', unit: 'g' }, { key: 'b12', label: 'Vitamin B12', unit: 'mcg' }];

test('cleanNutrients menerima angka di nama kolom (sama dengan admin)', () => {
  assert.deepEqual(P.cleanNutrients({ b12: 2, serat: 3 }), { b12: 2, serat: 3 });
  assert.deepEqual(P.cleanNutrients({ B12: 2, '1abc': 3, ok_key: 1 }), { ok_key: 1 });
});

test('onlyKeys: hanya kunci dari admin, angka wajar', () => {
  assert.deepEqual(AI.onlyKeys({ serat: '4.567', b12: -1, asing: 9, ...{} }, EXTRAS), { serat: 4.57 });
  assert.deepEqual(AI.onlyKeys(null, EXTRAS), {});
});

test('skema AI bertambah kolom hanya kalau admin punya kolom tambahan', () => {
  assert.equal(AI.itemSchemaWith([]).properties.nutrients, undefined);
  const s = AI.itemSchemaWith(EXTRAS);
  assert.deepEqual(Object.keys(s.properties.nutrients.properties), ['serat', 'b12']);
  const e = AI.estimateSchemaWith(EXTRAS);
  assert.ok(e.properties.nutrients && e.properties.calories);
  const i = AI.interpretSchemaWith(EXTRAS);
  assert.ok(i.properties.items.items.properties.nutrients);
});

test('keterangan prompt menyebut setiap kolom admin; kosong kalau tidak ada', () => {
  assert.equal(AI.extrasNote([]), '');
  const t = AI.extrasNote(EXTRAS);
  assert.match(t, /serat = Serat \(g\)/);
  assert.match(t, /b12 = Vitamin B12 \(mcg\)/);
});

test('extraKeys: daftar dari admin disimpan dan dibaca ulang', () => {
  FC.setExtras(EXTRAS);
  assert.equal(FC.extraKeys().length, 2);
  FC.setExtras([]);
});

test('api/food-backfill: hanya mengisi item yang kecocokannya pasti', async () => {
  const realRest = supa.rest;
  const realSession = api.session;
  const patched = [];
  supa.rest = async (p, opt = {}) => {
    if (p.startsWith('/rest/v1/food_logs')) return { ok: true, json: [{ id: '11111111-1111-1111-1111-111111111111' }] };
    if (p.startsWith('/rest/v1/food_items?select')) return { ok: true, json: [
      { id: 'a1', food_name: 'Nasi putih', portion: '1 piring', nutrients: {} },
      { id: 'a2', food_name: 'Nasi putih', portion: '1 piring', nutrients: { serat: 1 } },
      { id: 'a3', food_name: 'xyzabcdef', portion: '1', nutrients: {} },
    ] };
    if (opt.method === 'PATCH') { patched.push({ p, body: opt.body }); return { ok: true, json: null }; }
    return { ok: true, json: [] };
  };
  api.session = async () => ({ ctx: { userId: 'u1', token: 't' }, svc: null });
  N.useRows(null);
  try {
    const mod = require('../api/food-backfill/index.js');
    const out = await invoke(mod, 'POST', {});
    assert.equal(out.status, 200);
    assert.equal(out.body.checked, 2);
    // Nasi putih (tabel bawaan) tidak punya kolom tambahan, jadi tidak ada yang ditulis.
    assert.equal(patched.length, 0);
  } finally { supa.rest = realRest; api.session = realSession; }
});

test('api/food-backfill: menulis kolom tambahan dari katalog yang punya nilai', async () => {
  const realRest = supa.rest;
  const realSession = api.session;
  const patched = [];
  const rows = [FC.toRow({ name: 'Tempe uji', aliases: ['tempe uji'], unit_default: 'potong', units: { potong: 50 }, per100: { kcal: 200, protein: 20, carbs: 10, fat: 10, serat: 8 } })]
    .concat(Array.from({ length: 10 }, (_, i) => FC.toRow({ name: 'Uji ' + i, aliases: ['uji' + i], unit_default: 'porsi', units: { porsi: 100 }, per100: { kcal: 50, protein: 1, carbs: 1, fat: 1 } })));
  N.useRows(rows);
  supa.rest = async (p, opt = {}) => {
    if (p.startsWith('/rest/v1/food_logs')) return { ok: true, json: [{ id: '11111111-1111-1111-1111-111111111111' }] };
    if (p.startsWith('/rest/v1/food_items?select')) return { ok: true, json: [{ id: 'b1', food_name: 'tempe uji', portion: '2 potong', nutrients: {} }] };
    if (opt.method === 'PATCH') { patched.push({ p, body: opt.body }); return { ok: true, json: null }; }
    return { ok: true, json: [] };
  };
  api.session = async () => ({ ctx: { userId: 'u1', token: 't' }, svc: null });
  try {
    const mod = require('../api/food-backfill/index.js');
    const out = await invoke(mod, 'POST', {});
    assert.equal(out.body.updated, 1);
    assert.match(patched[0].p, /id=eq\.b1/);
    assert.deepEqual(patched[0].body.nutrients, { serat: 8 });
  } finally { N.useRows(null); supa.rest = realRest; api.session = realSession; }
});

test('rapor: kolom tambahan dirata-rata per hari makan dan tidak mengubah skor', async () => {
  const realRest = supa.rest;
  const realExtras = FC.extraKeys;
  FC.setExtras(EXTRAS);
  supa.rest = async (p) => {
    if (p.startsWith('/rest/v1/food_logs')) return { ok: true, json: [
      { date: '2026-12-10', meal_type: 'lunch', food_items: [{ food_name: 'Nasi', nutrients: { serat: 2 } }] },
      { date: '2026-12-10', meal_type: 'dinner', food_items: [{ food_name: 'Sayur', nutrients: { serat: 4 } }] },
      { date: '2026-12-11', meal_type: 'lunch', food_items: [{ food_name: 'Telur', nutrients: {} }] },
    ] };
    return { ok: true, json: [] };
  };
  try {
    const out = await R.loadPeriod({ userId: 'u1', from: '2026-12-10', to: '2026-12-11', auth: { token: 't' } });
    const serat = out.extra_nutrients.find(x => x.key === 'serat');
    assert.equal(serat.avg, 3); // (2 + 4) / 2 hari yang ada catatan makannya
    assert.equal(out.extra_nutrients.find(x => x.key === 'b12'), undefined);
  } finally { supa.rest = realRest; FC.setExtras([]); void realExtras; }
});

// Pemanggil handler sederhana (req/res tiruan).
async function invoke(handler, method, body) {
  const req = { method, headers: { authorization: 'Bearer x' }, url: '/api/x', body, query: {} };
  let status = 200, data = null;
  const res = {
    statusCode: 200, setHeader() {}, getHeader() { return undefined; }, end(x) { data = x; }, write() {},
    status(c) { status = c; return this; }, json(o) { data = o; return this; }, send(x) { data = x; return this; },
  };
  await handler(req, res);
  let parsed = data;
  if (typeof data === 'string') { try { parsed = JSON.parse(data); } catch (e) { /* biarkan */ } }
  return { status, body: parsed };
}
