'use strict';
// Catatan bebas yang ditulis di kolom AI harus menghasilkan air, minuman, dan tidur yang bisa dibaca rapor.
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyTextFallback } = require('../lib/daily-parse.js');
const { toDaily } = require('../lib/rapor-data.js');
const { parseSleep } = require('../lib/rapor.js');

test('teks bebas: tidur, air, dan minuman terbaca tanpa bantuan AI', () => {
  const d = applyTextFallback({}, 'tidur 00.20-04.00, air putih 2 L, es teh 3 botol');
  assert.equal(d.tidur_malam, '00.20-04.00');
  assert.equal(d.air, 8);
  assert.match(d.minuman, /es teh/i);
  const daily = toDaily('2026-12-21', d);
  assert.ok(parseSleep(daily.sleep_night).minutes > 0, 'tidur terhitung');
  assert.ok(daily.water_l > 0, 'air terhitung');
});

test('tidur dengan pemisah titik dua tetap dibaca', () => {
  assert.equal(applyTextFallback({}, 'tidur 23:30 - 05:00').tidur_malam, '23.30-05.00');
});

test('isian AI tidak ditimpa pengaman teks', () => {
  const d = applyTextFallback({ tidur_malam: '22.00-06.00' }, 'tidur 00.20-04.00');
  assert.equal(d.tidur_malam, '22.00-06.00');
});
