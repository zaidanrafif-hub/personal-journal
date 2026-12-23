'use strict';
// Regresi Rapor: memastikan mesin perhitungan lama tidak berubah.
// Acuan (tests/fixtures/rapor-golden.json) dibuat dari kode yang sudah berjalan.
// Jika tes ini gagal, berarti perhitungan Rapor berubah. Jangan perbarui acuan
// tanpa persetujuan eksplisit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../lib/rapor');

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rapor-golden.json'), 'utf8'));

test('Rapor: delapan komponen evaluasi tetap dan berurutan', () => {
  assert.deepEqual(R.ORDER, ['veg', 'protein', 'sweet', 'fried', 'regular', 'sleep', 'activity', 'water']);
  const out = R.buildRapor(golden.input);
  assert.deepEqual(out.components.map(c => c.id), R.ORDER);
});

test('Rapor: input yang sama menghasilkan keluaran yang sama persis dengan acuan', () => {
  // Bidang tambahan (daftar olahraga dan total km) hanya informasi; skor dan bagian lain harus tetap sama.
  const { activities, activity_km, ...rest } = R.buildRapor(golden.input);
  assert.deepEqual(JSON.parse(JSON.stringify(rest)), golden.output);
});

test('Rapor: hasil tidak berubah bila dipanggil dua kali (murni, tanpa efek samping)', () => {
  const a = JSON.stringify(R.buildRapor(golden.input));
  const b = JSON.stringify(R.buildRapor(golden.input));
  assert.equal(a, b);
});

test('Rapor: target bawaan tidak berubah', () => {
  assert.deepEqual(R.DEFAULT_TARGETS, { veg_portions: 3, sweet_max: 2, fried_max: 1, protein_kinds: 3, sleep_min: 7, sleep_max: 9, activity_days: 5, water_l: 2 });
});
