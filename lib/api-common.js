'use strict';
const supa = require('./supa');
const ai = require('./ai');
const { makeStore } = require('./store-supabase');
const { createService } = require('./foodlog');
const { authenticate } = require('./http');

const tz = () => process.env.APP_TZ || 'Asia/Jakarta';

/** Masuk (token dicek ke Supabase Auth) lalu siapkan layanan Food Log yang tunduk pada RLS milik pengguna. */
async function session(req) {
  const ctx = await authenticate(req);
  const svc = createService({ store: makeStore(ctx), ai, tz: tz(), userId: ctx.userId });
  return { ctx, svc };
}

async function myProfile(ctx) {
  const r = await supa.rest(`/rest/v1/hub_accounts?select=partner_id,daily_kcal_target,display_name&user_id=eq.${ctx.userId}`, { token: ctx.token });
  return r.ok && Array.isArray(r.json) && r.json[0] ? r.json[0] : { partner_id: null, daily_kcal_target: 2000, display_name: null };
}

const uploader = () => (supa.hasService() ? supa.uploadPhoto : null);

module.exports = { session, myProfile, uploader, tz, ai };
