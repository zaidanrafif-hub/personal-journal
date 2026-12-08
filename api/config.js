'use strict';
/* GET /api/config — info publik yang dibutuhkan halaman Akun (nomor WhatsApp bot untuk tombol "Buka WhatsApp"). */
const { handler, allow, send } = require('../lib/http');

module.exports = handler(async (req, res) => {
  allow(req, ['GET']);
  const n = String(process.env.WHATSAPP_BOT_NUMBER || '').replace(/\D/g, '');
  send(res, 200, { wa_bot_number: /^\d{8,15}$/.test(n) ? n : null, ai_ready: !!process.env.GEMINI_API_KEY });
});
