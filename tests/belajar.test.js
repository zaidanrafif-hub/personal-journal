'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const D = require('../belajar-data');
const C = require('../belajar-core');

const TODAY = '2026-12-16'; // Rabu

/* ---------- isi rencana ---------- */
test('timeline: 5 fase berurutan tanpa celah, dimulai 14 Desember 2026', () => {
  assert.equal(D.START, '2026-12-14');
  assert.equal(D.PHASES.length, 5);
  assert.equal(D.PHASES[0].from, D.START);
  for (let i = 0; i < 4; i++) assert.equal(C.addDays(D.PHASES[i].to, 1), D.PHASES[i + 1].from, 'fase ' + (i + 1) + ' bersambung dengan fase berikutnya');
  assert.equal(D.PHASES[4].to, null); // April: sampai UTBK, tanpa tanggal akhir
  D.PHASES.forEach(p => { assert.ok(p.items.length >= 4); assert.ok(p.target); });
});

test('7 subtes berjumlah 160 soal dan 195 menit, 4 TPS + 3 Literasi', () => {
  assert.equal(D.SUBTES.length, 7);
  assert.equal(D.SUBTES.reduce((a, s) => a + s.soal, 0), 160);
  assert.equal(D.SUBTES.reduce((a, s) => a + s.menit, 0), 195);
  assert.equal(D.SUBTES.filter(s => s.group === 'TPS').length, 4);
  assert.equal(D.SUBTES.filter(s => s.group === 'Literasi').length, 3);
});

test('pola harian berjumlah 2–3 jam; ada 5 penyebab kesalahan dan 7 keputusan', () => {
  const lo = D.DAILY.reduce((a, b) => a + b.min[0], 0), hi = D.DAILY.reduce((a, b) => a + b.min[1], 0);
  assert.ok(lo >= 120 && hi <= 180, `${lo}–${hi} menit`);
  assert.equal(D.CAUSES.length, 5);
  assert.deepEqual(D.CAUSES.map(c => c.id), [1, 2, 3, 4, 5]);
  assert.equal(D.DECISIONS.length, 7);
});

/* ---------- tanggal dan fase ---------- */
test('fase untuk tanggal: batas hari tepat, sebelum mulai, dan April terbuka', () => {
  assert.equal(C.phaseFor('2026-12-13'), null);
  assert.equal(C.phaseFor('2026-12-14').id, 'p1');
  assert.equal(C.phaseFor('2026-12-31').id, 'p1');
  assert.equal(C.phaseFor('2027-01-01').id, 'p2');
  assert.equal(C.phaseFor('2027-02-28').id, 'p3');
  assert.equal(C.phaseFor('2027-03-01').id, 'p4');
  assert.equal(C.phaseFor('2027-04-01').id, 'p5');
  assert.equal(C.phaseFor('2027-06-30').id, 'p5');
  assert.equal(C.phaseFor('bukan-tanggal'), null);
});

test('status fase: selesai, berjalan, belum', () => {
  const [p1, p2, p3] = D.PHASES;
  assert.equal(C.phaseStatus(p1, '2027-01-05'), 'done');
  assert.equal(C.phaseStatus(p2, '2027-01-05'), 'now');
  assert.equal(C.phaseStatus(p3, '2027-01-05'), 'next');
  assert.equal(C.phaseStatus(p1, '2026-12-01'), 'next'); // sebelum program mulai
});

test('nomor hari dihitung dari 14 Desember (hari ke-1)', () => {
  assert.equal(C.dayNumber('2026-12-13'), 0);
  assert.equal(C.dayNumber('2026-12-14'), 1);
  assert.equal(C.dayNumber('2026-12-31'), 18);
  assert.equal(C.dayNumber('2027-01-01'), 19);
});

test('intensitas: bulan berjalan, dan April berlaku untuk bulan sesudahnya', () => {
  assert.equal(C.intensityFor('2026-12-20').period, 'Desember');
  assert.equal(C.intensityFor('2027-02-03').tryout, '±1 kali/minggu');
  assert.equal(C.intensityFor('2027-05-10').period, 'April');
  assert.equal(C.intensityFor('2026-11-30'), null);
});

test('tanggal: kalender valid, Senin sebagai awal minggu, tahun kabisat', () => {
  assert.ok(C.isDate('2028-02-29')); assert.ok(!C.isDate('2027-02-29')); assert.ok(!C.isDate('2027-13-01')); assert.ok(!C.isDate(''));
  assert.equal(C.weekStart('2026-12-13'), '2026-12-07'); // Minggu
  assert.equal(C.weekStart('2026-12-14'), '2026-12-14'); // Senin
  assert.equal(C.weekStart('2026-12-20'), '2026-12-14'); // Minggu berikutnya
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.diffDays('2026-12-14', '2027-04-01'), 108);
});

