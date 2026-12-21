'use strict';
// Volume air dan minuman harian: air boleh desimal (gelas), dan acuan volume dari sumber ada di instruksi AI.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { sanitize, schema } = require('../lib/daily-parse.js');

test('air boleh desimal dan dibulatkan ke 0,05 gelas', () => {
  assert.equal(sanitize({ air: 0.8 }).air, 0.8);     // 200 ml gelas belimbing
  assert.equal(sanitize({ air: 2 }).air, 2);
  assert.equal(sanitize({ air: 0.83 }).air, 0.85);
  assert.equal(sanitize({ air: -1 }).air, undefined);
});

test('skema AI menerima air sebagai angka desimal', () => {
  assert.equal(schema().properties.air.type, 'NUMBER');
});

test('instruksi AI memuat acuan volume dari sumber', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'daily-parse.js'), 'utf8');
  for (const s of ['250 ml', '220 ml', '300 ml', '600 ml']) assert.ok(src.includes(s), s);
});

test('UI menghitung volume dengan acuan yang sama', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'custom.js'), 'utf8');
  assert.ok(src.includes("['kemasan gelas', 220]"));
  assert.ok(src.includes("['mug', 300]"));
  assert.ok(src.includes("['botol', 600]"));
  assert.ok(!src.includes('gelas tanggung'));
  assert.ok(src.includes("sumRow('Olahraga'"));
});
