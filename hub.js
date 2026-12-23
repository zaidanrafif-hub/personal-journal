'use strict';
/* Halaman hub: masuk, lalu halaman Akun (profil, pasangan, tautan WhatsApp) dan menu modul. */
(() => {
  const { $, h, icon, toast } = Hub;
  let S = null, mode = 'login', cfgInfo = { wa_bot_number: null };

  const show = which => { $('#auth').hidden = which !== 'auth'; $('#account').hidden = which !== 'account'; };

  /* ---------- masuk ---------- */
  function setupAuth() {
    $('#authLogo').append(Hub.logoMark());
    const f = $('#authForm'), pw = $('#pw'), em = $('#email'), err = $('#authErr'), btn = $('#authBtn');
    const tabs = document.querySelectorAll('.tab');
    const setErr = (msg, ok = false) => { err.className = ok ? 'ok' : 'err'; err.textContent = msg || ''; };
    const setMode = m => {
      mode = m;
      const tabMode = m === 'register' ? 'register' : 'login';
      tabs.forEach(x => { const on = m !== 'forgot' && x.dataset.mode === tabMode; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
      $('#authTabs').hidden = m === 'forgot';
      $('#pwField').hidden = m === 'forgot';
      $('#forgotBtn').hidden = m !== 'login';
      $('#backBtn').hidden = m !== 'forgot';
      pw.required = m !== 'forgot';
      pw.autocomplete = m === 'register' ? 'new-password' : 'current-password';
      btn.textContent = m === 'login' ? PJT.t('masuk.tombol_masuk', 'Masuk')
        : m === 'register' ? PJT.t('masuk.tombol_daftar', 'Buat akun dan masuk') : 'Kirim tautan reset';
      setPwVisible(false);
      setErr('');
    };
    const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A10.9 10.9 0 0 1 12 4c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/></svg>';
    const paintEye = (b, on) => { b.innerHTML = on ? EYE_OFF : EYE; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'); b.title = on ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'; };
    const setPwVisible = on => { pw.type = on ? 'text' : 'password'; paintEye($('#pwToggle'), on); };
    tabs.forEach(b => b.onclick = () => setMode(b.dataset.mode));
    $('#forgotBtn').onclick = () => setMode('forgot');
    $('#backBtn').onclick = () => setMode('login');
    $('#pwToggle').onclick = () => setPwVisible(pw.type === 'password');
    $('#newPwToggle').onclick = () => { const x = $('#newPw'); const on = x.type === 'password'; x.type = on ? 'text' : 'password'; paintEye($('#newPwToggle'), on); };

    f.addEventListener('submit', async e => {
      e.preventDefault();
      const email = em.value.trim().toLowerCase(), p = pw.value;
      if (!email) { setErr('Isi alamat email dulu.'); return; }
      if (mode === 'forgot') {
        btn.disabled = true; const r = await Hub.recover(email); btn.disabled = false;
        if (!r.ok) { setErr(r.msg); return; }
        setErr('Kalau email itu terdaftar, tautan reset sudah dikirim. Cek kotak masuk dan folder spam.', true);
        return;
      }
      if (!p) { setErr('Isi kata sandi dulu.'); return; }
      if (mode === 'register' && p.length < 6) { setErr('Kata sandi kurang dari 6 karakter. Pakai minimal 6 karakter.'); return; }
      btn.disabled = true; setErr('');
      const r = mode === 'login' ? await Hub.login(email, p) : await Hub.signup(email, p);
      btn.disabled = false;
      if (!r.ok) { setErr(r.msg); return; }
      pw.value = ''; enter(r.session);
    });

    /* Tautan reset dari email: Supabase mengirim token di hash URL dengan type=recovery */
    const hp = new URLSearchParams(location.hash.slice(1));
    if (hp.get('type') === 'recovery' && hp.get('access_token')) showReset(hp.get('access_token'));
    setMode('login');
  }

  function showReset(token) {
    $('#authMain').hidden = true; $('#resetBox').hidden = false;
    $('#resetForm').onsubmit = async e => {
      e.preventDefault();
      const np = $('#newPw').value, box = $('#resetErr');
      const r = await Hub.setNewPassword(token, np);
      if (!r.ok) { box.className = 'err'; box.textContent = r.msg; return; }
      history.replaceState(null, '', location.pathname + location.search);
      $('#resetBox').hidden = true; $('#authMain').hidden = false;
      const err = $('#authErr'); err.className = 'ok'; err.textContent = 'Kata sandi sudah diganti. Silakan masuk dengan kata sandi baru.';
      document.querySelector('.tab[data-mode="login"]').click();
    };
  }

  /* Tujuan setelah masuk (dari tautan di halaman login). Hanya jalur yang sudah dikenal. */
  const NEXT_OK = ['/foodlog#harian', '/foodlog#rapor', '/upgrade/', '/keuangan', '/foodlog'];
  function nextTarget() {
    try {
      const n = new URLSearchParams(location.search).get('next') || '';
      if (NEXT_OK.includes(n)) return n;
      const target = new URL(n, location.origin);
      if (target.origin !== location.origin || target.pathname !== '/upgrade/' || target.hash) return null;
      const tokens = target.searchParams.getAll('partner_invite');
      if (tokens.length !== 1 || [...target.searchParams.keys()].length !== 1) return null;
      const token = tokens[0];
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) return null;
      return '/upgrade/?partner_invite=' + encodeURIComponent(token);
    } catch (e) { return null; }
  }

  /* ---------- halaman Akun ---------- */
  async function enter(session) {
    const next = nextTarget();
    if (next) { location.replace(next); return; }
    S = session; show('account');
    const bar = $('#accBar'); bar.replaceChildren(Menu.button('akun'), h('h1', { text: 'Akun' }));
    $('#mail').textContent = S.user.email;
    $('#greet').textContent = PJT.t('akun.sapaan_nama', 'Halo, {nama}', { nama: S.user.email.split('@')[0] });
    fetch('/api/config').then(r => (r.ok ? r.json() : null)).then(j => { if (j) { cfgInfo = j; renderWa(); } }).catch(() => {});
    await Promise.all([loadProfile(), loadPartner()]);
    renderWa();
    if (location.hash === '#menu') { history.replaceState(null, '', location.pathname); Menu.open('akun'); }
  }

  let profile = null;
  async function loadProfile() {
    try {
      const r = await Hub.user(`/rest/v1/hub_accounts?select=display_name,daily_kcal_target,wa_number,wa_link_code,wa_link_expires&user_id=eq.${S.user.id}`);
      if (!r.ok) throw new Error(r.status);
      profile = (r.json && r.json[0]) || null;
    } catch (e) { profile = null; }
    const warn = $('#setupWarn');
    if (!profile) {
      warn.hidden = false; warn.textContent = 'Data akun belum siap di database. Minta admin menyelesaikan pengaturannya, lalu muat ulang halaman ini.';
      $('#profForm').hidden = true; return;
    }
    warn.hidden = true; $('#profForm').hidden = false;
    $('#name').value = profile.display_name || '';
    $('#target').value = profile.daily_kcal_target || 2000;
    if (profile.display_name) $('#greet').textContent = PJT.t('akun.sapaan_nama', 'Halo, {nama}', { nama: profile.display_name });
  }

  $('#profForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#profMsg'), name = $('#name').value.trim(), target = Math.round(Number($('#target').value));
    msg.className = 'err'; msg.textContent = '';
    if (!(target >= 500 && target <= 10000)) { msg.textContent = 'Target kalori harus antara 500 dan 10.000 kkal.'; return; }
    const r = await Hub.user(`/rest/v1/hub_accounts?user_id=eq.${S.user.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { display_name: name || null, daily_kcal_target: target } });
    if (!r.ok) { msg.textContent = 'Profil belum tersimpan (kode ' + r.status + '). Coba lagi.'; return; }
    toast('Profil disimpan'); loadProfile();
  });

  /* ---------- pasangan ---------- */
  async function loadPartner() {
    let st = { status: 'none' };
    try { const r = await Hub.rpc('partner_status'); if (r.ok && r.json) st = r.json; } catch (e) { /* tampilkan "belum terhubung" */ }
    const p = $('#partnerState'); p.replaceChildren();
    $('#partnerClear').hidden = st.status === 'none';
    $('#partnerSave').textContent = st.status === 'none' ? PJT.t('akun.tombol_hubungkan', 'Hubungkan') : PJT.t('akun.tombol_ganti_pasangan', 'Ganti pasangan');
    if (st.status === 'linked') {
      p.append(h('span', { class: 'chip ok' }, icon('heart'), 'Terhubung'), ' ', h('strong', { text: st.name || st.email }), h('span', { class: 'muted', text: ' (' + st.email + ')' }));
      $('#partnerSettings').hidden = false;
      $('#partnerLabel').value = st.label || '';
      $('#partnerShareHaid').checked = !!st.my_share_haid;
    } else if (st.status === 'pending') {
      p.append(h('span', { class: 'chip wait' }, 'Menunggu'), ' ', h('span', { text: st.email + ' belum menghubungkan balik. Minta pasanganmu membuka halaman ini dan memasukkan emailmu.' }));
    } else p.append(h('span', { class: 'muted', text: 'Belum ada pasangan yang terhubung.' }));
    if (st.status !== 'linked') $('#partnerSettings').hidden = true;
  }

  $('#partnerSettingsSave').onclick = async () => {
    const msg = $('#partnerSettingsMsg'); msg.textContent = '';
    const r = await Hub.rpc('partner_settings_save', { p_label: $('#partnerLabel').value.trim(), p_share_haid: $('#partnerShareHaid').checked });
    if (!r.ok) { msg.textContent = 'Pengaturan belum tersimpan. Coba lagi.'; return; }
    toast('Pengaturan pasangan disimpan'); loadPartner();
  };

  $('#partnerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#partnerMsg'), email = $('#partnerEmail').value.trim().toLowerCase();
    msg.textContent = '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Masukkan alamat email pasanganmu.'; return; }
    if (email === S.user.email) { msg.textContent = 'Itu emailmu sendiri. Masukkan email pasanganmu.'; return; }
    const r = await Hub.rpc('set_partner_by_email', { p_email: email });
    if (!r.ok) { msg.textContent = 'Belum tersimpan (kode ' + r.status + '). Coba lagi.'; return; }
    $('#partnerEmail').value = ''; toast('Email pasangan disimpan'); loadPartner();
  });
  $('#partnerClear').onclick = async () => {
    if (!(await Hub.confirmSheet({ title: 'Lepas pasangan?', body: 'Kalian tidak lagi saling melihat catatan. Catatan tidak dihapus.', confirm: 'Lepas', danger: true }))) return;
    const r = await Hub.rpc('set_partner_by_email', { p_email: '' });
    if (!r.ok) { toast('Belum bisa dilepas. Coba lagi.'); return; }
    toast('Pasangan dilepas'); loadPartner();
  };

  /* ---------- WhatsApp ---------- */
  let code = null, tick = null;
  function renderWa() {
    const box = $('#waBox'); box.replaceChildren(); clearInterval(tick);
    if (!profile) { box.append(h('p', { class: 'muted', text: 'Tersedia setelah data akun siap.' })); return; }
    if (profile.wa_number) {
      box.append(
        h('p', {}, h('span', { class: 'chip ok' }, icon('chat'), 'Tertaut'), ' ', h('strong', { text: 'Nomor •••• ' + profile.wa_number.slice(-4) })),
        h('p', { class: 'muted small-note', text: 'Kirim catatan ke nomor bot lewat chat atau foto. Contoh: "catat air 2 gelas".' }),
        h('div', { class: 'sheet-actions' }, h('button', { class: 'btn quiet', type: 'button', text: 'Putuskan', onclick: unlinkWa })));
      return;
    }
    box.append(h('p', { class: 'muted small-note', text: 'Tautkan nomor WhatsApp supaya catatan bisa dikirim lewat chat atau foto, tanpa membuka aplikasi.' }));
    if (code) {
      const left = () => Math.max(0, Math.round((new Date(code.expires_at) - Date.now()) / 1000));
      const timer = h('span', { class: 'muted' });
      const upd = () => { const s = left(); if (!s) { code = null; renderWa(); return; } timer.textContent = `Berlaku ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} lagi`; };
      const text = 'daftar ' + code.code;
      box.append(
        h('div', { class: 'code', 'aria-label': 'Kode tautan ' + code.code.split('').join(' ') }, code.code),
        h('p', { class: 'small-note' }, 'Kirim pesan ', h('strong', { text: text }), ' ke nomor WhatsApp bot. ', timer),
        h('div', { class: 'sheet-actions' },
          cfgInfo.wa_bot_number ? h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/${cfgInfo.wa_bot_number}?text=${encodeURIComponent(text)}` }, icon('chat'), 'Buka WhatsApp') : null,
          h('button', { class: 'btn quiet', type: 'button', text: 'Kode baru', onclick: makeCode })));
      upd(); tick = setInterval(upd, 1000);
      // cek berkala apakah nomor sudah tertaut
      const poll = setInterval(async () => {
        if (!code) { clearInterval(poll); return; }
        await loadProfile(); if (profile && profile.wa_number) { clearInterval(poll); code = null; renderWa(); toast('WhatsApp tertaut'); }
      }, 4000);
    } else box.append(h('div', { class: 'sheet-actions' }, h('button', { class: 'btn', type: 'button', text: 'Buat kode tautan', onclick: makeCode })));
  }
  async function makeCode() {
    const r = await Hub.rpc('create_wa_link_code');
    if (!r.ok || !r.json) { toast('Kode belum bisa dibuat. Coba lagi.'); return; }
    code = r.json; renderWa();
  }
  async function unlinkWa() {
    if (!(await Hub.confirmSheet({ title: 'Putuskan WhatsApp?', body: 'Pesan dari nomor ini tidak lagi dicatat. Catatan yang sudah ada tetap aman.', confirm: 'Putuskan', danger: true }))) return;
    const r = await Hub.rpc('unlink_whatsapp');
    if (!r.ok) { toast('Belum bisa diputuskan. Coba lagi.'); return; }
    await loadProfile(); renderWa(); toast('WhatsApp diputuskan');
  }

  $('#logout').onclick = async () => { await Hub.signOut(); location.href = '/'; };

  /* ---------- mulai ---------- */
  (async () => {
    setupAuth();
    if (!Hub.enabled()) { show('auth'); $('#authErr').textContent = 'Layanan akun belum dikonfigurasi (config.js kosong).'; return; }
    const s = await Hub.session();
    if (s) enter(s); else show('auth');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  })();
})();
