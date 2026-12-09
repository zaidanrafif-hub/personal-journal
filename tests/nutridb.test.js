'use strict';
/* Uji isi gizi otomatis TANPA AI: tabel bawaan, pembaca teks sederhana, layanan, bot WhatsApp, dan endpoint saran. */
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.GEMINI_API_KEY = 'g-test';

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../lib/nutridb');
const R = require('../lib/rules');
const P = require('../lib/portion');
const { createService } = require('../lib/foodlog');
const { createFakeStore } = require('./fake-store');
const { createBot } = require('../lib/wabot');
const { createBackend, call } = require('./fake-backend');
const suggest = require('../api/food-suggest.js');

const USER = '11111111-1111-4111-8111-111111111111';
const NOON = new Date('2026-12-07T05:30:00Z'); // 12:30 WIB, Senin 7 Des 2026
const NOW = P.nowInTz('Asia/Jakarta', NOON);
const noAi = { configured: () => false };
const mk = (ai = noAi) => {
  const store = createFakeStore(USER);
  return { store, svc: createService({ store, ai, now: () => NOON, userId: USER }) };
};

/* ---------- tabel gizi ---------- */
test('tabel: nama + porsi menjadi kalori dan makro; contoh mie instan', () => {
  const mie = N.lookup('mie instan', '');
  assert.equal(mie.matched, 'Mie instan (kuah)');
  assert.equal(mie.portion, '1 bungkus');
  assert.equal(mie.portion_assumed, true);
  assert.equal(mie.review, false);
  assert.equal(mie.calories, 315);
  assert.ok(mie.protein > 0 && mie.carbs > 0 && mie.fat > 0);
  const goreng = N.lookup('Indomie Goreng', '1 bungkus');
  assert.equal(goreng.matched, 'Mie instan goreng');
  assert.equal(goreng.calories, 400);
  const nasi = N.lookup('nasi putih', '200 gram');
  assert.equal(nasi.calories, 260);
  assert.equal(N.lookup('Nasi Goreng', 'setengah piring').calories, 225);
  assert.equal(N.lookup('telor ceplok', '1 butir').calories, 90);
  assert.equal(N.lookup('telor ceplok', '2 butir').calories, 180);
  assert.equal(N.lookup('es teh manis', '1 gelas').calories, 75);
  assert.equal(N.lookup('air putih', '1 gelas').calories, 0);
});

test('tabel: angka tanpa satuan memakai satuan lazim, dan porsi diisi supaya terlihat', () => {
  const t = N.lookup('telur rebus', '2');
  assert.equal(t.calories, 155); // 2 x 50 g
  assert.equal(t.portion, '2 butir');
});

test('tabel: nama mirip = tebakan kasar (perlu dicek), nama asing = null, salah ketik ringan tetap kena', () => {
  const hijau = N.lookup('teh hijau', '1 gelas');
  assert.equal(hijau.confidence, 'close');
  assert.equal(hijau.review, true);
  assert.equal(N.lookup('Batu Bata Goreng Mewah', ''), null);
  assert.equal(N.lookup('', ''), null);
  assert.equal(N.lookup('tempee goreng', '3 potong').matched, 'Tempe goreng');
});

test('tabel: satuan yang tidak cocok tidak dikalikan, cukup satu porsi lazim + perlu dicek', () => {
  const x = N.lookup('nasi goreng', '3 gelas');
  assert.equal(x.review, true);
  assert.equal(x.calories, 450); // satu piring lazim, bukan 3 x 250 g
});

test('tabel: alias terpanjang menang, dan urutan kata tidak penting', () => {
  assert.equal(N.findFood('nasi goreng ayam').food.name, 'Nasi goreng');
  assert.equal(N.findFood('mie goreng instan').food.name, 'Mie instan goreng');
  assert.equal(N.findFood('mie goreng').food.name, 'Mie goreng');
  assert.equal(N.findFood('goreng ayam').food.name, 'Ayam goreng');
  assert.equal(N.findFood('es kopi susu').food.name, 'Kopi susu');
});

test('tabel: semua entri punya angka masuk akal dan satuan bawaan yang ada beratnya', () => {
  assert.ok(N.TABLE_SIZE >= 100);
  for (const name of ['nasi putih', 'ayam goreng', 'tempe goreng', 'pisang', 'kopi susu', 'bakso', 'roti tawar', 'sate ayam', 'pizza']) {
    const r = N.lookup(name, '');
    assert.ok(r && r.calories >= 0 && r.calories < 1200, name + ' -> ' + (r && r.calories));
    const energi = r.protein * 4 + r.carbs * 4 + r.fat * 9; // makro harus kira-kira cocok dengan kalori
    if (r.calories > 50) assert.ok(Math.abs(energi - r.calories) / r.calories < 0.35, `${name}: makro ${Math.round(energi)} vs kalori ${r.calories}`);
  }
});

