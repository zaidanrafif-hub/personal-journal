'use strict';
/* GET /api/rapor?period=day|week|month[&prev=1][&owner=partner]
   - Periode berjalan dihitung langsung. Periode yang sudah lewat (prev=1) dibaca dari rapor tersimpan.
   - owner=partner membaca rapor pasangan yang sudah terhubung (aturan akses di database).
   Membaca dengan token pengguna, jadi aturan akses tetap berlaku. Tidak memanggil AI. */
const { handler, allow, queryOf, bodyOf, send } = require('../../lib/http');
const { session, myProfile } = require('../../lib/api-common');
const supa = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const S = require('../../lib/summary');
const { loadPeriod, dataDays } = require('../../lib/rapor-data');
const targetsHandler = require('../../lib/rapor-targets');
const { draftAnalysis } = require('../../lib/rapor-analysis');
const C = require('../../lib/rapor-conditions');
const CI = require('../../lib/condition-info');
const { validDay } = require('../../lib/rapor-day');

function addDay(ymd, k) {
  const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k);
  return d.toISOString().slice(0, 10);
}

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

async function buildRapor(ctx, q) {
  const type = ['day', 'week', 'month'].includes(q.period) ? q.period : 'week';
  const prev = q.prev === '1';
  const period = periodOf(type, prev);

  let ownerId = ctx.userId;
  if (q.owner === 'partner') {
    const profile = await myProfile(ctx);
    if (!profile.partner_id) throw new ApiError(404, 'Partner belum terhubung. Hubungkan lewat halaman Akun.');
    ownerId = profile.partner_id;
  }

  // Harian dari kalender (tanggal lampau): pakai rapor tersimpan bila ada, kalau tidak dihitung langsung.
  if (q.date) {
    if (type !== 'day') throw new ApiError(400, 'Pilih tanggal hanya untuk rapor harian.');
    if (ownerId !== ctx.userId) throw new ApiError(404, 'Rapor partner untuk tanggal ini belum tersedia.');
    if (!validDay(q.date, S.jakartaToday())) throw new ApiError(400, 'Tanggal rapor tidak valid.');
    const sD = await supa.rest(
      `/rest/v1/rapor_snapshots?select=rapor&user_id=eq.${ownerId}&period_type=eq.day&period_start=eq.${q.date}`,
      { token: ctx.token });
    if (!sD.ok) throw new ApiError(502, 'Rapor belum bisa dimuat.');
    if (sD.json && sD.json[0]) return { owner: 'me', period: 'day', saved: true, ...sD.json[0].rapor };
    const live = await loadPeriod({ userId: ownerId, from: q.date, to: q.date, auth: { token: ctx.token } });
    return { owner: 'me', period: 'day', saved: false, ...live };
  }

  // Periode yang sudah lewat: pakai rapor tersimpan (dibuat otomatis oleh cron).
  if (prev) {
    const sR = await supa.rest(
      `/rest/v1/rapor_snapshots?select=rapor&user_id=eq.${ownerId}&period_type=eq.${type}&period_start=eq.${period.start}`,
      { token: ctx.token });
    if (!sR.ok) throw new ApiError(502, 'Rapor belum bisa dimuat.');
    if (sR.json && sR.json[0]) return { owner: ownerId === ctx.userId ? 'me' : 'partner', period: type, saved: true, ...sR.json[0].rapor };
    if (ownerId !== ctx.userId) throw new ApiError(404, 'Rapor partner untuk periode ini belum dibuat.');
  }

  if (ownerId !== ctx.userId) throw new ApiError(404, 'Rapor partner untuk periode berjalan dibuat setelah periode selesai.');
  const rapor = await loadPeriod({ userId: ownerId, from: period.start, to: period.end, auth: { token: ctx.token } });
  return { owner: 'me', period: type, saved: false, ...rapor };
}

const periodHandler = handler(async (req, res) => {
  allow(req, ['GET']);
  const { ctx } = await session(req);
  return send(res, 200, await buildRapor(ctx, queryOf(req)));
});

