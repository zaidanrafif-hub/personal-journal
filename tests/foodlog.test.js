'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const P = require('../lib/portion');
const { createService } = require('../lib/foodlog');
const { createFakeStore } = require('./fake-store');
const { parseImage, createEntry, addItemEntry } = require('../lib/actions');
const ai = require('../lib/ai');
const wa = require('../lib/whatsapp');
const { createBot } = require('../lib/wabot');

const USER = '11111111-1111-4111-8111-111111111111';
const NOON = new Date('2026-12-07T05:30:00Z'); // 12:30 WIB, Senin 7 Des 2026
const nasiGoreng = { food_name: 'Nasi Goreng', portion: '1 piring', calories: 550, protein: 12, carbs: 65, fat: 22 };
const esTeh = { food_name: 'Es Teh Manis', portion: '1 gelas', calories: 90, protein: 0, carbs: 22, fat: 0 };

const fakeAi = (over = {}) => ({
  configured: () => true,
  async estimateNutrition() { return { calories: 120, protein: 3, carbs: 20, fat: 3, needs_review: true }; },
  async interpret() { return { action: 'log', items: [], date: null, meal_type: null, confidence: 0.9 }; },
  ...over,
});
const mk = (aiImpl = fakeAi()) => {
  const store = createFakeStore(USER);
  return { store, svc: createService({ store, ai: aiImpl, now: () => NOON, userId: USER }) };
};

/* ---------- porsi ---------- */
test('parsePortion membaca angka, pecahan, dan kata', () => {
  assert.deepEqual(P.parsePortion('1 piring'), { qty: 1, unit: 'piring' });
  assert.deepEqual(P.parsePortion('setengah piring'), { qty: 0.5, unit: 'piring' });
  assert.deepEqual(P.parsePortion('0.5 piring'), { qty: 0.5, unit: 'piring' });
  assert.deepEqual(P.parsePortion('1,5 gelas'), { qty: 1.5, unit: 'gelas' });
  assert.deepEqual(P.parsePortion('1/2 porsi'), { qty: 0.5, unit: 'porsi' });
  assert.deepEqual(P.parsePortion('2 lembar'), { qty: 2, unit: 'lembar' });
  assert.deepEqual(P.parsePortion('sepiring'), { qty: 1, unit: 'piring' });
  assert.equal(P.parsePortion('banyak'), null);
  assert.equal(P.parsePortion(''), null);
});

test('scaleForPortion: setengah piring = kalori dan makro separuh', () => {
  const item = { portion: '1 piring', qty: 1, unit: 'piring', calories: 550, protein: 12, carbs: 65, fat: 22 };
  const s = P.scaleForPortion(item, 'setengah piring');
  assert.equal(s.calories, 275);
  assert.equal(s.protein, 6);
  assert.equal(s.carbs, 32.5);
  assert.equal(s.fat, 11);
  assert.equal(s.portion, 'setengah piring');
});

test('scaleForPortion: satuan beda tidak dihitung diam-diam', () => {
  assert.equal(P.scaleForPortion({ qty: 1, unit: 'piring', calories: 550 }, '2 gelas'), null);
});

test('scoreName mengenali "es teh" untuk "Es Teh Manis" dan menolak yang tidak mirip', () => {
  assert.ok(P.scoreName('es teh yang tadi', 'Es Teh Manis') > 0);
  assert.ok(P.scoreName('kerupuk', 'Es Teh Manis') === 0);
  assert.ok(P.scoreName('nasi goreng', 'Nasi Goreng') > P.scoreName('nasi', 'Nasi Goreng Seafood') - 1);
});

test('mealFromHour', () => {
  assert.equal(P.mealFromHour(7), 'breakfast');
  assert.equal(P.mealFromHour(12), 'lunch');
  assert.equal(P.mealFromHour(16), 'snack');
  assert.equal(P.mealFromHour(19), 'dinner');
  assert.equal(P.mealFromHour(2), 'snack');
});

test('normalizeItem: kalori hilang ditandai perlu dicek, nama kosong ditolak', () => {
  assert.equal(P.normalizeItem({ portion: '1 piring' }), null);
  const it = P.normalizeItem({ food_name: 'Bakso', portion: '1 mangkok' });
  assert.equal(it.needs_review, true);
  assert.equal(it.missing_calories, true);
  assert.equal(it.unit, 'mangkuk');
  const ok = P.normalizeItem({ food_name: 'Roti', portion: '2 lembar', calories: 160 });
  assert.equal(ok.qty, 2);
  assert.equal(ok.needs_review, false);
});

