'use strict';
// Regresi: tabel custom_module_entries memakai kolom entry_date. Kolom "date" membuat permintaan gagal diam-diam
// dan catatan Harian tidak pernah sampai ke Rapor.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('tidak ada permintaan ke custom_module_entries yang memakai kolom date', () => {
  for (const f of ['lib/rapor-conditions.js', 'lib/rapor-data.js', 'api/custom-entries/index.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const bad = src.split('\n').filter(l => /custom_module_entries\?/.test(l) && /[?&,]date[=,]|select=date/.test(l));
    assert.deepEqual(bad, [], f);
  }
});
