'use strict';
/* POST /api/food-backfill — mengisi kolom gizi tambahan untuk item lama (90 hari terakhir) dari tabel makanan.
   Hanya item yang kolom tambahannya masih kosong, dan hanya kalau kecocokannya pasti (bukan tebakan kasar).
   Aman diulang. Membaca dengan token pengguna, sehingga hanya catatan milik sendiri yang tersentuh. */
const { handler, allow, send } = require('../../lib/http');
const { session } = require('../../lib/api-common');
const supa = require('../../lib/supa');
const N = require('../../lib/nutridb');
const S = require('../../lib/summary');

const MAX_ITEMS = 300;

module.exports = handler(async (req, res) => {
  allow(req, ['POST']);
  const { ctx } = await session(req);

  const d = new Date(S.jakartaToday() + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 90);
  const from = d.toISOString().slice(0, 10);

  const logsR = await supa.rest(`/rest/v1/food_logs?select=id&date=gte.${from}&limit=500`, { token: ctx.token });
  if (!logsR.ok) return send(res, 200, { checked: 0, updated: 0 });
  const ids = (logsR.json || []).map(l => l.id).filter(Boolean);
  if (!ids.length) return send(res, 200, { checked: 0, updated: 0 });

  const itemsR = await supa.rest(
    `/rest/v1/food_items?select=id,food_name,portion,nutrients&log_id=in.(${ids.join(',')})&limit=${MAX_ITEMS}`,
    { token: ctx.token });
  if (!itemsR.ok) return send(res, 200, { checked: 0, updated: 0 });

  let checked = 0, updated = 0;
  for (const it of itemsR.json || []) {
    if (Object.keys(it.nutrients || {}).length) continue;
    checked++;
    const hit = N.lookup(it.food_name, it.portion);
    if (!hit || hit.review || hit.confidence !== 'exact' || !Object.keys(hit.nutrients || {}).length) continue;
    const u = await supa.rest(`/rest/v1/food_items?id=eq.${it.id}`, { method: 'PATCH', body: { nutrients: hit.nutrients }, token: ctx.token, prefer: 'return=minimal' });
    if (u.ok) updated++;
  }
  return send(res, 200, { checked, updated });
});