/* ---------- pola harian dan rencana ---------- */
test('centang bagian harian disimpan dan bisa dibatalkan; hari kosong dibersihkan', () => {
  const st = C.empty();
  assert.ok(C.setBlock(st, TODAY, 'fund', true).ok);
  assert.ok(C.setBlock(st, TODAY, 'soal', true).ok);
  assert.deepEqual(Object.keys(st.days[TODAY].blocks).sort(), ['fund', 'soal']);
  C.setBlock(st, TODAY, 'fund', false); C.setBlock(st, TODAY, 'soal', false);
  assert.equal(st.days[TODAY], undefined);
  assert.equal(C.setBlock(st, TODAY, 'ngawur', true).ok, false);
  assert.equal(C.setBlock(st, 'x', 'fund', true).ok, false);
});

test('topik harian dibatasi panjangnya dan tidak membuat hari kosong', () => {
  const st = C.empty();
  C.setDayTopic(st, TODAY, 'x'.repeat(500));
  assert.equal(st.days[TODAY].topic.length, C.LIMIT.topic);
  C.setDayTopic(st, TODAY, '');
  assert.equal(st.days[TODAY], undefined);
});

test('progres rencana per fase', () => {
  const st = C.empty(), p1 = D.PHASES[0];
  assert.deepEqual(C.planProgress(st, p1), { done: 0, total: 5 });
  C.togglePlan(st, 'p1', 0, true); C.togglePlan(st, 'p1', 4, true);
  assert.deepEqual(C.planProgress(st, p1), { done: 2, total: 5 });
  C.togglePlan(st, 'p1', 0, false);
  assert.equal(C.planProgress(st, p1).done, 1);
  assert.equal(C.togglePlan(st, 'p1', 9, true).ok, false);
  assert.equal(C.togglePlan(st, 'p9', 0, true).ok, false);
});

test('tanggal UTBK: boleh dikosongkan, menolak tanggal tidak valid', () => {
  const st = C.empty();
  assert.ok(C.setUtbk(st, '2027-04-20').ok); assert.equal(st.utbk, '2027-04-20');
  assert.equal(C.setUtbk(st, '2027-02-31').ok, false); assert.equal(st.utbk, '2027-04-20');
  assert.ok(C.setUtbk(st, '').ok); assert.equal(st.utbk, '');
});

/* ---------- catat sesi, tryout, kesalahan ---------- */
test('sesi latihan: validasi jumlah, benar, tanggal, subtes', () => {
  const st = C.empty();
  const ok = C.addSession(st, { date: TODAY, subtes: 'PK', total: '20', correct: '14', minutes: '35', note: ' bilangan ' }, TODAY);
  assert.ok(ok.ok); assert.deepEqual([ok.item.total, ok.item.correct, ok.item.minutes, ok.item.note], [20, 14, 35, 'bilangan']);
  assert.match(C.addSession(st, { date: TODAY, subtes: 'PK', total: 20, correct: 21 }, TODAY).msg, /tidak boleh lebih/);
  assert.match(C.addSession(st, { date: TODAY, subtes: 'PK', total: 0, correct: 0 }, TODAY).msg, /antara 1 dan 200/);
  assert.match(C.addSession(st, { date: TODAY, subtes: 'PK', total: 'abc', correct: 1 }, TODAY).msg, /antara 1 dan 200/);
  assert.match(C.addSession(st, { date: TODAY, subtes: 'XX', total: 20, correct: 5 }, TODAY).msg, /subtes/i);
  assert.match(C.addSession(st, { date: '2026-12-17', subtes: 'PK', total: 20, correct: 5 }, TODAY).msg, /masa depan/);
  assert.match(C.addSession(st, { date: 'kemarin', subtes: 'PK', total: 20, correct: 5 }, TODAY).msg, /Tanggal/);
  assert.match(C.addSession(st, { date: TODAY, subtes: 'PK', total: 20, correct: 5, minutes: 9999 }, TODAY).msg, /Waktu/);
  assert.equal(st.sessions.length, 1, 'input gagal tidak menyisakan catatan');
  assert.equal(C.addSession(st, { date: TODAY, subtes: 'PU', total: 20, correct: 0, minutes: '' }, TODAY).item.minutes, 0, 'waktu boleh kosong');
});

