'use strict';
// Kontrak modul: berlaku untuk SEMUA modul di modules.json, termasuk yang dibuat AI lain.
// Aturan: halaman ada; tabel diberi awalan nama modul; RLS aktif; anon tidak punya akses; tidak ada kunci rahasia.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'modules.json'), 'utf8'));
const SECRET = /sb_secret_|service_role_key|SUPABASE_SERVICE_ROLE|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/;

// Modul yang dibangun sebelum kontrak ini; dicatat agar kelonggarannya terlihat, bukan diam-diam.
const LEGACY = new Set(['upgrade']);

const folderOf = m => m.href.split('/').filter(Boolean)[0];
// Catatan: jalur /keuangan atau /foodlog bisa berupa halaman tunggal di akar (keuangan.html), bukan folder.
const modules = reg.modules.filter(m => m.href !== '/' && folderOf(m));

for (const m of modules) {
  const dir = folderOf(m);
  test(`modul ${m.id}: halaman ada (folder/index.html atau ${dir}.html)`, () => {
    const ok = fs.existsSync(path.join(ROOT, dir, 'index.html')) || fs.existsSync(path.join(ROOT, dir + '.html'));
    assert.ok(ok, dir + '/index.html atau ' + dir + '.html');
  });

  const schemaPath = path.join(ROOT, dir, 'schema.sql');
  if (!fs.existsSync(schemaPath)) continue;
  // Modul yang punya folder dan schema.sql: awalan tabel wajib dipenuhi.
  test(`modul ${m.id}: tabel diberi awalan, RLS aktif, anon ditutup`, { skip: LEGACY.has(m.id) && 'modul lama, dicek terpisah' }, () => {
    const sql = fs.readFileSync(schemaPath, 'utf8');
    const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(x => x[1]);
    assert.ok(tables.length > 0, 'tidak ada tabel di schema.sql');
    for (const t of tables) {
      assert.ok(t.startsWith(dir + '_'), `tabel ${t} harus diawali ${dir}_`);
      assert.match(sql, new RegExp('alter table public\\.' + t + ' enable row level security'), 'RLS ' + t);
      assert.match(sql, new RegExp('revoke all on public\\.' + t + ' from anon'), 'anon ' + t);
    }
  });

  test(`modul ${m.id}: tidak memuat kunci rahasia`, () => {
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
    for (const f of walk(path.join(ROOT, dir)).filter(f => /\.(html|js|css|sql|md|json)$/.test(f))) {
      assert.doesNotMatch(fs.readFileSync(f, 'utf8'), SECRET, path.relative(ROOT, f));
    }
  });
}
