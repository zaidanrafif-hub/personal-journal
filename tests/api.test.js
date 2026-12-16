'use strict';
/* Uji lapisan HTTP: endpoint /api/food-log, /webhook, dan integrasi Gemini/WhatsApp, melawan backend tiruan. */
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.GEMINI_API_KEY = 'g-test';
process.env.WHATSAPP_TOKEN = 'wa-token';
process.env.WHATSAPP_PHONE_NUMBER_ID = '555000';
process.env.WHATSAPP_VERIFY_TOKEN = 'verif-token';
process.env.WHATSAPP_APP_SECRET = 'app-secret';
process.env.WHATSAPP_BOT_NUMBER = '+62 811-0000-111';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { createBackend, call } = require('./fake-backend');
const P = require('../lib/portion');

const list = require('../api/food-log/index.js');
const one = require('../api/food-log/[id].js');
const addItem = require('../api/food-log/[id]/add-item.js');
const removeItem = require('../api/food-log/[id]/remove-item.js');
const webhook = require('../api/webhook.js');
const config = require('../api/config.js');

const TODAY = P.nowInTz('Asia/Jakarta').date;
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);
const nasi = { food_name: 'Nasi Goreng', portion: '1 piring', calories: 550, protein: 12, carbs: 65, fat: 22 };
const teh = { food_name: 'Es Teh Manis', portion: '1 gelas', calories: 90, protein: 0, carbs: 22, fat: 0 };
const aiLog = (items, extra = {}) => ({ action: 'log', date: null, meal_type: 'lunch', confidence: 0.9, items, ...extra });

function setup() {
  const be = createBackend();
  be.install();
  const me = be.addUser('rafif@example.com'), partner = be.addUser('pasangan@example.com'), other = be.addUser('lain@example.com');
  return { be, me, partner, other, done: () => be.uninstall() };
}
const post = (be, u, body) => call(list, { method: 'POST', token: u.token, body });
const sign = (raw, secret = 'app-secret') => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');

/* ---------- akses & dasar ---------- */
test('API: tanpa token / token palsu ditolak, metode salah 405 dengan header Allow', async () => {
  const { me, done } = setup();
  try {
    assert.equal((await call(list, {})).status, 401);
    assert.equal((await call(list, { token: 'tok-palsu' })).status, 401);
    const r = await call(one, { method: 'POST', token: me.token, query: { id: crypto.randomUUID() } });
    assert.equal(r.status, 405);
    assert.match(r.headers.allow, /GET, PUT, DELETE/);
    assert.equal((await call(list, { method: 'POST', token: me.token, body: 'bukan json {' })).status, 400);
  } finally { done(); }
});

test('API: catat manual, lalu tambah item ke log yang sama (satu waktu makan = satu log)', async () => {
  const { be, me, done } = setup();
  try {
    const a = await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi] });
    assert.equal(a.status, 201);
    assert.equal(a.json.log.source, 'manual');
    assert.equal(a.json.log.totals.calories, 550);
    const b = await post(be, me, { date: TODAY, meal_type: 'lunch', items: [teh] });
    assert.equal(b.json.log.id, a.json.log.id);
    assert.equal(be.db.food_logs.length, 1);
    assert.equal(b.json.log.items.length, 2);
    assert.equal(b.json.log.totals.calories, 640);
    assert.equal(be.db.food_logs[0].user_id, me.id, 'user_id diambil dari token, bukan dari body');
    const spoof = await post(be, me, { date: TODAY, meal_type: 'dinner', items: [teh], user_id: crypto.randomUUID() });
    assert.equal(be.db.food_logs.find(l => l.id === spoof.json.log.id).user_id, me.id);
  } finally { done(); }
});