test('tryout: penuh tidak butuh subtes, per bagian wajib subtes', () => {
  const st = C.empty();
  const penuh = C.addTryout(st, { date: TODAY, kind: 'penuh', total: 160, correct: 90, minutes: 195 }, TODAY);
  assert.ok(penuh.ok); assert.equal(penuh.item.subtes, 'ALL');
  assert.match(C.addTryout(st, { date: TODAY, kind: 'bagian', total: 20, correct: 10 }, TODAY).msg, /subtes/i);
  assert.ok(C.addTryout(st, { date: TODAY, kind: 'bagian', subtes: 'LBE', total: 20, correct: 10 }, TODAY).ok);
  assert.equal(C.addTryout(st, { date: TODAY, kind: 'penuh', total: 160, correct: 161 }, TODAY).ok, false);
});

test('catatan kesalahan: topik dan penyebab wajib; penyebab harus salah satu dari 5', () => {
  const st = C.empty();
  assert.ok(C.addError(st, { date: TODAY, subtes: 'PM', topic: 'Peluang bersyarat', cause: '2', fix: 'tulis langkah' }, TODAY).ok);
  assert.match(C.addError(st, { date: TODAY, subtes: 'PM', topic: '', cause: 1 }, TODAY).msg, /topik/i);
  assert.match(C.addError(st, { date: TODAY, subtes: 'PM', topic: 'a', cause: 6 }, TODAY).msg, /penyebab/i);
  assert.match(C.addError(st, { date: TODAY, subtes: 'PM', topic: 'a' }, TODAY).msg, /penyebab/i);
  assert.equal(st.errors.length, 1);
  assert.equal(st.errors[0].cause, 2); assert.equal(st.errors[0].reviewed, false);
  C.markReviewed(st, st.errors[0].id, true); assert.equal(C.reviewList(st).length, 0);
});

test('hapus catatan: hanya daftar yang dikenal, dan id harus ada', () => {
  const st = C.empty();
  const a = C.addSession(st, { date: TODAY, subtes: 'PU', total: 20, correct: 10 }, TODAY).item;
  assert.equal(C.remove(st, 'sessions', 'nope').ok, false);
  assert.equal(C.remove(st, 'days', a.id).ok, false);
  assert.ok(C.remove(st, 'sessions', a.id).ok); assert.equal(st.sessions.length, 0);
});

test('topik materi: ditambah per subtes, tanpa duplikat, dibatasi', () => {
  const st = C.empty();
  assert.ok(C.addTopic(st, 'PK', 'Bilangan dan operasinya').ok);
  assert.match(C.addTopic(st, 'PK', ' bilangan DAN operasinya ').msg, /sudah ada/);
  assert.ok(C.addTopic(st, 'PM', 'Bilangan dan operasinya').ok, 'subtes lain boleh punya nama sama');
  assert.match(C.addTopic(st, 'PK', '   ').msg, /nama topik/i);
  const t = st.topics[0]; C.toggleTopic(st, t.id, true); assert.equal(st.topics[0].done, true);
  for (let i = 0; i < C.LIMIT.perSubtes; i++) C.addTopic(st, 'PU', 'topik ' + i);
  assert.match(C.addTopic(st, 'PU', 'satu lagi').msg, /penuh/);
});

test('evaluasi mingguan: satu per minggu (kunci = Senin), isi minimal satu kolom', () => {
  const st = C.empty();
  const r = C.saveWeekly(st, '2026-12-17', { gain: 'akurasi PK naik', weak: 'PM', plan: 'fokus PM' });
  assert.equal(r.key, '2026-12-14');
  C.saveWeekly(st, '2026-12-20', { gain: 'revisi', weak: 'ZZ', plan: '' }); // masih minggu yang sama
  assert.equal(Object.keys(st.weekly).length, 1);
  assert.deepEqual(st.weekly['2026-12-14'], { gain: 'revisi', weak: '', plan: '' }, 'subtes tidak dikenal dikosongkan');
  assert.match(C.saveWeekly(st, '2026-12-21', { gain: '', weak: '', plan: '' }).msg, /minimal satu/);
  assert.ok(C.weeklyDone(st, '2026-12-16')); assert.ok(!C.weeklyDone(st, '2026-12-21'));
  assert.ok(C.removeWeekly(st, '2026-12-14').ok); assert.equal(C.weeklyList(st).length, 0);
});

