'use strict';
/* GET    /api/food-log?date=YYYY-MM-DD | ?from=&to= [&owner=partner]   lihat catatan (milik sendiri atau pasangan)
   POST   /api/food-log                                                 catat makanan (form manual, atau teks/foto lewat AI)
   DELETE /api/food-log?date=YYYY-MM-DD                                 hapus satu hari penuh (hanya milik sendiri) */
const { handler, allow, bodyOf, queryOf, send, authenticate } = require('../../lib/http');
const { session, myProfile, uploader, tz, ai } = require('../../lib/api-common');
const { createEntry } = require('../../lib/actions');
const { attachPhotoUrls } = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const { runUpgradeAI } = require('../../lib/upgrade-ai');
const { parseDailyPlan } = require('../../lib/upgrade-planner');
const { assertDate } = require('../../lib/validate');
const P = require('../../lib/portion');

module.exports = handler(async (req, res) => {
  allow(req, ['GET', 'POST', 'DELETE']);
  const q = queryOf(req);
  let incomingBody = null;
  if (req.method === 'POST') {
    incomingBody = bodyOf(req);
    if (incomingBody.action === 'upgrade_daily_planner') {
      const ctx = await authenticate(req);
      return send(res, 200, await parseDailyPlan(ctx, incomingBody));
    }
  }
  const { ctx, svc } = await session(req);

  if (req.method === 'GET') {
    const today = P.nowInTz(tz()).date;
    let { from, to } = q;
    if (q.date) { from = q.date; to = q.date; }
    if (!from && !to) { from = today; to = today; }
    const profile = await myProfile(ctx);
    let ownerId;
    if (q.owner === 'partner') {
      if (!profile.partner_id) throw new ApiError(404, 'Pasangan belum terhubung. Hubungkan lewat halaman Akun.');
      ownerId = profile.partner_id;
    }
    const logs = await svc.list({ from, to, ownerId });
    await attachPhotoUrls(logs);
    return send(res, 200, { logs, owner: ownerId ? 'partner' : 'me', daily_target: profile.daily_kcal_target || 2000, from, to });
  }

  if (req.method === 'POST') {
    const requestBody = incomingBody || bodyOf(req);
    if (requestBody.action === 'upgrade_ai') return send(res, 200, await runUpgradeAI(ctx, requestBody));
    const out = await createEntry({ svc, ai, body: requestBody, userId: ctx.userId, uploadPhoto: uploader(), tz: tz() });
    await attachPhotoUrls([out.log]);
    return send(res, 201, out);
  }

  // DELETE: satu hari penuh
  assertDate(q.date, 'date');
  return send(res, 200, await svc.deleteDay(q.date));
});

module.exports.config = { api: { bodyParser: { sizeLimit: '4.5mb' } } };
