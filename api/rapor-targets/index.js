'use strict';
/* GET  /api/rapor-targets  — target rapor milik saya (dan angka bawaan).
   PUT  /api/rapor-targets  — ubah target. Disimpan lewat fungsi database rapor_targets_save (dengan token pengguna).
   Hanya pemilik akun yang bisa mengubah targetnya. Partner membaca target lewat rapor. */
const { handler, allow, bodyOf, send } = require('../../lib/http');
const { session } = require('../../lib/api-common');
const supa = require('../../lib/supa');
const { ApiError } = require('../../lib/errors');
const R = require('../../lib/rapor');

module.exports = handler(async (req, res) => {
  allow(req, ['GET', 'PUT']);
  const { ctx } = await session(req);

  if (req.method === 'GET') {
    const r = await supa.rest(`/rest/v1/rapor_targets?select=targets&user_id=eq.${ctx.userId}&limit=1`, { token: ctx.token });
    if (!r.ok) throw new ApiError(502, 'Target belum bisa dimuat.');
    const saved = r.json && r.json[0] && r.json[0].targets ? r.json[0].targets : {};
    return send(res, 200, { targets: { ...R.DEFAULT_TARGETS, ...saved }, defaults: R.DEFAULT_TARGETS, limits: R.TARGET_LIMITS });
  }

  const body = bodyOf(req);
  const clean = R.cleanTargets(body.targets);
  const r = await supa.rest('/rest/v1/rpc/rapor_targets_save', { method: 'POST', body: { p_targets: clean }, token: ctx.token });
  if (!r.ok) throw new ApiError(400, (r.json && r.json.message) || 'Target tidak bisa disimpan.');
  return send(res, 200, { targets: { ...R.DEFAULT_TARGETS, ...clean } });
});