/* ---------- statistik ---------- */
function seed() {
  const st = C.empty();
  C.addSession(st, { date: '2026-12-14', subtes: 'PK', total: 20, correct: 10 }, TODAY);
  C.addSession(st, { date: '2026-12-15', subtes: 'PK', total: 20, correct: 14 }, TODAY);
  C.addSession(st, { date: '2026-12-16', subtes: 'PM', total: 20, correct: 6 }, TODAY);
  C.addSession(st, { date: '2026-12-16', subtes: 'PU', total: 10, correct: 9 }, TODAY);
  C.addTryout(st, { date: '2026-12-15', kind: 'bagian', subtes: 'PM', total: 20, correct: 8 }, TODAY);
  C.addTryout(st, { date: '2026-12-16', kind: 'penuh', total: 160, correct: 80 }, TODAY);
  return st;
}

test('akurasi per subtes menggabungkan sesi dan tryout per bagian, bukan tryout penuh', () => {
  const s = C.subtesStats(seed());
  assert.deepEqual([s.PK.soal, s.PK.benar, s.PK.pct, s.PK.sesi], [40, 24, 60, 2]);
  assert.deepEqual([s.PM.soal, s.PM.benar, s.PM.pct, s.PM.sesi], [40, 14, 35, 1]);
  assert.equal(s.LBI.pct, null, 'subtes tanpa data: tidak ada persentase');
});

test('ringkasan keseluruhan menghitung semua termasuk tryout penuh', () => {
  const o = C.overall(seed());
  assert.deepEqual(o, { soal: 70 + 20 + 160, benar: 39 + 8 + 80, pct: Math.round(127 / 250 * 100), sesi: 4, tryout: 2 });
  assert.equal(C.overall(C.empty()).pct, null);
});

test('subtes terlemah: butuh minimal 20 soal dan dua subtes yang bisa dibandingkan', () => {
  assert.equal(C.weakest(seed()), 'PM');
  assert.equal(C.weakest(C.empty()), null);
  const st = C.empty(); C.addSession(st, { date: TODAY, subtes: 'PK', total: 20, correct: 1 }, TODAY);
  assert.equal(C.weakest(st), null, 'satu subtes saja tidak cukup untuk dibandingkan');
  C.addSession(st, { date: TODAY, subtes: 'PU', total: 5, correct: 0 }, TODAY);
  assert.equal(C.weakest(st), null, 'subtes di bawah 20 soal diabaikan');
});

test('hari aktif beruntun: hidup lewat kemarin, putus kalau bolong sehari', () => {
  const st = C.empty();
  assert.equal(C.streak(st, TODAY), 0);
  C.setBlock(st, '2026-12-14', 'fund', true);
  C.addSession(st, { date: '2026-12-15', subtes: 'PK', total: 20, correct: 10 }, TODAY);
  assert.equal(C.streak(st, '2026-12-15'), 2);
  assert.equal(C.streak(st, '2026-12-16'), 2, 'hari ini belum dicatat, hitungan belum putus');
  assert.equal(C.streak(st, '2026-12-17'), 0, 'sudah bolong satu hari penuh');
  C.setBlock(st, '2026-12-16', 'eval', true);
  assert.equal(C.streak(st, '2026-12-16'), 3);
});

test('strip minggu: Senin–Minggu, menandai hari ini dan hari depan', () => {
  const st = seed(); C.setBlock(st, '2026-12-14', 'fund', true); C.setBlock(st, '2026-12-14', 'soal', true);
  const w = C.weekStrip(st, TODAY);
  assert.equal(w.length, 7); assert.equal(w[0].date, '2026-12-14'); assert.equal(w[6].date, '2026-12-20');
  assert.deepEqual(w.map(x => x.active), [true, true, true, false, false, false, false]);
  assert.equal(w[0].blocks, 2); assert.ok(w[2].today); assert.ok(w[3].future); assert.ok(!w[2].future);
});

test('soal hari ini dan minggu ini', () => {
  const st = seed();
  assert.equal(C.soalOn(st, '2026-12-16'), 30);
  assert.equal(C.soalInWeek(st, TODAY), 70);
  assert.equal(C.soalInWeek(st, '2026-12-21'), 0);
});

test('tren tryout terurut tanggal dengan persentase', () => {
  const t = C.tryoutTrend(seed());
  assert.deepEqual(t.map(x => [x.date, x.kind, x.pct]), [['2026-12-15', 'bagian', 40], ['2026-12-16', 'penuh', 50]]);
});

