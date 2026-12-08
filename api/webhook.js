'use strict';
/* WhatsApp Cloud API webhook (alamat publik: /webhook, lihat rewrites di vercel.json).
   GET  : verifikasi dari Meta (hub.challenge).
   POST : pesan masuk. Tanda tangan X-Hub-Signature-256 WAJIB valid; tanpa WHATSAPP_APP_SECRET semua POST ditolak. */
const wa = require('../lib/whatsapp');
const { ApiError } = require('../lib/errors');
const { queryOf, send } = require('../lib/http');

let bot = null;
const getBot = () => bot || (bot = require('../lib/wabot').createDefaultBot());

function readRaw(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(new ApiError(413, 'Terlalu besar.')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function main(req, res) {
  if (req.method === 'GET') {
    const challenge = wa.verifyChallenge(queryOf(req));
    if (challenge === null) { res.statusCode = 403; res.setHeader('Content-Type', 'text/plain'); return res.end('Forbidden'); }
    res.statusCode = 200; res.setHeader('Content-Type', 'text/plain'); return res.end(challenge);
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return send(res, 405, { error: 'Metode tidak didukung.' }); }
  if (!process.env.WHATSAPP_APP_SECRET) return send(res, 503, { error: 'Webhook belum dikonfigurasi.' });

  let raw;
  try { raw = await readRaw(req); } catch (e) { return send(res, e.status || 400, { error: 'Isi permintaan tidak bisa dibaca.' }); }
  if (!wa.verifySignature(raw, req.headers['x-hub-signature-256'])) return send(res, 401, { error: 'Tanda tangan tidak valid.' });

  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch (e) { return send(res, 400, { error: 'Isi bukan JSON.' }); }

  // Selalu balas 200 untuk payload yang sah supaya Meta tidak mengirim ulang terus-menerus.
  // Pesan ganda dicegah oleh tabel wa_messages (pesan yang sama hanya diproses sekali).
  for (const msg of wa.extractMessages(payload)) {
    try { await getBot().handle(msg); }
    catch (e) { console.error('[webhook] pesan gagal diproses:', e && e.message); }
  }
  return send(res, 200, { ok: true });
}

module.exports = main;
module.exports.config = { api: { bodyParser: false } };
