'use strict';
/* Halaman Food Log: kalender, ringkasan hari, daftar per waktu makan, catat (AI / manual), ubah penuh. */
(() => {
  const { $, h, icon, toast, kcal } = Hub;
  const TX = (k, d, v) => (window.PJT ? PJT.t(k, d, v) : d);
  const MEALS = [
    { id: 'breakfast', label: 'Sarapan', color: 'var(--breakfast)' },
    { id: 'lunch', label: 'Makan siang', color: 'var(--lunch)' },
    { id: 'dinner', label: 'Makan malam', color: 'var(--dinner)' },
    { id: 'snack', label: 'Camilan', color: 'var(--snack)' },
  ];
  // Kolom gizi tambahan (selain kalori dan tiga makro) dari Admin, hanya yang tidak 'core'.
  const NUT = { list: [] };
  const extraText = n => NUT.list.filter(x => n && n[x.key] != null && n[x.key] !== 0)
    .map(x => `${x.label} ${n[x.key]}${x.unit ? ' ' + x.unit : ''}`).join(' · ');
  const sumExtras = items => { const o = {}; (items || []).forEach(i => Object.entries(i.nutrients || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) + (+v || 0); })); return o; };
  // Label dan urutan waktu makan dibaca dari Admin. Kunci tetap empat, sesuai aturan di server.
  async function loadMealConfig() {
    try {
      const c = await Hub.api('/api/food-config');
      const color = { breakfast: 'var(--breakfast)', lunch: 'var(--lunch)', dinner: 'var(--dinner)', snack: 'var(--snack)' };
      const list = (c && Array.isArray(c.meal_types) ? c.meal_types : []).filter(m => color[m.key]);
      NUT.list = (c && Array.isArray(c.nutrients) ? c.nutrients : []).filter(n => n && n.key && !n.core);
      try {
        if (NUT.list.length && !sessionStorage.getItem('pj_backfill')) {
          sessionStorage.setItem('pj_backfill', '1');
          Hub.api('/api/food-summary?kind=backfill', { method: 'POST', body: {} }).then(r => { if (r && r.updated) load({ silent: true }); }).catch(() => {});
        }
      } catch (e) { /* sessionStorage tidak tersedia: lewati */ }
      if (list.length) MEALS.splice(0, MEALS.length, ...list.map(m => ({ id: m.key, label: m.label, color: color[m.key] })));
    } catch (e) { /* gagal dimuat: daftar bawaan tetap dipakai */ }
  }
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  const today = Hub.todayStr();
  const S = {
    owner: 'me', selected: today, viewMonth: today.slice(0, 7), monthOpen: false,
    logs: [], range: null, target: 2000, partner: { status: 'none' }, loading: true, error: null,
  };
  let reqId = 0;
  let animateNext = true; // animasi masuk saat pindah tab (bagian dari hash)
  let pillFrom = null; // posisi pil biru sebelum pindah tab, dipakai untuk animasi meluncur
  let sumReq = 0;
  S.summaries = []; S.sumType = 'week'; S.sumErr = null;

  /* ---------- tanggal ---------- */
  const mdate = s => Hub.parseD(s);
  const longDate = s => { const d = mdate(s); return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  const monthTitle = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
  const monOffset = s => (mdate(s).getUTCDay() + 6) % 7;
  const weekStart = s => Hub.addDays(s, -monOffset(s));
  const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  /* ---------- hitungan ---------- */
  const sumItems = items => items.reduce((t, i) => ({ calories: t.calories + (+i.calories || 0), protein: t.protein + (+i.protein || 0), carbs: t.carbs + (+i.carbs || 0), fat: t.fat + (+i.fat || 0) }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  const logsOn = date => S.logs.filter(l => l.date === date);
  const dayTotals = date => sumItems(logsOn(date).flatMap(l => l.items));
  const targetNow = () => (S.owner === 'partner' && S.partner.status === 'linked' && S.partner.daily_kcal_target) || S.target;
  const g = n => (Math.round(n * 10) / 10).toLocaleString('id-ID');
  const readOnly = () => S.owner === 'partner';
  // Indikator loading yang terlihat, supaya layar tidak tampak kosong saat data dimuat.
  const loadingBox = txt => h('div', { class: 'loading-box', role: 'status' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), h('span', { text: txt }));

  /* ---------- data ---------- */
  function wantedRange() {
    const from = Hub.addDays(S.viewMonth + '-01', -7), to = Hub.addDays(S.viewMonth + '-' + String(daysIn(S.viewMonth)).padStart(2, '0'), 7);
    return { from, to };
  }
  async function load({ silent = false } = {}) {
    const id = ++reqId;
    if (S.owner === 'partner' && S.partner.status !== 'linked') { S.logs = []; S.loading = false; S.error = null; return render(); }
    if (!silent) { S.loading = true; S.error = null; render(); }
    const r = wantedRange();
    try {
      const j = await Hub.api(`/api/food-log?from=${r.from}&to=${r.to}${S.owner === 'partner' ? '&owner=partner' : ''}`);
      if (id !== reqId) return;
      S.logs = j.logs || []; S.range = r; S.target = j.daily_target || 2000; S.error = null;
    } catch (e) {
      if (id !== reqId) return;
      if (!silent) S.error = e.message;
    }
    S.loading = false; render();
  }
  async function loadPartner() {
    try { const r = await Hub.rpc('partner_status'); if (r.ok && r.json) S.partner = r.json; } catch (e) { /* tetap "belum terhubung" */ }
    renderWho();
  }

  /* ---------- tampilan ---------- */
  function renderWho() {
    const el = $('#who'); el.replaceChildren();
    const nm = S.partner.status === 'linked' ? (S.partner.name || TX('fl.partner', 'Partner')) : TX('fl.partner', 'Partner');
    el.append(
      h('button', { type: 'button', 'data-who': 'me', 'aria-pressed': String(S.owner === 'me'), text: TX('fl.saya', 'Saya'), onclick: () => switchOwner('me') }),
      h('button', { type: 'button', 'data-who': 'partner', 'aria-pressed': String(S.owner === 'partner'), text: nm, onclick: () => switchOwner('partner') }));
  }
  function switchOwner(o) {
    if (S.owner === o) return;
    S.owner = o; S.logs = []; S.range = null;   // jangan sempat menampilkan catatan orang lain di bawah nama yang salah
    partnerHarianBox = null;
    renderWho(); load(); loadSummaries();
  }

  function miniBar(date) {
    const t = dayTotals(date).calories, tg = targetNow(), pct = Math.min(100, (t / tg) * 100);
    return h('span', { class: 'mini' + (t > tg ? ' over' : '') }, t > 0 ? h('i', { style: `width:${Math.max(8, pct)}%` }) : null);
  }
  function dayBtn(date, withWd) {
    const d = mdate(date), t = dayTotals(date).calories;
    return h('button', {
      class: 'day' + (date === today ? ' today' : ''), type: 'button', 'aria-pressed': String(date === S.selected),
      'aria-label': `${longDate(date)}, ${t ? kcal(t) + TX('fl.kkal_kecil', ' kkal') : TX('fl.belum_ada_kecil', 'belum ada catatan')}`,
      onclick: () => { S.selected = date; S.viewMonth = date.slice(0, 7); S.monthOpen = false; const need = !S.range || date < S.range.from || date > S.range.to; need ? load() : render(); },
    }, withWd ? h('span', { class: 'wd', text: DOW[monOffset(date)] }) : null, h('span', { class: 'dn', text: String(d.getUTCDate()) }), miniBar(date));
  }
  function calendar() {
    const head = h('div', { class: 'cal-head' },
      h('button', { class: 'cal-title', type: 'button', 'aria-expanded': String(S.monthOpen), 'aria-label': TX('fl.tampilkan_kalender_sebulan', 'Tampilkan kalender sebulan'), onclick: () => { S.monthOpen = !S.monthOpen; render(); } },
        monthTitle(S.monthOpen ? S.viewMonth : S.selected.slice(0, 7)), icon('next')),
      S.selected !== today ? h('button', { class: 'today-btn', type: 'button', text: TX('fl.hari_ini', 'Hari ini'), onclick: () => { S.selected = today; S.viewMonth = today.slice(0, 7); S.monthOpen = false; load(); } }) : null,
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': S.monthOpen ? TX('fl.bulan_sebelumnya', 'Bulan sebelumnya') : TX('fl.minggu_sebelumnya', 'Minggu sebelumnya'), onclick: () => step(-1) }, icon('back')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': S.monthOpen ? TX('fl.bulan_berikutnya', 'Bulan berikutnya') : TX('fl.minggu_berikutnya', 'Minggu berikutnya'), onclick: () => step(1) }, icon('next')));
    const grid = h('div', { class: 'cal-grid' });
    if (S.monthOpen) {
      DOW.forEach(d => grid.append(h('div', { class: 'cal-dow', text: d })));
      for (let i = 0; i < monOffset(S.viewMonth + '-01'); i++) grid.append(h('span', { class: 'day blank', 'aria-hidden': 'true' }));
      for (let n = 1; n <= daysIn(S.viewMonth); n++) grid.append(dayBtn(`${S.viewMonth}-${String(n).padStart(2, '0')}`, false));
    } else {
      const ws = weekStart(S.selected);
      for (let i = 0; i < 7; i++) grid.append(dayBtn(Hub.addDays(ws, i), true));
    }
    return h('section', { 'aria-label': TX('fl.kalender', 'Kalender') }, head, grid);
  }
  function step(dir) {
    if (S.monthOpen) { S.viewMonth = shiftMonth(S.viewMonth, dir); load(); return; }
    S.selected = Hub.addDays(S.selected, dir * 7); S.viewMonth = S.selected.slice(0, 7);
    const need = !S.range || S.selected < S.range.from || S.selected > S.range.to;
    need ? load() : render();
  }

  /* ---------- ringkasan mingguan dan bulanan ---------- */
  async function loadSummaries() {
    const id = ++sumReq;
    if (S.owner === 'partner' && S.partner.status !== 'linked') { S.summaries = []; return; }
    try {
      const j = await Hub.api(`/api/food-summary${S.owner === 'partner' ? '?owner=partner' : ''}`);
      if (id !== sumReq) return;
      S.summaries = j.summaries || []; S.sumErr = null;
    } catch (e) {
      if (id !== sumReq) return;
      S.summaries = []; S.sumErr = e.message;
    }
    render();
  }

  async function makeSummaryNow(type) {
    const btn = document.getElementById('sumNow');
    if (btn) { btn.disabled = true; btn.textContent = TX('fl.membuat', 'Membuat…'); }
    try {
      const r = await Hub.api('/api/food-summary', { method: 'POST', body: { type } });
      toast(r.message || (r.source === 'ai' ? TX('fl.ringkasan_dibuat_dengan_ai', 'Ringkasan dibuat dengan AI.') : TX('fl.ringkasan_dibuat', 'Ringkasan dibuat.')));
    } catch (e) { toast(e.message); }
    await loadSummaries();
  }

  const fmtDay = ymd => `${+ymd.slice(8, 10)} ${MONTHS[+ymd.slice(5, 7) - 1].slice(0, 3)}`;
  const periodLabel = s => `${fmtDay(s.period_start)} – ${fmtDay(s.period_end)} ${s.period_start.slice(0, 4)}`;

  function sumCard() {
    const type = S.sumType;
    const who = S.owner === 'partner' ? 'partnermu' : 'kamu';
    const s = S.summaries.find(x => x.period_type === type);
    const running = !!s && s.period_end >= Hub.todayStr();
    const tabs = h('div', { class: 'sum-tabs', role: 'group', 'aria-label': TX('fl.jenis_ringkasan', 'Jenis ringkasan') },
      [['week', TX('fl.mingguan', 'Mingguan')], ['month', TX('fl.bulanan', 'Bulanan')]].map(([v, t]) => h('button', {
        type: 'button', 'aria-pressed': String(type === v), onclick: () => { S.sumType = v; render(); } }, t)));
    const head = h('div', { class: 'sum-head' }, h('div', null,
      h('h2', null, running ? (type === 'week' ? TX('fl.ringkasan_minggu_ini', 'Ringkasan minggu ini') : TX('fl.ringkasan_bulan_ini', 'Ringkasan bulan ini')) : (type === 'week' ? TX('fl.ringkasan_minggu_lalu', 'Ringkasan minggu lalu') : TX('fl.ringkasan_bulan_lalu', 'Ringkasan bulan lalu'))),
      h('p', { class: 'muted small' }, s ? periodLabel(s) : `Ringkasan ${who} untuk ${type === 'week' ? 'minggu' : 'bulan'} ini`)), tabs);

    let body;
    if (S.sumErr) body = h('p', { class: 'muted' }, S.sumErr);
    else if (!s) body = h('p', { class: 'muted' }, type === 'week'
      ? TX('fl.ringkasan_mingguan_dibuat_setiap_senin_untuk_min', 'Ringkasan mingguan dibuat setiap Senin untuk minggu sebelumnya, setelah ada catatan makan.')
      : TX('fl.ringkasan_bulanan_dibuat_tanggal_1_untuk_bulan_s', 'Ringkasan bulanan dibuat tanggal 1 untuk bulan sebelumnya, setelah ada catatan makan.'));
    else {
      const st = s.stats || {};
      const chips = h('div', { class: 'sum-chips' },
        h('span', null, h('strong', null, `${st.avg_kcal_per_day ?? 0}`), TX('fl.kkal_rata_rata', ' kkal rata-rata')),
        h('span', null, h('strong', null, `${st.days_logged ?? 0}`), TX('fl.hari_tercatat', ' hari tercatat')),
        h('span', null, h('strong', null, `${st.days_on_target ?? 0}`), TX('fl.hari_sesuai_target', ' hari sesuai target')));
      const lists = [
        (s.highlights || []).length ? h('div', null, h('h3', null, TX('fl.yang_sudah_baik', 'Yang sudah baik')), h('ul', { class: 'plain' }, s.highlights.map(x => h('li', null, x)))) : null,
        (s.suggestions || []).length ? h('div', null, h('h3', null, TX('fl.saran', 'Saran')), h('ul', { class: 'plain' }, s.suggestions.map(x => h('li', null, x)))) : null,
      ].filter(Boolean);
      body = h('div', { class: 'sum-body' }, chips, h('p', { class: 'sum-text' }, s.summary_text), ...lists,
        h('p', { class: 'muted small' }, s.source === 'ai' ? TX('fl.ditulis_dengan_ai_dari_angka_di_atas_angka_gizi', 'Ditulis dengan AI dari angka di atas. Angka gizi perkiraan.') : TX('fl.dari_angka_catatan_angka_gizi_perkiraan', 'Dari angka catatan. Angka gizi perkiraan.')));
    }
    const act = S.owner === 'me' ? h('button', { type: 'button', class: 'btn small', id: 'sumNow', onclick: () => makeSummaryNow(type) },
      s ? TX('fl.perbarui_sekarang', 'Perbarui sekarang') : TX('fl.buat_sekarang', 'Buat sekarang')) : null;
    return h('section', { class: 'sumcard', 'aria-label': TX('fl.ringkasan', 'Ringkasan') }, head, body, act);
  }

  function hero() {
    const logs = logsOn(S.selected), t = dayTotals(S.selected), tg = targetNow();
    const byMeal = MEALS.map(m => ({ ...m, kcal: sumItems(logs.filter(l => l.meal_type === m.id).flatMap(l => l.items)).calories })).filter(m => m.kcal > 0);
    const over = t.calories > tg;
    const bar = h('div', { class: 'daybar', role: 'img', 'aria-label': byMeal.length ? byMeal.map(m => `${m.label} ${kcal(m.kcal)} kkal`).join(', ') : TX('fl.belum_ada_makanan_tercatat', 'Belum ada makanan tercatat') });
    byMeal.forEach(m => bar.append(h('span', { class: 'seg', style: `flex:${m.kcal} 1 0;--c:${m.color}` })));
    if (!over) bar.append(h('span', { class: 'fill', style: `flex:${Math.max(0, tg - t.calories) || 0.0001} 1 0` }));
    else bar.append(h('i', { class: 'tick', style: `left:${(tg / t.calories) * 100}%`, 'aria-hidden': 'true' }));
    const flagged = logs.flatMap(l => l.items).filter(i => i.needs_review).length;
    const who = readOnly() ? (S.partner.name || TX('fl.partner', 'Partner')) : null;
    return h('section', { class: 'hero', 'aria-label': TX('fl.ringkasan_hari', 'Ringkasan hari') },
      h('div', { class: 'hero-top' },
        h('p', { class: 'hero-date', text: (who ? who + ', ' : '') + (S.selected === today ? 'hari ini, ' : '') + longDate(S.selected) }),
        !readOnly() && logs.length ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': TX('fl.aksi_untuk_hari_ini', 'Aksi untuk hari ini'), onclick: dayMenu }, icon('more')) : null),
      h('div', { class: 'total' }, h('b', { text: kcal(t.calories) }), h('span', { text: 'dari ' + kcal(tg) + ' kkal' })),
      h('p', { class: 'left' + (over ? ' over' : ''), text: !logs.length ? TX('fl.belum_ada_catatan', 'Belum ada catatan') : over ? TX('fl.lebih', 'Lebih ') + kcal(t.calories - tg) + ' kkal' : TX('fl.sisa', 'Sisa ') + kcal(tg - t.calories) + ' kkal' }),
      bar,
      h('div', { class: 'macros' },
        h('div', {}, h('b', { text: g(t.protein) + ' g' }), h('span', { text: TX('fl.protein', 'Protein') })),
        h('div', {}, h('b', { text: g(t.carbs) + ' g' }), h('span', { text: TX('fl.karbohidrat', 'Karbohidrat') })),
        h('div', {}, h('b', { text: g(t.fat) + ' g' }), h('span', { text: TX('fl.lemak', 'Lemak') }))),
      extraText(sumExtras(logs.flatMap(l => l.items))) ? h('p', { class: 'mac-extra', text: extraText(sumExtras(logs.flatMap(l => l.items))) }) : null,
      flagged ? h('p', { class: 'review-note', text: TX('fl.item_perkiraan_kasar', '{jumlah} item masih perkiraan kasar. Ketuk item bertanda "perlu dicek" untuk memeriksa.', { jumlah: flagged }) }) : null);
  }

  function itemRow(log, it) {
    const kids = [
      h('span', { class: 'nm' }, it.food_name, it.needs_review ? h('span', { class: 'flag', text: 'perlu dicek' }) : null),
      h('span', { class: 'kc' }, kcal(it.calories), ' ', h('small', { text: 'kkal' })),
      it.portion || it.notes ? h('span', { class: 'pt', text: [it.portion, it.notes].filter(Boolean).join(', ') }) : null,
    ];
    return readOnly() ? h('div', { class: 'item' }, kids) : h('button', { class: 'item', type: 'button', 'aria-label': `Ubah ${it.food_name}`, onclick: () => editItem(log, it) }, kids);
  }
  // Kartu ringkas per waktu makan. Ketuk untuk membuka halaman rinciannya, seperti membuka tab.
  function mealCard(m) {
    const logs = logsOn(S.selected).filter(l => l.meal_type === m.id), items = logs.flatMap(l => l.items);
    if (readOnly() && !items.length) return null;
    const t = sumItems(items), flagged = items.filter(i => i.needs_review).length;
    const names = items.slice(0, 3).map(i => i.food_name).join(', ') + (items.length > 3 ? ` +${items.length - 3} lagi` : '');
    const dayKcal = sumItems(logsOn(S.selected).flatMap(l => l.items)).calories || 0;
    const share = dayKcal > 0 && t.calories > 0 ? Math.min(100, Math.round(t.calories / dayKcal * 100)) : 0;
    const emo = { breakfast: '🍳', lunch: '🍱', dinner: '🍲', snack: '🍪' }[m.id] || '🍽️';
    return h('button', { type: 'button', class: 'meal-card', 'data-meal': m.id, style: `--c:${m.color}`,
      'aria-label': `${m.label}: ${items.length ? kcal(t.calories) + TX('fl.kkal_kecil', ' kkal') + ', ' + items.length + ' ' + TX('fl.item_kecil', 'item') : TX('fl.belum_ada_kecil', 'belum ada catatan')}`,
      onclick: () => { location.hash = '#meal/' + m.id; } },
      h('span', { class: 'mc-emoji', 'aria-hidden': 'true', text: emo }),
      h('span', { class: 'mc-body' },
        h('span', { class: 'mc-title', text: m.label }),
        h('span', { class: 'mc-names', text: items.length ? names : TX('fl.belum_ada_catatan', 'Belum ada catatan') }),
        items.length && share ? h('span', { class: 'mc-bar', title: share + '% dari kalori hari ini' }, h('i', { style: `width:${share}%` })) : null,
        flagged ? h('span', { class: 'flag', text: flagged + ' perlu dicek' }) : null),
      h('span', { class: 'mc-end' }, items.length ? h('b', { text: kcal(t.calories) + ' kkal' }) : null, icon('next')));
  }
  // Satu item dengan rincian gizi lengkap.
  function itemDetail(log, it) {
    const kids = [
      h('span', { class: 'nm' }, it.food_name, it.needs_review ? h('span', { class: 'flag', text: 'perlu dicek' }) : null),
      h('span', { class: 'kc' }, kcal(it.calories), ' ', h('small', { text: 'kkal' })),
      h('span', { class: 'pt', text: [it.portion, it.notes].filter(Boolean).join(', ') || 'porsi tidak dicatat' }),
      h('span', { class: 'mac', text: [`Protein ${g(it.protein || 0)} g · Karbo ${g(it.carbs || 0)} g · Lemak ${g(it.fat || 0)} g`, extraText(it.nutrients)].filter(Boolean).join(' · ') }),
    ];
    return readOnly() ? h('div', { class: 'item detail' }, kids)
      : h('button', { class: 'item detail', type: 'button', 'aria-label': `Ubah ${it.food_name}`, onclick: () => editItem(log, it) }, kids);
  }
  // Halaman rincian satu waktu makan (makan siang, sarapan, dan seterusnya).
  function mealPage(m) {
    const logs = logsOn(S.selected).filter(l => l.meal_type === m.id), items = logs.flatMap(l => l.items), t = sumItems(items);
    const back = h('button', { type: 'button', class: 'btn small ghost mp-back', onclick: () => { location.hash = ''; } }, icon('back'), TX('fl.kembali', 'Kembali'));
    const more = !readOnly() && logs[0] ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': TX('fl.aksi_untuk', 'Aksi untuk {waktu}', { waktu: m.label }), onclick: () => mealMenu(m, logs[0]) }, icon('more')) : null;
    const ext = sumExtras(items);
    const photos = h('div', { class: 'mp-photos' });
    logs.forEach(l => { if (l.photo_signed_url) photos.append(h('img', { class: 'meal-photo', src: l.photo_signed_url, alt: `Foto ${m.label.toLowerCase()}`, loading: 'lazy' })); });
    const list = h('div', { class: 'mp-list' });
    logs.forEach(l => l.items.forEach(it => list.append(itemDetail(l, it))));
    return h('section', { class: 'mp', 'data-meal': m.id, style: `--c:${m.color}`, 'aria-label': m.label },
      h('div', { class: 'mp-top' }, back, more),
      h('div', { class: 'mp-head' }, h('h2', { text: m.label }),
        h('p', { class: 'muted small', text: (readOnly() ? (S.partner.name || TX('fl.partner', 'Partner')) + ' · ' : '') + longDate(S.selected) })),
      h('div', { class: 'mp-total' }, h('b', { text: kcal(t.calories) + ' kkal' }),
        h('span', { text: [`Protein ${g(t.protein)} g · Karbo ${g(t.carbs)} g · Lemak ${g(t.fat)} g`, extraText(ext)].filter(Boolean).join(' · ') })),
      photos,
      items.length ? list : h('div', { class: 'empty-meal' }, h('span', { text: TX('fl.belum_ada_catatan_untuk', 'Belum ada catatan untuk ') + m.label.toLowerCase() + '.' })),
      !readOnly() ? h('button', { type: 'button', class: 'btn small mp-add', onclick: () => openAdd({ meal: m.id }) }, icon('plus'), TX('fl.tambah', 'Tambah ') + m.label.toLowerCase()) : null);
  }
  // Halaman Evaluasi: ringkasan mingguan dan bulanan, dibuka dari halaman utama.
  // ---------- Rapor kesehatan (dari catatan makan dan form harian) ----------
  const RP = { type: 'week', prev: false, owner: 'me', data: null, loading: false, err: null, edit: false, tg: null, tgSaving: false, tgErr: null };
  const TG_LABEL = { veg_portions: TX('fl.sayur_buah_porsi_per_hari', 'Sayur & buah (porsi per hari)'), sweet_max: TX('fl.gula_paling_banyak_skor_0_2', 'Gula paling banyak (skor 0–2)'), fried_max: TX('fl.gorengan_paling_banyak_skor_0_2', 'Gorengan paling banyak (skor 0–2)'), protein_kinds: TX('fl.jenis_protein_per_hari', 'Jenis protein (per hari)'), sleep_min: TX('fl.tidur_minimal_jam', 'Tidur minimal (jam)'), sleep_max: TX('fl.tidur_maksimal_jam', 'Tidur maksimal (jam)'), activity_days: TX('fl.olahraga_hari_per_minggu', 'Olahraga (hari per minggu)'), water_l: TX('fl.air_putih_liter_per_hari', 'Air putih (liter per hari)') };
  async function openTargets() {
    RP.edit = true; RP.tgErr = null; RP.tg = null; render();
    try { RP.tg = await Hub.api('/api/rapor?kind=targets'); } catch (e) { RP.tgErr = e.message; }
    render();
  }
  async function saveTargets(inputs) {
    const body = {};
    for (const [k, el] of Object.entries(inputs)) {
      if (el.value === '') { RP.tgErr = TX('fl.isi_semua_target_dulu', 'Isi semua target dulu.'); render(); return; }
      body[k] = Number(el.value);
    }
    RP.tgSaving = true; RP.tgErr = null; render();
    try {
      await Hub.api('/api/rapor?kind=targets', { method: 'PUT', body: { targets: body } });
      RP.tgSaving = false; RP.edit = false; RP.tg = null;
      setRapor({});
      toast(TX('fl.target_disimpan', 'Target disimpan'));
    } catch (e) { RP.tgSaving = false; RP.tgErr = e.message; render(); }
  }
  function targetBlock() {
    if (!RP.edit) return h('div', { class: 'rp-target' }, h('button', { type: 'button', class: 'btn small ghost', onclick: openTargets }, TX('fl.atur_target_saya', 'Atur target saya')));
    if (!RP.tg) return h('div', { class: 'rp-target' }, h('p', { class: 'muted small', text: RP.tgErr || TX('fl.memuat_target', 'Memuat target…') }));
    const inputs = {};
    const grid = h('div', { class: 'rp-tg-grid' }, Object.keys(TG_LABEL).map(k => {
      const lim = RP.tg.limits[k];
      inputs[k] = h('input', { class: 'inp', type: 'number', min: String(lim[0]), max: String(lim[1]), step: k === 'water_l' ? '0.1' : '1', inputmode: 'decimal', value: RP.tg.targets[k] });
      return h('label', { class: 'rp-tg' }, h('span', { text: TG_LABEL[k] }), inputs[k]);
    }));
    const save = h('button', { type: 'button', class: 'btn small', disabled: RP.tgSaving || false, onclick: () => saveTargets(inputs) }, RP.tgSaving ? TX('fl.menyimpan', 'Menyimpan…') : TX('fl.simpan_target', 'Simpan target'));
    const cancel = h('button', { type: 'button', class: 'btn small ghost', onclick: () => { RP.edit = false; RP.tgErr = null; render(); } }, TX('fl.batal', 'Batal'));
    return h('div', { class: 'rp-target' }, h('strong', { text: TX('fl.target_saya', 'Target saya') }), grid,
      h('div', { class: 'rp-tg-actions' }, save, cancel),
      RP.tgErr ? h('p', { class: 'muted small rp-tg-err', text: RP.tgErr }) : null);
  }
  async function loadRapor() {
    RP.loading = true; RP.err = null; render();
    const qs = `period=${RP.type}${RP.prev ? '&prev=1' : ''}${RP.owner === 'partner' ? '&owner=partner' : ''}`;
    try { RP.data = await Hub.api(`/api/rapor?${qs}`); }
    catch (e) { RP.err = e.message; }
    RP.loading = false; render();
  }
  const setRapor = (patch) => { Object.assign(RP, patch, { data: null }); loadRapor(); };
  function raporCard() {
    const seg = (items, cur, onpick, label) => h('div', { class: 'sum-tabs', role: 'group', 'aria-label': label },
      items.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => { if (cur !== v) onpick(v); } }, t)));
    const box = h('section', { class: 'rapor', 'aria-label': TX('fl.rapor_kesehatan', 'Rapor kesehatan') }, h('h3', { text: TX('fl.rapor_kesehatan', 'Rapor kesehatan') }),
      seg([['me', TX('fl.saya', 'Saya')], ['partner', TX('fl.partner', 'Partner')]], RP.owner, v => setRapor({ owner: v }), TX('fl.rapor_milik', 'Rapor milik')),
      seg([['day', TX('fl.harian', 'Harian')], ['week', TX('fl.mingguan', 'Mingguan')], ['month', TX('fl.bulanan', 'Bulanan')]], RP.type, v => setRapor({ type: v }), TX('fl.jenis_rapor', 'Jenis rapor')),
      seg([[false, TX('fl.berjalan', 'Berjalan')], [true, TX('fl.yang_lalu', 'Yang lalu')]], RP.prev, v => setRapor({ prev: v }), TX('fl.periode', 'Periode')));
    if (RP.loading || (!RP.data && !RP.err)) {
      if (!RP.loading && !RP.data && !RP.err) loadRapor();
      box.append(loadingBox(TX('fl.menyusun_rapor', 'Menyusun rapor…')));
      return box;
    }
    if (RP.err) { box.append(h('p', { class: 'muted small', text: RP.err })); return box; }
    raporFill(box, RP.data, RP.owner);
    return box;
  }

  // Isi rapor (dipakai kartu di Evaluasi dan kolom di tab Rapor)
  function raporFill(box, data, owner) {
    const r = Object.assign({ components: [], extra_nutrients: [], focus: [], harian: [], data_notes: [], notes: { catatan: [] }, overall: null, status: null, period: null, coverage: null }, data || {});
    if (r.saved) box.append(h('p', { class: 'muted small', text: TX('fl.rapor_ini_tersimpan_otomatis_saat_periodenya_sel', 'Rapor ini tersimpan otomatis saat periodenya selesai.') }));
    box.append(h('div', { class: 'rp-head' },
      h('p', null, h('strong', { class: 'rp-score', text: r.overall == null ? '–' : String(r.overall) }), h('small', { class: 'muted', text: ' dari 5' }),
        r.status ? h('span', { class: 'rp-st ' + r.status.toLowerCase(), text: r.status }) : null),
      r.period && r.coverage ? h('p', { class: 'muted small', text: `${r.period.from} sampai ${r.period.to} · catatan makan ${r.coverage.food_days} hari · form harian ${r.coverage.daily_days} hari` }) : null));
    box.append(h('div', { class: 'rp-list' }, r.components.map(c => h('div', { class: 'rp-row' },
      h('div', { class: 'rp-main' }, h('strong', { text: c.label }),
        h('span', { class: 'rp-st ' + (c.status ? c.status.toLowerCase() : 'kosong'), text: c.status || TX('fl.belum_ada_data', 'Belum ada data') })),
      h('div', { class: 'rp-bar', 'aria-hidden': 'true' }, h('span', { style: `width:${c.score ? c.score * 20 : 0}%` })),
      h('p', { class: 'muted small', text: c.note })))));
    if (r.extra_nutrients && r.extra_nutrients.length) box.append(h('div', { class: 'rp-notes' }, h('strong', { text: TX('fl.gizi_tambahan_rata_rata_per_hari_makan', 'Gizi tambahan, rata-rata per hari makan') }),
      r.extra_nutrients.map(x => h('p', { class: 'muted small', text: `${x.label}: ${x.avg}${x.unit ? ' ' + x.unit : ''}` }))));
    if (owner === 'me') box.append(targetBlock());
    if (r.focus.length) box.append(h('div', { class: 'rp-focus' }, h('strong', { text: TX('fl.fokus_periode_berikutnya', 'Fokus periode berikutnya') }),
      r.focus.map(f => h('p', { text: `${f.label}: ${f.tip}` }))));
    if (r.harian && r.harian.length) box.append(h('div', { class: 'rp-notes' }, h('strong', { text: TX('fl.dari_form_harian', 'Dari form harian') }),
      r.harian.map(x => h('p', { class: 'muted small', text: `${x.date} · mood ${x.mood || '-'} · energi ${x.energi ?? '-'}/5 · BAB ${x.bab || '-'}` }))));
    if (r.activities && r.activities.length) box.append(h('div', { class: 'rp-notes' },
      h('strong', { text: 'Olahraga tercatat' + (r.activity_km ? ' · total ±' + String(r.activity_km).replace('.', ',') + ' km' : '') }),
      r.activities.map(a => h('p', { class: 'muted small', text: `${a.date}: ${a.text}${a.km ? ' (' + String(a.km).replace('.', ',') + ' km)' : ''}` }))));
    if (r.notes && r.notes.catatan.length) box.append(h('div', { class: 'rp-notes' }, h('strong', { text: TX('fl.catatan', 'Catatan') }),
      r.notes.catatan.map(n => h('p', { class: 'muted small', text: `${n.date}: ${n.text}` }))));
    if (r.data_notes.length) box.append(h('ul', { class: 'muted small rp-data' }, r.data_notes.map(t => h('li', { text: t }))));
    return box;
  }

  // ---------- Tab Rapor: dua kolom (saya dan partner), seperti contoh rapor ----------
  // Cache sesi: tampilan langsung dari data terakhir, lalu diperbarui. Kalau penyimpanan diblokir, dilewati saja.
  const cacheRead = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
  const cacheWrite = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* tidak apa-apa */ } };
  const RPP = { type: 'week', prev: false, view: 'rapor', menu: false, me: null, partner: null, err: null, partnerErr: null, loading: false, tok: 0 };
  const RPH = { open: false, type: 'week', owner: 'me', lists: {}, fresh: {}, loading: false, err: null, sel: null, detail: null, detailErr: null, detailLoading: false, tok: 0, dtok: 0 };
  async function loadRaporPair() {
    const tok = ++RPP.tok;
    const q = `period=${RPP.type}${RPP.prev ? '&prev=1' : ''}`;
    const ck = `pj_rp:${RPP.type}:${RPP.prev ? 1 : 0}`;
    const cached = cacheRead(ck);
    RPP.loading = true; RPP.me = cached ? cached.me : null; RPP.partner = cached ? cached.partner : null; RPP.err = null; RPP.partnerErr = null; render();
    const linked = S.partner.status === 'linked';
    await Promise.all([
      Hub.api(`/api/rapor?${q}`).then(d => { RPP.me = d; }, e => { RPP.err = e.message; }),
      linked ? Hub.api(`/api/rapor?${q}&owner=partner`).then(d => { RPP.partner = d; }, e => { RPP.partnerErr = e.message; }) : null
    ]);
    if (RPP.me && !RPP.err) cacheWrite(ck, { me: RPP.me, partner: RPP.partner });
    if (tok !== RPP.tok) return;
    RPP.loading = false; render();
  }
  // Kondisi kesehatan dan pengaturan fase haid: hanya milik sendiri
  async function loadOwn() {
    if (RPP.ownLoading) return;
    RPP.ownLoading = true;
    try {
      const [c, st] = await Promise.all([Hub.api('/api/rapor?kind=conditions'), Hub.api('/api/rapor?kind=settings')]);
      RPP.own = { conditions: (c.conditions || []).map(x => x.name), notes: c.notes || {}, show_cycle: !!st.show_cycle, msg: '', busy: false };
    } catch (e) {
      RPP.own = { conditions: [], show_cycle: false, msg: e.message };
    }
    RPP.ownLoading = false; render();
  }
  // Info per kondisi (dibuat AI sekali, lalu disimpan). Tidak ada batas jumlah kondisi.
  async function makeInfo(own) {
    if (own.busy) return;
    own.busy = true;
    try {
      let pending = 1, guard = 0;
      while (pending > 0 && guard++ < 50) {
        own.msg = TX('fl.membuat_info', 'Membuat info kondisi…'); render();
        const r = await Hub.api('/api/rapor?kind=conditions', { method: 'POST' });
        own.notes = r.notes || own.notes; pending = r.pending || 0;
      }
      own.msg = TX('fl.info_siap', 'Info kondisi siap. Ini informasi umum, bukan diagnosis.');
    } catch (e) { own.msg = TX('fl.info_gagal', 'Info kondisi belum bisa dibuat. Coba lagi nanti.') + ' ' + e.message; }
    own.busy = false;
  }
  function infoList(own) {
    if (!own.conditions.length) return h('p', { class: 'muted small' }, TX('fl.info_kosong', 'Belum ada kondisi. Tambahkan di atas.'));
    const key = n => n.trim().toLowerCase();
    const wrap = h('div', { class: 'rp-info-list' });
    own.conditions.forEach(name => {
      const info = own.notes[key(name)];
      if (!info) {
        const b = h('button', { type: 'button', class: 'btn small ghost', disabled: !!own.busy }, TX('fl.buat_info', 'Buat info') + ' · ' + name);
        b.onclick = async () => { await makeInfo(own); render(); };
        wrap.append(h('div', { class: 'rp-info-miss' }, b));
        return;
      }
      const tips = (info.tips || []).map(t => h('li', { text: t }));
      wrap.append(h('details', { class: 'fold' },
        h('summary', { class: 'fold-sum' }, h('span', { class: 'fold-title', text: name }), h('span', { class: 'fold-q', 'aria-hidden': 'true', text: '?' })),
        h('div', { class: 'fold-body' },
          h('p', { class: 'small', text: info.summary || '' }),
          tips.length ? h('ul', { class: 'small' }, tips) : null,
          info.doctor ? h('p', { class: 'muted small', text: info.doctor }) : null)));
    });
    return wrap;
  }
  function ownCard() {
    const box = h('section', { class: 'rapor rp-own' },
      h('h3', null, TX('fl.kondisi_saya', 'Kondisi kesehatan (hanya kamu)')),
      h('p', { class: 'muted small' }, TX('fl.kondisi_info', 'Tambahkan kondisi yang kamu punya. Analisis rapor akan mengaitkan kebiasaanmu dengan kondisi ini. Ini bukan diagnosis, konsultasikan ke dokter.')));
    const own = RPP.own;
    if (!own) { box.append(loadingBox(TX('fl.menyusun_rapor', 'Menyusun rapor…'))); return box; }
    const input = h('input', { type: 'text', maxlength: '80', 'aria-label': TX('fl.nama_kondisi', 'Nama kondisi'), placeholder: TX('fl.kondisi_contoh', 'Contoh: diabetes, asam urat') });
    const chips = h('div', { class: 'rp-chips' }, own.conditions.map(name => {
      const b = h('button', { type: 'button', class: 'rp-chip', 'aria-label': TX('fl.hapus', 'Hapus') + ' ' + name }, name + ' ×');
      b.onclick = () => { own.conditions = own.conditions.filter(x => x !== name); own.msg = TX('fl.belum_disimpan', 'Belum disimpan.'); render(); };
      return b;
    }));
    const add = h('button', { type: 'button', class: 'btn small ghost' }, TX('fl.tambah', 'Tambah'));
    add.onclick = () => {
      const v = input.value.trim().replace(/\s+/g, ' ');
      if (!v) return;
      if (own.conditions.some(x => x.toLowerCase() === v.toLowerCase())) { own.msg = TX('fl.sudah_ada', 'Kondisi itu sudah ada.'); render(); return; }
      own.conditions = own.conditions.concat(v); own.msg = TX('fl.belum_disimpan', 'Belum disimpan.'); render();
    };
    const save = h('button', { type: 'button', class: 'btn small' }, TX('fl.simpan_kondisi', 'Simpan kondisi'));
    save.onclick = async () => {
      save.disabled = true;
      try {
        const r = await Hub.api('/api/rapor?kind=conditions', { method: 'PUT', body: { conditions: own.conditions.map(name => ({ name })) } });
        own.conditions = (r.conditions || []).map(x => x.name); own.msg = TX('fl.tersimpan', 'Tersimpan.');
        render();
        await makeInfo(own);
      } catch (e) { own.msg = e.message; }
      render();
    };
    const cyc = h('input', { type: 'checkbox' });
    cyc.checked = !!own.show_cycle;
    cyc.onchange = async () => {
      try {
        const r = await Hub.api('/api/rapor?kind=settings', { method: 'PUT', body: { show_cycle: cyc.checked } });
        own.show_cycle = !!r.show_cycle;
        own.msg = own.show_cycle ? TX('fl.fase_aktif', 'Fase haid aktif. Isi lewat form Harian.') : TX('fl.fase_nonaktif', 'Fase haid disembunyikan.');
      } catch (e) { own.msg = e.message; cyc.checked = !cyc.checked; }
      render();
    };
    box.append(
      h('div', { class: 'rp-own-row' }, input, add),
      chips,
      infoList(own),
      h('div', { class: 'rp-own-row' }, save),
      h('label', { class: 'rp-cycle' }, cyc, ' ', TX('fl.fase_toggle', 'Catat fase haid (opsional, hanya kamu yang melihat)')),
      h('p', { class: 'muted small', 'aria-live': 'polite' }, own.msg || ''));
    return box;
  }
  function rpSeg(items, cur, onpick, label) {
    return h('div', { class: 'sum-tabs', role: 'group', 'aria-label': label },
      items.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => { if (cur !== v) onpick(v); } }, t)));
  }
  function rpColumn(name, owner, data, err) {
    const box = h('section', { class: 'rapor' }, h('h3', { text: name }));
    if (err) { box.append(h('p', { class: 'muted small', text: err })); return box; }
    if (!data) { box.append(loadingBox(TX('fl.menyusun_rapor', 'Menyusun rapor…'))); return box; }
    raporFill(box, data, owner);
    box.append(aiBlock(owner));
    return box;
  }
  // Analisis singkat dari angka rapor (AI). Hasilnya tidak disimpan.
  function aiBlock(owner) {
    const out = h('div', { class: 'rp-ai', 'aria-live': 'polite' });
    const btn = h('button', { type: 'button', class: 'btn small ghost' }, TX('fl.buat_analisis_ai', 'Buat analisis dengan AI'));
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = TX('fl.menganalisis', 'Menganalisis…');
      try {
        const q = `period=${RPP.type}${RPP.prev ? '&prev=1' : ''}${owner === 'partner' ? '&owner=partner' : ''}`;
        const r = await Hub.api(`/api/rapor?kind=analysis&${q}`, { method: 'POST', body: {} });
        out.replaceChildren(h('strong', null, TX('fl.analisis_ai', 'Analisis AI')),
          h('p', null, (r && r.analysis) || TX('fl.belum_ada_analisis', 'Belum ada analisis.')),
          ...((r && r.focus) || []).map(f => h('p', { class: 'muted small' }, '• ' + f)),
          ...(((r && r.conditions) || []).length ? [h('h4', { class: 'rp-cond-title', text: 'Analisis per kondisi' }),
            h('div', { class: 'rp-cond-list' }, r.conditions.map(c => h('div', { class: 'rp-cond-card' },
              h('strong', { text: c.name }), h('p', { class: 'muted small', text: c.note }))))] : []),
          h('p', { class: 'muted small' }, TX('fl.analisis_tidak_disimpan', 'Dibuat AI dari angka rapor. Tidak disimpan. Bukan diagnosis; untuk kondisi medis, konsultasikan ke dokter.')));
        btn.remove();
      } catch (e) {
        out.replaceChildren(h('p', { class: 'muted small rp-tg-err' }, e.message));
        btn.disabled = false; btn.textContent = TX('fl.coba_lagi', 'Coba lagi');
      }
    };
    return h('div', { class: 'rp-ai-box' }, btn, out);
  }
  // Riwayat rapor: rapor yang tersimpan otomatis, dengan grafik skor per periode.
  const shortDay = s => { const d = mdate(s); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()].slice(0, 3); };
  const histLabel = it => it.period === 'month' ? monthTitle(it.start.slice(0, 7)) : it.period === 'week' ? `${shortDay(it.start)} – ${shortDay(it.end)}` : shortDay(it.start);
  async function loadHist() {
    const owner = RPH.owner, tok = ++RPH.tok, ck = 'pj_rh:' + owner;
    if (!RPH.lists[owner]) { const c = cacheRead(ck); if (Array.isArray(c)) RPH.lists[owner] = c; }
    RPH.inflight = true; RPH.loading = !RPH.lists[owner]; RPH.err = null; render();
    try {
      const j = await Hub.api(`/api/rapor?kind=history&owner=${owner}`);
      RPH.lists[owner] = j.items || []; cacheWrite(ck, RPH.lists[owner]); RPH.fresh[owner] = true;
      RPH.dataDays = RPH.dataDays || {}; RPH.dataDays[owner] = j.data_days || [];
    } catch (e) { if (!RPH.lists[owner]) RPH.err = e.message; }
    RPH.inflight = false;
    if (tok === RPH.tok) RPH.loading = false;
    render();
  }
  async function loadDetail(it) {
    const owner = RPH.owner, key = it.period + ':' + it.start, tok = ++RPH.dtok, ck = `pj_rd:${owner}:${key}`;
    RPH.sel = key; RPH.detailErr = null;
    const c = cacheRead(ck);
    RPH.detail = c || null; RPH.detailLoading = !c; render();
    try {
      const d = await Hub.api(`/api/rapor?kind=history&owner=${owner}&period=${it.period}&start=${it.start}`);
      cacheWrite(ck, d);
      if (tok === RPH.dtok) RPH.detail = d;
    } catch (e) { if (tok === RPH.dtok && !RPH.detail) RPH.detailErr = e.message; }
    if (tok === RPH.dtok) RPH.detailLoading = false;
    render();
  }
  // Pembagian warna skor (hanya tampilan; perhitungan rapor tidak berubah).
  function band(v) {
    if (v == null) return { k: 'none', t: 'Belum ada skor', r: '', c: '#9b97ad', msg: 'Belum ada skor untuk periode ini.' };
    if (v >= 4) return { k: 'good', t: 'Bagus', r: '4–5', c: '#2563eb', msg: 'Pertahankan kebiasaan ini.' };
    if (v >= 2.5) return { k: 'mid', t: 'Cukup', r: '2,5–3,9', c: '#f59e0b', msg: 'Masih ada ruang untuk naik.' };
    return { k: 'low', t: 'Perlu perbaikan', r: '0–2,4', c: '#ef4444', msg: 'Mulai dari satu kebiasaan kecil minggu ini.' };
  }
  // Cincin skor besar dengan keterangan rentang warna (gaya "Asklepios").
  function scoreRing(v) {
    const b = band(v), R = 56, C = 2 * Math.PI * R, frac = v == null ? 0 : Math.max(0, Math.min(5, Number(v))) / 5;
    const wrap = h('div', { class: 'score-ring' });
    wrap.innerHTML = `<svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Skor ${v == null ? 'belum ada' : g(v) + ' dari 5'}">`
      + `<circle cx="70" cy="70" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="12"/>`
      + `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${b.c}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(frac * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 70 70)"/>`
      + `<text x="70" y="72" text-anchor="middle" font-size="30" font-weight="700" fill="currentColor">${v == null ? '–' : g(v)}</text>`
      + `<text x="70" y="92" text-anchor="middle" font-size="11" fill="currentColor" opacity=".7">dari 5</text></svg>`;
    const rows = [['good', 'Bagus', '4–5'], ['mid', 'Cukup', '2,5–3,9'], ['low', 'Perlu perbaikan', '0–2,4']];
    wrap.append(h('div', { class: 'score-legend' }, rows.map(([k, t, r]) => h('div', { class: 'score-row b-' + k + (b.k === k ? ' on' : '') }, h('i', null), h('span', { text: t }), h('em', { text: r })))),
      h('p', { class: 'muted small', text: b.msg }));
    return wrap;
  }
  // Bar per komponen: panjang bar = skor dari 5, warna mengikuti rentang.
  // Bagian yang bisa dibuka: judul + tanda tanya. Isi tersembunyi sampai diketuk.
  function fold(title, hint, body, open) {
    const d = h('details', { class: 'fold' + (open ? ' open' : '') });
    if (open) d.open = true;
    d.append(h('summary', { class: 'fold-sum' },
      h('span', { class: 'fold-title', text: title }),
      h('span', { class: 'fold-q', 'aria-hidden': 'true', text: '?' })),
      h('div', { class: 'fold-body' }, hint ? h('p', { class: 'fold-hint muted small', text: hint }) : null, body));
    return d;
  }
  function compBars(list) {
    const box = h('div', { class: 'comp-bars' });
    (list || []).filter(c => c.score != null).forEach(c => {
      const b = band(c.score), pct = Math.max(0, Math.min(100, (Number(c.score) / 5) * 100)).toFixed(0);
      const track = h('div', { class: 'comp-track' });
      track.innerHTML = `<i class="comp-fill b-${b.k}" style="width:${pct}%"></i>`;
      box.append(h('div', { class: 'comp-row' }, h('div', { class: 'comp-top' }, h('span', { text: c.label }), h('em', { text: `${g(c.score)} · ${b.t}` })), track));
    });
    return box;
  }
  // Ringkasan cepat: rata-rata, jumlah periode bagus, dan periode terbaik.
  function histStats(scored) {
    const vals = scored.map(x => Number(x.overall));
    const avg = vals.reduce((s2, x) => s2 + x, 0) / vals.length;
    const best = scored.reduce((m, x) => (m == null || Number(x.overall) > Number(m.overall) ? x : m), null);
    const good = vals.filter(x => x >= 4).length;
    const card = (label, value) => h('div', { class: 'stat-card' }, h('span', { class: 'muted small', text: label }), h('strong', { text: value }));
    return h('div', { class: 'stat-cards' }, card('Rata-rata', g(avg) + ' / 5'), card('Periode bagus', good + ' dari ' + vals.length), card('Terbaik', g(Number(best.overall)) + ' · ' + histLabel(best)));
  }
  // Grafik batang per periode. Warna batang mengikuti rentang skor; garis putus-putus = rata-rata.
  function histSvg(pts) {
    const W = 320, H = 170, pad = 14, base = H - 34, n = pts.length;
    const slot = (W - pad * 2) / n, bw = Math.max(10, Math.min(30, slot * 0.6));
    const vals = pts.map(p => Number(p.overall) || 0), avg = vals.reduce((s2, x) => s2 + x, 0) / vals.length;
    const yAvg = base - (Math.max(0, Math.min(5, avg)) / 5) * (base - 24);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Grafik skor rapor"><line x1="${pad}" y1="${base}" x2="${W - pad}" y2="${base}" stroke="currentColor" stroke-opacity=".2"/>`;
    s += `<line x1="${pad}" y1="${yAvg.toFixed(1)}" x2="${W - pad}" y2="${yAvg.toFixed(1)}" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="4 4"/>`;
    pts.forEach((p, i) => {
      const v = Math.max(0, Math.min(5, Number(p.overall) || 0)), b = band(p.overall);
      const bh = (v / 5) * (base - 24), x = pad + i * slot + (slot - bw) / 2, y = base - bh, cx = (x + bw / 2).toFixed(1);
      s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(bh, 2).toFixed(1)}" rx="5" fill="${b.c}"/>`;
      s += `<text x="${cx}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-size="11" fill="currentColor">${g(v)}</text>`;
      const lbl = pts[0].period === 'day' ? String(mdate(p.start).getUTCDate()) : shortDay(p.start);
      s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">${lbl}</text>`;
    });
    return s + '</svg>';
  }
  // Kalender bulanan: tanggal yang punya rapor diberi titik; tanggal belum lewat/hari ini bisa dipilih.
  function calBlock(list) {
    const owner = RPH.owner, marked = new Set(list.map(x => x.start)), today = Hub.todayStr();
    const dataSet = new Set((RPH.dataDays && RPH.dataDays[owner]) || []);
    const pending = [...dataSet].filter(x => !marked.has(x) && x < today).length;
    if (!RPH.calMonth) RPH.calMonth = (list[0] ? list[0].start : today).slice(0, 7);
    const [yy, mm] = RPH.calMonth.split('-').map(Number);
    const days = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay() + 6) % 7;
    const selected = RPH.selDay || (RPH.detail && RPH.detail.period && RPH.detail.period.from) || null;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(h('span', { class: 'cal-empty' }));
    for (let d = 1; d <= days; d++) {
      const ds = `${yy}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const has = marked.has(ds), sel = selected === ds, future = ds > today, todo = !has && dataSet.has(ds);
      const attrs = { type: 'button', class: 'cal-day' + (has ? ' has' : '') + (todo ? ' todo' : '') + (sel ? ' sel' : ''), 'aria-pressed': String(sel), 'aria-label': `${ds}${has ? ', ada rapor' : (todo ? ', ada catatan, belum ada rapor' : ', belum ada catatan')}`, onclick: () => pickDay(ds, list) };
      if (future) attrs.disabled = true;
      cells.push(h('button', attrs, String(d), has ? h('i', { class: 'cal-dot' }) : (todo ? h('i', { class: 'cal-dot hollow' }) : null)));
    }
    const shift = k => { const d = new Date(Date.UTC(yy, mm - 1 + k, 1)); RPH.calMonth = d.toISOString().slice(0, 7); render(); };
    const nextBtn = { type: 'button', class: 'icon-btn', 'aria-label': 'Bulan berikutnya', onclick: () => shift(1) };
    if (RPH.calMonth >= today.slice(0, 7)) nextBtn.disabled = true;
    return h('section', { class: 'cal', 'data-owner': owner },
      h('div', { class: 'cal-head' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Bulan sebelumnya', onclick: () => shift(-1) }, '‹'),
        h('strong', { text: monthTitle(RPH.calMonth) }),
        h('button', nextBtn, '›')),
      h('div', { class: 'cal-week' }, ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(x => h('span', { text: x }))),
      h('div', { class: 'cal-grid' }, cells),
      h('div', { class: 'cal-foot' },
        h('p', { class: 'muted small', text: 'Titik penuh = ada rapor tersimpan. Titik kosong = ada catatan, rapor belum dibuat. Pilih tanggal untuk melihat atau membuatnya.' }),
        owner === 'me' && pending ? h('button', { type: 'button', class: 'btn small', disabled: !!RPH.busy, onclick: backfillDays }, RPH.busy ? 'Menyusun rapor…' : `Isi rapor ${pending} hari yang belum ada`) : null));
  }
  function pickDay(ds, list) {
    RPH.selDay = ds;
    const it = list.find(x => x.start === ds);
    if (it) { RPH.noDay = null; RPH.live = null; loadDetail(it); return; }
    RPH.sel = null; RPH.detail = null; RPH.detailErr = null; RPH.detailLoading = false; RPH.noDay = ds;
    RPH.live = null; RPH.liveErr = null;
    if (RPH.owner !== 'me') { RPH.liveLoading = false; render(); return; }
    loadLive(ds);
  }
  // Rapor tanggal lampau yang belum tersimpan: dihitung langsung (tidak disimpan sampai tombol Simpan ditekan).
  async function loadLive(ds) {
    const tok = ++RPH.dtok;
    RPH.liveLoading = true; RPH.liveErr = null; RPH.live = null; render();
    try {
      const d = await Hub.api(`/api/rapor?period=day&date=${ds}`);
      if (tok === RPH.dtok && RPH.noDay === ds) RPH.live = d;
    } catch (e) { if (tok === RPH.dtok && RPH.noDay === ds) RPH.liveErr = e.message; }
    if (tok === RPH.dtok) RPH.liveLoading = false;
    render();
  }
  async function saveLive(ds) {
    try {
      await Hub.api('/api/rapor?kind=save-day', { method: 'POST', body: { date: ds } });
      Hub.toast('Rapor tanggal ini sudah disimpan.');
      RPH.fresh[RPH.owner] = false; RPH.live = null; RPH.noDay = null; RPH.selDay = ds;
      await loadHist();
      const it = (RPH.lists[RPH.owner] || []).find(x => x.period === 'day' && x.start === ds);
      if (it) loadDetail(it);
    } catch (e) { RPH.liveErr = e.message; render(); }
  }
  // Isi rapor untuk hari lampau yang sudah punya catatan tetapi belum tersimpan (hanya milik sendiri).
  async function backfillDays() {
    RPH.busy = true; render();
    try {
      const r = await Hub.api('/api/rapor?kind=backfill-days', { method: 'POST', body: { days: 30 } });
      RPH.busy = false;
      Hub.toast(`${r.created} rapor dibuat, ${r.skipped} dilewati.`);
      RPH.fresh[RPH.owner] = false; await loadHist();
    } catch (e) { RPH.busy = false; Hub.toast(e.message); render(); }
  }
  // Kotak untuk tanggal yang belum punya rapor tersimpan: pratinjau dan tombol simpan.
  function liveBox() {
    const ds = RPH.noDay, box = h('div', { class: 'live-box' });
    box.append(h('p', { class: 'muted small', text: 'Rapor ' + shortDay(ds) + ' belum tersimpan.' }));
    if (RPH.liveLoading) { box.append(loadingBox(TX('fl.menyusun_rapor', 'Menyusun rapor…'))); return box; }
    if (RPH.liveErr) { box.append(h('p', { class: 'muted small', text: RPH.liveErr })); return box; }
    if (RPH.owner !== 'me' || !RPH.live) { box.append(h('p', { class: 'muted small', text: 'Rapor partner untuk tanggal ini belum tersimpan.' })); return box; }
    const d = RPH.live, empty = !d.coverage || (!d.coverage.food_days && !d.coverage.daily_days);
    if (empty) { box.append(h('p', { class: 'muted small', text: 'Belum ada catatan di tanggal ini, jadi rapor belum bisa dibuat.' })); return box; }
    box.append(h('button', { type: 'button', class: 'btn small', onclick: () => saveLive(ds) }, 'Simpan rapor tanggal ini'));
    box.append(scoreRing(d.overall), fold('Delapan komponen', 'Setiap komponen dinilai 0 sampai 5. Ketuk komponen untuk melihat nilainya.', compBars(d.components), true));
    raporFill(box, d, 'hist');
    return box;
  }
  // Grafik garis tren skor dengan zona warna dan garis target (4 = Bagus).
  function lineSvg(pts) {
    const W = 320, H = 170, pad = 16, top = 14, base = H - 30, n = pts.length;
    const yOf = v => base - (Math.max(0, Math.min(5, Number(v) || 0)) / 5) * (base - top);
    const xOf = i => n === 1 ? W / 2 : pad + i * ((W - pad * 2) / (n - 1));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tren skor rapor">`;
    [[4, 5, '#2563eb'], [2.5, 4, '#f59e0b'], [0, 2.5, '#ef4444']].forEach(([lo, hi, c]) => {
      s += `<rect x="${pad}" y="${yOf(hi).toFixed(1)}" width="${W - pad * 2}" height="${(yOf(lo) - yOf(hi)).toFixed(1)}" fill="${c}" fill-opacity=".08"/>`;
    });
    s += `<line x1="${pad}" y1="${yOf(4).toFixed(1)}" x2="${W - pad}" y2="${yOf(4).toFixed(1)}" stroke="#2563eb" stroke-opacity=".6" stroke-dasharray="4 4"/>`;
    s += `<text x="${W - pad}" y="${(yOf(4) - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity=".7">target 4</text>`;
    const path = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.overall).toFixed(1)}`).join(' ');
    s += `<polyline points="${path}" fill="none" stroke="var(--violet, #6200ea)" stroke-width="2.5" stroke-linejoin="round"/>`;
    pts.forEach((p, i) => {
      const x = xOf(i), y = yOf(p.overall), b = band(p.overall);
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${b.c}" stroke="#fff" stroke-width="1.5"/>`;
      s += `<text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" font-size="11" fill="currentColor">${g(Number(p.overall) || 0)}</text>`;
      const lbl = pts[0].period === 'day' ? String(mdate(p.start).getUTCDate()) : shortDay(p.start);
      s += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">${lbl}</text>`;
    });
    return s + '</svg>';
  }

  // Isi riwayat (dipakai di panel samping dan di tab Rekam jejak).
  function histBody() {
    const owner = RPH.owner, list = (RPH.lists[owner] || []).filter(x => x.period === RPH.type).sort((a, b) => b.start.localeCompare(a.start));
    const scored = list.filter(x => x.overall != null).slice(0, 12).reverse();
    const body = [];
    const partnerLinked = S.partner.status === 'linked';
    if (partnerLinked) body.push(rpSeg([['me', TX('fl.saya', 'Saya')], ['partner', S.partner.name || TX('fl.partner', 'Partner')]], owner,
      v => { if (RPH.owner !== v) { RPH.owner = v; RPH.sel = null; RPH.detail = null; loadHist(); } }, 'Pemilik rapor'));
    body.push(rpSeg([['day', 'Harian'], ['week', 'Mingguan'], ['month', 'Bulanan']], RPH.type,
      v => { RPH.type = v; RPH.sel = null; RPH.detail = null; RPH.selDay = null; RPH.noDay = null; render(); }, 'Jenis riwayat'));
    if (RPH.type === 'day' && RPH.lists[owner]) body.push(calBlock(list));
    if (!RPH.lists[owner] && RPH.loading) body.push(loadingBox(TX('fl.memuat_riwayat', 'Memuat riwayat…')));
    else if (!RPH.lists[owner] && RPH.err) body.push(h('p', { class: 'muted small', text: RPH.err }), h('button', { type: 'button', class: 'btn small', onclick: () => loadHist() }, TX('fl.coba_lagi', 'Coba lagi')));
    else if (!list.length) body.push(h('p', { class: 'muted small', text: TX('fl.riwayat_kosong', 'Belum ada rapor tersimpan untuk jenis ini. Rapor tersimpan otomatis saat periodenya selesai.') }));
    else {
      if (scored.length) {
        const chart = h('div', { class: 'rp-chart' });
        chart.innerHTML = histSvg(scored);
        const trend = h('div', { class: 'rp-chart' });
        trend.innerHTML = lineSvg(scored);
        body.push(histStats(scored), fold('Skor per periode', 'Batang menunjukkan skor tiap periode. Ketuk batang untuk membuka rapornya.', chart, true), fold('Tren skor', 'Garis menunjukkan arah skor dari waktu ke waktu. Garis putus-putus adalah target.', trend, true));
      }
      body.push(h('div', { class: 'rp-hist-list' }, list.map(it => h('button', { type: 'button', class: 'rp-hist-item', 'aria-pressed': String(RPH.sel === it.period + ':' + it.start), onclick: () => loadDetail(it) },
        h('strong', { text: histLabel(it) }),
        h('span', { class: 'muted small', text: it.overall != null ? `${g(it.overall)} dari 5` : 'Belum ada skor' })))));
    }
    // Otomatis buka periode terbaru yang sudah ada skornya, supaya komponen dan ringkasan langsung terlihat.
    if (!RPH.sel && !RPH.selDay && !RPH.noDay && list.length && !RPH.detail && !RPH.detailLoading && !RPH.detailErr) {
      const first = list.find(x => x.overall != null) || list[0];
      queueMicrotask(() => { if (!RPH.sel) loadDetail(first); });
    }
    const detail = h('div', { class: 'rp-hist-detail' });
    if (RPH.detailLoading && !RPH.detail) detail.append(loadingBox(TX('fl.menyusun_rapor', 'Menyusun rapor…')));
    else if (RPH.detailErr) detail.append(h('p', { class: 'muted small', text: RPH.detailErr }));
    else if (RPH.noDay) detail.append(liveBox());
    else if (RPH.detail) { detail.append(scoreRing(RPH.detail.overall), fold('Delapan komponen', 'Setiap komponen dinilai 0 sampai 5.', compBars(RPH.detail.components), true)); raporFill(detail, RPH.detail, 'hist'); }
    body.push(detail);
    return body;
  }

  function histDrawer() {
    const close = () => { RPH.open = false; render(); };
    const body = histBody();
    return h('div', null,
      h('div', { class: 'rp-hist-back', onclick: close }),
      h('aside', { class: 'rp-hist', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Riwayat rapor' },
        h('div', { class: 'rp-hist-head' }, h('h2', { text: 'Riwayat rapor' }),
          h('div', { class: 'rp-hist-acts' },
            h('button', { type: 'button', class: 'btn small ghost', onclick: () => { RPH.fresh[RPH.owner] = false; loadHist(); } }, TX('fl.muat_ulang', 'Muat ulang')),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Tutup riwayat', onclick: close }, icon('close')))),
        ...body));
  }

  function raporPage() {
    const back = h('button', { type: 'button', class: 'btn small ghost mp-back', onclick: () => { location.hash = ''; } }, icon('back'), TX('fl.kembali', 'Kembali'));
    const linkedNow = S.partner.status === 'linked';
    if (!RPP.loading && ((!RPP.me && !RPP.err) || (linkedNow && !RPP.partner && !RPP.partnerErr))) queueMicrotask(loadRaporPair);
    // Simpan otomatis rapor 30 hari terakhir milik sendiri yang punya catatan, sekali per pemuatan halaman.
    if (!RPP.autoSaved) {
      RPP.autoSaved = true;
      Hub.api('/api/rapor?kind=backfill-days', { method: 'POST', body: { days: 30 } })
        .then(j => { if (j && j.created > 0) { RPP.me = null; loadRaporPair(); } })
        .catch(() => { /* diam: rapor yang sudah ada tetap tampil */ });
    }
    // Tombol titik tiga membuka tab dari kiri berisi pengaturan rapor (tampilan, jenis, periode, dan aksi).
    const menuBtn = h('button', { type: 'button', class: 'icon-btn rp-more', title: 'Pengaturan rapor', 'aria-label': 'Pengaturan rapor', 'aria-haspopup': 'dialog', 'aria-expanded': String(RPP.menu),
      onclick: () => { RPP.menu = true; render(); } }, icon('more'));
    const sideMenu = () => {
      if (!RPP.menu) return null;
      const closeMenu = () => { RPP.menu = false; render(); };
      return h('div', null,
        h('div', { class: 'rp-side-back', onclick: closeMenu }),
        h('aside', { class: 'rp-side', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pengaturan rapor' },
          h('div', { class: 'rp-side-head' }, h('strong', { text: 'Pengaturan rapor' }),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Tutup pengaturan', onclick: closeMenu }, icon('close'))),
          h('p', { class: 'rp-side-label', text: 'Tampilan' }),
          rpSeg([['rapor', TX('fl.tab_rapor', 'Rapor')], ['rekam', TX('fl.tab_rekam', 'Rekam jejak')]], RPP.view,
            v => { RPP.view = v; if (v === 'rekam' && !RPH.inflight && !RPH.loading && !RPH.err && !RPH.fresh[RPH.owner]) queueMicrotask(loadHist); render(); }, 'Tampilan rapor'),
          h('p', { class: 'rp-side-label', text: 'Jenis rapor' }),
          rpSeg([['day', TX('fl.harian', 'Harian')], ['week', TX('fl.mingguan', 'Mingguan')], ['month', TX('fl.bulanan', 'Bulanan')]], RPP.type,
            v => { RPP.type = v; loadRaporPair(); }, TX('fl.jenis_rapor', 'Jenis rapor')),
          h('p', { class: 'rp-side-label', text: 'Periode' }),
          rpSeg([[false, TX('fl.berjalan', 'Berjalan')], [true, TX('fl.yang_lalu', 'Yang lalu')]], RPP.prev,
            v => { RPP.prev = v; loadRaporPair(); }, TX('fl.periode', 'Periode')),
          h('div', { class: 'rp-side-acts' },
            h('button', { type: 'button', class: 'rp-side-act', onclick: () => { RPH.open = true; RPP.menu = false; render(); } }, TX('fl.riwayat_panel', 'Riwayat rapor (panel)')),
            h('button', { type: 'button', class: 'rp-side-act', onclick: () => { RPP.menu = false; loadRaporPair(); } }, TX('fl.muat_ulang_rapor', 'Muat ulang rapor')))));
    };
    if (RPH.open && !RPH.inflight && !RPH.loading && !RPH.err && !RPH.fresh[RPH.owner]) queueMicrotask(loadHist);
    const ctl = h('div', { class: 'rp-page-ctl' }, menuBtn, sideMenu());
    if (RPP.view === 'rekam') {
      if (!RPH.inflight && !RPH.loading && !RPH.err && !RPH.fresh[RPH.owner]) queueMicrotask(loadHist);
      if (!RPP.own && !RPP.ownLoading) queueMicrotask(loadOwn);
      return h('section', { class: 'mp rapor-page', 'aria-label': 'Rekam jejak' },
        h('div', { class: 'mp-top' }, back),
        h('div', { class: 'mp-head' }, h('h2', { text: 'Rekam jejak' }),
          h('p', { class: 'muted small', text: 'Riwayat rapor, grafik skor per periode, dan kondisi kesehatan.' })),
        h('div', { class: 'rp-page-ctl' }, menuBtn, sideMenu()),
        h('section', { class: 'rekam-body' }, ...histBody()),
        ownCard());
    }
    if (!RPP.own && !RPP.ownLoading) queueMicrotask(loadOwn);
    const cols = h('div', { class: 'rapor-duo' }, rpColumn(TX('fl.saya', 'Saya'), 'me', RPP.me, RPP.err));
    if (S.partner.status === 'linked') cols.append(rpColumn(S.partner.name || TX('fl.partner', 'Partner'), 'partner', RPP.partner, RPP.partnerErr));
    else cols.append(h('section', { class: 'rapor' }, h('h3', { text: TX('fl.partner', 'Partner') }),
      h('p', { class: 'muted small', text: TX('fl.rapor_partner_belum', 'Partner belum terhubung. Hubungkan lewat halaman Akun untuk melihat rapornya di sini.') })));
    return h('section', { class: 'mp rapor-page', 'aria-label': TX('fl.rapor_kesehatan', 'Rapor kesehatan') },
      h('div', { class: 'mp-top' }, back),
      h('div', { class: 'mp-head' }, h('h2', { text: TX('fl.rapor_kesehatan', 'Rapor kesehatan') }),
        h('p', { class: 'muted small', text: TX('fl.rapor_dua_kolom', 'Rapor kalian berdampingan, dihitung dari catatan makan dan form harian.') })),
      ctl, ...(RPH.open ? [histDrawer()] : []), ownCard(), cols);
  }

  function evalPage() {
    const back = h('button', { type: 'button', class: 'btn small ghost mp-back', onclick: () => { location.hash = ''; } }, icon('back'), TX('fl.kembali', 'Kembali'));
    return h('section', { class: 'mp ev-page', 'aria-label': TX('fl.evaluasi', 'Evaluasi') },
      h('div', { class: 'mp-top' }, back),
      h('div', { class: 'mp-head' }, h('h2', { text: TX('fl.evaluasi', 'Evaluasi') }), h('p', { class: 'muted small', text: TX('fl.rapor_dan_ringkasan_mingguan_serta_bulanan', 'Rapor dan ringkasan mingguan serta bulanan.') })),
      raporCard(),
      sumCard());
  }
  // Form Harian dimuat SEKALI per kunjungan tab. Render ulang (refresh otomatis, ganti fokus) hanya memindahkan elemen yang sama,
  // supaya isian yang belum tersimpan tidak hilang dan form tidak memuat ulang terus.
  let harianBox = null, harianMounted = false, partnerHarianBox = null, harianMode = null;
  function harianPage() {
    // Ganti pemilik (kamu / pasangan) harus memuat ulang Harian, supaya tidak menampilkan isian orang lain.
    const mode = readOnly() ? 'p' : 'o';
    if (harianMode !== mode) { harianMode = mode; harianMounted = false; harianBox = null; partnerHarianBox = null; }
    let box;
    if (readOnly()) {
      // Pasangan: Harian hanya bisa dilihat, tanpa form.
      if (!partnerHarianBox) {
        partnerHarianBox = h('div', { class: 'cm harian-box partner-harian' });
        if (window.PJCustom && PJCustom.mountPartner) PJCustom.mountPartner(partnerHarianBox, null);
      }
      box = partnerHarianBox;
    } else {
      if (!harianBox) harianBox = h('div', { class: 'cm harian-box' });
      box = harianBox;
    }
    const back = h('button', { type: 'button', class: 'btn small ghost mp-back', onclick: () => { location.hash = ''; } }, icon('back'), TX('fl.kembali', 'Kembali'));
    if (!readOnly() && !harianMounted && window.PJCustom) { harianMounted = true; PJCustom.mount(box, 'harian', null); }
    return h('section', { class: 'mp harian-page', 'aria-label': TX('fl.form_harian', 'Form harian') },
      h('div', { class: 'mp-head' }, back, h('h2', { text: TX('fl.form_harian', 'Form harian') })),
      box);
  }
  function harianLink() {
    return h('button', { type: 'button', class: 'eval-link', onclick: () => { location.hash = '#harian'; } },
      h('span', { text: TX('fl.form_harian', 'Form harian') }), h('small', { text: TX('fl.form_harian_desc', 'Tidur, air, mood, BAB, dan catatan') }), icon('next'));
  }
  function evalLink() {
    return h('button', { type: 'button', class: 'eval-link', onclick: () => { location.hash = '#evaluasi'; } },
      h('span', { text: TX('fl.evaluasi', 'Evaluasi') }), h('small', { text: TX('fl.ringkasan_minggu_dan_bulan_ini', 'Ringkasan minggu dan bulan ini') }), icon('next'));
  }

  /* ---------- tampilan hari (desain baru) ---------- */
  let dayStats = null, dayLoadKey = null, harianModId = null;
  const dayKey = () => S.selected + '|' + S.owner;
  async function loadDayStats() {
    const key = dayKey(), date = S.selected, who = S.owner === 'partner' ? '&owner=partner' : '';
    try {
      if (!harianModId) {
        const list = await Hub.rpc('custom_modules_list');
        const m = list.ok && Array.isArray(list.json) ? list.json.find(x => x.key === 'harian') : null;
        harianModId = m ? m.id : null;
      }
      const [rp, ent] = await Promise.all([
        Hub.api(`/api/rapor?period=day&date=${date}${who}`),
        harianModId ? Hub.api(`/api/custom-entries?module_id=${harianModId}&date=${date}${who}`) : Promise.resolve({ data: {} }),
      ]);
      const comp = id => (rp.components || []).find(c => c.id === id) || {};
      dayStats = { key, data: (ent && ent.data) || {}, water: comp('water').value, sleep: comp('sleep').value, km: rp.activity_km || 0 };
    } catch (e) {
      dayStats = { key, data: {}, water: null, sleep: null, km: 0 };
    }
    dayLoadKey = null;
    if (dayKey() === key) render();
  }
  /* ---------- ikon aktivitas (SVG sendiri, gaya ungu) ---------- */
  const DV_ICON = {
    makanan: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24h32a16 14 0 0 1-32 0z" fill="#a78bfa"/><ellipse cx="24" cy="24" rx="16" ry="4" fill="#ddd6fe"/><circle cx="20" cy="20" r="5" fill="#fde68a"/><circle cx="20" cy="20" r="2.4" fill="#fbbf24"/><path d="M30 14c2-4 6-4 6-4s0 4-2 6" fill="none" stroke="#16a34a" stroke-width="2.4" stroke-linecap="round"/><circle cx="34" cy="16" r="3" fill="#4ade80"/></svg>',
    minuman: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 10h20l-2.5 30a3 3 0 0 1-3 2.8h-9a3 3 0 0 1-3-2.8z" fill="#bfdbfe" stroke="#60a5fa" stroke-width="1.6"/><path d="M15.4 20h17.2l-1 12.6a2 2 0 0 1-2 1.9H18.4a2 2 0 0 1-2-1.9z" fill="#60a5fa" opacity=".75"/><path d="M15 10h18" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/></svg>',
    tidur: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="22" width="36" height="6" rx="2" fill="#7c3aed"/><rect x="6" y="28" width="4" height="10" rx="1" fill="#6d28d9"/><rect x="38" y="28" width="4" height="10" rx="1" fill="#6d28d9"/><rect x="9" y="16" width="12" height="7" rx="3" fill="#c4b5fd"/><path d="M28 10h6l-6 6h6" fill="none" stroke="#7c3aed" stroke-width="2" stroke-linejoin="round"/><path d="M38 6h4l-4 4h4" fill="none" stroke="#a78bfa" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    olahraga: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 32c4-1 8-8 14-8l6 4c3 2 6 3 10 3l4 1v5c-6 1-14 0-20-1-5-1-9-2-14-4z" fill="#3b82f6"/><path d="M6 36h36" stroke="#1e3a8a" stroke-width="2.4" stroke-linecap="round"/><path d="M20 24l4-7 4 3" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round"/><rect x="14" y="36" width="20" height="3" rx="1.5" fill="#fff"/></svg>',
    mood: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="#fbbf24"/><circle cx="18" cy="20" r="2.6" fill="#78350f"/><circle cx="30" cy="20" r="2.6" fill="#78350f"/><path d="M15 29c3 5 15 5 18 0" fill="none" stroke="#78350f" stroke-width="2.6" stroke-linecap="round"/></svg>',
    catatan: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="7" width="28" height="34" rx="5" fill="#7c3aed"/><rect x="16" y="16" width="16" height="2.6" rx="1.3" fill="#ddd6fe"/><rect x="16" y="22" width="16" height="2.6" rx="1.3" fill="#ddd6fe"/><rect x="16" y="28" width="10" height="2.6" rx="1.3" fill="#ddd6fe"/></svg>',
  };

  function dayView() {
    const date = S.selected, isToday = date === today, ro = readOnly();
    const logs = logsOn(date), t = dayTotals(date), tg = targetNow() || 1;
    const pct = Math.max(0, Math.min(100, Math.round((t.calories / tg) * 100)));
    const st = dayStats && dayStats.key === dayKey() ? dayStats : null;
    if (!st && dayLoadKey !== dayKey()) { dayLoadKey = dayKey(); queueMicrotask(loadDayStats); }
    const d = (st && st.data) || {};
    const items = logs.flatMap(l => l.items);
    const mealKcal = sumItems(items).calories;
    const names = items.map(i => i.food_name).filter(Boolean);
    const flagged = items.filter(i => i.needs_review).length;
    const firstMeal = MEALS.find(m => logs.some(l => l.meal_type === m.id));
    const liter = st && st.water ? Math.round(Number(st.water) * 10) / 10 : null;
    const sleepH = st && st.sleep ? Math.round(Number(st.sleep) * 10) / 10 : null;
    const km = st && st.km ? Math.round(Number(st.km) * 10) / 10 : null;
    const sleepRange = d.tidur_malam ? String(d.tidur_malam).replace(/\s*[-–]\s*/, ' – ') : '';
    const atToday = date >= today;
    const goHarian = () => { location.hash = '#harian'; };
    const shift = n => { if (n > 0 && atToday) return; S.selected = Hub.addDays(S.selected, n); S.viewMonth = S.selected.slice(0, 7); load(); };

    const nav = h('div', { class: 'dv-nav' },
      h('button', { class: 'dv-arrow', type: 'button', 'aria-label': TX('fl.hari_sebelumnya', 'Hari sebelumnya'), onclick: () => shift(-1) }, icon('back')),
      h('div', { class: 'dv-date' }, h('strong', { text: isToday ? TX('fl.hari_ini', 'Hari ini') : longDate(date) }), h('span', { text: date })),
      h('button', { class: 'dv-arrow' + (atToday ? ' is-off' : ''), type: 'button', 'aria-label': TX('fl.hari_berikutnya', 'Hari berikutnya'), onclick: () => shift(1) }, icon('next')));

    const sum = h('section', { class: 'dv-sum', 'aria-label': TX('fl.ringkasan_hari', 'Ringkasan hari') },
      h('div', { class: 'dv-stats' },
        h('div', { class: 'dv-kcal' }, h('b', { text: kcal(t.calories) }), h('span', { text: 'kkal' })),
        h('div', { class: 'dv-macs' },
          h('div', {}, h('b', { text: g(t.protein) + ' g' }), h('span', { text: TX('fl.protein', 'Protein') })),
          h('div', {}, h('b', { text: g(t.carbs) + ' g' }), h('span', { text: TX('fl.karbohidrat', 'Karbohidrat') })),
          h('div', {}, h('b', { text: g(t.fat) + ' g' }), h('span', { text: TX('fl.lemak', 'Lemak') })))),
      h('div', { class: 'dv-ring', style: `--p:${pct}`, role: 'img', 'aria-label': `${pct}% dari target harian` },
        h('span', {}, h('b', { text: pct + '%' }), h('small', { text: TX('fl.target_harian', 'Target harian') }))));
    const note = flagged ? h('p', { class: 'dv-note', text: TX('fl.item_perkiraan_kasar', '{jumlah} item masih perkiraan kasar. Ketuk item bertanda "perlu dicek" untuk memeriksa.', { jumlah: flagged }) }) : null;

    const write = h('section', { class: 'dv-write' },
      h('button', { class: 'dv-write-top', type: 'button', onclick: goHarian },
        h('span', { class: 'dv-ic dv-ic-pen', 'aria-hidden': 'true', text: '✎' }),
        h('span', { class: 'dv-write-txt' },
          h('strong', { text: TX('fl.tulis_bebas', 'Tulis bebas') }),
          h('small', { text: TX('fl.tulis_bebas_desc', 'Apa pun yang kamu makan, minum, atau lakukan hari ini...') })),
        h('span', { class: 'dv-chev', 'aria-hidden': 'true' }, icon('next'))),
      ro ? null : h('button', { class: 'dv-ai', type: 'button', onclick: goHarian }, '✦ ' + TX('fl.susun_ai', 'Susun dengan AI')));

    const row = (ic, title, sub, pill, onclick, tone) => { const ico = h('span', { class: 'dv-ic', 'aria-hidden': 'true' }); ico.innerHTML = DV_ICON[ic] || ''; return h('button', { class: 'dv-row', type: 'button', onclick },
      ico,
      h('span', { class: 'dv-row-txt' }, h('strong', { text: title }), h('small', { text: sub })),
      pill ? h('span', { class: 'dv-pill' + (tone ? ' ' + tone : ''), text: pill }) : null,
      h('span', { class: 'dv-chev', 'aria-hidden': 'true' }, icon('next'))); };
    const acts = h('section', { class: 'dv-acts', 'aria-label': TX('fl.aktivitas_hari_ini', 'Aktivitas hari ini') },
      h('div', { class: 'dv-acts-head' },
        h('h2', { text: TX('fl.aktivitas_hari_ini', 'Aktivitas hari ini') }),
        h('button', { class: 'dv-more', type: 'button', onclick: goHarian, text: TX('fl.lihat_semua', 'Lihat semua') })),
      row('makanan', TX('fl.makanan', 'Makanan'),
        names.length ? names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : '') : TX('fl.belum_ada_makanan', 'Belum ada makanan dicatat'),
        mealKcal ? '+' + kcal(mealKcal) + ' kkal' : '',
        () => { if (firstMeal) location.hash = '#meal/' + firstMeal.id; else if (!ro) openAdd(); }),
      row('minuman', TX('fl.minuman', 'Minuman'),
        d.minuman || (liter != null ? TX('fl.air_putih', 'Air putih') + ' ' + liter + ' liter' : TX('fl.belum_dicatat', 'Belum dicatat')),
        liter != null ? liter + ' liter' : '', goHarian),
      row('tidur', TX('fl.tidur', 'Tidur'), sleepRange || TX('fl.belum_dicatat', 'Belum dicatat'), sleepH ? sleepH + ' jam' : '', goHarian),
      row('olahraga', TX('fl.olahraga', 'Olahraga'), d.olahraga || (km ? TX('fl.tercatat', 'Tercatat') + ' ' + km + ' km' : TX('fl.belum_dicatat', 'Belum dicatat')), km ? km + ' km' : '', goHarian),
      row('mood', TX('fl.mood', 'Mood'), d.mood ? TX('fl.suasana_hari_ini', 'Suasana hari ini') : TX('fl.belum_dicatat', 'Belum dicatat'), d.mood || '', goHarian, 'soft'),
      row('catatan', TX('fl.catatan_lainnya', 'Catatan lainnya'), d.catatan || TX('fl.belum_ada_catatan_lain', 'Belum ada catatan'), d.catatan ? TX('fl.catatan', 'Catatan') : '', goHarian));

    const save = ro ? null : h('button', { class: 'dv-save', type: 'button', onclick: () => { if (window.PJCustom && PJCustom.flush) PJCustom.flush(); toast(TX('fl.tersimpan', 'Tersimpan.')); } }, TX('fl.simpan', 'Simpan'));
    const list = (NUT.list || []).filter(x => !['kcal', 'protein', 'carbs', 'fat'].includes(x.key));
    const sums = sumExtras(items);
    const nut = list.length ? h('section', { class: 'dv-nut', 'aria-label': TX('fl.zat_gizi_lain', 'Zat gizi lain') },
      h('div', { class: 'dv-nut-head' }, h('h3', { text: TX('fl.zat_gizi_lain', 'Zat gizi lain') }),
        h('small', { text: list.filter(x => sums[x.key]).length + ' dari ' + list.length + ' terisi' })),
      h('div', { class: 'dv-nut-grid' }, list.map(x => {
        const v = sums[x.key] || 0, has = v !== 0, pctN = x.target ? Math.min(100, Math.round((v / x.target) * 100)) : null;
        return h('div', { class: 'dv-nut-cell' + (has ? '' : ' is-empty') },
          h('small', { text: x.label }),
          h('b', { text: has ? g(v) + (x.unit ? ' ' + x.unit : '') : '—' }),
          pctN !== null ? h('i', { style: `--w:${has ? pctN : 0}` }) : null);
      }))) : null;
    const title = h('h2', { class: 'dv-title', text: TX('fl.dasbor', 'Dasbor') });
    return h('div', { class: 'dv' }, title, nav, sum, nut, note, write, acts, save);
  }

  function render() {
    if (location.hash !== '#harian') harianMounted = false;
    if (location.hash === '#harian') dayStats = null; // setelah dari Harian, ringkasan dimuat ulang
    const view = $('#view');
    view.className = 'fl' + (readOnly() ? ' partner' : '');
    if (animateNext) { view.classList.add('enter'); animateNext = false; }
    view.replaceChildren();
    const onRapor = location.hash === '#rapor';
    // Ketiga tab berpindah di dalam halaman yang sama (tanpa muat ulang), supaya pil biru bisa meluncur.
    const goTab = (hash) => (e) => {
      e.preventDefault();
      const pill = tabNav.querySelector('.fl-pill');
      if (pill) pillFrom = { left: pill.offsetLeft, width: pill.offsetWidth };
      if (location.hash === hash) return;
      location.hash = hash;
    };
    const tabNav = h('nav', { class: 'fl-tabs', 'aria-label': TX('fl.bagian', 'Bagian') },
      h('span', { class: 'fl-pill', 'aria-hidden': 'true' }),
      h('a', onRapor || location.hash === '#harian' ? { href: '/foodlog', onclick: goTab(''), text: TX('fl.makan', 'Makan') } : { href: '/foodlog', 'aria-current': 'page', text: TX('fl.makan', 'Makan') }),
      h('a', location.hash === '#harian' ? { href: '/foodlog#harian', 'aria-current': 'page', onclick: goTab('#harian'), text: TX('fl.harian', 'Harian') } : { href: '/foodlog#harian', onclick: goTab('#harian'), text: TX('fl.harian', 'Harian') }),
      h('a', onRapor ? { href: '/foodlog#rapor', 'aria-current': 'page', onclick: goTab('#rapor'), text: TX('fl.rapor', 'Rapor') } : { href: '/foodlog#rapor', onclick: goTab('#rapor'), text: TX('fl.rapor', 'Rapor') }));
    view.append(tabNav);
    // Pil biru: mulai dari posisi tab sebelumnya, lalu meluncur ke tab aktif.
    requestAnimationFrame(() => {
      const act = tabNav.querySelector('a[aria-current="page"]'), pill = tabNav.querySelector('.fl-pill');
      if (!act || !pill) return;
      const to = { left: act.offsetLeft, width: act.offsetWidth };
      if (pillFrom) {
        pill.style.transition = 'none';
        pill.style.left = pillFrom.left + 'px'; pill.style.width = pillFrom.width + 'px';
        void pill.offsetWidth; // paksa posisi awal dihitung dulu
        pill.style.transition = '';
        pillFrom = null;
      }
      pill.style.left = to.left + 'px'; pill.style.width = to.width + 'px';
    });
    const fab = $('#fab');
    fab.hidden = readOnly() || ['#rapor', '#evaluasi', '#harian'].includes(location.hash);
    if (!fab.dataset.ready) { fab.append(icon('plus'), TX('fl.catat_makanan', 'Catat makanan')); fab.onclick = () => openAdd(); fab.dataset.ready = '1'; }

    if (readOnly() && S.partner.status !== 'linked') {
      view.append(h('div', { class: 'empty-day' },
        h('h3', { text: S.partner.status === 'pending' ? TX('fl.menunggu_partnermu', 'Menunggu partnermu') : TX('fl.partner_belum_terhubung', 'Partner belum terhubung') }),
        h('p', { class: 'muted', text: S.partner.status === 'pending' ? TX('fl.partnermu_perlu_memasukkan_emailmu_di_halaman_ak', 'Partnermu perlu memasukkan emailmu di halaman Akun. Setelah itu kalian bisa saling melihat catatan.') : TX('fl.masukkan_email_pasanganmu_di_halaman_akun_kalian', 'Masukkan email pasanganmu di halaman Akun. Kalian bisa saling melihat catatan setelah sama-sama terhubung.') }),
        h('a', { class: 'btn small', href: '/', text: TX('fl.buka_halaman_akun', 'Buka halaman Akun') })));
      return;
    }
    const mm = /^#meal\/([a-z_]+)$/.exec(location.hash), mealNow = mm && MEALS.find(x => x.id === mm[1]);
    if (mealNow) { view.append(mealPage(mealNow)); return; }
    if (location.hash === '#evaluasi') { view.append(evalPage()); return; }
    if (location.hash === '#harian') { view.append(harianPage()); return; }
    if (location.hash === '#rapor') { view.append(raporPage()); return; }
    view.append(dayView(), h('details', { class: 'dv-cal' }, h('summary', { text: TX('fl.pilih_tanggal_lain', 'Pilih tanggal lain') }), calendar()));
    if (S.error) { view.append(h('div', { class: 'empty-day' }, h('h3', { text: TX('fl.catatan_belum_bisa_dimuat', 'Catatan belum bisa dimuat') }), h('p', { class: 'muted', text: S.error }), h('button', { class: 'btn small', type: 'button', text: TX('fl.coba_lagi', 'Coba lagi'), onclick: () => load() }))); return; }
    view.append(evalLink());
    if (S.loading && !S.logs.length) {
      // Kerangka kartu saat memuat, supaya layar tidak terlihat kosong.
      view.append(h('div', { class: 'fl-skel', role: 'status', 'aria-label': TX('fl.memuat_catatan', 'Memuat catatan…') },
        [0, 1, 2].map(() => h('div', { class: 'fl-skel-card' }, h('span', { class: 'fl-skel-line w60' }), h('span', { class: 'fl-skel-line w90' }), h('span', { class: 'fl-skel-line w40' })))));
      return;
    }
    const hasAny = logsOn(S.selected).length > 0;
    if (!hasAny && !readOnly()) {
      view.append(h('div', { class: 'empty-day' },
        h('h3', { text: S.selected === today ? TX('fl.belum_ada_yang_dicatat_hari_ini', 'Belum ada yang dicatat hari ini') : TX('fl.tidak_ada_catatan_di_tanggal_ini', 'Tidak ada catatan di tanggal ini') }),
        h('p', { class: 'muted', text: TX('fl.tulis_saja_apa_yang_dimakan_misalnya_nasi_goreng', 'Tulis saja apa yang dimakan, misalnya "nasi goreng 1 piring + es teh". Kalori dan gizinya terisi otomatis. Bisa juga lewat WhatsApp.') }),
        h('button', { class: 'btn small', type: 'button', onclick: () => openAdd() }, icon('plus'), TX('fl.catat_makanan', 'Catat makanan'))));
      return;
    }
    if (!hasAny && readOnly()) { view.append(h('p', { class: 'muted center', text: TX('fl.belum_ada_catatan_di_tanggal_ini', 'Belum ada catatan di tanggal ini.') })); return; }
    const meals = h('div', { class: 'meals' });
    MEALS.forEach(m => { const c = mealCard(m); if (c) meals.append(c); });
    view.append(h('h2', { class: 'dv-sec', text: TX('fl.makanan_per_waktu', 'Makanan per waktu') }), meals);
  }

  /* ---------- lembar dialog ---------- */
  function sheet(label, build) {
    const dlg = h('dialog', { class: 'sheet', 'aria-label': label });
    const close = () => { try { dlg.close(); } catch (e) { /* sudah tertutup */ } dlg.remove(); };
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => dlg.remove());
    dlg.append(build(close));
    document.body.append(dlg); dlg.showModal();
    return { dlg, close };
  }
  const head = (title, close) => h('div', { class: 'sheet-head' }, h('h2', { text: title }), h('button', { class: 'icon-btn', type: 'button', 'aria-label': TX('fl.tutup', 'Tutup'), onclick: close }, icon('close')));

  function actionSheet(title, actions) {
    sheet(title, close => h('div', { class: 'sheet-in' }, head(title, close),
      h('div', { class: 'acts' }, actions.map(a => h('button', { class: 'act' + (a.danger ? ' danger' : ''), type: 'button', onclick: () => { close(); a.run(); } }, icon(a.icon), a.label)))));
  }
  function dayMenu() {
    actionSheet(longDate(S.selected), [
      { label: TX('fl.tambah_makanan', 'Tambah makanan'), icon: 'plus', run: () => openAdd() },
      { label: TX('fl.hapus_semua_catatan_hari_ini', 'Hapus semua catatan hari ini'), icon: 'trash', danger: true, run: async () => {
        if (!(await Hub.confirmSheet({ title: TX('fl.hapus_satu_hari_penuh', 'Hapus satu hari penuh?'), body: TX('fl.semua_catatan_hapus', 'Semua catatan {tanggal} akan dihapus dan tidak bisa dikembalikan.', { tanggal: longDate(S.selected) }), confirm: TX('fl.hapus_hari_ini', 'Hapus hari ini'), danger: true }))) return;
        try { const r = await Hub.api('/api/food-log?date=' + S.selected, { method: 'DELETE' }); toast(r.deleted ? TX('fl.catatan_hari_itu_dihapus', 'Catatan hari itu dihapus') : TX('fl.tidak_ada_yang_dihapus', 'Tidak ada yang dihapus')); load({ silent: true }); } catch (e) { toast(e.message); }
      } },
    ]);
  }
  function mealMenu(m, log) {
    actionSheet(m.label, [
      { label: TX('fl.tambah_item', 'Tambah item'), icon: 'plus', run: () => openAdd({ meal: m.id }) },
      { label: TX('fl.hapus', 'Hapus ') + m.label.toLowerCase() + ' ini', icon: 'trash', danger: true, run: async () => {
        if (!(await Hub.confirmSheet({ title: TX('fl.hapus_waktu', 'Hapus {waktu}?', { waktu: m.label.toLowerCase() }), body: TX('fl.semua_item_di_waktu_makan_ini_ikut_terhapus', 'Semua item di waktu makan ini ikut terhapus.'), confirm: TX('fl.hapus_2', 'Hapus'), danger: true }))) return;
        try { await Hub.api('/api/food-log/' + log.id, { method: 'DELETE' }); toast(m.label + ' dihapus'); load({ silent: true }); } catch (e) { toast(e.message); }
      } },
    ]);
  }

  /* ---------- foto: kecilkan sebelum kirim ---------- */
  async function shrink(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('x')); im.src = URL.createObjectURL(file); });
    }
    const w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight, k = Math.min(1, 1280 / Math.max(w, hh));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hh * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.82);
    return { data: url.slice(url.indexOf(',') + 1), mimeType: 'image/jpeg', preview: url };
  }

  /* ---------- catat makanan ---------- */
  function mealSelect(selected) {
    const sel = h('select', { name: 'meal' }, h('option', { value: '', text: TX('fl.otomatis', 'Otomatis') }), MEALS.map(m => h('option', { value: m.id, text: m.label })));
    sel.value = selected || ''; return sel;
  }
  function openAdd({ meal = null } = {}) {
    const date = S.selected;
    sheet(TX('fl.catat_makanan', 'Catat makanan'), close => {
      let tab = 'ai', photo = null, busy = false, aiReady = null;
      Hub.api('/api/config').then(c => { aiReady = !!(c && c.ai_ready); drawPrev(); }).catch(() => {});
      const err = h('p', { class: 'err', role: 'alert' });
      const text = h('textarea', { name: 'text', placeholder: TX('fl.contoh_tadi_makan_nasi_goreng_1_piring_es_teh', 'Contoh: tadi makan nasi goreng 1 piring + es teh'), maxlength: '1000', 'aria-label': TX('fl.apa_yang_dimakan', 'Apa yang dimakan') });
      const mealAi = mealSelect(meal), mealMan = mealSelect(meal);
      const dateAi = h('input', { type: 'date', value: date, max: Hub.addDays(today, 1), required: true }), dateMan = h('input', { type: 'date', value: date, max: Hub.addDays(today, 1), required: true });
      const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': TX('fl.pilih_foto_makanan', 'Pilih foto makanan') });
      const prev = h('div', { class: 'photo-pick' });
      const submit = h('button', { class: 'btn wide', type: 'submit' });
      const f = { name: h('input', { required: true, maxlength: '120', placeholder: TX('fl.nasi_goreng', 'Nasi goreng'), autocomplete: 'off' }), portion: h('input', { maxlength: '60', placeholder: '1 piring', autocomplete: 'off' }),
        cal: h('input', { type: 'number', min: '0', max: '20000', inputmode: 'numeric', placeholder: TX('fl.terisi_otomatis', 'Terisi otomatis') }),
        p: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', placeholder: TX('fl.otomatis', 'Otomatis') }), c: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', placeholder: TX('fl.otomatis', 'Otomatis') }), fat: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', placeholder: TX('fl.otomatis', 'Otomatis') }),
        notes: h('input', { maxlength: '200', placeholder: TX('fl.opsional', 'Opsional') }) };
      const exIn = {};
      NUT.list.forEach(x => { exIn[x.key] = h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', placeholder: TX('fl.opsional', 'Opsional') }); });
      const field = (label, el, hint) => h('label', { class: 'field' }, h('span', { text: label }), el, hint ? h('span', { class: 'hint', text: hint }) : null);

      /* Isi gizi otomatis dari tabel makanan Indonesia (tanpa AI) saat nama / porsi diketik. Kolom yang sudah diisi tangan tidak ditimpa. */
      const auto = { cal: true, p: true, c: true, fat: true };
      const slots = [['cal', f.cal, 'calories'], ['p', f.p, 'protein'], ['c', f.c, 'carbs'], ['fat', f.fat, 'fat']];
      slots.forEach(([k, el]) => el.addEventListener('input', () => { auto[k] = el.value === ''; }));
      const sugg = h('p', { class: 'hint suggest', 'aria-live': 'polite' });
      let lastHit = null, sugSeq = 0, sugTimer = null;
      const applyHit = (hit, name) => {
        lastHit = hit;
        for (const [k, el, key] of slots) if (auto[k]) el.value = hit && hit[key] !== null && hit[key] !== undefined ? String(hit[key]) : '';
        NUT.list.forEach(x => { if (exIn[x.key] && exIn[x.key].value === '' && hit && hit.nutrients && hit.nutrients[x.key] != null) exIn[x.key].value = String(hit.nutrients[x.key]); });
        f.portion.placeholder = hit && hit.portion_assumed ? hit.portion : '1 piring';
        sugg.textContent = hit
          ? TX('fl.perkiraan_otomatis', 'Perkiraan otomatis dari tabel makanan umum: {makanan}, ±{gram} g.{tebakan} Ubah kalau berbeda.', { makanan: hit.matched, gram: hit.grams, tebakan: hit.review ? TX('fl.tebakan_kasar', ' Tebakan kasar, cek lagi ya.') : '' })
          : (name ? TX('fl.belum_ada_di_tabel_makanan_isi_kalorinya_sendiri', 'Belum ada di tabel makanan. Isi kalorinya sendiri.') : '');
      };
      const suggest = async () => {
        const name = f.name.value.trim(), seq = ++sugSeq;
        if (name.length < 2) { applyHit(null, ''); return; }
        try {
          const r = await Hub.api('/api/food-suggest?name=' + encodeURIComponent(name) + '&portion=' + encodeURIComponent(f.portion.value.trim()));
          if (seq === sugSeq) applyHit(r && r.match, name);
        } catch (e) { if (seq === sugSeq) applyHit(null, ''); }
      };
      const queueSuggest = () => { clearTimeout(sugTimer); sugTimer = setTimeout(suggest, 350); };
      f.name.addEventListener('input', queueSuggest); f.portion.addEventListener('input', queueSuggest);

      const aiPane = h('div', { class: 'stack' }, field(TX('fl.apa_yang_dimakan_2', 'Apa yang dimakan?'), text), prev,
        h('details', { class: 'more' }, h('summary', { text: TX('fl.waktu_makan_dan_tanggal', 'Waktu makan dan tanggal') }), h('div', { class: 'row2' }, field(TX('fl.waktu_makan', 'Waktu makan'), mealAi), field(TX('fl.tanggal', 'Tanggal'), dateAi))));
      const manPane = h('div', { class: 'stack' }, field(TX('fl.nama_makanan', 'Nama makanan'), f.name), h('div', { class: 'row2' }, field(TX('fl.porsi', 'Porsi'), f.portion), field(TX('fl.kalori_kkal', 'Kalori (kkal)'), f.cal)),
        h('div', { class: 'row3' }, field(TX('fl.protein_g', 'Protein (g)'), f.p), field(TX('fl.karbo_g', 'Karbo (g)'), f.c), field(TX('fl.lemak_g', 'Lemak (g)'), f.fat)), sugg,
        NUT.list.length ? h('details', { class: 'more' }, h('summary', { text: TX('fl.zat_gizi_lain', 'Zat gizi lain (opsional)') }), h('div', { class: 'row2' }, NUT.list.map(x => field(`${x.label}${x.unit ? ' (' + x.unit + ')' : ''}`, exIn[x.key])))) : null,
        h('div', { class: 'row2' }, field(TX('fl.waktu_makan', 'Waktu makan'), mealMan), field(TX('fl.tanggal', 'Tanggal'), dateMan)), field(TX('fl.catatan', 'Catatan'), f.notes));

      const drawPrev = () => {
        prev.replaceChildren(
          h('button', { class: 'btn quiet small', type: 'button', onclick: () => fileIn.click() }, icon('camera'), photo ? TX('fl.ganti_foto', 'Ganti foto') : TX('fl.tambah_foto', 'Tambah foto')),
          photo ? h('div', { class: 'photo-prev' }, h('img', { src: photo.preview, alt: TX('fl.foto_makanan_yang_dipilih', 'Foto makanan yang dipilih') }), h('button', { type: 'button', 'aria-label': TX('fl.hapus_foto', 'Hapus foto'), onclick: () => { photo = null; drawPrev(); } }, icon('close'))) : h('span', { class: 'hint muted', text: aiReady === false ? TX('fl.ai_belum_aktif_foto_disimpan_tulis_juga_nama_mak', 'AI belum aktif. Foto disimpan, tulis juga nama makanannya.') : TX('fl.foto_akan_dikenali_otomatis', 'Foto akan dikenali otomatis.') }));
      };
      fileIn.addEventListener('change', async () => {
        const file = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (!file) return;
        err.textContent = '';
        try { photo = await shrink(file); drawPrev(); } catch (e) { err.textContent = TX('fl.foto_tidak_bisa_dibaca_coba_foto_lain_jpg_atau_p', 'Foto tidak bisa dibaca. Coba foto lain (JPG atau PNG).'); }
      });
      const setTab = t => {
        tab = t; aiPane.hidden = t !== 'ai'; manPane.hidden = t !== 'manual'; err.textContent = '';
        tabs.forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === t)));
        submit.textContent = t === 'ai' ? TX('fl.catat', 'Catat') : TX('fl.simpan', 'Simpan');
      };
      const tabs = [h('button', { type: 'button', role: 'tab', 'data-t': 'ai', onclick: () => setTab('ai') }, TX('fl.tulis_atau_foto', 'Tulis atau foto')), h('button', { type: 'button', role: 'tab', 'data-t': 'manual', onclick: () => setTab('manual') }, TX('fl.isi_manual', 'Isi manual'))];

      const form = h('form', { class: 'stack', novalidate: true, onsubmit: async e => {
        e.preventDefault(); if (busy) return; err.textContent = '';
        let body;
        if (tab === 'ai') {
          const t = text.value.trim();
          if (!t && !photo) { err.textContent = TX('fl.tulis_makanannya_atau_tambahkan_foto', 'Tulis makanannya atau tambahkan foto.'); return; }
          if (!t && photo && aiReady === false) { err.textContent = TX('fl.tulis_nama_makanannya_dulu_karena_ai_belum_aktif', 'Tulis nama makanannya dulu, karena AI belum aktif untuk mengenali foto.'); return; }
          body = { date: dateAi.value || date }; if (t) body.text = t; if (photo) body.image = { data: photo.data, mimeType: photo.mimeType }; if (mealAi.value) body.meal_type = mealAi.value;
        } else {
          const name = f.name.value.trim(); if (!name) { err.textContent = TX('fl.isi_nama_makanannya', 'Isi nama makanannya.'); return; }
          const item = { food_name: name }, put = (k, el) => { if (el.value !== '') item[k] = Number(el.value); };
          if (f.portion.value.trim()) item.portion = f.portion.value.trim();
          else if (lastHit && lastHit.portion_assumed && auto.cal) item.portion = lastHit.portion; // porsi lazim yang dipakai menghitung
          put('calories', f.cal); put('protein', f.p); put('carbs', f.c); put('fat', f.fat);
          NUT.list.forEach(x => { if (exIn[x.key].value !== '') { item.nutrients = item.nutrients || {}; item.nutrients[x.key] = Number(exIn[x.key].value); } });
          if (lastHit && lastHit.review && auto.cal) item.needs_review = true;
          if (f.notes.value.trim()) item.notes = f.notes.value.trim();
          body = { date: dateMan.value || date, items: [item] }; if (mealMan.value) body.meal_type = mealMan.value;
        }
        busy = true; submit.disabled = true; submit.textContent = tab === 'ai' ? TX('fl.merapikan', 'Merapikan…') : TX('fl.menyimpan', 'Menyimpan…');
        try {
          const r = await Hub.api('/api/food-log', { method: 'POST', body });
          const names = (r.added && r.added.length ? r.added : []).map(i => i.food_name).join(', ');
          toast(TX('fl.dicatat', 'Dicatat: {nama}.{perkiraan}', { nama: names || TX('fl.makanan_kecil', 'makanan'), perkiraan: r.log && r.log.needs_review ? TX('fl.ada_perkiraan', ' Ada angka perkiraan, ditandai "perlu dicek".') : '' }));
          close(); S.selected = body.date; S.viewMonth = body.date.slice(0, 7); await load();
        } catch (ex) {
          err.textContent = ex.message; busy = false; submit.disabled = false; setTab(tab);
        }
      } }, aiPane, manPane, err, submit, fileIn);
      drawPrev(); setTab('ai');
      return h('div', { class: 'sheet-in' }, head(TX('fl.catat_makanan', 'Catat makanan'), close), h('div', { class: 'seg2', role: 'tablist' }, tabs), form);
    });
  }

  /* ---------- ubah satu item ---------- */
  function editItem(log, it) {
    sheet(TX('fl.ubah', 'Ubah ') + it.food_name, close => {
      const err = h('p', { class: 'err', role: 'alert' });
      const num = v => (v === null || v === undefined ? '' : String(v));
      const f = {
        name: h('input', { value: it.food_name, maxlength: '120', required: true }), portion: h('input', { value: it.portion || '', maxlength: '60', placeholder: 'mis. setengah piring' }),
        cal: h('input', { type: 'number', min: '0', max: '20000', inputmode: 'numeric', value: num(it.calories) }),
        p: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: num(it.protein) }), c: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: num(it.carbs) }), fat: h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: num(it.fat) }),
        notes: h('input', { value: it.notes || '', maxlength: '200' }),
      };
      const exE = {};
      NUT.list.forEach(x => { exE[x.key] = h('input', { type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: num(it.nutrients && it.nutrients[x.key]) }); });
      const field = (label, el, hint) => h('label', { class: 'field' }, h('span', { text: label }), el, hint ? h('span', { class: 'hint', text: hint }) : null);
      const save = h('button', { class: 'btn', type: 'submit', text: TX('fl.simpan_perubahan', 'Simpan perubahan') });
      const form = h('form', { class: 'stack', novalidate: true, onsubmit: async e => {
        e.preventDefault(); err.textContent = '';
        const patch = { id: it.id }, name = f.name.value.trim();
        if (!name) { err.textContent = TX('fl.nama_makanan_tidak_boleh_kosong', 'Nama makanan tidak boleh kosong.'); return; }
        if (name !== it.food_name) patch.food_name = name;
        const portion = f.portion.value.trim(); if (portion !== (it.portion || '')) patch.portion = portion;
        const numField = (k, el) => { const was = it[k] === null || it[k] === undefined ? '' : String(it[k]); if (el.value.trim() !== was) patch[k] = el.value.trim() === '' ? null : Number(el.value); };
        numField('calories', f.cal); numField('protein', f.p); numField('carbs', f.c); numField('fat', f.fat);
        if (patch.calories === null) patch.calories = 0;
        const notes = f.notes.value.trim(); if (notes !== (it.notes || '')) patch.notes = notes;
        if (NUT.list.length) {
          const nutNew = { ...(it.nutrients || {}) };
          NUT.list.forEach(x => { delete nutNew[x.key]; const now = exE[x.key].value.trim(); if (now !== '') nutNew[x.key] = Number(now); });
          if (JSON.stringify(nutNew) !== JSON.stringify(it.nutrients || {})) patch.nutrients = nutNew;
        }
        if (it.needs_review) patch.needs_review = false;
        if (Object.keys(patch).length === 1) { close(); return; }
        save.disabled = true; save.textContent = TX('fl.menyimpan', 'Menyimpan…');
        try { await Hub.api('/api/food-log/' + log.id, { method: 'PUT', body: { items: [patch] } }); toast(TX('fl.perubahan_disimpan', 'Perubahan disimpan')); close(); await load({ silent: true }); }
        catch (ex) { err.textContent = ex.message; save.disabled = false; save.textContent = TX('fl.simpan_perubahan', 'Simpan perubahan'); }
      } },
        field(TX('fl.nama_makanan', 'Nama makanan'), f.name), field(TX('fl.porsi', 'Porsi'), f.portion, TX('fl.ubah_porsi_saja_kalori_dan_makro_ikut_menyesuaik', 'Ubah porsi saja, kalori dan makro ikut menyesuaikan. Isi kalori sendiri kalau mau menetapkannya manual.')),
        field(TX('fl.kalori_kkal', 'Kalori (kkal)'), f.cal), h('div', { class: 'row3' }, field(TX('fl.protein_g', 'Protein (g)'), f.p), field(TX('fl.karbo_g', 'Karbo (g)'), f.c), field(TX('fl.lemak_g', 'Lemak (g)'), f.fat)),
        NUT.list.length ? h('div', { class: 'row2' }, NUT.list.map(x => field(`${x.label}${x.unit ? ' (' + x.unit + ')' : ''}`, exE[x.key]))) : null,
        field(TX('fl.catatan', 'Catatan'), f.notes), it.needs_review ? h('p', { class: 'review-note', text: TX('fl.angka_ini_masih_perkiraan_menyimpan_akan_menanda', 'Angka ini masih perkiraan. Menyimpan akan menandainya sudah dicek.') }) : null, err,
        h('div', { class: 'sheet-actions' }, save,
          h('button', { class: 'btn ghost', type: 'button', text: TX('fl.hitung_ulang_ai', 'Hitung ulang dengan AI'), onclick: async () => {
            if (!(await Hub.confirmSheet({ title: TX('fl.hitung_ulang_judul', 'Hitung ulang {nama}?', { nama: it.food_name }), body: TX('fl.hitung_ulang_isi', 'AI membuat perkiraan baru untuk kalori dan makro. Angka lama diganti, dan item ditandai perlu dicek.') }))) return;
            try { await Hub.api('/api/food-log/' + log.id, { method: 'PUT', body: { items: [{ id: it.id, reestimate: true }] } }); toast(TX('fl.hitung_ulang_selesai', 'Perkiraan baru tersimpan')); close(); await load({ silent: true }); }
            catch (ex) { toast(ex.message); }
          } }),
          h('button', { class: 'btn danger', type: 'button', text: TX('fl.hapus_item', 'Hapus item'), onclick: async () => {
            close();
            if (!(await Hub.confirmSheet({ title: TX('fl.hapus_nama', 'Hapus {nama}?', { nama: it.food_name }), body: log.items.length === 1 ? TX('fl.ini_item_terakhir_jadi_catatan_waktu_makannya_ik', 'Ini item terakhir, jadi catatan waktu makannya ikut dihapus.') : TX('fl.item_lain_di_waktu_makan_ini_tidak_berubah', 'Item lain di waktu makan ini tidak berubah.'), confirm: TX('fl.hapus_item', 'Hapus item'), danger: true }))) return;
            try { await Hub.api(`/api/food-log/${log.id}/remove-item`, { method: 'PATCH', body: { item_id: it.id } }); toast(it.food_name + ' dihapus'); load({ silent: true }); } catch (ex) { toast(ex.message); }
          } })));
      return h('div', { class: 'sheet-in' }, head(TX('fl.ubah_item', 'Ubah item'), close), form);
    });
  }

  /* ---------- mulai ---------- */
  (async () => {
    const s = await Hub.session();
    if (!s) { location.href = '/'; return; }
    await loadMealConfig();
    $('#bar').replaceChildren(Menu.button('foodlog'), h('h1', { text: TX('fl.judul', 'Food Log') }));
    renderWho(); render();
    loadPartner(); load(); loadSummaries();
    addEventListener('hashchange', () => { animateNext = true; render(); });
    // Catatan baru dari WhatsApp muncul tanpa perlu muat ulang.
    const refresh = () => { if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) load({ silent: true }); };
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, 45000);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  })();
})();