test('hitungan penyebab kesalahan dan daftar "pelajari lagi"', () => {
  const st = C.empty();
  [1, 1, 3, 4].forEach((c, i) => assert.ok(C.addError(st, { date: '2026-12-1' + (3 + i), subtes: 'PU', topic: 't' + i, cause: c }, TODAY).ok));
  const { counts, total } = C.causeCounts(st);
  assert.deepEqual(counts, { 1: 2, 2: 0, 3: 1, 4: 1, 5: 0 }); assert.equal(total, 4);
  C.markReviewed(st, st.errors[0].id, true);
  const rl = C.reviewList(st);
  assert.equal(rl.length, 3); assert.equal(rl[0].date, '2026-12-16', 'terbaru di atas');
});

test('catatan terbaru: terurut dan dibatasi', () => {
  const st = seed();
  const r = C.recent(st.sessions, 2);
  assert.equal(r.length, 2); assert.equal(r[0].date, '2026-12-16');
});

/* ---------- pembersihan data dan cadangan ---------- */
test('normalize membuang entri rusak dan memperbaiki bentuk yang salah', () => {
  const st = C.normalize({
    utbk: '2027-99-99', plan: { 'p1:0': true, 'p1:1': 'ya', ngawur: true },
    days: { '2026-12-14': { blocks: { fund: true, hack: true }, topic: 'ok' }, 'bukan': { blocks: { fund: true } }, '2026-12-15': { blocks: {}, topic: '' } },
    sessions: [{ id: 'a', date: '2026-12-14', subtes: 'PK', total: 20, correct: 10 }, { date: '2026-12-14', subtes: 'PK', total: 20, correct: 99 }, null, 'x', { date: 'zz', subtes: 'PK', total: 1, correct: 1 }],
    tryouts: [{ date: '2026-12-14', kind: 'penuh', total: 160, correct: 5 }, { date: '2026-12-14', kind: 'bagian', subtes: 'XX', total: 5, correct: 1 }],
    errors: [{ date: '2026-12-14', subtes: 'PU', cause: 3, topic: 't' }, { date: '2026-12-14', subtes: 'PU', cause: 9, topic: 't' }],
    weekly: { '2026-12-14': { gain: 'ok' }, '2026-12-16': { gain: 'bukan senin' } },
    topics: [{ subtes: 'PK', title: ' a ' }, { subtes: 'PK', title: '' }, { subtes: 'QQ', title: 'b' }],
  });
  assert.equal(st.utbk, ''); assert.deepEqual(st.plan, { 'p1:0': true });
  assert.deepEqual(Object.keys(st.days), ['2026-12-14']); assert.deepEqual(st.days['2026-12-14'].blocks, { fund: true });
  assert.equal(st.sessions.length, 1); assert.equal(st.sessions[0].id, 'a');
  assert.equal(st.tryouts.length, 1); assert.equal(st.tryouts[0].subtes, 'ALL');
  assert.equal(st.errors.length, 1); assert.deepEqual(Object.keys(st.weekly), ['2026-12-14']);
  assert.deepEqual(st.topics.map(t => t.title), ['a']);
});

test('normalize menerima null, teks, dan array tanpa error', () => {
  [null, undefined, 'x', 5, [], {}].forEach(v => assert.deepEqual(C.normalize(v), C.empty()));
});

test('catatan berisi tag HTML disimpan apa adanya sebagai teks (penampil memakai textContent)', () => {
  const st = C.empty();
  const r = C.addError(st, { date: TODAY, subtes: 'PU', topic: '<img src=x onerror=alert(1)>', cause: 1 }, TODAY);
  assert.ok(r.ok); assert.equal(st.errors[0].topic, '<img src=x onerror=alert(1)>');
});

test('cadangan: bolak-balik tanpa kehilangan data, dan menolak file asing', () => {
  const st = seed(); C.addTopic(st, 'PK', 'Bilangan'); C.togglePlan(st, 'p1', 2, true); C.setUtbk(st, '2027-04-20');
  C.addError(st, { date: TODAY, subtes: 'PU', topic: 'x', cause: 5 }, TODAY); C.saveWeekly(st, TODAY, { gain: 'a', weak: 'PM', plan: 'b' });
  const back = C.parseBackup(C.serialize(st));
  assert.ok(back.ok); assert.deepEqual(back.state, st);
  assert.match(C.parseBackup('bukan json').msg, /JSON/);
  assert.match(C.parseBackup('{"app":"lain","data":{}}').msg, /bukan file cadangan/i);
  assert.match(C.parseBackup('[]').msg, /bukan file cadangan/i);
});
