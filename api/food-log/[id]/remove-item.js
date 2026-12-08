'use strict';
/* PATCH /api/food-log/:id/remove-item
   Body: { "item_id": "<uuid>" }  atau  { "food_name": "es teh" }
   Hanya item itu yang dihapus. Kalau itu item terakhir, catatan waktu makan yang kosong ikut dihapus (log_deleted: true). */
const { handler, allow, bodyOf, send } = require('../../../lib/http');
const { session } = require('../../../lib/api-common');
const { attachPhotoUrls } = require('../../../lib/supa');

module.exports = handler(async (req, res) => {
  allow(req, ['PATCH']);
  const { svc } = await session(req);
  const b = bodyOf(req);
  const out = await svc.removeItem(req.query && req.query.id, { itemId: b.item_id, name: b.food_name });
  if (out.log) await attachPhotoUrls([out.log]);
  return send(res, 200, out);
});
