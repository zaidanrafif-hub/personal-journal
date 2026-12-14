'use strict';
const supa = require('./supa');
const FC = require('./food-catalog');
const { ApiError } = require('./errors');

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

/** Bungkus handler: galat ApiError dikirim apa adanya, galat lain disamarkan. */
function handler(fn) {
  return async (req, res) => {
    try { await FC.ensure(); await fn(req, res); }
    catch (e) {
      const status = (e && e.status) || 500;
      if (status >= 500 && !(e instanceof ApiError)) console.error('[api]', e);
      if (e && e.allow) res.setHeader('Allow', e.allow.join(', '));
      send(res, status, { error: e instanceof ApiError ? e.message : 'Terjadi kesalahan di server.' });
    }
  };
}

function allow(req, methods) {
  if (!methods.includes(req.method)) throw Object.assign(new ApiError(405, 'Metode tidak didukung.'), { allow: methods });
}

function bodyOf(req) {
  let b;
  try { b = req.body; } catch (e) { throw new ApiError(400, 'Isi permintaan bukan JSON yang valid.'); }
  if (b === undefined || b === null || b === '') return {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { throw new ApiError(400, 'Isi permintaan bukan JSON yang valid.'); } }
  if (typeof b !== 'object' || Array.isArray(b) || Buffer.isBuffer(b)) throw new ApiError(400, 'Isi permintaan harus berupa objek JSON.');
  return b;
}

async function authenticate(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(\S+)$/i);
  if (!m) throw new ApiError(401, 'Silakan masuk dulu.');
  const user = await supa.getUser(m[1]);
  if (!user) throw new ApiError(401, 'Sesi habis. Silakan masuk lagi.');
  return { userId: user.id, email: user.email, token: m[1], service: false };
}

const queryOf = req => {
  if (req.query && typeof req.query === 'object') return req.query;
  return Object.fromEntries(new URL(req.url, 'http://x').searchParams);
};

module.exports = { send, handler, allow, bodyOf, authenticate, queryOf };