/* ---------- 5 fitur edit wajib ---------- */
test('1. tambah item ke log yang sudah ada (siang: nasi goreng, lalu + es teh)', async () => {
  const { svc, store } = mk();
  const a = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  const b = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [esTeh] });
  assert.equal(a.log.id, b.log.id, 'harus log yang sama');
  assert.equal(store.logs.size, 1);
  assert.equal(b.log.items.length, 2);
  assert.equal(b.log.totals.calories, 640);
  const c = await svc.addItems(a.log.id, [{ food_name: 'Kerupuk', portion: '2 buah', calories: 40 }]);
  assert.equal(c.log.items.length, 3);
  assert.equal(c.log.totals.calories, 680);
});

test('2. hapus 1 item saja; log lain dan item lain utuh; item terakhir menghapus log kosong', async () => {
  const { svc, store } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng, esTeh] });
  await svc.addToMeal({ date: '2026-12-07', meal_type: 'breakfast', items: [{ food_name: 'Roti', portion: '2 lembar', calories: 160 }] });
  const r = await svc.removeItem(log.id, { name: 'es teh yang tadi' });
  assert.equal(r.removed.food_name, 'Es Teh Manis');
  assert.equal(r.log.items.length, 1);
  assert.equal(r.log.items[0].food_name, 'Nasi Goreng');
  assert.equal(store.logs.size, 2, 'sarapan tidak ikut terhapus');
  const last = await svc.removeItem(log.id, { itemId: r.log.items[0].id });
  assert.equal(last.log_deleted, true);
  assert.equal(store.logs.size, 1);
  await assert.rejects(() => svc.removeItem(log.id, { name: 'apa saja' }), /tidak ditemukan/);
});

test('3. edit 1 field: porsi 1 piring -> setengah piring, kalori ikut, item lain tidak berubah', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng, esTeh] });
  const ng = log.items.find(i => i.food_name === 'Nasi Goreng');
  const out = await svc.updateLog(log.id, { items: [{ id: ng.id, portion: 'setengah piring' }] });
  const ng2 = out.items.find(i => i.id === ng.id), teh2 = out.items.find(i => i.food_name === 'Es Teh Manis');
  assert.equal(ng2.calories, 275);
  assert.equal(ng2.protein, 6);
  assert.equal(ng2.portion, 'setengah piring');
  assert.equal(teh2.calories, 90, 'item lain tidak berubah');
  assert.equal(out.items.length, 2);
  // 0.5 -> 2 piring harus dihitung dari porsi yang BARU (275 -> 1100)
  const out2 = await svc.updateItem(log.id, ng.id, { portion: '2 piring' });
  assert.equal(out2.items.find(i => i.id === ng.id).calories, 1100);
});

test('3b. edit kalori manual tidak ditimpa skala; ganti nama tidak menyentuh angka', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  const id = log.items[0].id;
  const a = await svc.updateItem(log.id, id, { portion: '2 piring', calories: 900 });
  assert.equal(a.items[0].calories, 900);
  const b = await svc.updateItem(log.id, id, { food_name: 'Nasi Goreng Kampung' });
  assert.equal(b.items[0].food_name, 'Nasi Goreng Kampung');
  assert.equal(b.items[0].calories, 900);
  await assert.rejects(() => svc.updateItem(log.id, id, { calories: 'abc' }), /angka/);
});

test('3c. ubah satuan porsi (piring -> gelas) memakai AI atau menandai perlu dicek, bukan mengarang', async () => {
  const { svc } = mk(fakeAi());
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  const out = await svc.updateItem(log.id, log.items[0].id, { portion: '2 gelas' });
  assert.equal(out.items[0].calories, 120);
  const noAi = mk({ configured: () => false });
  const l2 = (await noAi.svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] })).log;
  const o2 = await noAi.svc.updateItem(l2.id, l2.items[0].id, { portion: '2 gelas' });
  assert.equal(o2.items[0].calories, 550);
  assert.equal(o2.items[0].needs_review, true);
});

