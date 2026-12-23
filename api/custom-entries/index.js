'use strict';
/* GET  /api/custom-entries?module_id=<uuid>&date=YYYY-MM-DD   isian sendiri untuk satu hari
   GET  /api/custom-entries?from=YYYY-MM-DD&to=YYYY-MM-DD        isian sendiri semua modul dalam rentang (untuk rekap)
   GET  /api/custom-entries?module_id=<uuid>&date=YYYY-MM-DD&owner=partner   isian pasangan (hanya lihat)
   POST /api/custom-entries   { module_id, date, data }         simpan isian (divalidasi di database, migrasi 007)
   POST /api/custom-entries?kind=parse   { text }               draf form harian dari catatan bebas (AI, belum disimpan)
   Dibaca dan ditulis dengan token pengguna, jadi aturan akses di database tetap berlaku. */
const { handler, allow, bodyOf, queryOf, send, authenticate } = require('../../lib/http');
const supa = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const { assertDate } = require('../../lib/validate');
const { draftDaily } = require('../../lib/daily-parse');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Isian harian pasangan (hanya lihat). Berlaku hanya kalau kalian sudah saling terhubung.
// Fase haid disaring kecuali pemiliknya sendiri mengaktifkan izinnya (share_haid).
async function partnerEntry(ctx, moduleId, date) {
  const st = await supa.rest('/rest/v1/rpc/partner_status', { method: 'POST', token: ctx.token, body: {} });
  if (!st.ok || !st.json || st.json.status !== 'linked') throw new ApiError(404, 'Pasangan belum terhubung.');
  const me = await supa.rest(`/rest/v1/hub_accounts?select=partner_id&user_id=eq.${ctx.userId}`, { token: ctx.token });
  const partnerId = me.ok && me.json && me.json[0] && me.json[0].partner_id;
  if (!partnerId) throw new ApiError(404, 'Pasangan belum terhubung.');
  const r = await supa.rest(
    `/rest/v1/custom_module_entries?select=entry_date,data,updated_at&module_id=eq.${moduleId}&user_id=eq.${partnerId}&entry_date=eq.${date}`,
    { token: ctx.token });
  if (!r.ok) throw new ApiError(502, 'Isian pasangan belum bisa dimuat.');
  const data = Object.assign({}, (r.json && r.json[0] && r.json[0].data) || {});
  if (!st.json.share_haid) delete data.fase_haid;
  return { date, owner: 'partner', data };
}

module.exports = handler(async (req, res) => {
  allow(req, ['GET', 'POST']);
  const ctx = await authenticate(req);

  if (req.method === 'GET') {
    const q = queryOf(req);
    // Rentang tanggal untuk rekap: isian semua modul milik sendiri.
    if (q.from !== undefined || q.to !== undefined) {
      assertDate(q.from, 'from'); assertDate(q.to, 'to');
      if (q.from > q.to || (Date.parse(q.to) - Date.parse(q.from)) / 86400000 > 62) throw new ApiError(400, 'Rentang tanggal maksimal 62 hari.');
      const r = await supa.rest(
        `/rest/v1/custom_module_entries?select=module_id,entry_date,data&entry_date=gte.${q.from}&entry_date=lte.${q.to}&order=entry_date.asc&limit=5000`,
        { token: ctx.token });
      if (!r.ok) throw new ApiError(502, 'Rekap belum bisa dimuat.');
      return send(res, 200, { from: q.from, to: q.to, entries: r.json || [] });
    }
    if (!UUID.test(q.module_id || '')) throw new ApiError(400, 'Modul tidak valid.');
    assertDate(q.date);
    if (q.owner === 'partner') return send(res, 200, await partnerEntry(ctx, q.module_id, q.date));
    const r = await supa.rest(
      `/rest/v1/custom_module_entries?select=entry_date,data,updated_at&module_id=eq.${q.module_id}&entry_date=eq.${q.date}`,
      { token: ctx.token });
    if (!r.ok) throw new ApiError(502, 'Isian belum bisa dimuat.');
    return send(res, 200, { date: q.date, data: (r.json && r.json[0] && r.json[0].data) || {} });
  }

  // POST ?kind=parse: susun draf form harian dari catatan bebas. Tidak menyimpan apa pun.
  if (queryOf(req).kind === 'parse') {
    const pb = bodyOf(req);
    return send(res, 200, await draftDaily(pb.text, pb.image));
  }

  const b = bodyOf(req);
  if (!UUID.test(b.module_id || '')) throw new ApiError(400, 'Modul tidak valid.');
  assertDate(b.date);
  if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data)) throw new ApiError(400, 'Isian tidak valid.');
  const r = await supa.rest('/rest/v1/rpc/custom_entry_save', {
    method: 'POST', token: ctx.token,
    body: { p_module_id: b.module_id, p_date: b.date, p_data: b.data },
  });
  if (!r.ok) {
    const msg = r.json && typeof r.json === 'object' && r.json.message ? r.json.message : 'Isian belum bisa disimpan.';
    const denied = r.json && r.json.code === '42501';
    throw new ApiError(denied ? 403 : 400, msg);
  }
  return send(res, 200, { ok: true });
});
