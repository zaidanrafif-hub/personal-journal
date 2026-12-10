'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
delete process.env.GEMINI_API_KEY; // uji ini harus berjalan tanpa AI kecuali jika diatur di dalam tes

const S = require('../lib/summary');
const ai = require('../lib/ai');

test('periode mingguan: Senin sampai Minggu sebelumnya', () => {
  assert.deepEqual(S.periodFor('week', '2026-12-10'), { type: 'week', start: '2026-11-30', end: '2026-12-06' }); // Kamis
  assert.deepEqual(S.periodFor('week', '2026-12-07'), { type: 'week', start: '2026-11-30', end: '2026-12-06' }); // Senin
  assert.deepEqual(S.periodFor('week', '2026-12-13'), { type: 'week', start: '2026-11-30', end: '2026-12-06' }); // Minggu
});

test('periode bulanan: bulan sebelumnya, termasuk pergantian tahun', () => {
  assert.deepEqual(S.periodFor('month', '2026-12-01'), { type: 'month', start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(S.periodFor('month', '2026-01-01'), { type: 'month', start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(S.periodFor('month', '2028-03-01'), { type: 'month', start: '2028-02-01', end: '2028-02-29' }); // tahun kabisat
});

test('periode berjalan: dari Senin ini atau awal bulan sampai hari ini', () => {
  assert.deepEqual(S.currentPeriod('week', '2026-12-10'), { type: 'week', start: '2026-12-07', end: '2026-12-10' });
  assert.deepEqual(S.currentPeriod('week', '2026-12-13'), { type: 'week', start: '2026-12-07', end: '2026-12-13' });
  assert.deepEqual(S.currentPeriod('month', '2026-12-10'), { type: 'month', start: '2026-12-01', end: '2026-12-10' });
});

test('jenis periode tidak dikenal ditolak', () => {
  assert.throws(() => S.periodFor('year', '2026-12-10'));
});

test('tanggal hari ini memakai zona WIB', () => {
  // 17:30 UTC = 00:30 WIB hari berikutnya
  assert.equal(S.jakartaToday(new Date('2026-12-09T17:30:00Z')), '2026-12-10');
  assert.equal(S.jakartaToday(new Date('2026-12-09T16:30:00Z')), '2026-12-09');
});

test('perhitungan: total, rata-rata, dan hitungan hari terhadap target', () => {
  const logs = [
    { date: '2026-11-02', meal_type: 'breakfast', food_items: [{ food_name: 'Nasi goreng', calories: 1000, protein: 20, carbs: 100, fat: 30 }] },
    { date: '2026-11-02', meal_type: 'dinner', food_items: [{ food_name: 'Mie instan', calories: 1200, protein: 8, carbs: 50, fat: 15 }] },
    { date: '2026-11-03', meal_type: 'lunch', food_items: [{ food_name: 'nasi goreng', calories: 400, protein: 10, carbs: 50, fat: 10 }] },
  ];
  const s = S.computeStats(logs, { targetKcal: 2000 });
  assert.equal(s.days_logged, 2);
  assert.equal(s.total_kcal, 2600);
  assert.equal(s.avg_kcal_per_day, 1300);
  assert.equal(s.days_on_target, 1);     // 2200 kkal = tepat 110% dari target, masih dihitung sesuai
  assert.equal(s.days_over_target, 0);
  assert.equal(s.days_under_target, 1);  // 400 kkal
  assert.equal(s.target_kcal, 2000);
  assert.equal(s.top_foods[0].name, 'nasi goreng'); // huruf besar/kecil digabung
  assert.equal(s.top_foods[0].count, 2);
});

test('tanpa catatan: hasil nol dan teks yang jelas', async () => {
  const s = S.computeStats([], {});
  assert.equal(s.days_logged, 0);
  const out = await S.summarize({ type: 'week', period: {}, stats: s });
  assert.equal(out.source, 'angka');
  assert.match(out.text, /Belum ada catatan/);
});

test('tanpa AI: ringkasan dibuat dari angka saja', async () => {
  const s = S.computeStats([{ date: '2026-11-02', meal_type: 'lunch', food_items: [{ food_name: 'Bakso', calories: 500 }] }], {});
  const out = await S.summarize({ type: 'month', period: {}, stats: s });
  assert.equal(out.source, 'angka');
  assert.match(out.text, /1 hari dengan catatan/);
});

test('dengan AI: hanya angka yang dikirim, bukan catatan bebas', async () => {
  const origConf = ai.configured, origCall = ai.callGemini;
  let sent = null;
  ai.configured = () => true;
  ai.callGemini = async ({ parts }) => { sent = parts[0].text; return { summary: 'Pekan yang cukup baik.', highlights: ['Konsisten sarapan'], suggestions: ['Tambah sayur'] }; };
  try {
    const s = S.computeStats([{ date: '2026-11-02', meal_type: 'lunch', notes: 'RAHASIA', food_items: [{ food_name: 'Bakso', calories: 500 }] }], {});
    const out = await S.summarize({ type: 'week', period: { start: '2026-11-02', end: '2026-11-08' }, stats: s });
    assert.equal(out.source, 'ai');
    assert.equal(out.text, 'Pekan yang cukup baik.');
    assert.deepEqual(out.highlights, ['Konsisten sarapan']);
    assert.ok(!sent.includes('RAHASIA'), 'catatan bebas tidak boleh ikut dikirim ke AI');
  } finally { ai.configured = origConf; ai.callGemini = origCall; }
});

test('AI gagal: tetap ada ringkasan dari angka', async () => {
  const origConf = ai.configured, origCall = ai.callGemini;
  ai.configured = () => true;
  ai.callGemini = async () => { throw new Error('gagal'); };
  try {
    const s = S.computeStats([{ date: '2026-11-02', meal_type: 'lunch', food_items: [{ food_name: 'Bakso', calories: 500 }] }], {});
    const out = await S.summarize({ type: 'week', period: {}, stats: s });
    assert.equal(out.source, 'angka');
    assert.ok(out.text.length > 10);
  } finally { ai.configured = origConf; ai.callGemini = origCall; }
});

test('cron: tanpa CRON_SECRET ditolak dengan 503', async () => {
  delete process.env.CRON_SECRET;
  const cron = require('../api/food-summary/cron');
  const res = mockRes();
  await cron({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 503);
});

test('cron: tanpa kunci yang benar ditolak dengan 401', async () => {
  process.env.CRON_SECRET = 'rahasia-uji';
  const cron = require('../api/food-summary/cron');
  const res = mockRes();
  await cron({ method: 'GET', headers: { authorization: 'Bearer salah' } }, res);
  assert.equal(res.statusCode, 401);
  delete process.env.CRON_SECRET;
});

function mockRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.getHeader = k => res.headers[k.toLowerCase()];
  res.writeHead = (code, h) => { res.statusCode = code; Object.entries(h || {}).forEach(([k, v]) => res.setHeader(k, v)); };
  res.end = (b) => { res.body = b || ''; res.ended = true; };
  res.write = (b) => { res.body += b || ''; };
  return res;
}