test('API: GET menurut tanggal dan rentang; validasi', async () => {
  const { be, me, done } = setup();
  try {
    await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi] });
    await post(be, me, { date: P.nowInTz('Asia/Jakarta').date, meal_type: 'dinner', items: [teh] });
    const day = await call(list, { token: me.token, query: { date: TODAY } });
    assert.equal(day.status, 200);
    assert.equal(day.json.logs.length, 2);
    assert.equal(day.json.daily_target, 2000);
    assert.equal(day.json.owner, 'me');
    const none = await call(list, { token: me.token, query: { date: '2020-01-01' } });
    assert.equal(none.json.logs.length, 0);
    assert.equal((await call(list, { token: me.token, query: { date: '2026-02-31' } })).status, 400);
    assert.equal((await call(list, { token: me.token, query: { from: '2026-01-01', to: '2026-12-31' } })).status, 400);
    const dflt = await call(list, { token: me.token, query: {} });
    assert.equal(dflt.json.from, TODAY);
  } finally { done(); }
});

/* ---------- edit penuh ---------- */
test('API: PUT mengubah satu field (porsi) dan kalori ikut; item lain utuh', async () => {
  const { be, me, done } = setup();
  try {
    const a = (await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi, teh] })).json.log;
    const ng = a.items.find(i => i.food_name === 'Nasi Goreng');
    const r = await call(one, { method: 'PUT', token: me.token, query: { id: a.id }, body: { items: [{ id: ng.id, portion: '0.5 piring' }] } });
    assert.equal(r.status, 200);
    const ng2 = r.json.log.items.find(i => i.id === ng.id);
    assert.equal(ng2.calories, 275);
    assert.equal(ng2.portion, '0.5 piring');
    assert.equal(r.json.log.items.find(i => i.food_name === 'Es Teh Manis').calories, 90);
    assert.equal(r.json.log.items.length, 2);
    const bad = await call(one, { method: 'PUT', token: me.token, query: { id: a.id }, body: { meal_type: 'brunch' } });
    assert.equal(bad.status, 400);
    const move = await call(one, { method: 'PUT', token: me.token, query: { id: a.id }, body: { meal_type: 'dinner', notes: 'pindah' } });
    assert.equal(move.json.log.meal_type, 'dinner');
    assert.equal(move.json.log.notes, 'pindah');
  } finally { done(); }
});

test('API: PUT memindah waktu makan ke yang sudah terisi => 409 yang jelas', async () => {
  const { be, me, done } = setup();
  try {
    const a = (await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi] })).json.log;
    await post(be, me, { date: TODAY, meal_type: 'dinner', items: [teh] });
    const r = await call(one, { method: 'PUT', token: me.token, query: { id: a.id }, body: { meal_type: 'dinner' } });
    assert.equal(r.status, 409);
    assert.match(r.json.error, /Sudah ada catatan/);
  } finally { done(); }
});

test('API: add-item (item lengkap & teks via AI) dan remove-item (nama, item terakhir)', async () => {
  const { be, me, done } = setup();
  try {
    const a = (await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi] })).json.log;
    const r1 = await call(addItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: { item: teh } });
    assert.equal(r1.status, 200);
    assert.equal(r1.json.log.items.length, 2);
    be.gemini.queue.push(aiLog([{ food_name: 'Kerupuk', portion: '2 buah', calories: 40 }]));
    const r2 = await call(addItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: { text: 'kerupuk' } });
    assert.equal(r2.json.log.items.length, 3);
    assert.equal(r2.json.log.totals.calories, 680);
    const r3 = await call(removeItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: { food_name: 'es teh yang tadi' } });
    assert.equal(r3.json.removed.food_name, 'Es Teh Manis');
    assert.equal(r3.json.log.items.length, 2);
    assert.equal((await call(removeItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: {} })).status, 400);
    const ids = r3.json.log.items.map(i => i.id);
    await call(removeItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: { item_id: ids[0] } });
    const last = await call(removeItem, { method: 'PATCH', token: me.token, query: { id: a.id }, body: { item_id: ids[1] } });
    assert.equal(last.json.log_deleted, true);
    assert.equal(be.db.food_logs.length, 0);
    assert.equal(be.db.food_items.length, 0);
  } finally { done(); }
});

