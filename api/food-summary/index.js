'use strict';
/* GET  /api/food-summary[?owner=partner]   ringkasan mingguan dan bulanan (milik sendiri atau partner)
   POST /api/food-summary  { type: "week" | "month" }   buat ringkasan periode berjalan sekarang (milik sendiri)
   GET membaca dengan token pengguna, jadi aturan akses di database (migrasi 008) tetap berlaku.
   POST menulis dengan kunci service, dan dibatasi sekali per 10 menit per jenis supaya pemakaian AI terkendali. */
const { handler, allow, bodyOf, queryOf, send } = require('../../lib/http');
const { session, myProfile } = require('../../lib/api-common');
const supa = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const S = require('../../lib/summary');
const backfillHandler = require('../../lib/food-backfill');

const COOLDOWN_MS = 10 * 60 * 1000;

async function generateNow(ctx, type) {
  const period = S.currentPeriod(type, S.jakartaToday());

  const recent = await supa.rest(
    `/rest/v1/food_summaries?select=created_at&user_id=eq.${ctx.userId}&period_type=eq.${type}&period_start=eq.${period.start}`,
    { service: true });
  const last = recent.ok && recent.json && recent.json[0] ? Date.parse(recent.json[0].created_at) : 0;
  if (last && Date.now() - last < COOLDOWN_MS) {
    return { ok: true, reused: true, message: 'Ringkasan ini baru saja dibuat. Coba lagi beberapa menit lagi.' };
  }

  const logsR = await supa.rest(
    `/rest/v1/food_logs?select=date,meal_type,food_items(food_name,calories,protein,carbs,fat)&user_id=eq.${ctx.userId}&date=gte.${period.start}&date=lte.${period.end}`,
    { token: ctx.token });
  if (!logsR.ok) throw new ApiError(502, 'Catatan belum bisa dibaca.');
  const profile = await myProfile(ctx);
  const target = Number(profile.daily_kcal_target);
  const stats = S.computeStats(logsR.json || [], {
    targetKcal: Number.isFinite(target) && target >= 500 && target <= 10000 ? Math.round(target) : S.DEFAULT_TARGET_KCAL,
  });
  if (!stats.days_logged) throw new ApiError(400, 'Belum ada catatan makan untuk periode ini. Catat makanan dulu, lalu coba lagi.');

  const out = await S.summarize({ type, period, stats });
  const saved = await supa.rest('/rest/v1/food_summaries?on_conflict=user_id,period_type,period_start', {
    method: 'POST', service: true, prefer: 'resolution=merge-duplicates,return=minimal',
    body: [{
      user_id: ctx.userId, period_type: type, period_start: period.start, period_end: period.end,
      stats, summary_text: out.text, highlights: out.highlights, suggestions: out.suggestions, source: out.source,
      created_at: new Date().toISOString(),
    }],
  });
  if (!saved.ok) throw new ApiError(502, 'Ringkasan belum bisa disimpan.');
  return { ok: true, reused: false, source: out.source };
}

const summaryHandler = handler(async (req, res) => {
  allow(req, ['GET', 'POST']);
  const { ctx } = await session(req);

  if (req.method === 'POST') {
    const b = bodyOf(req);
    if (b.type !== 'week' && b.type !== 'month') throw new ApiError(400, 'Jenis harus week atau month.');
    return send(res, 200, await generateNow(ctx, b.type));
  }

  const q = queryOf(req);
  let ownerId = ctx.userId;
  if (q.owner === 'partner') {
    const profile = await myProfile(ctx);
    if (!profile.partner_id) throw new ApiError(404, 'Partner belum terhubung. Hubungkan lewat halaman Akun.');
    ownerId = profile.partner_id;
  }
  const r = await supa.rest(
    `/rest/v1/food_summaries?select=period_type,period_start,period_end,stats,summary_text,highlights,suggestions,source,created_at` +
    `&user_id=eq.${ownerId}&order=period_start.desc&limit=12`,
    { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Ringkasan belum bisa dimuat.');
  return send(res, 200, { owner: ownerId === ctx.userId ? 'me' : 'partner', summaries: r.json || [] });
});

// ?kind=backfill: isi gizi tambahan item lama (POST). Dipisah ke lib/food-backfill.js.
module.exports = (req, res) => (queryOf(req).kind === 'backfill' ? backfillHandler(req, res) : summaryHandler(req, res));
