'use strict';
/* WhatsApp Cloud API: verifikasi webhook, baca pesan masuk, kirim balasan, unduh media.
   Env: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET,
        WHATSAPP_GRAPH_VERSION (opsional, bawaan v21.0). */
const crypto = require('crypto');
const { ApiError } = require('./errors');

const graph = () => `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || 'v21.0'}`;
const MAX_MEDIA_BYTES = 8 * 1024 * 1024;

/** GET /webhook: kembalikan challenge jika token cocok, selain itu null. */
function verifyChallenge(query) {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected) return null;
  const mode = query['hub.mode'], token = query['hub.verify_token'], challenge = query['hub.challenge'];
  if (mode !== 'subscribe' || typeof token !== 'string' || typeof challenge !== 'string') return null;
  const a = Buffer.from(token), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return challenge;
}

/** Cek header X-Hub-Signature-256 terhadap isi mentah permintaan. */
function verifySignature(rawBody, header, secret = process.env.WHATSAPP_APP_SECRET) {
  if (!secret || typeof header !== 'string' || !header.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = header.slice(7);
  if (given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Ambil pesan dari payload webhook. Status pengiriman (delivered/read) diabaikan. */
function extractMessages(payload) {
  const out = [];
  if (!payload || payload.object !== 'whatsapp_business_account') return out;
  for (const entry of payload.entry || []) {
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      const names = {};
      for (const c of v.contacts || []) if (c.wa_id) names[c.wa_id] = (c.profile || {}).name || null;
      for (const m of v.messages || []) {
        if (!m || !m.id || !m.from) continue;
        const type = m.type || 'unknown';
        out.push({
          id: String(m.id),
          from: String(m.from).replace(/\D/g, ''),
          name: names[m.from] || null,
          type,
          text: type === 'text' ? ((m.text || {}).body || '') : type === 'image' ? ((m.image || {}).caption || '') : '',
          imageId: type === 'image' ? ((m.image || {}).id || null) : null,
          timestamp: m.timestamp ? Number(m.timestamp) : null,
        });
      }
    }
  }
  return out;
}

async function sendText(to, body) {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) throw new ApiError(503, 'WhatsApp belum dikonfigurasi.');
  const r = await fetch(`${graph()}/${encodeURIComponent(phoneId)}/messages`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { preview_url: false, body: String(body).slice(0, 3800) } }),
  });
  if (!r.ok) throw new ApiError(502, `Gagal mengirim balasan WhatsApp (kode ${r.status}).`);
  return true;
}

/** Unduh media (foto) dari WhatsApp: ambil URL sementara, lalu unduh dengan token yang sama. */
async function downloadMedia(mediaId) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) throw new ApiError(503, 'WhatsApp belum dikonfigurasi.');
  const meta = await fetch(`${graph()}/${encodeURIComponent(mediaId)}`, { headers: { Authorization: 'Bearer ' + token } });
  if (!meta.ok) throw new ApiError(502, 'Gagal mengambil info foto dari WhatsApp.');
  const info = await meta.json();
  if (!info.url) throw new ApiError(502, 'WhatsApp tidak memberi alamat foto.');
  if (info.file_size && info.file_size > MAX_MEDIA_BYTES) throw new ApiError(413, 'Foto terlalu besar.');
  const file = await fetch(info.url, { headers: { Authorization: 'Bearer ' + token } });
  if (!file.ok) throw new ApiError(502, 'Gagal mengunduh foto dari WhatsApp.');
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_MEDIA_BYTES) throw new ApiError(413, 'Foto terlalu besar.');
  const mimeType = String(info.mime_type || file.headers.get('content-type') || 'image/jpeg').split(';')[0];
  return { buffer, mimeType };
}

module.exports = { verifyChallenge, verifySignature, extractMessages, sendText, downloadMedia, MAX_MEDIA_BYTES };