test('4. hapus 1 hari penuh: hanya tanggal itu', async () => {
  const { svc, store } = mk();
  await svc.addToMeal({ date: '2026-12-06', meal_type: 'lunch', items: [nasiGoreng] });
  await svc.addToMeal({ date: '2026-12-06', meal_type: 'dinner', items: [esTeh] });
  await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  const r = await svc.deleteDay('2026-12-06');
  assert.equal(r.deleted, 2);
  assert.equal(store.logs.size, 1);
  assert.equal(store.items.size, 1, 'item ikut terhapus bersama log-nya');
  await assert.rejects(() => svc.deleteDay('besok'), /YYYY-MM-DD/);
});

test('log: hapus satu waktu makan utuh, dan 404 jika tidak ada', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  assert.deepEqual(await svc.deleteLog(log.id), { deleted: 1 });
  await assert.rejects(() => svc.deleteLog(log.id), /tidak ditemukan/);
});

/* ---------- validasi ---------- */
test('validasi: id, tanggal, rentang, meal_type, item', async () => {
  const { svc } = mk();
  await assert.rejects(() => svc.getLog('bukan-uuid'), /tidak valid/);
  await assert.rejects(() => svc.list({ from: '2026-02-30' }), /YYYY-MM-DD/);
  await assert.rejects(() => svc.list({ from: '2026-01-01', to: '2026-12-31' }), /Rentang maksimal/);
  await assert.rejects(() => svc.list({ from: '2026-12-10', to: '2026-12-01' }), /terbalik/);
  await assert.rejects(() => svc.addToMeal({ date: '2026-12-07', meal_type: 'brunch', items: [nasiGoreng] }), /meal_type/);
  await assert.rejects(() => svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [] }), /Tidak ada item/);
  await assert.rejects(() => svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ portion: 'x' }] }), /nama makanan/);
});

test('tanggal & waktu makan default mengikuti jam Jakarta', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ items: [nasiGoreng] });
  assert.equal(log.date, '2026-12-07');
  assert.equal(log.meal_type, 'lunch');
});

test('kalori kosong untuk makanan yang tidak ada di tabel diisi AI dan ditandai perlu dicek', async () => {
  const { svc } = mk(fakeAi());
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [{ food_name: 'Bolu Kukus Pandan', portion: '1 potong' }] });
  assert.equal(log.items[0].calories, 120);
  assert.equal(log.items[0].needs_review, true);
  assert.equal(log.needs_review, true);
});

test('updateLog: foto hanya boleh dilepas atau path milik sendiri', async () => {
  const { svc } = mk();
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  await assert.rejects(() => svc.updateLog(log.id, { photo_url: 'https://evil.example/x.png' }), /photo_url/);
  await assert.rejects(() => svc.updateLog(log.id, { photo_url: '22222222-2222-4222-8222-222222222222/2026-12-07/a.jpg' }), /photo_url/);
  const ok = await svc.updateLog(log.id, { photo_url: `${USER}/2026-12-07/abc.jpg` });
  assert.equal(ok.photo_url, `${USER}/2026-12-07/abc.jpg`);
  assert.equal((await svc.updateLog(log.id, { photo_url: null })).photo_url, null);
});

/* ---------- foto & AI ---------- */
test('parseImage menolak tipe/isi yang tidak cocok', () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]).toString('base64');
  assert.equal(parseImage({ mimeType: 'image/jpeg', data: jpg }).ext, 'jpg');
  assert.throws(() => parseImage({ mimeType: 'image/png', data: jpg }), /tidak cocok/);
  assert.throws(() => parseImage({ mimeType: 'text/html', data: jpg }), /JPG, PNG/);
  assert.throws(() => parseImage({ mimeType: 'image/jpeg', data: '' }), /terlalu besar/);
});