// POST ?kind=analysis: analisis singkat dari angka rapor (AI). Tidak disimpan.
const analysisHandler = handler(async (req, res) => {
  allow(req, ['POST']);
  const { ctx } = await session(req);
  const q = queryOf(req);
  const rapor = await buildRapor(ctx, q);
  // Kondisi dan fase haid hanya untuk pemilik. Rapor pasangan dianalisis tanpa keduanya.
  let extra = {};
  if (rapor.owner === 'me') {
    const type = ['day', 'week', 'month'].includes(q.period) ? q.period : 'week';
    const p = periodOf(type, q.prev === '1');
    extra = { conditions: await C.loadConditions(ctx), cycle: await C.cycleNotes(ctx, p.start, p.end), harian: await C.dailyTexts(ctx, p.start, p.end) };
  }
  return send(res, 200, await draftAnalysis(rapor, extra));
});

// ?kind=conditions: kondisi kesehatan saya (GET: kondisi + info; PUT: simpan kondisi; POST: buat info yang belum ada). ?kind=settings: pengaturan rapor saya (GET/PUT).
const conditionsHandler = handler(async (req, res) => {
  allow(req, ['GET', 'PUT', 'POST']);
  const { ctx } = await session(req);
  if (req.method === 'GET') {
    const conditions = await C.loadConditions(ctx);
    const notes = await CI.loadNotes(ctx);
    return send(res, 200, { conditions, notes });
  }
  if (req.method === 'POST') {
    // Buat info untuk kondisi yang belum punya info (paling banyak 10 per permintaan). Klien mengulang bila pending > 0.
    const conditions = await C.loadConditions(ctx);
    const r = await CI.ensureNotes(ctx, conditions.map(c => c.name));
    return send(res, 200, { notes: r.notes, created: r.created, pending: r.pending });
  }
  const b = bodyOf(req);
  return send(res, 200, { conditions: await C.saveConditions(ctx, b.conditions) });
});

const settingsHandler = handler(async (req, res) => {
  allow(req, ['GET', 'PUT']);
  const { ctx } = await session(req);
  if (req.method === 'GET') return send(res, 200, await C.getSettings(ctx));
  return send(res, 200, await C.saveSettings(ctx, bodyOf(req)));
});

