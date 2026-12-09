'use strict';
/* GET /api/food-suggest?name=mie%20instan&portion=1%20bungkus
   Perkiraan kalori + protein/karbo/lemak dari tabel gizi bawaan (tanpa AI), untuk mengisi form otomatis.
   Perlu masuk (token), tapi tidak membaca data siapa pun. */
const { handler, allow, queryOf, send, authenticate } = require('../lib/http');
const N = require('../lib/nutridb');
const P = require('../lib/portion');

module.exports = handler(async (req, res) => {
  allow(req, ['GET']);
  await authenticate(req);
  const q = queryOf(req);
  const name = P.clean(q.name, 120);
  if (!name) return send(res, 200, { match: null });
  const hit = N.lookup(name, P.clean(q.portion, 60) || null);
  return send(res, 200, { match: hit });
});