test('API: DELETE log dan DELETE satu hari penuh', async () => {
  const { be, me, done } = setup();
  try {
    const a = (await post(be, me, { date: '2026-12-01', meal_type: 'lunch', items: [nasi] })).json.log;
    await post(be, me, { date: '2026-12-01', meal_type: 'dinner', items: [teh] });
    await post(be, me, { date: '2026-12-02', meal_type: 'lunch', items: [nasi] });
    assert.equal((await call(one, { method: 'DELETE', token: me.token, query: { id: a.id } })).json.deleted, 1);
    assert.equal((await call(one, { method: 'DELETE', token: me.token, query: { id: a.id } })).status, 404);
    const day = await call(list, { method: 'DELETE', token: me.token, query: { date: '2026-12-01' } });
    assert.equal(day.json.deleted, 1);
    assert.equal(be.db.food_logs.length, 1);
    assert.equal(be.db.food_logs[0].date, '2026-12-02');
    assert.equal((await call(list, { method: 'DELETE', token: me.token, query: {} })).status, 400);
  } finally { done(); }
});

/* ---------- pasangan ---------- */
test('API: pasangan hanya bisa dilihat jika saling terhubung, dan tidak bisa diubah', async () => {
  const { be, me, partner, other, done } = setup();
  try {
    const log = (await post(be, partner, { date: TODAY, meal_type: 'lunch', items: [nasi] })).json.log;
    assert.equal((await call(list, { token: me.token, query: { owner: 'partner' } })).status, 404, 'belum terhubung');
    be.link(me, partner);
    const oneSided = await call(list, { token: me.token, query: { owner: 'partner', date: TODAY } });
    assert.equal(oneSided.json.logs.length, 0, 'sepihak: tidak ada akses');
    be.link(partner, me);
    const both = await call(list, { token: me.token, query: { owner: 'partner', date: TODAY } });
    assert.equal(both.json.owner, 'partner');
    assert.equal(both.json.logs.length, 1);
    assert.equal(both.json.logs[0].items[0].food_name, 'Nasi Goreng');
    assert.equal((await call(list, { token: me.token, query: { date: TODAY } })).json.logs.length, 0, 'catatanku sendiri tetap kosong');
    assert.equal((await call(one, { method: 'PUT', token: me.token, query: { id: log.id }, body: { notes: 'curang' } })).status, 404);
    assert.equal((await call(one, { method: 'DELETE', token: me.token, query: { id: log.id } })).status, 404);
    assert.equal((await call(addItem, { method: 'PATCH', token: me.token, query: { id: log.id }, body: { item: teh } })).status, 404);
    assert.equal((await call(one, { token: other.token, query: { id: log.id } })).status, 404);
    assert.equal(be.db.food_logs[0].notes ?? null, null);
    assert.equal(be.db.food_items.length, 1);
  } finally { done(); }
});

/* ---------- AI (Gemini) ---------- */
test('API+AI: teks bebas dirapikan Gemini; permintaan memuat skema, instruksi, dan kunci di header', async () => {
  const { be, me, done } = setup();
  try {
    be.gemini.queue.push(aiLog([{ food_name: 'Nasi Goreng', portion: '1 piring', qty: 1, unit: 'piring', calories: 550, protein: 12, carbs: 65, fat: 22, needs_review: false }, { food_name: 'Es Teh Manis', portion: '1 gelas', calories: 90 }]));
    const r = await post(be, me, { text: 'tadi makan nasi goreng 1 piring + es teh', date: TODAY });
    assert.equal(r.status, 201);
    assert.equal(r.json.log.source, 'app');
    assert.equal(r.json.log.meal_type, 'lunch');
    assert.deepEqual(r.json.log.items.map(i => i.food_name), ['Nasi Goreng', 'Es Teh Manis']);
    assert.equal(r.json.ai.confidence, 0.9);
    const seen = be.gemini.seen[0];
    assert.match(seen.url, /models\/gemini-[^/]+:generateContent$/);
    assert.equal(seen.headers['x-goog-api-key'], 'g-test');
    assert.equal(seen.url.includes('g-test'), false, 'kunci tidak boleh ada di URL');
    assert.equal(seen.body.generationConfig.responseMimeType, 'application/json');
    assert.ok(seen.body.generationConfig.responseSchema.properties.items);
    assert.match(seen.body.systemInstruction.parts[0].text, /MODE KHUSUS: hanya mencatat makanan/);
    assert.match(seen.body.contents[0].parts[0].text, /nasi goreng 1 piring \+ es teh/);
  } finally { done(); }
});

