'use strict';
/* Backend tiruan untuk pengujian: meniru PostgREST/Auth/Storage Supabase, Graph API WhatsApp, dan Gemini lewat global.fetch.
   Aturan akses meniru RLS di 005_foodlog_hub.sql (pemilik penuh; pasangan hanya lihat jika saling terhubung). */
const crypto = require('crypto');

const SUPA = 'https://xmbzsmynoqosfjwoiuyu.supabase.co';
const uuid = () => crypto.randomUUID();
const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function createBackend() {
  const db = { food_logs: [], food_items: [], hub_accounts: [], wa_messages: [] };
  const tokens = new Map();           // token -> {id,email}
  const sent = [];                    // pesan WhatsApp keluar
  const storage = new Map();          // path -> {bytes, type}
  const calls = [];                   // semua permintaan (untuk pemeriksaan)
  const gemini = { queue: [], seen: [] };
  const media = new Map();            // mediaId -> {bytes, mime}
  let tick = 0;
  const t0 = Date.now();
  // Waktu nyata (supaya filter "1 jam terakhir" bekerja) tetapi selalu naik satu milidetik tiap panggilan.
  const stamp = () => new Date(t0 + tick++).toISOString();

  const addUser = (email, over = {}) => {
    const id = uuid(), token = 'tok-' + id.slice(0, 8);
    tokens.set(token, { id, email });
    db.hub_accounts.push({ user_id: id, display_name: email.split('@')[0], daily_kcal_target: 2000, partner_id: null, wa_number: null, wa_link_code: null, wa_link_expires: null, ...over });
    return { id, email, token };
  };
  const link = (x, y) => { db.hub_accounts.find(a => a.user_id === x.id).partner_id = y.id; };
  const partnersMutual = (me, other) => {
    const a = db.hub_accounts.find(r => r.user_id === me), b = db.hub_accounts.find(r => r.user_id === other);
    return !!(a && b && a.partner_id === other && b.partner_id === me);
  };

  function filters(params) {
    const out = [];
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      const m = v.match(/^(eq|gte|lte|gt|lt)\.(.*)$/); if (!m) throw new Error('filter tidak didukung: ' + k + '=' + v);
      out.push([k, m[1], m[2]]);
    }
    return out;
  }
  const test = (row, fs) => fs.every(([k, op, val]) => {
    const x = String(row[k] ?? '');
    return op === 'eq' ? x === val : op === 'gte' ? x >= val : op === 'lte' ? x <= val : op === 'gt' ? x > val : x < val;
  });

  function visible(table, me, svc) {
    if (svc) return db[table];
    if (table === 'food_logs') return db.food_logs.filter(l => l.user_id === me || partnersMutual(me, l.user_id));
    if (table === 'food_items') return db.food_items.filter(i => { const l = db.food_logs.find(x => x.id === i.log_id); return l && (l.user_id === me || partnersMutual(me, l.user_id)); });
    if (table === 'hub_accounts') return db.hub_accounts.filter(a => a.user_id === me);
    return []; // wa_messages: tanpa kebijakan = tidak terlihat
  }
  const writable = (table, row, me, svc) => {
    if (svc) return true;
    if (table === 'food_logs') return row.user_id === me;
    if (table === 'food_items') { const l = db.food_logs.find(x => x.id === row.log_id); return !!l && l.user_id === me; }
    if (table === 'hub_accounts') return row.user_id === me;
    return false;
  };

  function rest(method, url, headers, body) {
    const u = new URL(url), table = u.pathname.replace('/rest/v1/', '');
    if (!(table in db)) return json(404, { message: 'tabel tidak ada' });
    const auth = headers.Authorization || '', svc = headers.apikey === 'service-test' && !auth;
    const tk = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : null;
    if (!svc && !tk) return json(401, { message: 'JWT tidak valid' });
    const me = tk && tk.id, fs = filters(u.searchParams), prefer = headers.Prefer || '';
    const wantRep = /return=representation/.test(prefer);
    const embed = (u.searchParams.get('select') || '').includes('food_items(');

    if (method === 'GET') {
      let rows = visible(table, me, svc).filter(r => test(r, fs)).map(r => ({ ...r }));
      const ord = u.searchParams.get('order');
      if (ord) rows.sort((a, b) => { for (const part of ord.split(',')) { const [c, d] = part.split('.'); const x = String(a[c] ?? ''), y = String(b[c] ?? ''); if (x !== y) return (x < y ? -1 : 1) * (d === 'desc' ? -1 : 1); } return 0; });
      const lim = Number(u.searchParams.get('limit')); if (lim) rows = rows.slice(0, lim);
      if (embed) rows = rows.map(r => ({ ...r, food_items: visible('food_items', me, svc).filter(i => i.log_id === r.id).map(i => ({ ...i })) }));
      return json(200, rows);
    }
    if (method === 'POST') {
      const inputs = Array.isArray(body) ? body : [body], made = [];
      for (const raw of inputs) {
        const row = { id: uuid(), created_at: stamp(), updated_at: stamp(), ...raw };
        if (table === 'food_logs') {
          if (!['breakfast', 'lunch', 'dinner', 'snack'].includes(row.meal_type)) return json(400, { message: 'meal_type' });
          if (db.food_logs.some(l => l.user_id === row.user_id && l.date === row.date && l.meal_type === row.meal_type)) return json(409, { code: '23505', message: 'duplikat' });
          row.source = row.source || 'app'; row.needs_review = !!row.needs_review;
        }
        if (table === 'food_items') { row.sort_order ??= 0; row.needs_review = !!row.needs_review; if (!(row.calories >= 0 && row.calories <= 20000)) return json(400, { message: 'kalori' }); }
        if (table === 'wa_messages') {
          if (db.wa_messages.some(m => m.message_id === row.message_id)) { if (/ignore-duplicates/.test(prefer)) continue; return json(409, { code: '23505' }); }
        }
        if (!writable(table, row, me, svc)) return json(403, { message: 'RLS: baris baru melanggar kebijakan' });
        db[table].push(row); made.push(row);
      }
      return wantRep ? json(201, made.map(r => ({ ...r }))) : json(201);
    }
    if (method === 'PATCH' || method === 'DELETE') {
      const rows = visible(table, me, svc).filter(r => test(r, fs) && writable(table, r, me, svc));
      if (method === 'PATCH') {
        for (const r of rows) {
          if (table === 'hub_accounts' && !svc && Object.keys(body).some(k => !['display_name', 'daily_kcal_target'].includes(k))) return json(403, { message: 'permission denied for column' });
          if (table === 'food_logs') {
            if (body.meal_type !== undefined && !['breakfast', 'lunch', 'dinner', 'snack'].includes(body.meal_type)) return json(400, { message: 'meal_type' });
            const next = { ...r, ...body };
            if (db.food_logs.some(l => l !== r && l.user_id === next.user_id && l.date === next.date && l.meal_type === next.meal_type)) return json(409, { code: '23505', message: 'duplikat' });
          }
          Object.assign(r, body, { updated_at: stamp() });
        }
        return wantRep ? json(200, rows.map(r => ({ ...r }))) : json(204);
      }
      const gone = rows.map(r => ({ ...r }));
      db[table] = db[table].filter(r => !rows.includes(r));
      if (table === 'food_logs') db.food_items = db.food_items.filter(i => db.food_logs.some(l => l.id === i.log_id));
      return wantRep ? json(200, gone) : json(204);
    }
    return json(405, {});
  }

  async function fakeFetch(input, init = {}) {
    const url = typeof input === 'string' ? input : input.url, method = (init.method || 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries(init.headers || {}));
    let body = init.body;
    if (typeof body === 'string' && (headers['Content-Type'] || '').includes('json')) body = JSON.parse(body);
    calls.push({ method, url, headers, body });

    if (url.startsWith(SUPA + '/auth/v1/user')) {
      const t = (headers.Authorization || '').replace('Bearer ', ''), u = tokens.get(t);
      return u ? json(200, { id: u.id, email: u.email }) : json(401, { msg: 'invalid' });
    }
    if (url.startsWith(SUPA + '/rest/v1/')) return rest(method, url, headers, body);
    if (url.startsWith(SUPA + '/storage/v1/object/sign/food-photos/')) {
      const p = decodeURIComponent(url.replace(SUPA + '/storage/v1/object/sign/food-photos/', ''));
      return storage.has(p) ? json(200, { signedURL: `/object/sign/food-photos/${p}?token=abc` }) : json(404, { error: 'tidak ada' });
    }
    if (url.startsWith(SUPA + '/storage/v1/object/food-photos/')) {
      const p = decodeURIComponent(url.replace(SUPA + '/storage/v1/object/food-photos/', ''));
      storage.set(p, { bytes: Buffer.from(body), type: headers['Content-Type'] });
      return json(200, { Key: 'food-photos/' + p });
    }
    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      gemini.seen.push({ url, headers, body });
      const next = gemini.queue.shift();
      if (!next) return json(500, { error: 'tidak ada jawaban disiapkan' });
      if (typeof next === 'number') return json(next, { error: 'x' });
      return json(200, { candidates: [{ content: { parts: [{ text: typeof next === 'string' ? next : JSON.stringify(next) }] } }] });
    }
    if (url.startsWith('https://graph.facebook.com/')) {
      const path = url.replace(/^https:\/\/graph\.facebook\.com\/[^/]+\//, '');
      if (method === 'POST' && path.endsWith('/messages')) { sent.push({ to: body.to, text: body.text.body, auth: headers.Authorization }); return json(200, { messages: [{ id: 'wamid.x' }] }); }
      if (method === 'GET' && media.has(path)) { const m = media.get(path); return json(200, { url: 'https://lookaside.fbsbx.com/' + path, mime_type: m.mime, file_size: m.bytes.length }); }
    }
    if (url.startsWith('https://lookaside.fbsbx.com/')) {
      const m = media.get(url.replace('https://lookaside.fbsbx.com/', ''));
      return m ? new Response(m.bytes, { status: 200, headers: { 'Content-Type': m.mime } }) : json(404, {});
    }
    throw new Error('fetch tidak ditangani: ' + method + ' ' + url);
  }

  return { db, tokens, sent, storage, calls, gemini, media, addUser, link, fakeFetch, install() { this._orig = global.fetch; global.fetch = fakeFetch; }, uninstall() { global.fetch = this._orig; } };
}

/* req/res tiruan untuk memanggil handler fungsi Vercel */
function call(handler, { method = 'GET', token, query = {}, body, headers = {}, raw } = {}) {
  const { Readable } = require('stream');
  const h = { ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers };
  let req;
  if (raw !== undefined) { req = Readable.from([Buffer.from(raw)]); }
  else req = {};
  Object.assign(req, { method, headers: h, query, url: '/x?' + new URLSearchParams(query).toString(), body });
  return new Promise((resolve, reject) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(data) { let j = null; try { j = JSON.parse(data); } catch (e) { /* teks biasa */ } resolve({ status: this.statusCode, json: j, text: data, headers: this.headers }); } };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

module.exports = { createBackend, call, SUPA };
