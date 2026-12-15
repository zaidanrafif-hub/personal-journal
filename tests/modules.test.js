'use strict';
// Memeriksa registri modul (modules.json), halaman tujuannya, dan bahwa folder modul tidak memuat kunci rahasia.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'modules.json'), 'utf8'));
const ID = /^[a-z][a-z0-9_-]{1,40}$/;

test('modules.json: format entri valid dan unik', () => {
  assert.ok(Array.isArray(reg.modules) && reg.modules.length > 0);
  const ids = new Set(), hrefs = new Set();
  for (const m of reg.modules) {
    assert.match(m.id, ID, 'id ' + m.id);
    assert.ok(m.name && m.name.trim() && m.name.length <= 40, 'name ' + m.id);
    assert.ok(typeof m.href === 'string' && m.href.startsWith('/') && !m.href.startsWith('//') && !/[\s<>"']/.test(m.href), 'href ' + m.id);
    assert.ok(typeof m.color === 'string' && typeof m.icon === 'string', 'color/icon ' + m.id);
    assert.ok(!ids.has(m.id), 'id ganda ' + m.id); ids.add(m.id);
    assert.ok(!hrefs.has(m.href), 'href ganda ' + m.href); hrefs.add(m.href);
  }
});

test('modules.json: setiap href punya halaman (dan root / ada index.html)', () => {
  for (const m of reg.modules) {
    const p = m.href.replace(/^\/+|\/+$/g, '');
    const ok = p === '' ? fs.existsSync(path.join(ROOT, 'index.html'))
      : fs.existsSync(path.join(ROOT, p + '.html')) || fs.existsSync(path.join(ROOT, p, 'index.html'));
    assert.ok(ok, 'halaman tidak ditemukan untuk ' + m.href);
  }
});

test('folder modul tidak memuat kunci service_role atau sb_secret', () => {
  const dirs = reg.modules.map(m => m.href.split('/')[1]).filter(Boolean);
  const bad = /sb_secret_|service_role_key|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']{20,}/;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const d of dirs) {
    const full = path.join(ROOT, d);
    if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) continue;
    for (const f of walk(full)) {
      if (!/\.(js|html|json|md)$/.test(f)) continue;
      assert.doesNotMatch(fs.readFileSync(f, 'utf8'), bad, 'kunci rahasia di ' + path.relative(ROOT, f));
    }
  }
});

test('contoh modul (docs/module-template) tersedia', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'module-template', 'index.html')));
});
