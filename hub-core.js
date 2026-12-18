'use strict';
/* Inti bersama hub dan Food Log: masuk (Supabase Auth), memanggil API, pembantu DOM.
   Sesi disimpan dengan kunci dan bentuk yang sama seperti cloud.js milik aplikasi Keuangan,
   jadi satu kali masuk berlaku untuk semua modul. */
const Hub = (() => {
  const cfg = window.PJ_CONFIG || {};
  const base = String(cfg.url || '').replace(/\/+$/, '');
  const SK = 'pj_cloud_session', TZ = 'Asia/Jakarta';

  /* ---------- DOM ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const ICONS = {
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1"/>',
    fork: '<path d="M7 3v8a2 2 0 0 0 2 2h0V21"/><path d="M5 3v6"/><path d="M9 3v6"/><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7 0 2 1.2 3 3.5 3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    next: '<path d="m9 6 6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    pencil: '<path d="m4 20 4-1 11-11-3-3L5 16z"/>',
    sparkle: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  };
  const icon = (name, extra = '') => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic ' + extra); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ''; // string ikon statis di atas, tidak pernah berisi data pengguna
    return s;
  };
  /* Logo = kotak 2x2: tiap kotak satu modul (ungu Keuangan, hijau Food Log, sisanya menunggu). */
  const logoMark = () => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<rect x="2.75" y="2.75" width="13" height="13" rx="5" fill="#5B2EE0"/><rect x="16.25" y="2.75" width="13" height="13" rx="5" fill="#2FA56E"/><rect x="2.75" y="16.25" width="13" height="13" rx="5" fill="#F2B233"/><rect x="16.25" y="16.25" width="13" height="13" rx="5" fill="#EE6B7B"/><circle cx="7.4" cy="8.2" r="1.25" fill="#F6F3FE"/><circle cx="11.1" cy="8.2" r="1.25" fill="#F6F3FE"/><path d="M6.6 10.9 Q9.25 13.4 11.9 10.9" stroke="#F6F3FE" stroke-width="1.15" fill="none" stroke-linecap="round"/>';
    return s;
  };

  let toastTimer = null;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status' }); document.body.append(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
  }

  /* ---------- tanggal (zona Jakarta) ---------- */
  const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmtD = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = parseD(s); d.setUTCDate(d.getUTCDate() + n); return fmtD(d); };
  const kcal = n => Math.round(Number(n) || 0).toLocaleString('id-ID');

  /* ---------- sesi ---------- */
  const getS = () => { try { return JSON.parse(localStorage.getItem(SK)); } catch (e) { return null; } };
  const putS = s => { try { s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); } catch (e) { /* penyimpanan diblokir */ } };
  const enabled = () => !!(base && cfg.anonKey);

  async function sb(path, { method = 'GET', body, token, prefer } = {}) {
    const hd = { apikey: cfg.anonKey, 'Content-Type': 'application/json' };
    const bearer = token || (/^eyJ/.test(cfg.anonKey) ? cfg.anonKey : null);
    if (bearer) hd.Authorization = 'Bearer ' + bearer;
    if (prefer) hd.Prefer = prefer;
    const r = await fetch(base + path, { method, headers: hd, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null; try { json = await r.json(); } catch (e) { /* respons kosong */ }
    return { ok: r.ok, status: r.status, json };
  }
  const toSession = (r, old) => ({
    access_token: r.access_token, refresh_token: r.refresh_token || (old && old.refresh_token),
    expires_at: Date.now() + ((r.expires_in || 3600) - 60) * 1000,
    user: { id: (r.user && r.user.id) || (old && old.user.id), email: (((r.user && r.user.email) || (old && old.user.email)) || '').toLowerCase() },
  });
  function authMsg(r) {
    const t = JSON.stringify(r.json || {}).toLowerCase();
    if (/invalid login|invalid_credentials|invalid_grant/.test(t)) return 'Email atau kata sandi salah.';
    if (/not confirmed|email_not_confirmed/.test(t)) return 'Email belum dikonfirmasi. Buka kotak masuk emailmu.';
    if (/already registered|user_already_exists/.test(t)) return 'Email sudah terdaftar. Pilih Masuk.';
    if (/weak|at least/.test(t)) return 'Kata sandi terlalu lemah. Pakai minimal 6 karakter.';
    if (r.status === 429 || /rate/.test(t)) return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
    return 'Tidak bisa terhubung ke akun (kode ' + r.status + ').';
  }
  async function token() {
    let s = getS(); if (!s) return null;
    if (Date.now() < s.expires_at) return s;
    try {
      const r = await sb('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
      if (!r.ok) { if (r.status === 400 || r.status === 401) putS(null); return null; }
      s = toSession(r.json, s); putS(s); return s;
    } catch (e) { return s; /* offline: pakai sesi tersimpan */ }
  }
  async function login(email, pw) {
    try {
      const r = await sb('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: pw } });
      if (!r.ok) return { msg: authMsg(r) };
      const s = toSession(r.json); putS(s); try { sessionStorage.setItem('pj_session', s.user.email); } catch (e) { /* abaikan */ }
      return { ok: true, session: s };
    } catch (e) { return { msg: 'Tidak bisa terhubung. Periksa koneksi internet.' }; }
  }
  async function signup(email, pw) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { msg: 'Masukkan alamat email yang valid.' };
    if (pw.length < 6) return { msg: 'Kata sandi minimal 6 karakter.' };
    try {
      const r = await sb('/auth/v1/signup', { method: 'POST', body: { email, password: pw } });
      if (!r.ok) return { msg: authMsg(r) };
      if (r.json && r.json.access_token) { const s = toSession(r.json); putS(s); try { sessionStorage.setItem('pj_session', s.user.email); } catch (e) { /* abaikan */ } return { ok: true, session: s }; }
      return { msg: 'Akun dibuat. Buka email konfirmasi, lalu pilih Masuk.' };
    } catch (e) { return { msg: 'Tidak bisa terhubung. Periksa koneksi internet.' }; }
  }
  async function recover(email) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { msg: 'Masukkan alamat email yang valid.' };
    try {
      const r = await sb('/auth/v1/recover', { method: 'POST', body: { email } });
      if (!r.ok && r.status === 429) return { msg: 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.' };
      return { ok: true };
    } catch (e) { return { msg: 'Tidak bisa terhubung. Periksa koneksi internet.' }; }
  }
  async function setNewPassword(token, pw) {
    if (pw.length < 6) return { msg: 'Kata sandi kurang dari 6 karakter. Pakai minimal 6 karakter.' };
    try {
      const r = await sb('/auth/v1/user', { method: 'PUT', body: { password: pw }, token });
      if (!r.ok) return { msg: authMsg(r) };
      return { ok: true };
    } catch (e) { return { msg: 'Tidak bisa terhubung. Periksa koneksi internet.' }; }
  }
  async function signOut() {
    const s = getS(); putS(null);
    try { sessionStorage.removeItem('pj_session'); } catch (e) { /* abaikan */ }
    if (s && enabled()) { try { await sb('/auth/v1/logout', { method: 'POST', token: s.access_token }); } catch (e) { /* abaikan */ } }
  }
  const session = async () => token();

  /* Panggilan ke Supabase atas nama pengguna (aturan RLS di database yang berlaku). */
  async function user(path, opts = {}) {
    const s = await token(); if (!s) throw new Error('Sesi habis. Masuk lagi.');
    return sb(path, { ...opts, token: s.access_token });
  }
  const rpc = (name, args = {}) => user('/rest/v1/rpc/' + name, { method: 'POST', body: args });

  /* Panggilan ke API Food Log (fungsi server di /api). */
  // Permintaan yang menggantung (HP pindah jaringan, server lambat) dihentikan setelah 20 detik,
  // supaya indikator loading tidak berputar terus dan pengguna bisa mencoba lagi.
  function fetchT(url, opts = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    return fetch(url, { ...opts, signal: ctl.signal }).finally(() => clearTimeout(t));
  }
  async function api(path, { method = 'GET', body } = {}) {
    let s = await token(); if (!s) { location.href = '/'; throw new Error('Sesi habis. Masuk lagi.'); }
    const call = tk => fetchT(path, { method, headers: { Authorization: 'Bearer ' + tk, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    let r;
    try { r = await call(s.access_token); } catch (e) { throw new Error('Koneksi terputus atau terlalu lama. Periksa internet, lalu coba lagi.'); }
    if (r.status === 401) { // coba perbarui sesi sekali
      s.expires_at = 0; putS(s); s = await token();
      if (!s) { location.href = '/'; throw new Error('Sesi habis. Masuk lagi.'); }
      try { r = await call(s.access_token); } catch (e) { throw new Error('Tidak bisa terhubung ke server.'); }
    }
    let json = null; try { json = await r.json(); } catch (e) { /* kosong */ }
    if (!r.ok) throw Object.assign(new Error((json && json.error) || 'Permintaan gagal (kode ' + r.status + ').'), { status: r.status });
    return json;
  }

  /* ---------- dialog bantu ---------- */
  function confirmSheet({ title, body, confirm = 'Ya, lanjut', danger = false }) {
    return new Promise(resolve => {
      const dlg = h('dialog', { class: 'sheet', 'aria-label': title });
      const done = v => { dlg.close(); dlg.remove(); resolve(v); };
      dlg.append(h('div', { class: 'sheet-in' },
        h('h2', { text: title }), body ? h('p', { class: 'muted', text: body }) : null,
        h('div', { class: 'sheet-actions' },
          h('button', { class: 'btn quiet', type: 'button', text: 'Batal', onclick: () => done(false) }),
          h('button', { class: 'btn' + (danger ? ' danger' : ''), type: 'button', text: confirm, onclick: () => done(true) }))));
      dlg.addEventListener('cancel', () => resolve(false));
      document.body.append(dlg); dlg.showModal();
    });
  }

  return { $, h, icon, logoMark, toast, todayStr, parseD, fmtD, addDays, kcal, enabled, login, signup, recover, setNewPassword, signOut, session, user, rpc, api, confirmSheet, TZ };
})();
