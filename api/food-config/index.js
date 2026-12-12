'use strict';
/* GET /api/food-config — waktu makan dari Admin (label dan urutan) untuk Food Log.
   Butuh login: fungsi database hanya untuk pengguna masuk. Hanya empat kunci yang dikenal server yang dikirim. */
const { handler, allow, send } = require('../../lib/http');
const { session } = require('../../lib/api-common');
const supa = require('../../lib/supa');

const KNOWN = ['breakfast', 'lunch', 'dinner', 'snack'];

module.exports = handler(async (req, res) => {
  allow(req, ['GET']);
  const { ctx } = await session(req);
  const r = await supa.rest('/rest/v1/rpc/food_config_get', { method: 'POST', body: {}, token: ctx.token });
  const cfg = r.ok && r.json ? r.json : {};
  const meal_types = (Array.isArray(cfg.meal_types) ? cfg.meal_types : []).filter(m => KNOWN.includes(m.key));
  send(res, 200, { meal_types, nutrients: Array.isArray(cfg.nutrients) ? cfg.nutrients : [] });
});