test('createEntry: teks diparsing AI, foto diunggah, source "app"', async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]).toString('base64');
  const seen = {};
  const a = fakeAi({
    async interpret(args) { seen.args = args; return { action: 'log', date: null, meal_type: 'lunch', confidence: 0.8, items: [P.normalizeItem({ ...nasiGoreng })] }; },
  });
  const { svc, store } = mk(a);
  const uploads = [];
  const out = await createEntry({ svc, ai: a, userId: USER, body: { text: 'nasi goreng 1 piring', image: { mimeType: 'image/jpeg', data: jpg } }, uploadPhoto: async (p) => { uploads.push(p); return p; }, now: NOON });
  assert.equal(seen.args.mode, 'log');
  assert.ok(seen.args.image && seen.args.image.data);
  assert.equal(uploads.length, 1);
  assert.match(uploads[0], new RegExp('^' + USER + '/2026-12-07/[0-9a-f-]{36}\\.jpg$'));
  assert.equal(out.log.source, 'app');
  assert.equal(out.log.photo_url, uploads[0]);
  assert.equal(store.logs.size, 1);
  const manual = await createEntry({ svc, ai: a, userId: USER, body: { date: '2026-12-07', meal_type: 'dinner', items: [esTeh] } });
  assert.equal(manual.log.source, 'manual');
  // Tanpa AI: teks tetap dibaca (aturan sederhana + tabel gizi); foto tanpa teks butuh AI.
  const noAi = await createEntry({ svc, ai: { configured: () => false }, userId: USER, body: { text: 'bakso 1 mangkuk', date: '2026-12-08' }, now: NOON });
  assert.equal(noAi.ai, null);
  assert.equal(noAi.log.items[0].food_name, 'Bakso');
  assert.equal(noAi.log.items[0].calories, 345);
  await assert.rejects(() => createEntry({ svc, ai: { configured: () => false }, userId: USER, body: { image: { mimeType: 'image/jpeg', data: jpg } }, now: NOON }), /AI belum aktif/);
  await assert.rejects(() => createEntry({ svc, ai: a, userId: USER, body: {} }), /Tulis makanannya/);
});

test('addItemEntry: dari teks lewat AI', async () => {
  const a = fakeAi({ async interpret() { return { action: 'log', items: [P.normalizeItem({ food_name: 'Kerupuk', portion: '2 buah', calories: 40 })], confidence: 0.9 }; } });
  const { svc } = mk(a);
  const { log } = await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  const out = await addItemEntry({ svc, ai: a, logId: log.id, body: { text: 'kerupuk' } });
  assert.equal(out.log.items.length, 2);
});

test('sanitizeInterpretation: aksi/tanggal/meal tidak valid dibuang, keyakinan rendah = perlu dicek', () => {
  const s = ai.sanitizeInterpretation({ action: 'drop_tables', date: '2026-13-45', meal_type: 'brunch', confidence: 0.3, items: [{ food_name: 'Bakso', calories: 300 }, { calories: 1 }] });
  assert.equal(s.action, 'unknown');
  assert.equal(s.date, null);
  assert.equal(s.meal_type, null);
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].needs_review, true);
  assert.equal(ai.sanitizeInterpretation({ action: 'remove_item', items: [] }, { mode: 'log' }).action, 'log');
});

/* ---------- WhatsApp ---------- */
test('whatsapp: verifikasi challenge dan tanda tangan', () => {
  process.env.WHATSAPP_VERIFY_TOKEN = 'rahasia-verifikasi';
  assert.equal(wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'rahasia-verifikasi', 'hub.challenge': '12345' }), '12345');
  assert.equal(wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'salah', 'hub.challenge': '12345' }), null);
  assert.equal(wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'rahasia-verifikasi-panjang', 'hub.challenge': '1' }), null);
  const body = Buffer.from('{"a":1}');
  const sig = 'sha256=' + crypto.createHmac('sha256', 'app-secret').update(body).digest('hex');
  assert.equal(wa.verifySignature(body, sig, 'app-secret'), true);
  assert.equal(wa.verifySignature(Buffer.from('{"a":2}'), sig, 'app-secret'), false);
  assert.equal(wa.verifySignature(body, 'sha256=abc', 'app-secret'), false);
  assert.equal(wa.verifySignature(body, sig, ''), false);
});

test('whatsapp: extractMessages membaca teks dan foto, mengabaikan status', () => {
  const payload = { object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
    contacts: [{ wa_id: '6281234567890', profile: { name: 'Rafif' } }],
    messages: [
      { id: 'm1', from: '6281234567890', type: 'text', text: { body: 'sarapan roti 2 lembar' }, timestamp: '1' },
      { id: 'm2', from: '6281234567890', type: 'image', image: { id: 'media9', caption: 'makan siang' } },
      { id: 'm3', from: '6281234567890', type: 'audio' },
    ],
    statuses: [{ id: 'x', status: 'delivered' }],
  } }] }] };
  const msgs = wa.extractMessages(payload);
  assert.equal(msgs.length, 3);
  assert.equal(msgs[0].text, 'sarapan roti 2 lembar');
  assert.equal(msgs[1].imageId, 'media9');
  assert.equal(msgs[1].text, 'makan siang');
  assert.deepEqual(wa.extractMessages({ object: 'page' }), []);
});