/* ---------- pembaca teks ---------- */
test('rules: kalimat biasa dipecah menjadi item + waktu makan', () => {
  const r = R.interpret({ text: 'tadi makan nasi goreng 1 piring + es teh manis', now: NOW });
  assert.equal(r.action, 'log');
  assert.deepEqual(r.items.map(i => [i.food_name, i.portion]), [['Nasi Goreng', '1 piring'], ['Es Teh Manis', null]]);
  const m = R.interpret({ text: 'makan siang nasi putih 200 gram, ayam goreng 2 potong dan tempe goreng 3 potong', now: NOW });
  assert.equal(m.meal_type, 'lunch');
  assert.equal(m.items.length, 3);
  assert.equal(R.interpret({ text: 'sarapan roti 2 lembar', now: NOW }).meal_type, 'breakfast');
  assert.equal(R.interpret({ text: 'kemarin makan malam bakso 1 mangkok', now: NOW }).date, '2026-12-06');
  const se = R.interpret({ text: 'sepiring nasi uduk sama segelas kopi susu', now: NOW });
  assert.deepEqual(se.items.map(i => i.portion), ['1 piring', '1 gelas']);
  assert.equal(R.interpret({ text: '2 telur rebus dan 1 pisang', now: NOW }).items[0].portion, '2');
});

test('rules: perintah tambah, hapus, ubah, dan yang bukan makanan tidak dicatat', () => {
  assert.equal(R.interpret({ text: 'hapus es teh yang tadi', now: NOW }).target_item, 'es teh');
  assert.equal(R.interpret({ text: 'hapus makan siang tadi', now: NOW }).action, 'delete_log');
  const day = R.interpret({ text: 'hapus semua hari ini', now: NOW });
  assert.equal(day.action, 'delete_day'); assert.equal(day.confirmed, false);
  assert.equal(R.interpret({ text: 'hapus semua hari ini, yakin', now: NOW }).confirmed, true);
  const e = R.interpret({ text: 'ubah nasi goreng jadi setengah piring', now: NOW });
  assert.equal(e.action, 'edit_item'); assert.equal(e.target_item, 'nasi goreng'); assert.equal(e.new_portion, 'setengah piring');
  assert.equal(R.interpret({ text: 'ubah jadi 2 piring', now: NOW }).target_item, null);
  assert.equal(R.interpret({ text: 'ubah nasi goreng jadi 300 kkal', now: NOW }).new_calories, 300);
  assert.equal(R.interpret({ text: 'ubah es teh jadi teh tawar', now: NOW }).new_name, 'Teh Tawar');
  const add = R.interpret({ text: 'tambahin kerupuk ke makan siang tadi', now: NOW });
  assert.equal(add.action, 'add_item'); assert.equal(add.meal_type, 'lunch'); assert.equal(add.items[0].food_name, 'Kerupuk');
  for (const t of ['halo', 'berapa kalori hari ini?', '']) assert.equal(R.interpret({ text: t, now: NOW }).items.length, 0, t);
  assert.equal(R.interpret({ text: 'tadi makan ketoprak', now: NOW }).items[0].food_name, 'Ketoprak', 'makanan asing tetap dicatat bila jelas "makan"');
});

/* ---------- layanan ---------- */
test('layanan tanpa AI: kalori + makro terisi dari tabel, porsi lazim ikut diisi, tidak ditandai perlu dicek bila cocok persis', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ food_name: 'Mie Instan' }] });
  const it = log.items[0];
  assert.equal(it.calories, 315);
  assert.ok(it.protein > 0 && it.carbs > 0 && it.fat > 0);
  assert.equal(it.portion, '1 bungkus');
  assert.equal(it.needs_review, false);
  assert.equal(log.needs_review, false);
});

test('layanan tanpa AI: makanan asing tetap tersimpan, 0 kkal dan perlu dicek', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'snack', items: [{ food_name: 'Bolu Kukus Pandan', portion: '1 potong' }] });
  assert.equal(log.items[0].calories, 0);
  assert.equal(log.items[0].needs_review, true);
});

test('layanan: kalori diisi sendiri tapi makro kosong, makro dihitung sebanding dari tabel', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ food_name: 'Nasi Goreng', portion: '1 piring', calories: 900 }] });
  const it = log.items[0];
  assert.equal(it.calories, 900);
  assert.equal(it.protein, 22.6); // 11,3 g per piring (tabel) x (900/450)
  assert.equal(it.carbs, 125);
});

test('layanan dengan AI aktif: cocok persis dipakai dari tabel (AI tidak dipanggil), asing/mirip tetap lewat AI', async () => {
  let calls = 0;
  const ai = { configured: () => true, async estimateNutrition() { calls++; return { calories: 77, protein: 1, carbs: 2, fat: 3, needs_review: true }; } };
  const { svc } = mk(ai);
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ food_name: 'Soto Ayam', portion: '1 mangkuk' }, { food_name: 'Bolu Kukus Pandan', portion: '1 potong' }, { food_name: 'Teh Hijau', portion: '1 gelas' }] });
  assert.equal(calls, 2);
  const by = n => log.items.find(i => i.food_name === n);
  assert.equal(by('Soto Ayam').calories, 195);
  assert.equal(by('Bolu Kukus Pandan').calories, 77);
  assert.equal(by('Teh Hijau').calories, 77);
});