test('API+AI: foto dikirim sebagai inlineData, disimpan di bucket milik pengguna, dan tautan bertanda tangan dibuat', async () => {
  const { be, me, done } = setup();
  try {
    be.gemini.queue.push(aiLog([{ food_name: 'Soto Ayam', portion: '1 mangkuk', calories: 300, needs_review: true }], { confidence: 0.6 }));
    const r = await post(be, me, { image: { mimeType: 'image/jpeg', data: JPG.toString('base64') }, date: TODAY });
    assert.equal(r.status, 201);
    const part = be.gemini.seen[0].body.contents[0].parts.find(p => p.inlineData);
    assert.equal(part.inlineData.mimeType, 'image/jpeg');
    assert.equal(part.inlineData.data, JPG.toString('base64'));
    assert.equal(r.json.log.items[0].needs_review, true);
    assert.equal(r.json.log.needs_review, true);
    const path = [...be.storage.keys()][0];
    assert.match(path, new RegExp('^' + me.id + '/' + TODAY + '/[0-9a-f-]{36}\\.jpg$'));
    assert.equal(r.json.log.photo_url, path);
    assert.match(r.json.log.photo_signed_url, /\/storage\/v1\/object\/sign\/food-photos\//);
    const palsu = await post(be, me, { image: { mimeType: 'image/png', data: JPG.toString('base64') }, date: TODAY });
    assert.equal(palsu.status, 400);
  } finally { done(); }
});

test('API+AI: foto milik orang lain tidak pernah ditandatangani (kunci service melewati RLS)', async () => {
  const { be, me, other, done } = setup();
  try {
    const korban = `${other.id}/${TODAY}/rahasia.jpg`;
    be.storage.set(korban, { bytes: JPG, type: 'image/jpeg' });
    const log = (await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi] })).json.log;
    be.db.food_logs.find(l => l.id === log.id).photo_url = korban;   // data ditanam langsung di database
    const r = await call(list, { token: me.token, query: { date: TODAY } });
    assert.equal(r.json.logs[0].photo_signed_url, null);
    assert.equal(be.calls.some(c => c.url.includes('rahasia.jpg')), false, 'tidak boleh meminta tanda tangan untuk berkas orang lain');
    const set = await call(one, { method: 'PUT', token: me.token, query: { id: log.id }, body: { photo_url: korban } });
    assert.equal(set.status, 400);
  } finally { done(); }
});

