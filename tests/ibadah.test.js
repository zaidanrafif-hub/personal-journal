'use strict';
// Memeriksa modul Ibadah: skema aman (RLS, awalan tabel, tanpa akses anon), halaman ada, dan terdaftar di menu.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('ibadah/schema.sql: awalan tabel, RLS aktif, dan anon tidak punya akses', () => {
  const sql = read('ibadah/schema.sql');
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(m => m[1]);
  assert.ok(tables.length >= 2);
  for (const t of tables) {
    assert.ok(t.startsWith('ibadah_'), 'awalan tabel ' + t);
    assert.match(sql, new RegExp('alter table public\\.' + t + ' enable row level security'));
    assert.match(sql, new RegExp('revoke all on public\\.' + t + ' from anon'));
  }
  assert.match(sql, /auth\.uid\(\) = user_id/);
  assert.doesNotMatch(sql, /service_role|sb_secret/i);
});

test('ibadah/index.html: ada, memakai helper hub, dan tidak memuat kunci rahasia', () => {
  const html = read('ibadah/index.html');
  assert.match(html, /src="\/hub-core\.js"/);
  assert.match(html, /src="\/menu\.js"/);
  assert.doesNotMatch(html, /service_role|sb_secret|AIza/);
  assert.doesNotMatch(html, /className:/, 'pakai class:, bukan className:, untuk helper h()');
});

test('modules.json: ibadah terdaftar dengan halaman yang ada', () => {
  const reg = JSON.parse(read('modules.json'));
  const m = reg.modules.find(x => x.id === 'ibadah');
  assert.ok(m, 'entri ibadah');
  assert.equal(m.href, '/ibadah/');
  assert.ok(fs.existsSync(path.join(ROOT, 'ibadah', 'index.html')));
});
