'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validDay } = require('../lib/rapor-day');

test('tanggal rapor harian: hanya format valid dan tidak lewat dari hari ini', () => {
  assert.equal(validDay('2026-12-19', '2026-12-20'), true);
  assert.equal(validDay('2026-12-20', '2026-12-20'), true);
  assert.equal(validDay('2026-12-21', '2026-12-20'), false); // masa depan
  assert.equal(validDay('2026-02-30', '2026-12-20'), false); // tanggal tidak ada
  assert.equal(validDay('20-12-2026', '2026-12-20'), false);
  assert.equal(validDay(undefined, '2026-12-20'), false);
  assert.equal(validDay('2026-12-19', undefined), false);
});
