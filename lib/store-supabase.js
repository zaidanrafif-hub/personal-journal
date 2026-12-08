'use strict';
/* Penyimpanan Food Log di Supabase (PostgREST).
   ctx = { userId, token } -> memakai token pengguna, jadi aturan RLS di database ikut berlaku.
   ctx = { userId, service: true } -> memakai kunci service (webhook WhatsApp); semua query TETAP difilter user_id. */
const supa = require('./supa');
const { ApiError } = require('./errors');
const { isUuid, isValidDate, MEALS } = require('./validate');

const SEL = 'select=*,food_items(*)';
const enc = encodeURIComponent;

function must(r, msg) {
  if (r.ok) return r.json;
  if (r.status === 401 || r.status === 403) throw new ApiError(403, 'Tidak punya akses ke data ini.');
  if (r.status === 404) throw new ApiError(404, 'Data tidak ditemukan.');
  if (r.status === 409) throw new ApiError(409, 'Sudah ada catatan untuk tanggal dan waktu makan itu. Tambahkan item ke catatan yang ada.');
  const detail = r.json && (r.json.message || r.json.error);
  throw new ApiError(502, msg + (detail ? ' (' + String(detail).slice(0, 120) + ')' : ''));
}

function makeStore(ctx, api = supa) {
  const call = (path, opts = {}) => api.rest(path, { ...opts, token: ctx.token, service: !!ctx.service });
  const me = ctx.userId;
  if (!isUuid(me)) throw new ApiError(401, 'Pengguna tidak valid.');

  return {
    async findLogs({ from, to, date, mealType, ownerId } = {}) {
      const owner = ownerId || me;
      if (!isUuid(owner)) throw new ApiError(400, 'Pemilik tidak valid.');
      if (ctx.service && owner !== me) throw new ApiError(403, 'Tidak punya akses ke data ini.');
      let q = `/rest/v1/food_logs?${SEL}&user_id=eq.${owner}`;
      if (date) { if (!isValidDate(date)) throw new ApiError(400, 'Tanggal tidak valid.'); q += `&date=eq.${date}`; }
      if (from) { if (!isValidDate(from)) throw new ApiError(400, 'Tanggal tidak valid.'); q += `&date=gte.${from}`; }
      if (to) { if (!isValidDate(to)) throw new ApiError(400, 'Tanggal tidak valid.'); q += `&date=lte.${to}`; }
      if (mealType) { if (!MEALS.includes(mealType)) throw new ApiError(400, 'meal_type tidak valid.'); q += `&meal_type=eq.${mealType}`; }
      q += '&order=date.asc,created_at.asc';
      return must(await call(q), 'Gagal membaca catatan.') || [];
    },

    async getLog(id) {
      if (!isUuid(id)) throw new ApiError(400, 'id tidak valid.');
      const rows = must(await call(`/rest/v1/food_logs?${SEL}&id=eq.${id}&user_id=eq.${me}`), 'Gagal membaca catatan.');
      return (rows && rows[0]) || null;
    },

    async insertLog(row) {
      const rows = must(await call('/rest/v1/food_logs', { method: 'POST', prefer: 'return=representation', body: { ...row, user_id: me } }), 'Gagal menyimpan catatan.');
      return rows[0];
    },

    async updateLog(id, patch) {
      if (!isUuid(id)) throw new ApiError(400, 'id tidak valid.');
      const rows = must(await call(`/rest/v1/food_logs?id=eq.${id}&user_id=eq.${me}`, { method: 'PATCH', prefer: 'return=representation', body: patch }), 'Gagal mengubah catatan.');
      return (rows && rows[0]) || null;
    },

    async deleteLog(id) {
      if (!isUuid(id)) throw new ApiError(400, 'id tidak valid.');
      const rows = must(await call(`/rest/v1/food_logs?id=eq.${id}&user_id=eq.${me}`, { method: 'DELETE', prefer: 'return=representation' }), 'Gagal menghapus catatan.');
      return (rows || []).length;
    },

    async deleteLogsByDate(date) {
      if (!isValidDate(date)) throw new ApiError(400, 'Tanggal tidak valid.');
      const rows = must(await call(`/rest/v1/food_logs?date=eq.${date}&user_id=eq.${me}`, { method: 'DELETE', prefer: 'return=representation' }), 'Gagal menghapus catatan.');
      return (rows || []).length;
    },

    async insertItems(logId, rows) {
      if (!isUuid(logId)) throw new ApiError(400, 'id tidak valid.');
      if (!rows.length) return [];
      return must(await call('/rest/v1/food_items', { method: 'POST', prefer: 'return=representation', body: rows.map(r => ({ ...r, log_id: logId })) }), 'Gagal menyimpan item.');
    },

    async updateItem(logId, itemId, patch) {
      if (!isUuid(logId) || !isUuid(itemId)) throw new ApiError(400, 'id tidak valid.');
      const rows = must(await call(`/rest/v1/food_items?id=eq.${itemId}&log_id=eq.${logId}`, { method: 'PATCH', prefer: 'return=representation', body: patch }), 'Gagal mengubah item.');
      return (rows && rows[0]) || null;
    },

    async deleteItem(logId, itemId) {
      if (!isUuid(logId) || !isUuid(itemId)) throw new ApiError(400, 'id tidak valid.');
      const rows = must(await call(`/rest/v1/food_items?id=eq.${itemId}&log_id=eq.${logId}`, { method: 'DELETE', prefer: 'return=representation' }), 'Gagal menghapus item.');
      return (rows || []).length;
    },
  };
}

module.exports = { makeStore, enc };
