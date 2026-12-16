'use strict';
/* Menjalankan pemeriksaan penyimpanan (store-check.js) di Node, dengan localStorage tiruan.
   Pemeriksaan yang sama juga bisa dibuka di browser karena store-check.js adalah skrip biasa. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function memoryStorage() {
  const ls = {};
  Object.defineProperties(ls, {
    getItem: { value(k) { return Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null; } },
    setItem: { value(k, v) { ls[k] = String(v); } },
    removeItem: { value(k) { delete ls[k]; } },
    key: { value(i) { return Object.keys(ls)[i] ?? null; } },
    clear: { value() { Object.keys(ls).forEach(k => delete ls[k]); } },
    length: { get() { return Object.keys(ls).length; } },
  });
  return ls;
}

test('penyimpanan (store.js): semua pemeriksaan lulus', () => {
  const root = path.join(__dirname, '..');
  const storeSrc = fs.readFileSync(path.join(root, 'store.js'), 'utf8');
  const checkSrc = fs.readFileSync(path.join(__dirname, 'store-check.js'), 'utf8');
  const ctx = { console, localStorage: memoryStorage(), window: {} };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(storeSrc + '\nthis.Store = Store;', ctx, { filename: 'store.js' });
  vm.runInContext(checkSrc, ctx, { filename: 'store-check.js' });
  const hasil = JSON.parse(JSON.stringify(ctx.window.__hasil || null)); // salin ke realm utama agar perbandingan array berhasil
  assert.ok(Array.isArray(hasil) && hasil.length > 0, 'pemeriksaan tidak menghasilkan apa-apa');
  const gagal = hasil.filter(x => !x.ok).map(x => `${x.nama}${x.info ? ' (' + x.info + ')' : ''}`);
  assert.deepEqual(gagal, [], 'pemeriksaan gagal');
});