test('API+AI: Gemini sibuk (429) dicoba ulang sekali; gagal terus => 502 ramah; tanpa kunci => 503', async () => {
  const { be, me, done } = setup();
  try {
    be.gemini.queue.push(429, aiLog([{ food_name: 'Bakso', portion: '1 mangkuk', calories: 350 }]));
    assert.equal((await post(be, me, { text: 'bakso', date: TODAY })).status, 201);
    // AI gagal terus + ada teks: tetap dicatat lewat aturan sederhana dan tabel gizi (bukan 502).
    be.gemini.queue.push(500, 500);
    const cadangan = await post(be, me, { text: 'mie ayam', date: '2026-12-02' });
    assert.equal(cadangan.status, 201);
    assert.equal(cadangan.json.ai, null);
    assert.equal(cadangan.json.log.items[0].food_name, 'Mie Ayam');
    assert.equal(cadangan.json.log.items[0].calories, 403); // 350 g x 115 kkal/100 g
    // Foto saja + AI gagal terus: tidak ada teks untuk dibaca => 502 ramah, tanpa catatan setengah jadi.
    be.gemini.queue.push(500, 500);
    const gagal = await post(be, me, { image: { mimeType: 'image/jpeg', data: JPG.toString('base64') }, date: '2026-12-03' });
    assert.equal(gagal.status, 502);
    assert.match(gagal.json.error, /AI sedang sibuk/);
    assert.equal(be.db.food_logs.filter(l => l.date === '2026-12-03').length, 0, 'tidak ada catatan setengah jadi');
    be.gemini.queue.push('{"action":"log","items":[]}');
    assert.equal((await post(be, me, { text: 'zzz', date: TODAY })).status, 422);
    delete process.env.GEMINI_API_KEY;
    const off = await post(be, me, { text: 'bakso 1 mangkuk', date: TODAY });
    assert.equal(off.status, 201);
    // Hari yang sama sudah punya bakso dari catatan AI di atas: ambil item yang paling baru dibuat.
    const baruDibuat = off.json.log.items.filter(i => i.food_name === 'Bakso').sort((x, y) => String(x.created_at).localeCompare(String(y.created_at))).at(-1);
    assert.equal(baruDibuat.calories, 345);
    const offFoto = await post(be, me, { image: { mimeType: 'image/jpeg', data: JPG.toString('base64') }, date: TODAY });
    assert.equal(offFoto.status, 503);
    assert.match(offFoto.json.error, /AI belum aktif/);
    process.env.GEMINI_API_KEY = 'g-test';
  } finally { process.env.GEMINI_API_KEY = 'g-test'; done(); }
});

/* ---------- config ---------- */
test('API: /api/config mengembalikan nomor bot yang sudah dibersihkan', async () => {
  const r = await call(config, {});
  assert.equal(r.json.wa_bot_number, '628110000111');
  assert.equal(r.json.ai_ready, true);
  assert.equal((await call(config, { method: 'POST' })).status, 405);
});

/* ---------- webhook WhatsApp ---------- */
const waPayload = msgs => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { contacts: [{ wa_id: msgs[0].from, profile: { name: 'Rafif' } }], messages: msgs } }] }] });
const waText = (from, body, id = 'wamid.' + crypto.randomUUID()) => ({ id, from, type: 'text', text: { body }, timestamp: '1' });
const sendHook = (raw, over = {}) => call(webhook, { method: 'POST', raw, headers: { 'x-hub-signature-256': sign(raw) }, ...over });

test('webhook GET: verifikasi Meta', async () => {
  const ok = await call(webhook, { method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'verif-token', 'hub.challenge': '777' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.text, '777');
  assert.equal((await call(webhook, { method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'salah', 'hub.challenge': '777' } })).status, 403);
  assert.equal((await call(webhook, { method: 'GET', query: {} })).status, 403);
  assert.equal((await call(webhook, { method: 'PUT' })).status, 405);
});

test('webhook POST: tanda tangan salah/tidak ada ditolak, dan tidak ada yang diproses', async () => {
  const { be, me, done } = setup();
  try {
    be.db.hub_accounts.find(a => a.user_id === me.id).wa_number = '6281234567890';
    const raw = waPayload([waText('6281234567890', 'nasi goreng')]);
    assert.equal((await call(webhook, { method: 'POST', raw, headers: { 'x-hub-signature-256': sign(raw, 'rahasia-lain') } })).status, 401);
    assert.equal((await call(webhook, { method: 'POST', raw, headers: {} })).status, 401);
    assert.equal((await call(webhook, { method: 'POST', raw: raw + ' ', headers: { 'x-hub-signature-256': sign(raw) } })).status, 401, 'isi diubah setelah ditandatangani');
    assert.equal(be.db.food_logs.length, 0);
    assert.equal(be.sent.length, 0);
    const saved = process.env.WHATSAPP_APP_SECRET; delete process.env.WHATSAPP_APP_SECRET;
    assert.equal((await sendHook(raw)).status, 503, 'tanpa rahasia aplikasi, webhook menolak semuanya');
    process.env.WHATSAPP_APP_SECRET = saved;
    assert.equal((await call(webhook, { method: 'POST', raw: 'bukan json', headers: { 'x-hub-signature-256': sign('bukan json') } })).status, 400);
  } finally { process.env.WHATSAPP_APP_SECRET = 'app-secret'; done(); }
});