/* ---------- bot WhatsApp ---------- */
function mkBot({ linked = true, aiImpl, attempts = 0, codeOk = true } = {}) {
  const { store, svc } = mk(aiImpl || fakeAi());
  const sent = [], seen = new Set(), account = { user_id: USER, display_name: 'Rafif', daily_kcal_target: 2000 };
  let linkedNumber = linked ? '6281234567890' : null;
  const deps = {
    tz: 'Asia/Jakarta', now: () => NOON,
    wa: { sendText: async (to, body) => { sent.push({ to, body }); }, downloadMedia: async () => ({ buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]), mimeType: 'image/jpeg' }) },
    ai: aiImpl || fakeAi(),
    makeService: () => svc,
    claim: async id => { if (seen.has(id)) return false; seen.add(id); return true; },
    attemptsLastHour: async () => attempts,
    findAccountByNumber: async n => (linkedNumber && n === linkedNumber ? account : null),
    findAccountByCode: async c => (codeOk && c === '123456' ? account : null),
    linkNumber: async (u, n) => { linkedNumber = n; },
    savePhoto: async () => `${USER}/2026-12-07/foto.jpg`,
  };
  return { bot: createBot({ deps }), sent, store, svc, deps };
}
const text = (body, id = 'm' + Math.random()) => ({ id, from: '6281234567890', type: 'text', text: body });
const logAction = items => async () => ({ action: 'log', items: items.map(P.normalizeItem), date: null, meal_type: 'lunch', confidence: 0.9 });

test('bot: catat makanan, balas format "Dicatat ya", total hari ini', async () => {
  const a = fakeAi({ interpret: logAction([nasiGoreng, esTeh]) });
  const { bot, sent, store } = mkBot({ aiImpl: a });
  await bot.handle(text('tadi makan nasi goreng 1 piring + es teh'));
  assert.equal(store.logs.size, 1);
  assert.equal(store.items.size, 2);
  assert.match(sent[0].body, /Dicatat ya \(Makan siang\): Nasi Goreng 1 piring \(550 kkal\), Es Teh Manis 1 gelas \(90 kkal\)/);
  assert.match(sent[0].body, /Total hari ini: 640 kkal/);
  assert.match(sent[0].body, /tambah kerupuk/);
});

test('bot: pesan ganda dari Meta hanya diproses sekali', async () => {
  const a = fakeAi({ interpret: logAction([nasiGoreng]) });
  const { bot, sent, store } = mkBot({ aiImpl: a });
  const m = text('nasi goreng', 'sama-persis');
  await bot.handle(m); const second = await bot.handle(m);
  assert.equal(second.skipped, 'duplicate');
  assert.equal(sent.length, 1);
  assert.equal(store.items.size, 1);
});

test('bot: "hapus es teh yang tadi" menghapus item itu saja', async () => {
  const { store, svc } = mkBot();
  await svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng, esTeh] });
  const a = fakeAi({ interpret: async () => ({ action: 'remove_item', items: [], target_item: 'es teh', date: null, meal_type: null, confidence: 0.9 }) });
  const h = mkBot({ aiImpl: a }); h.store.logs.clear();
  await h.svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng, esTeh] });
  await h.bot.handle(text('hapus es teh yang tadi'));
  assert.equal(h.store.items.size, 1);
  assert.equal([...h.store.items.values()][0].food_name, 'Nasi Goreng');
  assert.match(h.sent[0].body, /Es Teh Manis dihapus/);
  assert.ok(store);
});

test('bot: "ubah nasi goreng jadi setengah piring" mengubah porsi dan kalori', async () => {
  const a = fakeAi({ interpret: async () => ({ action: 'edit_item', items: [], target_item: 'nasi goreng', new_portion: 'setengah piring', date: null, meal_type: null, confidence: 0.9 }) });
  const h = mkBot({ aiImpl: a });
  await h.svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng, esTeh] });
  await h.bot.handle(text('ubah nasi goreng jadi setengah piring'));
  const ng = [...h.store.items.values()].find(i => i.food_name === 'Nasi Goreng');
  assert.equal(ng.calories, 275);
  assert.equal(ng.portion, 'setengah piring');
  assert.match(h.sent[0].body, /275 kkal/);
  assert.match(h.sent[0].body, /Total hari ini: 365 kkal/);
});