// ?kind=history: riwayat rapor saya yang tersimpan (ringkasan, untuk grafik).
// ?kind=history&period=week&start=YYYY-MM-DD: satu rapor lengkap dari riwayat.
const historyHandler = handler(async (req, res) => {
  allow(req, ['GET']);
  const { ctx } = await session(req);
  const q = queryOf(req);
  let ownerId = ctx.userId;
  if (q.owner === 'partner') {
    const profile = await myProfile(ctx);
    if (!profile.partner_id) throw new ApiError(404, 'Partner belum terhubung. Hubungkan lewat halaman Akun.');
    ownerId = profile.partner_id;
  }
  const owner = ownerId === ctx.userId ? 'me' : 'partner';
  if (q.start) {
    const type = ['day', 'week', 'month'].includes(q.period) ? q.period : 'week';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(q.start)) throw new ApiError(400, 'Tanggal rapor tidak valid.');
    const r = await supa.rest(
      `/rest/v1/rapor_snapshots?select=rapor&user_id=eq.${ownerId}&period_type=eq.${type}&period_start=eq.${q.start}`,
      { token: ctx.token });
    if (!r.ok) throw new ApiError(502, 'Rapor belum bisa dimuat.');
    if (!(r.json && r.json[0])) throw new ApiError(404, 'Rapor untuk periode ini tidak ditemukan.');
    return send(res, 200, { owner, period: type, saved: true, ...r.json[0].rapor });
  }
  const r = await supa.rest(
    `/rest/v1/rapor_snapshots?select=period_type,period_start,period_end,rapor&user_id=eq.${ownerId}&order=period_start.desc&limit=60`,
    { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Riwayat rapor belum bisa dimuat.');
  const items = (r.json || []).map(x => {
    const rp = x.rapor || {};
    const comps = Array.isArray(rp.components) ? rp.components : Object.values(rp.components || {});
    return {
      period: x.period_type, start: x.period_start, end: x.period_end,
      overall: typeof rp.overall === 'number' ? rp.overall : null,
      status: rp.status || null,
      components: comps.map(c => ({ id: c.id, label: c.label, score: typeof c.score === 'number' ? c.score : null })),
    };
  });
  const today = S.jakartaToday();
  const data_days = await dataDays({ userId: ownerId, from: addDay(today, -62), to: today, auth: { token: ctx.token } });
  return send(res, 200, { owner, items, data_days });
});

// POST ?kind=backfill-days: buat atau perbarui rapor harian untuk hari lampau (sampai kemarin) yang punya catatan.
// Rapor selalu dihitung ulang dari catatan terbaru, jadi perubahan catatan lama ikut masuk.
// tetapi belum punya rapor tersimpan. Hanya untuk pemilik. Rapor yang sudah ada tidak diubah.
const backfillHandler = handler(async (req, res) => {
  allow(req, ['POST']);
  const { ctx } = await session(req);
  const days = Math.min(Math.max(Number(bodyOf(req).days) || 30, 1), 62);
  const today = S.jakartaToday();
  const from = addDay(today, -days), to = addDay(today, -1);
  const have = await supa.rest(
    `/rest/v1/rapor_snapshots?select=period_start&user_id=eq.${ctx.userId}&period_type=eq.day&period_start=gte.${from}&period_start=lte.${to}`,
    { token: ctx.token });
  if (!have.ok) throw new ApiError(502, 'Rapor belum bisa dimuat.');
  void have; // dibaca untuk memastikan akses; semua hari dihitung ulang
  const candidates = await dataDays({ userId: ctx.userId, from, to, auth: { token: ctx.token } });
  let created = 0, skipped = 0;
  for (const d of candidates) {
    const data = await loadPeriod({ userId: ctx.userId, from: d, to: d, auth: { token: ctx.token } });
    if (!data.coverage.food_days && !data.coverage.daily_days) { skipped++; continue; }
    const r = await supa.rest('/rest/v1/rapor_snapshots?on_conflict=user_id,period_type,period_start', {
      method: 'POST', service: true, prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{ user_id: ctx.userId, period_type: 'day', period_start: d, period_end: d, rapor: data }],
    });
    if (r.ok) created++; else skipped++;
  }
  return send(res, 200, { created, skipped, from, to });
});

// POST ?kind=save-day: simpan rapor harian untuk tanggal lampau yang dipilih dari kalender (hanya milik sendiri).
const saveDayHandler = handler(async (req, res) => {
  allow(req, ['POST']);
  const { ctx } = await session(req);
  const date = String(bodyOf(req).date || '');
  if (!validDay(date, S.jakartaToday())) throw new ApiError(400, 'Tanggal rapor tidak valid.');
  const data = await loadPeriod({ userId: ctx.userId, from: date, to: date, auth: { token: ctx.token } });
  if (!data.coverage.food_days && !data.coverage.daily_days) throw new ApiError(400, 'Belum ada catatan di tanggal ini, jadi rapor belum bisa dibuat.');
  const r = await supa.rest('/rest/v1/rapor_snapshots?on_conflict=user_id,period_type,period_start', {
    method: 'POST', service: true, prefer: 'resolution=merge-duplicates,return=minimal',
    body: [{ user_id: ctx.userId, period_type: 'day', period_start: date, period_end: date, rapor: data }],
  });
  if (!r.ok) throw new ApiError(502, 'Rapor belum bisa disimpan.');
  return send(res, 200, { saved: true, date });
});

// ?kind=targets: target rapor (GET/PUT). Dipisah ke lib/rapor-targets.js.
module.exports = (req, res) => {
  const kind = queryOf(req).kind;
  if (kind === 'targets') return targetsHandler(req, res);
  if (kind === 'analysis') return analysisHandler(req, res);
  if (kind === 'conditions') return conditionsHandler(req, res);
  if (kind === 'settings') return settingsHandler(req, res);
  if (kind === 'history') return historyHandler(req, res);
  if (kind === 'save-day') return saveDayHandler(req, res);
  if (kind === 'backfill-days') return backfillHandler(req, res);
  return periodHandler(req, res);
};
