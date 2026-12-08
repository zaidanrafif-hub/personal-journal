'use strict';
/* PATCH /api/food-log/:id/add-item
   Body: { "item": { food_name, portion, calories, ... } }  atau  { "items": [...] }  atau  { "text": "es teh" } (kalori diperkirakan AI) */
const { handler, allow, bodyOf, send } = require('../../../lib/http');
const { session, ai } = require('../../../lib/api-common');
const { addItemEntry } = require('../../../lib/actions');
const { attachPhotoUrls } = require('../../../lib/supa');

module.exports = handler(async (req, res) => {
  allow(req, ['PATCH']);
  const { svc } = await session(req);
  const out = await addItemEntry({ svc, ai, logId: req.query && req.query.id, body: bodyOf(req) });
  await attachPhotoUrls([out.log]);
  return send(res, 200, out);
});
