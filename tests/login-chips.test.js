'use strict';
// Tombol di halaman login harus menuju tujuan yang diizinkan hub.js (parameter next).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const hub = fs.readFileSync(path.join(ROOT, 'hub.js'), 'utf8');

test('tombol login menuju tujuan yang ada di daftar NEXT_OK', () => {
  const allowed = JSON.parse(hub.match(/NEXT_OK = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const hrefs = [...index.matchAll(/class="auth-chip" href="\/\?next=([^"]+)"/g)].map(m => decodeURIComponent(m[1]));
  assert.equal(hrefs.length, 3, 'tiga tombol');
  for (const t of hrefs) assert.ok(allowed.includes(t), 'tujuan tidak diizinkan: ' + t);
});