test('webhook POST: pesan teks dari nomor tertaut dicatat ke akun yang benar dan dibalas', async () => {
  const { be, me, partner, done } = setup();
  try {
    be.db.hub_accounts.find(a => a.user_id === me.id).wa_number = '6281234567890';
    be.db.hub_accounts.find(a => a.user_id === partner.id).wa_number = '6289999999999';
    be.gemini.queue.push(aiLog([{ food_name: 'Nasi Goreng', portion: '1 piring', calories: 550, protein: 12, carbs: 65, fat: 22 }, { food_name: 'Es Teh Manis', portion: '1 gelas', calories: 90 }]));
    const raw = waPayload([waText('6281234567890', 'tadi makan nasi goreng 1 piring + es teh', 'wamid.satu')]);
    const r = await sendHook(raw);
    assert.equal(r.status, 200);
    assert.equal(be.db.food_logs.length, 1);
    assert.equal(be.db.food_logs[0].user_id, me.id);
    assert.equal(be.db.food_logs[0].source, 'whatsapp');
    assert.equal(be.db.food_items.length, 2);
    assert.equal(be.sent.length, 1);
    assert.equal(be.sent[0].to, '6281234567890');
    assert.equal(be.sent[0].auth, 'Bearer wa-token');
    assert.match(be.sent[0].text, /Dicatat ya \(.+\): Nasi Goreng 1 piring \(550 kkal\), Es Teh Manis 1 gelas \(90 kkal\)/);
    assert.match(be.sent[0].text, /Total hari ini: 640 kkal/);
    const again = await sendHook(raw);   // Meta mengirim ulang pesan yang sama
    assert.equal(again.status, 200);
    assert.equal(be.db.food_items.length, 2, 'pesan ganda tidak dicatat dua kali');
    assert.equal(be.sent.length, 1);
    assert.equal(be.gemini.seen.length, 1);
  } finally { done(); }
});

test('webhook POST: edit lewat WhatsApp (hapus, ubah porsi, tambah) hanya menyentuh akun pengirim', async () => {
  const { be, me, partner, done } = setup();
  try {
    be.db.hub_accounts.find(a => a.user_id === me.id).wa_number = '6281234567890';
    const mine = (await post(be, me, { date: TODAY, meal_type: 'lunch', items: [nasi, teh] })).json.log;
    const theirs = (await post(be, partner, { date: TODAY, meal_type: 'lunch', items: [{ ...teh, food_name: 'Es Teh Tawar' }] })).json.log;
    be.gemini.queue.push({ action: 'remove_item', items: [], target_item: 'es teh', date: null, meal_type: null, confidence: 0.9 });
    await sendHook(waPayload([waText('6281234567890', 'hapus es teh yang tadi')]));
    assert.deepEqual(be.db.food_items.filter(i => i.log_id === mine.id).map(i => i.food_name), ['Nasi Goreng']);
    assert.equal(be.db.food_items.filter(i => i.log_id === theirs.id).length, 1, 'item pasangan tidak tersentuh');
    be.gemini.queue.push({ action: 'edit_item', items: [], target_item: 'nasi goreng', new_portion: 'setengah piring', date: null, meal_type: null, confidence: 0.9 });
    await sendHook(waPayload([waText('6281234567890', 'ubah nasi goreng jadi setengah piring')]));
    const ng = be.db.food_items.find(i => i.food_name === 'Nasi Goreng');
    assert.equal(ng.calories, 275);
    assert.equal(ng.portion, 'setengah piring');
    be.gemini.queue.push({ action: 'add_item', items: [{ food_name: 'Kerupuk', portion: '2 buah', calories: 40 }], date: null, meal_type: 'lunch', confidence: 0.9 });
    await sendHook(waPayload([waText('6281234567890', 'tambahin kerupuk ke makan siang tadi')]));
    assert.equal(be.db.food_logs.filter(l => l.user_id === me.id).length, 1);
    assert.equal(be.db.food_items.filter(i => i.log_id === mine.id).length, 2);
    be.gemini.queue.push({ action: 'show_summary', items: [], date: null, meal_type: null, confidence: 0.9 });
    await sendHook(waPayload([waText('6281234567890', 'rekap')]));
    assert.match(be.sent.at(-1).text, /Rekap hari ini: 315 \/ 2\.000 kkal/, 'rekap hanya menghitung akun pengirim (275 + 40)');
  } finally { done(); }
});

