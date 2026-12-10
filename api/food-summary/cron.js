'use strict';
/* GET /api/food-summary/cron  (dipanggil Vercel Cron setiap hari, lihat vercel.json)
   Senin: membuat ringkasan mingguan untuk minggu sebelumnya.
   Tanggal 1: membuat ringkasan bulanan untuk bulan sebelumnya.
   Hanya bisa dipanggil dengan header Authorization: Bearer <CRON_SECRET>. */
const { handler, allow, send } = require('../../lib/http');
const supa = require('../../lib/supa');
const S = require('../../lib/summary');

const MAX_USERS = 200;

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false, status: 503, msg: 'CRON_SECRET belum diisi di server.' };
  if (req.headers.authorization !== `Bearer ${secret}`) return { ok: false, status: 401, msg: 'Tidak diizinkan.' };
  return { ok: true };
}

async function usersWithLogs(period) {
  const r = await supa.rest(`/rest/v1/food_logs?select=user_id&date=gte.${period.start}&date=lte.${period.end}&limit=10000`, { service: true });
  if (!r.ok) throw new Error('gagal membaca food_logs');
  return [...new Set((r.json || []).map(x => x.user_id))].slice(0, MAX_USERS);
}

async function alreadyMade(userId, period) {
  const r = await supa.rest(`/rest/v1/food_summaries?select=id&user_id=eq.${userId}&period_type=eq.${period.type}&period_start=eq.${period.start}`, { service: true });
  return r.ok && (r.json || []).length > 0;
}

async function targetOf(userId) {
  const r = await supa.rest(`/rest/v1/hub_accounts?select=daily_kcal_target&user_id=eq.${userId}`, { service: true });
  const t = r.ok && r.json && r.json[0] ? Number(r.json[0].daily_kcal_target) : NaN;
  return Number.isFinite(t) && t >= 500 && t <= 10000 ? Math.round(t) : S.DEFAULT_TARGET_KCAL;
}

async function logsOf(userId, period) {
  const r = await supa.rest(
    `/rest/v1/food_logs?select=date,meal_type,food_items(food_name,calories,protein,carbs,fat)&user_id=eq.${userId}&date=gte.${period.start}&date=lte.${period.end}`,
    { service: true });
  if (!r.ok) throw new Error('gagal membaca catatan');
  return r.json || [];
}

async function saveSummary(userId, period, stats, out) {
  const r = await supa.rest('/rest/v1/food_summaries?on_conflict=user_id,period_type,period_start', {
    method: 'POST', service: true, prefer: 'resolution=ignore-duplicates,return=minimal',
    body: [{
      user_id: userId, period_type: period.type, period_start: period.start, period_end: period.end,
      stats, summary_text: out.text, highlights: out.highlights, suggestions: out.suggestions, source: out.source,
    }],
  });
  if (!r.ok) throw new Error('gagal menyimpan ringkasan');
}

async function runPeriod(type, today, report) {
  const period = S.periodFor(type, today);
  const users = await usersWithLogs(period);
  for (const userId of users) {
    try {
      if (await alreadyMade(userId, period)) { report.skipped++; continue; }
      const logs = await logsOf(userId, period);
      const stats = S.computeStats(logs, { targetKcal: await targetOf(userId) });
      if (!stats.days_logged) { report.skipped++; continue; }
      const out = await S.summarize({ type, period, stats });
      await saveSummary(userId, period, stats, out);
      report.created++;
    } catch (e) {
      report.failed++;
    }
  }
  report.periods.push({ type, start: period.start, end: period.end, users: users.length });
}

module.exports = handler(async (req, res) => {
  allow(req, ['GET']);
  const a = authorized(req);
  if (!a.ok) return send(res, a.status, { error: a.msg });

  const today = S.jakartaToday();
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
  const dayOfMonth = Number(today.slice(8, 10));
  const report = { today, created: 0, skipped: 0, failed: 0, periods: [] };

  if (weekday === 1) await runPeriod('week', today, report);
  if (dayOfMonth === 1) await runPeriod('month', today, report);
  return send(res, 200, report);
});
