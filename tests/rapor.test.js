'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/rapor');

test('jam tidur: dua segmen, lewat tengah malam, dan format tidak jelas', () => {
  assert.equal(R.parseSleep('00.20-04.00').minutes, 220);
  const siang = R.parseSleep('09.00-10.10/15.5-16.30');
  assert.equal(siang.segments, 2);
  assert.equal(siang.unclear, true);
  assert.equal(R.parseSleep('23.00-06.00').minutes, 420);
  assert.equal(R.parseSleep('').minutes, 0);
});

test('klasifikasi makanan: jus mangga dihitung manis, bukan sayur buah', () => {
  const j = R.classify('Jus mangga');
  assert.equal(j.sweet, true); assert.equal(j.veg, false);
  assert.equal(R.classify('Tumis buncis').veg, true);
  assert.equal(R.classify('Ayam goreng').fried, true);
  assert.deepEqual(R.classify('Telur rebus').proteins, ['telur']);
});

test('rapor lengkap sehari: skor, status, dan fokus dihitung dari aturan', () => {
  const items = [
    { date: '2026-12-10', meal_type: 'breakfast', food_name: 'Telur rebus' },
    { date: '2026-12-10', meal_type: 'lunch', food_name: 'Nasi uduk' },
    { date: '2026-12-10', meal_type: 'lunch', food_name: 'Ayam goreng' },
    { date: '2026-12-10', meal_type: 'lunch', food_name: 'Tahu' },
    { date: '2026-12-10', meal_type: 'lunch', food_name: 'Tumis buncis' },
    { date: '2026-12-10', meal_type: 'dinner', food_name: 'Cumi bakar' },
    { date: '2026-12-10', meal_type: 'dinner', food_name: 'Jus mangga' },
  ];
  const daily = [{ date: '2026-12-10', sleep_night: '00.20-04.00', sleep_nap: '09.00-10.10', activity: 'jalan kaki Saloka', water_l: 2, complaint: 'pusing kepanasan', notes: 'makan malam prasmanan' }];
  const r = R.buildRapor({ from: '2026-12-10', to: '2026-12-10', items, daily });
  const byId = Object.fromEntries(r.components.map(c => [c.id, c]));
  assert.equal(byId.veg.value, 1);
  assert.equal(byId.veg.score, 2);
  assert.equal(byId.regular.score, 5);          // sarapan, siang, malam lengkap di satu-satunya hari
  assert.equal(byId.sleep.value, 4.8);           // 220 + 70 menit = 290 menit = 4,8 jam
  assert.equal(byId.water.score, 5);
  assert.equal(r.notes.keluhan[0].text, 'pusing kepanasan');
  assert.ok(r.focus.length >= 1);
  assert.ok(r.overall >= 1 && r.overall <= 5);
});

test('tanpa data: komponen kosong tidak dinilai dan tidak menurunkan rata-rata', () => {
  const r = R.buildRapor({ from: '2026-12-01', to: '2026-12-07' });
  assert.equal(r.overall, null);
  assert.equal(r.status, null);
  assert.ok(r.components.every(c => c.score === null));
  assert.ok(r.data_notes.length >= 2);
});

test('periode seminggu: keteraturan makan dihitung per hari', () => {
  const items = [];
  for (let d = 1; d <= 7; d++) {
    const date = `2026-12-0${d}`;
    ['breakfast', 'lunch', 'dinner'].forEach(m => items.push({ date, meal_type: m, food_name: 'Nasi putih' }));
  }
  const r = R.buildRapor({ from: '2026-12-01', to: '2026-12-07', items });
  const reg = r.components.find(c => c.id === 'regular');
  assert.equal(reg.score, 5);
  assert.equal(r.period.days, 7);
});