test('webhook POST: foto diunduh dari WhatsApp, dibaca AI Vision, disimpan', async () => {
  const { be, me, done } = setup();
  try {
    be.db.hub_accounts.find(a => a.user_id === me.id).wa_number = '6281234567890';
    be.media.set('media-42', { bytes: JPG, mime: 'image/jpeg' });
    be.gemini.queue.push(aiLog([{ food_name: 'Ayam Geprek', portion: '1 porsi', calories: 620, needs_review: true }], { confidence: 0.55 }));
    const raw = waPayload([{ id: 'wamid.foto', from: '6281234567890', type: 'image', image: { id: 'media-42', caption: 'makan siang' } }]);
    assert.equal((await sendHook(raw)).status, 200);
    const part = be.gemini.seen[0].body.contents[0].parts.find(p => p.inlineData);
    assert.equal(part.inlineData.data, JPG.toString('base64'));
    assert.match(be.gemini.seen[0].body.contents[0].parts[0].text, /makan siang/);
    const log = be.db.food_logs[0];
    assert.match(log.photo_url, new RegExp('^' + me.id + '/' + TODAY + '/wamid_foto\\.jpg$'));
    assert.ok(be.storage.has(log.photo_url));
    assert.equal(log.needs_review, true);
    assert.match(be.sent[0].text, /perkiraan kasar/);
  } finally { done(); }
});

test('webhook POST: nomor asing -> kode tautan menautkan nomor ke akun, tebakan berulang dibatasi', async () => {
  const { be, me, done } = setup();
  try {
    const acct = be.db.hub_accounts.find(a => a.user_id === me.id);
    acct.wa_link_code = '123456'; acct.wa_link_expires = new Date(Date.now() + 5 * 60000).toISOString();
    await sendHook(waPayload([waText('6285550001111', 'nasi goreng')]));
    assert.match(be.sent[0].text, /belum tertaut/);
    assert.equal(be.db.food_logs.length, 0);
    await sendHook(waPayload([waText('6285550001111', 'daftar 000000')]));
    assert.match(be.sent[1].text, /tidak ditemukan/);
    await sendHook(waPayload([waText('6285550001111', 'daftar 123456')]));
    assert.match(be.sent[2].text, /Tertaut/);
    assert.equal(acct.wa_number, '6285550001111');
    assert.equal(acct.wa_link_code, null, 'kode sekali pakai');
    be.gemini.queue.push(aiLog([{ food_name: 'Roti', portion: '2 lembar', calories: 160 }], { meal_type: 'breakfast' }));
    await sendHook(waPayload([waText('6285550001111', 'sarapan roti 2 lembar')]));
    assert.equal(be.db.food_logs[0].user_id, me.id);
    // kode kedaluwarsa tidak berlaku, dan nomor yang sering menebak diabaikan
    acct.wa_number = null; acct.wa_link_code = '654321'; acct.wa_link_expires = new Date(Date.now() - 1000).toISOString();
    await sendHook(waPayload([waText('6285550002222', 'daftar 654321')]));
    assert.match(be.sent.at(-1).text, /tidak ditemukan|kedaluwarsa/);
    const before = be.sent.length;
    for (let i = 0; i < 12; i++) await sendHook(waPayload([waText('6285550003333', 'daftar ' + String(100000 + i))]));
    assert.ok(be.sent.length - before <= 9, 'balasan untuk penebak dihentikan setelah beberapa percobaan');
  } finally { done(); }
});