test('layanan: ubah porsi dengan satuan berbeda tanpa AI memakai tabel bila cocok, kalau tidak angka lama dipertahankan', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ food_name: 'Nasi Goreng', portion: '1 piring', calories: 550, protein: 12, carbs: 65, fat: 22 }] });
  const id = log.items[0].id;
  const gram = (await svc.updateItem(log.id, id, { portion: '300 gram' })).items[0];
  assert.equal(gram.calories, 540); // tabel: 300 g x 180 kkal/100 g
  const gelas = (await svc.updateItem(log.id, id, { portion: '2 gelas' })).items[0];
  assert.equal(gelas.calories, 540, 'satuan tak cocok: angka lama dipertahankan, bukan ditebak');
  assert.equal(gelas.needs_review, true);
});

/* ---------- bot WhatsApp tanpa AI ---------- */
function mkBot() {
  const { store, svc } = mk();
  const sent = [], seen = new Set(), account = { user_id: USER, display_name: 'Rafif', daily_kcal_target: 2000 };
  const deps = {
    tz: 'Asia/Jakarta', now: () => NOON,
    wa: { sendText: async (to, body) => { sent.push({ to, body }); }, downloadMedia: async () => ({ buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]), mimeType: 'image/jpeg' }) },
    ai: noAi, makeService: () => svc,
    claim: async id => { if (seen.has(id)) return false; seen.add(id); return true; },
    attemptsLastHour: async () => 0,
    findAccountByNumber: async n => (n === '6281234567890' ? account : null),
    findAccountByCode: async () => null, linkNumber: async () => {},
    savePhoto: async () => `${USER}/2026-12-07/foto.jpg`,
  };
  return { bot: createBot({ deps }), sent, store, svc };
}
const msg = (body, id = 'm' + Math.random()) => ({ id, from: '6281234567890', type: 'text', text: body });

test('bot tanpa AI: ketik makanan, terisi otomatis; ubah dan hapus ikut jalan', async () => {
  const h = mkBot();
  await h.bot.handle(msg('tadi makan nasi goreng 1 piring + es teh manis'));
  assert.match(h.sent[0].body, /Dicatat ya \(Makan siang\): Nasi Goreng 1 piring \(450 kkal\), Es Teh Manis 1 gelas \(75 kkal\)/);
  assert.match(h.sent[0].body, /Total hari ini: 525 kkal/);
  assert.match(h.sent[0].body, /perkiraan dari tabel/);
  await h.bot.handle(msg('ubah nasi goreng jadi setengah piring'));
  assert.match(h.sent[1].body, /225 kkal/);
  await h.bot.handle(msg('hapus es teh'));
  await h.bot.handle(msg('rekap'));
  assert.match(h.sent[3].body, /225 \/ 2\.000 kkal/);
  await h.bot.handle(msg('tadi makan ketoprak'));
  assert.match(h.sent[4].body, /Belum ada angka untuk: Ketoprak/);
  await h.bot.handle(msg('halo'));
  assert.match(h.sent[5].body, /belum paham|Cara pakai/i);
});

test('bot tanpa AI: foto dengan keterangan dicatat (foto ikut tersimpan), foto tanpa keterangan dijawab ramah', async () => {
  const h = mkBot();
  await h.bot.handle({ id: 'f1', from: '6281234567890', type: 'image', text: 'makan siang mie instan goreng', imageId: 'x' });
  assert.match(h.sent[0].body, /Mie Instan Goreng 1 bungkus \(400 kkal\)/);
  assert.equal([...h.store.logs.values()][0].photo_url, `${USER}/2026-12-07/foto.jpg`);
  await h.bot.handle({ id: 'f2', from: '6281234567890', type: 'image', text: '', imageId: 'y' });
  assert.match(h.sent[1].body, /dengan keterangan/);
  assert.equal(h.store.logs.size, 1);
});

/* ---------- endpoint saran ---------- */
test('API /api/food-suggest: perlu masuk, mengembalikan perkiraan atau null', async () => {
  const be = createBackend(); be.install();
  try {
    const me = be.addUser('rafif@example.com');
    assert.equal((await call(suggest, { query: { name: 'mie instan' } })).status, 401);
    assert.equal((await call(suggest, { method: 'POST', token: me.token })).status, 405);
    const ok = await call(suggest, { token: me.token, query: { name: 'mie instan', portion: '' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.match.calories, 315);
    assert.equal(ok.json.match.portion, '1 bungkus');
    assert.equal((await call(suggest, { token: me.token, query: { name: 'batu bata' } })).json.match, null);
    assert.equal((await call(suggest, { token: me.token, query: {} })).json.match, null);
  } finally { be.uninstall(); }
});
