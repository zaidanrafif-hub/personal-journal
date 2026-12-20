'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../belajar-core');

const sample = () => {
  const st = C.empty();
  st.utbk = '2027-01-15';
  st.plan['p1:2'] = true;
  st.days['2026-12-01'] = { blocks: {}, topic: 'Aljabar' };
  st.sessions.push({ id: 'ab12cd', date: '2026-12-01', subtes: 'PK', total: 10, correct: 7, minutes: 20, note: 'ok' });
  st.weekly['2026-11-30'] = { gain: 'naik', weak: 'PK', plan: 'latihan' };
  return C.normalize(st);
};

test('bolak-balik toRecords -> fromRecords menjaga isi data', () => {
  const st = sample();
  const back = C.fromRecords(C.toRecords(st));
  assert.deepEqual(back.sessions, st.sessions);
  assert.deepEqual(back.days, st.days);
  assert.deepEqual(back.plan, st.plan);
  assert.deepEqual(back.weekly, st.weekly);
  assert.equal(back.utbk, st.utbk);
});

test('id yang tidak aman tidak ikut dikirim', () => {
  const st = C.empty();
  st.sessions.push({ id: 'a b/c', date: '2026-12-01', subtes: 'PK', total: 10, correct: 7, minutes: 0, note: '' });
  assert.deepEqual(C.toRecords(st), {});
});

test('perubahan lokal dan penghapusan menghasilkan baris yang benar', () => {
  const snap = C.toRecords(sample());
  const cur = { ...snap, 'dt:2026-12-02': { blocks: {}, topic: 'Baru' } };
  delete cur['ses:ab12cd'];
  const rows = C.diffRecords(snap, cur);
  assert.ok(rows.some(r => r.key === 'dt:2026-12-02' && !r.deleted));
  assert.ok(rows.some(r => r.key === 'ses:ab12cd' && r.deleted && r.value === null));
  assert.equal(rows.length, 2);
});

test('catatan dari server menimpa data lama, tapi tidak menimpa perubahan lokal yang belum terkirim', () => {
  const snap = C.toRecords(sample());
  const cur = { ...snap, 'dt:2026-12-01': { blocks: {}, topic: 'Lokal baru' } };
  const rows = [
    { key: 'dt:2026-12-01', value: { blocks: {}, topic: 'Dari server' }, deleted: false },
    { key: 'wk:2026-11-30', value: null, deleted: true },
  ];
  const r = C.applyRemote(snap, cur, rows);
  assert.equal(r.base['dt:2026-12-01'].topic, 'Lokal baru');   // lokal menang karena belum terkirim
  assert.equal('wk:2026-11-30' in r.base, false);              // penghapusan dari server diterapkan
  assert.equal(r.snap['dt:2026-12-01'].topic, 'Aljabar');      // keadaan server belum berubah untuk kunci itu
});

test('catatan dari server diterapkan saat tidak ada perubahan lokal', () => {
  const snap = C.toRecords(sample());
  const rows = [{ key: 'dt:2026-12-01', value: { blocks: {}, topic: 'Dari HP' }, deleted: false }];
  const r = C.applyRemote(snap, { ...snap }, rows);
  assert.equal(r.base['dt:2026-12-01'].topic, 'Dari HP');
  assert.equal(r.snap['dt:2026-12-01'].topic, 'Dari HP');
});
