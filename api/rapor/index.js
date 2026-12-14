'use strict';
/* GET /api/rapor?period=day|week|month[&prev=1][&owner=partner]
   - Periode berjalan dihitung langsung. Periode yang sudah lewat (prev=1) dibaca dari rapor tersimpan.
   - owner=partner membaca rapor pasangan yang sudah terhubung (aturan akses di database).
   Membaca dengan token pengguna, jadi aturan akses tetap berlaku. Tidak memanggil AI. */
const { handler, allow, queryOf, send } = require('../../lib/http');
const { session, myProfile } = require('../../lib/api-common');
const supa = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const S = require('../../lib/summary');
const { loadPeriod } = require('../../lib/rapor-data');
const targetsHandler = require('../../lib/rapor-targets');

function periodOf(type, prev) {
  const today = S.jakartaToday();
  if (type === 'day') {
    if (!prev) return { start: today, end: today };
    const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
    const y = d.toISOString().slice(0, 10);
    return { start: y, end: y };
  }
  return prev ? S.periodFor(type, today) : S.currentPeriod(type, today);
}

const periodHandler = handler(async (req, res) => {
  allow(req, ['GET']);
  const { ctx } = await session(req);
  const q = queryOf(req);
  const type = ['day', 'week', 'month'].includes(q.period) ? q.period : 'week';
  const prev = q.prev === '1';
  const period = periodOf(type, prev);

  let ownerId = ctx.userId;
  if (q.owner === 'partner') {
    const profile = await myProfile(ctx);
    if (!profile.partner_id) throw new ApiError(404, 'Partner belum terhubung. Hubungkan lewat halaman Akun.');
    ownerId = profile.partner_id;
  }

  // Periode yang sudah lewat: pakai rapor tersimpan (dibuat otomatis oleh cron).
  if (prev) {
    const sR = await supa.rest(
      `/rest/v1/rapor_snapshots?select=rapor&user_id=eq.${ownerId}&period_type=eq.${type}&period_start=eq.${period.start}`,
      { token: ctx.token });
    if (!sR.ok) throw new ApiError(502, 'Rapor belum bisa dimuat.');
    if (sR.json && sR.json[0]) return send(res, 200, { owner: ownerId === ctx.userId ? 'me' : 'partner', period: type, saved: true, ...sR.json[0].rapor });
    if (ownerId !== ctx.userId) throw new ApiError(404, 'Rapor partner untuk periode ini belum dibuat.');
  }

  if (ownerId !== ctx.userId) throw new ApiError(404, 'Rapor partner untuk periode berjalan dibuat setelah periode selesai.');
  const rapor = await loadPeriod({ userId: ownerId, from: period.start, to: period.end, auth: { token: ctx.token } });
  return send(res, 200, { owner: 'me', period: type, saved: false, ...rapor });
});

// ?kind=targets: target rapor (GET/PUT). Dipisah ke lib/rapor-targets.js.
module.exports = (req, res) => (queryOf(req).kind === 'targets' ? targetsHandler(req, res) : periodHandler(req, res));