test('bot: "tambahin kerupuk ke makan siang tadi" masuk ke log yang sama', async () => {
  const a = fakeAi({ interpret: async () => ({ action: 'add_item', items: [P.normalizeItem({ food_name: 'Kerupuk', portion: '2 buah', calories: 40 })], date: null, meal_type: 'lunch', confidence: 0.9 }) });
  const h = mkBot({ aiImpl: a });
  await h.svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  await h.bot.handle(text('tambahin kerupuk ke makan siang tadi'));
  assert.equal(h.store.logs.size, 1);
  assert.equal(h.store.items.size, 2);
});

test('bot: hapus satu hari penuh minta konfirmasi dulu', async () => {
  let confirmed = false;
  const a = fakeAi({ interpret: async () => ({ action: 'delete_day', items: [], date: null, meal_type: null, confirmed, confidence: 0.9 }) });
  const h = mkBot({ aiImpl: a });
  await h.svc.addToMeal({ date: '2026-12-07', meal_type: 'lunch', items: [nasiGoreng] });
  await h.bot.handle(text('hapus semua hari ini'));
  assert.equal(h.store.logs.size, 1);
  assert.match(h.sent[0].body, /yakin/);
  confirmed = true;
  await h.bot.handle(text('hapus semua hari ini, yakin'));
  assert.equal(h.store.logs.size, 0);
});

test('bot: foto dikirim ke AI Vision, disimpan, dan ditandai perlu dicek jika AI ragu', async () => {
  let got;
  const a = fakeAi({ interpret: async args => { got = args; return { action: 'log', items: [P.normalizeItem({ ...nasiGoreng, needs_review: true })], date: null, meal_type: 'lunch', confidence: 0.5 }; } });
  const h = mkBot({ aiImpl: a });
  await h.bot.handle({ id: 'img1', from: '6281234567890', type: 'image', imageId: 'media1', text: '' });
  assert.ok(got.image && got.image.mimeType === 'image/jpeg');
  assert.equal([...h.store.logs.values()][0].photo_url, `${USER}/2026-12-07/foto.jpg`);
  assert.match(h.sent[0].body, /perkiraan kasar/);
});

test('bot: nomor belum tertaut tidak bisa mencatat; kode tautan menautkan nomor', async () => {
  const h = mkBot({ linked: false });
  await h.bot.handle(text('nasi goreng'));
  assert.match(h.sent[0].body, /belum tertaut/);
  assert.equal(h.store.logs.size, 0);
  await h.bot.handle(text('daftar 123456'));
  assert.match(h.sent[1].body, /Tertaut/);
  const bad = mkBot({ linked: false, codeOk: false });
  await bad.bot.handle(text('daftar 999999'));
  assert.match(bad.sent[0].body, /tidak ditemukan/);
});

test('bot: nomor asing yang terlalu sering mencoba tidak dibalas lagi', async () => {
  const h = mkBot({ linked: false, attempts: 12 });
  const r = await h.bot.handle(text('daftar 111111'));
  assert.equal(r.skipped, 'rate-limited');
  assert.equal(h.sent.length, 0);
});

test('bot: galat AI dijawab ramah, rekap & bantuan tidak butuh AI', async () => {
  const boom = fakeAi({ interpret: async () => { throw new Error('mati'); } });
  const h = mkBot({ aiImpl: boom });
  await h.bot.handle(text('nasi goreng'));            // AI error tapi ada teks: tetap dicatat lewat aturan sederhana
  assert.match(h.sent[0].body, /Dicatat ya/);
  assert.match(h.sent[0].body, /450 kkal/);
  await h.bot.handle({ id: 'img-boom', from: '6281234567890', type: 'image', text: '', imageId: 'x' }); // foto tanpa teks + AI error
  assert.match(h.sent[1].body, /AI-nya sedang bermasalah/);
  await h.bot.handle(text('rekap'));
  assert.match(h.sent[2].body, /450 \/ 2\.000 kkal/);
  await h.bot.handle(text('bantuan'));
  assert.match(h.sent[3].body, /Cara pakai Food Log/);
});
