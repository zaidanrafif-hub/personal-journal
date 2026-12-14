'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

/* Muat texts.js di lingkungan tiruan (tanpa browser) dan uji fungsi t(), timpaan, dan pratinjau. */
function load(cache) {
  const store = { pj_platform_v1: cache === undefined ? null : JSON.stringify(cache) };
  const sandbox = { window: {}, localStorage: { getItem: k => (k in store ? store[k] : null) }, console };
  sandbox.document = { readyState: 'complete', querySelectorAll: () => [], addEventListener() {} };
  const code = fs.readFileSync(path.join(__dirname, '..', 'texts.js'), 'utf8');
  new Function('window', 'localStorage', 'document', 'console', code)(sandbox.window, sandbox.localStorage, sandbox.document, console);
  return sandbox.window.PJT;
}

test('nilai bawaan dipakai saat belum ada timpaan', () => {
  const P = load(null);
  assert.equal(P.t('fl.catat_makanan'), 'Catat makanan');
  assert.ok(Object.keys(P.defaults()).length >= 50);
});

test('timpaan dari cache menggantikan bawaan; kosong diabaikan', () => {
  const P = load({ texts: { 'fl.catat_makanan': 'Tulis makan', 'fl.simpan': '   ' } });
  assert.equal(P.t('fl.catat_makanan'), 'Tulis makan');
  assert.equal(P.t('fl.simpan'), 'Simpan');
});

test('{nama} diganti, kunci tidak dikenal memakai cadangan', () => {
  const P = load(null);
  assert.equal(P.t('akun.sapaan_nama', null, { nama: 'Rafif' }), 'Halo, Rafif');
  assert.equal(P.t('tidak.ada', 'cadangan'), 'cadangan');
  assert.equal(P.t('tidak.ada'), 'tidak.ada');
});

test('cache rusak tidak menggagalkan halaman', () => {
  const store = { pj_platform_v1: '{rusak' };
  const sandbox = { window: {}, localStorage: { getItem: k => store[k] ?? null } };
  const code = fs.readFileSync(path.join(__dirname, '..', 'texts.js'), 'utf8');
  new Function('window', 'localStorage', 'document', 'console', code)(sandbox.window, sandbox.localStorage,
    { readyState: 'complete', querySelectorAll: () => [], addEventListener() {} }, console);
  assert.equal(sandbox.window.PJT.t('fl.catat_makanan'), 'Catat makanan');
});

test('pratinjau menimpa sementara tanpa menyimpan', () => {
  const P = load({ texts: { 'fl.catat_makanan': 'Dari terbit' } });
  P.preview({ 'fl.catat_makanan': 'Dari draf' });
  assert.equal(P.t('fl.catat_makanan'), 'Dari draf');
  P.preview(null);
  assert.equal(P.t('fl.catat_makanan'), 'Dari terbit');
});

test('semua kunci bawaan memakai format titik dan tidak berisi < atau >', () => {
  const P = load(null);
  for (const [k, v] of Object.entries(P.defaults())) {
    assert.match(k, /^[a-z][a-z0-9_.]{1,79}$/, k);
    assert.doesNotMatch(v, /[<>]/, k);
    assert.ok(v.length <= 500, k);
  }
});
