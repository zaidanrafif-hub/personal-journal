'use strict';
/* Halaman Belajar UTBK: lima tab (Belajar, Rencana, Catat, Progres, Panduan).
   Data tersimpan di browser, per akun (kunci memuat id pengguna). Semua teks dari pengguna dipasang lewat textContent. */
(() => {
  const { $, h, toast } = Hub;
  const D = BelajarData, C = BelajarCore;
  const NS = 'http://www.w3.org/2000/svg';
  const TABS = [['belajar', 'Belajar'], ['rencana', 'Rencana'], ['catat', 'Catat'], ['progres', 'Progres'], ['panduan', 'Panduan']];
  const SUB = Object.fromEntries(D.SUBTES.map(s => [s.code, s]));
  const CAUSE = Object.fromEntries(D.CAUSES.map(c => [c.id, c]));
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const DAY3 = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  let user = null, ST = C.empty(), tab = 'belajar', seg = 'sesi', mat = 'PU', subPick = 'PK', storageOk = true;
  const OPEN = {};                       // fase yang dibuka/ditutup pengguna di tab Rencana
  const today = () => C.todayJakarta();

  /* ---------- ikon (string statis, tidak pernah berisi data pengguna) ---------- */
  const PATHS = {
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
  };
  const ico = name => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = PATHS[name] || ''; return s; };
  const sv = (tag, attrs = {}, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    kids.forEach(k => e.append(k.nodeType ? k : document.createTextNode(String(k))));
    return e;
  };

  /* ---------- format ---------- */
  const dt = s => Hub.parseD(s);
  const longDate = s => { const d = dt(s); return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const shortDate = s => { const d = dt(s); return `${d.getUTCDate()} ${MON3[d.getUTCMonth()]}`; };
  const weekLabel = key => `${shortDate(key)} – ${shortDate(C.addDays(key, 6))}`;
  const nf = n => Number(n).toLocaleString('id-ID');
  const pctTxt = p => (p == null ? '—' : p + '%');

  /* ---------- penyimpanan ---------- */
  const KEY = () => 'pj_belajar_v1:' + user.id;
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY()); } catch (e) { storageOk = false; }
    if (!raw) { ST = C.empty(); return; }
    try { ST = C.normalize(JSON.parse(raw)); }
    catch (e) {   // data rusak: simpan salinannya dulu, jangan sampai tertimpa
      try { localStorage.setItem('pj_belajar_corrupt:' + user.id + ':' + Date.now(), raw); } catch (e2) { /* abaikan */ }
      toast('Data Belajar lama tidak terbaca. Salinannya diamankan dan halaman dimulai kosong.');
      ST = C.empty();
    }
  }
  function saveLocal() {
    try { localStorage.setItem(KEY(), JSON.stringify(ST)); storageOk = true; return true; }
    catch (e) { if (storageOk) toast('Penyimpanan browser penuh atau diblokir. Unduh cadangan di tab Panduan.'); storageOk = false; return false; }
  }
  function save() { const ok = saveLocal(); if (ok) scheduleSync(); return ok; }

  /* ---------- sinkronisasi ke server (HP dan laptop). Data di perangkat tetap dipakai walau sinkron gagal. ---------- */
  const SKEY = () => 'pj_belajar_sync:' + user.id;
  const DEVK = 'pj_belajar_dev';
  let syncing = false, syncTimer = null, syncErr = false, syncState = { cursor: 0, snap: {} };
  function devId() {
    try {
      let d = localStorage.getItem(DEVK);
      if (!d || !/^[a-z0-9]{4,16}$/.test(d)) { d = Math.random().toString(36).slice(2, 10).padEnd(8, '0'); localStorage.setItem(DEVK, d); }
      return d;
    } catch (e) { return 'web00000'; }
  }
  function loadSyncState() {
    try {
      const raw = JSON.parse(localStorage.getItem(SKEY()) || 'null');
      syncState = raw && typeof raw.cursor === 'number' && raw.snap && typeof raw.snap === 'object' ? raw : { cursor: 0, snap: {} };
    } catch (e) { syncState = { cursor: 0, snap: {} }; }
  }
  function saveSyncState() { try { localStorage.setItem(SKEY(), JSON.stringify(syncState)); } catch (e) { /* abaikan */ } }
  function scheduleSync() {
    if (!user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1200);
  }
  async function syncNow() {
    if (syncing || !user || !navigator.onLine) return;
    syncing = true;
    try {
      const startCur = C.toRecords(ST), startSnap = syncState.snap;
      let pending = C.diffRecords(startSnap, startCur).map(r => ({ ...r, deleted: !!r.deleted, ts: Date.now(), dev: devId() }));
      let since = syncState.cursor, more = false;
      const remote = [];
      do {
        const batch = pending.splice(0, 500);
        const res = await Hub.rpc('belajar_sync', { p_rows: batch, p_since: since });
        if (!res.ok) throw new Error((res.json && (res.json.message || res.json.msg)) || 'Gagal sinkron');
        const body = res.json || {};
        (body.rows || []).forEach(r => remote.push(r));
        since = typeof body.cursor === 'number' ? body.cursor : since;
        more = !!body.more;
      } while (pending.length || more);
      // Perubahan yang dibuat saat sinkron berjalan tetap dibawa ke putaran berikutnya.
      const cur = C.toRecords(ST);
      const r = C.applyRemote(startCur, cur, remote);
      if (r.changed) {
        ST = C.fromRecords(r.base); saveLocal();
        if (!document.querySelector('dialog[open]')) render();
      }
      syncState = { cursor: since, snap: r.snap };
      saveSyncState();
      syncErr = false;
      if (C.diffRecords(r.snap, C.toRecords(ST)).length) scheduleSync();
    } catch (e) {
      if (!syncErr) toast('Sinkronisasi belum berhasil. Data tetap tersimpan di perangkat ini.');
      syncErr = true;
    } finally { syncing = false; }
  }
  /* Jalankan perubahan: kalau gagal tampilkan alasannya, kalau berhasil simpan dan gambar ulang. */
  function act(res, focusKey, okMsg) {
    if (!res.ok) { toast(res.msg); return false; }
    save(); render(focusKey); if (okMsg) toast(okMsg); return true;
  }
  const confirmDel = async (title, body, then) => {
    if (await Hub.confirmSheet({ title, body, confirm: 'Hapus', danger: true })) then();
  };

  /* ---------- potongan tampilan ---------- */
  const sec = (cls, ...kids) => h('section', { class: 'bl-card' + (cls ? ' ' + cls : '') }, ...kids);
  const head = (title, right, id) => h('div', { class: 'bl-head' }, h('h3', { id, text: title }), right == null ? null : h('span', { class: 'bl-count', text: right }));
  const bar = (pct, c) => h('div', { class: 'bl-prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)), 'data-c': c || false },
    h('i', { style: `width:${Math.max(0, Math.min(100, pct))}%` }));
  const subChip = (code, pressed, onclick) => h('button', { class: 'bl-sub', type: 'button', 'data-c': code, 'aria-pressed': String(pressed), 'aria-label': SUB[code].name, onclick, text: code });
  const miniSub = code => h('span', { class: 'bl-mini', 'data-c': code, text: code });
  const delBtn = (label, onclick) => h('button', { class: 'bl-del', type: 'button', 'aria-label': label, onclick }, ico('trash'));
  const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { text: label }), input, hint ? h('span', { class: 'hint', text: hint }) : null);
  const subSelect = (name, cur) => h('select', { name }, D.SUBTES.map(s => h('option', { value: s.code, selected: s.code === cur, text: `${s.code} · ${s.name}` })));
  const numIn = (name, val, min, max) => h('input', { name, type: 'number', inputmode: 'numeric', min, max, value: val, required: true });
  const empty = text => h('p', { class: 'bl-empty', text });

  /** Baris centang. `c` (kode subtes) memberi warna centang. */
  function check({ checked, title, sub, key, c, onchange }) {
    return h('label', { class: 'bl-check', 'data-c': c || false },
      h('input', { type: 'checkbox', checked, 'data-k': key, onchange: e => onchange(e.target.checked) }),
      h('span', { class: 'box' }, ico('check')),
      h('span', { class: 'tx' }, h('span', { class: 't', text: title }), sub ? h('span', { class: 's', text: sub }) : null));
  }

  /* ---------- tab: Belajar ---------- */
  function utbkLine(t) {
    if (!ST.utbk) return null;
    const d = C.diffDays(t, ST.utbk);
    return d > 0 ? `${d} hari menuju UTBK` : d === 0 ? 'UTBK hari ini' : 'UTBK sudah lewat';
  }

  function vBelajar() {
    const t = today(), ph = C.phaseFor(t), n = C.dayNumber(t), day = ST.days[t] || { blocks: {}, topic: '' };
    const done = D.DAILY.filter(b => day.blocks[b.id]).length;
    const untilStart = n ? 0 : C.diffDays(t, D.START);
    const tags = [h('span', { class: 'bl-tag', text: ph ? `Fase ${ph.no} · ${ph.name}` : 'Mulai 14 Desember 2026' })];
    const u = utbkLine(t); if (u) tags.push(h('span', { class: 'bl-tag', text: u }));

    const hero = sec('bl-hero',
      h('p', { class: 'bl-eyebrow', text: longDate(t) }),
      h('h2', { text: n ? `Hari ke-${n}` : `${untilStart} hari lagi` }),
      h('p', { text: ph ? 'Target fase ini: ' + ph.target : 'Program dimulai 14 Desember 2026. Kamu boleh mulai lebih awal dengan mencatat sesi.' }),
      h('div', { class: 'tags' }, tags),
      h('div', { class: 'bl-stats' },
        stat(C.streak(ST, t), 'Hari beruntun'), stat(C.soalOn(ST, t), 'Soal hari ini'), stat(C.soalInWeek(ST, t), 'Soal minggu ini')));

    const topic = h('input', { type: 'text', name: 'topic', maxlength: C.LIMIT.topic, value: day.topic, placeholder: 'mis. Bilangan dan operasinya',
      onchange: e => { C.setDayTopic(ST, t, e.target.value); save(); toast('Topik hari ini tersimpan'); } });
    const daily = sec('',
      head('Pola belajar hari ini', `${done}/${D.DAILY.length}`, 'hDaily'), bar(done / D.DAILY.length * 100),
      h('div', { class: 'bl-list' }, D.DAILY.map(b => check({
        checked: !!day.blocks[b.id], key: 'blk-' + b.id, title: b.name, sub: `${b.min[0]}–${b.min[1]} menit · ${b.note}`,
        onchange: on => act(C.setBlock(ST, t, b.id, on), 'blk-' + b.id),
      }))),
      field('Topik fundamental hari ini (opsional)', topic),
      h('p', { class: 'bl-note', text: 'Target 2–3 jam sehari. Latihan 20 soal dicatat di tab Catat.' }),
      h('div', { class: 'bl-acts' }, h('a', { class: 'btn', href: '#catat', onclick: () => { seg = 'sesi'; }, text: 'Catat sesi 20 soal' })));

    const out = [hero, daily];
    const dow = (dt(t).getUTCDay() + 6) % 7;
    if (dow >= 4 && !C.weeklyDone(ST, t)) out.push(h('div', { class: 'bl-callout' }, h('strong', { text: 'Evaluasi minggu ini belum diisi' }),
      h('p', { text: 'Dua menit untuk menulis apa yang membaik, subtes terlemah, dan rencana minggu depan.' }),
      h('div', { class: 'bl-acts' }, h('a', { class: 'btn small quiet', href: '#catat', onclick: () => { seg = 'eval'; }, text: 'Isi evaluasi' }))));
    out.push(vMateri());
    return out;
  }
  const stat = (v, label) => h('div', { class: 'bl-stat' }, h('b', { text: nf(v) }), h('span', { text: label }));

  function vMateri() {
    const s = SUB[mat], list = ST.topics.filter(x => x.subtes === mat), done = list.filter(x => x.done).length;
    const ss = C.subtesStats(ST)[mat];
    const input = h('input', { type: 'text', name: 'title', maxlength: C.LIMIT.topic, placeholder: 'Tambah topik, mis. Bilangan dan operasinya', 'aria-label': 'Nama topik baru', 'data-k': 'topic-in' });
    return sec('',
      head('Materi', list.length ? `${done}/${list.length} beres` : null, 'hMat'),
      h('div', { class: 'bl-subs', role: 'group', 'aria-label': 'Pilih subtes' }, D.SUBTES.map(x => subChip(x.code, x.code === mat, () => { mat = x.code; render(); }))),
      h('div', { class: 'bl-subinfo', 'data-c': mat },
        h('strong', { text: s.name }),
        h('span', { text: `${D.GROUPS[s.group]} · ${s.soal} soal · ${nf(s.menit)} menit` }),
        h('span', { text: ss.soal ? `Latihanmu: ${nf(ss.soal)} soal, akurasi ${pctTxt(ss.pct)}` : 'Belum ada latihan untuk subtes ini.' })),
      list.length ? h('ul', { class: 'bl-list' }, list.map(x => h('li', { class: 'bl-li' },
        check({ checked: x.done, key: 'tp-' + x.id, c: mat, title: x.title, onchange: on => act(C.toggleTopic(ST, x.id, on), 'tp-' + x.id) }),
        delBtn('Hapus topik ' + x.title, () => act(C.remove(ST, 'topics', x.id), null, 'Topik dihapus')))))
        : empty('Belum ada topik. Tulis topik fundamental yang kamu pelajari untuk subtes ini, lalu centang kalau sudah beres.'),
      h('form', { class: 'bl-add', onsubmit: e => { e.preventDefault(); act(C.addTopic(ST, mat, input.value), 'topic-in'); } },
        input, h('button', { class: 'btn', type: 'submit', text: 'Tambah' })));
  }

  /* ---------- tab: Rencana ---------- */
  const STATUS = { done: 'Selesai', now: 'Sedang berjalan', next: 'Belum mulai' };
  function vRencana() {
    const t = today(), cur = C.intensityFor(t);
    const utbk = h('input', { type: 'date', name: 'utbk', value: ST.utbk, 'aria-label': 'Tanggal UTBK',
      onchange: e => { const r = C.setUtbk(ST, e.target.value); if (!r.ok) { toast(r.msg); e.target.value = ST.utbk; return; } save(); render(); toast(ST.utbk ? 'Tanggal UTBK disimpan' : 'Tanggal UTBK dihapus'); } });
    const u = utbkLine(t);

    const phases = D.PHASES.map(p => {
      const status = C.phaseStatus(p, t), pr = C.planProgress(ST, p);
      const open = OPEN[p.id] != null ? OPEN[p.id] : status === 'now';
      const det = h('details', { class: 'bl-phase', 'data-st': status, ontoggle: e => { OPEN[p.id] = e.target.open; } },
        h('summary', {},
          h('span', { class: 'bl-no', text: String(p.no) }),
          h('span', { class: 'nm' }, h('strong', { text: p.name }), h('span', { text: `${p.range} · ${pr.done}/${pr.total}` }),
            h('span', { class: 'bl-st ' + status, text: STATUS[status] })),
          h('span', { class: 'chev' }, ico('chev'))),
        h('div', { class: 'bl-body' },
          bar(pr.done / pr.total * 100),
          h('div', { class: 'bl-list' }, p.items.map((it, i) => check({
            checked: !!ST.plan[p.id + ':' + i], key: `pl-${p.id}-${i}`, title: it,
            onchange: on => act(C.togglePlan(ST, p.id, i, on), `pl-${p.id}-${i}`),
          }))),
          h('p', { class: 'bl-target' }, h('b', { text: 'Target: ' }), p.target)));
      if (open) det.setAttribute('open', '');
      return h('li', {}, det);
    });

    const intensity = h('table', { class: 'bl-table' },
      h('caption', { class: 'sr', text: 'Sistem intensitas latihan per bulan' }),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Periode' }), h('th', { scope: 'col', text: 'Latihan' }), h('th', { scope: 'col', text: 'Tryout' }))),
      h('tbody', {}, D.INTENSITY.map(r => h('tr', { 'aria-current': cur && cur.month === r.month ? 'true' : false },
        h('td', { text: r.period }), h('td', { text: r.latihan }), h('td', { text: r.tryout })))));

    return [
      h('div', { class: 'bl-callout' }, h('strong', { text: 'Dua prinsip' }), D.PRINSIP.map(x => h('p', { text: x }))),
      sec('', head('Tanggal UTBK-mu', null, 'hUtbk'),
        field('Isi kalau jadwalnya sudah kamu ketahui (opsional)', utbk, u || 'Cek jadwal resmi di snpmb.id.')),
      h('ol', { class: 'bl-tl', 'aria-label': 'Timeline revisi UTBK-SNBT 2027' }, phases),
      sec('', head('Sistem intensitas latihan', null, 'hInt'), intensity,
        h('p', { class: 'bl-note', text: 'Intensitas naik bertahap. Tidak perlu langsung tryout penuh berkali-kali.' })),
    ];
  }

  /* ---------- tab: Catat ---------- */
  const SEGS = [['sesi', 'Sesi'], ['tryout', 'Tryout'], ['salah', 'Kesalahan'], ['eval', 'Evaluasi']];

  function vCatat() {
    const segEl = h('div', { class: 'bl-seg', role: 'group', 'aria-label': 'Jenis catatan' },
      SEGS.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(seg === k), text: l, onclick: () => { seg = k; render(); } })));
    const body = { sesi: cSesi, tryout: cTryout, salah: cSalah, eval: cEval }[seg]();
    return [segEl, ...body];
  }

  /* Pembungkus form: membaca isian, memanggil fungsi inti, menampilkan galat di tempat. */
  function formOf(err, submitText, fields, run) {
    return h('form', { class: 'stack', novalidate: true, onsubmit: e => {
      e.preventDefault(); err.textContent = '';
      const r = run(Object.fromEntries(new FormData(e.target)));
      if (r && !r.ok) { err.textContent = r.msg; return; }
    } }, fields, err, h('button', { class: 'btn wide', type: 'submit', text: submitText }));
  }
  const rows = items => (items.length ? h('ul', { class: 'bl-rows' }, items) : null);

  function cSesi() {
    const t = today(), err = h('p', { class: 'err', role: 'alert' });
    const form = formOf(err, 'Simpan sesi', [
      field('Tanggal', h('input', { type: 'date', name: 'date', value: t, max: t, required: true })),
      field('Subtes', subSelect('subtes', subPick)),
      h('div', { class: 'row2' }, field('Soal dikerjakan', numIn('total', 20, 1, 200)), field('Jawaban benar', numIn('correct', '', 0, 200))),
      field('Waktu (menit, opsional)', h('input', { name: 'minutes', type: 'number', inputmode: 'numeric', min: 0, max: 600 })),
      field('Catatan (opsional)', h('input', { name: 'note', type: 'text', maxlength: C.LIMIT.text, placeholder: 'mis. banyak salah di soal cerita' })),
    ], d => {
      const r = C.addSession(ST, d, today()); if (!r.ok) return r;
      subPick = d.subtes; save(); render(); toast(`Sesi ${d.subtes} tersimpan: ${r.item.correct}/${r.item.total}`);
    });
    const recent = C.recent(ST.sessions, 6);
    return [sec('', head('Catat sesi latihan', null, 'hSesi'), form),
      sec('', head('Sesi terbaru', ST.sessions.length ? `${ST.sessions.length} total` : null, 'hSesiL'),
        rows(recent.map(x => h('li', { class: 'bl-row' },
          h('div', { class: 'main' }, miniSub(x.subtes), h('span', { text: `${x.correct}/${x.total}` }), h('span', { class: 'bl-count', text: pctTxt(Math.round(x.correct / x.total * 100)) })),
          h('div', { class: 'sub', text: [shortDate(x.date), x.minutes ? x.minutes + ' menit' : '', x.note].filter(Boolean).join(' · ') }),
          h('div', { class: 'acts' }, delBtn('Hapus sesi', () => confirmDel('Hapus sesi ini?', 'Akurasi subtes ikut dihitung ulang.', () => act(C.remove(ST, 'sessions', x.id), null, 'Sesi dihapus'))))))) || empty('Belum ada sesi. Catat sesi pertamamu di atas.'))];
  }

  function cTryout() {
    const t = today(), err = h('p', { class: 'err', role: 'alert' });
    const ph = C.phaseFor(t);
    const kind = h('select', { name: 'kind' },
      h('option', { value: 'bagian', selected: !ph || ph.id === 'p1', text: 'Per bagian (satu subtes)' }),
      h('option', { value: 'penuh', selected: !!ph && ph.id !== 'p1', text: 'Penuh (7 subtes)' }));
    const subSel = subSelect('subtes', subPick), total = numIn('total', '', 1, 400), correct = numIn('correct', '', 0, 400);
    const minutes = h('input', { name: 'minutes', type: 'number', inputmode: 'numeric', min: 0, max: 600 });
    const subWrap = field('Subtes', subSel);
    const sync = () => {
      const penuh = kind.value === 'penuh', s = SUB[subSel.value];
      subWrap.hidden = penuh; total.value = penuh ? 160 : s.soal; minutes.value = penuh ? 195 : Math.round(s.menit);
    };
    kind.addEventListener('change', sync); subSel.addEventListener('change', sync); sync();
    const form = formOf(err, 'Simpan tryout', [
      field('Tanggal', h('input', { type: 'date', name: 'date', value: t, max: t, required: true })),
      field('Jenis', kind), subWrap,
      h('div', { class: 'row2' }, field('Jumlah soal', total), field('Jawaban benar', correct)),
      field('Waktu (menit, opsional)', minutes),
      field('Catatan (opsional)', h('input', { name: 'note', type: 'text', maxlength: C.LIMIT.text, placeholder: 'mis. kehabisan waktu di PM' })),
    ], d => {
      const r = C.addTryout(ST, d, today()); if (!r.ok) return r;
      if (d.kind === 'bagian') subPick = d.subtes;
      save(); render(); toast(`Tryout tersimpan: ${r.item.correct}/${r.item.total}`);
    });
    const recent = C.recent(ST.tryouts, 6);
    return [sec('', head('Catat tryout', null, 'hTo'), form,
      h('p', { class: 'bl-note', text: 'Desember: tryout ringan atau per bagian cukup. Tryout penuh mulai rutin di Februari.' })),
      sec('', head('Tryout terbaru', ST.tryouts.length ? `${ST.tryouts.length} total` : null, 'hToL'),
        rows(recent.map(x => h('li', { class: 'bl-row' },
          h('div', { class: 'main' }, x.kind === 'penuh' ? h('span', { class: 'bl-mini cause', text: 'Penuh' }) : miniSub(x.subtes),
            h('span', { text: `${x.correct}/${x.total}` }), h('span', { class: 'bl-count', text: pctTxt(Math.round(x.correct / x.total * 100)) })),
          h('div', { class: 'sub', text: [shortDate(x.date), x.minutes ? x.minutes + ' menit' : '', x.note].filter(Boolean).join(' · ') }),
          h('div', { class: 'acts' }, delBtn('Hapus tryout', () => confirmDel('Hapus tryout ini?', 'Tren dan akurasi ikut dihitung ulang.', () => act(C.remove(ST, 'tryouts', x.id), null, 'Tryout dihapus'))))))) || empty('Belum ada tryout.'))];
  }

  function cSalah() {
    const t = today(), err = h('p', { class: 'err', role: 'alert' });
    const fix = h('textarea', { name: 'fix', maxlength: C.LIMIT.text, placeholder: 'Apa yang akan kamu lakukan supaya tidak terulang?' });
    const causes = h('fieldset', { class: 'bl-causes' }, h('legend', { text: 'Penyebab kesalahan' }),
      D.CAUSES.map(c => h('label', { class: 'bl-cause' }, h('input', { type: 'radio', name: 'cause', value: String(c.id) }), h('strong', { text: `${c.id}. ${c.name}` }), h('span', { text: c.fix }))));
    causes.addEventListener('change', e => { const c = CAUSE[e.target.value]; if (c && !fix.value) fix.placeholder = c.fix; });
    const form = formOf(err, 'Simpan catatan', [
      field('Tanggal', h('input', { type: 'date', name: 'date', value: t, max: t, required: true })),
      field('Subtes', subSelect('subtes', subPick)),
      field('Topik atau soal yang salah', h('input', { name: 'topic', type: 'text', maxlength: C.LIMIT.topic, placeholder: 'mis. peluang bersyarat', required: true })),
      causes, field('Langkah perbaikan (opsional)', fix),
    ], d => {
      const r = C.addError(ST, d, today()); if (!r.ok) return r;
      subPick = d.subtes; save(); render(); toast('Kesalahan dicatat. Tandai "dikuasai" kalau sudah paham.');
    });
    const recent = C.recent(ST.errors, 6);
    return [sec('', head('Catat kesalahan', null, 'hErr'), h('p', { class: 'bl-note', text: 'Bedakan penyebabnya, supaya yang diperbaiki akar masalahnya, bukan sekadar mengulang soal.' }), form),
      sec('', head('Kesalahan terbaru', ST.errors.length ? `${C.reviewList(ST).length} belum dikuasai` : null, 'hErrL'),
        rows(recent.map(x => h('li', { class: 'bl-row' },
          h('div', { class: 'main' }, miniSub(x.subtes), h('span', { class: 'bl-mini cause', text: 'Penyebab ' + x.cause }), h('span', { text: x.topic })),
          h('div', { class: 'sub', text: [shortDate(x.date), CAUSE[x.cause].name, x.fix, x.reviewed ? 'Sudah dikuasai' : ''].filter(Boolean).join(' · ') }),
          h('div', { class: 'acts' },
            h('button', { class: 'bl-link', type: 'button', text: x.reviewed ? 'Buka lagi' : 'Dikuasai', onclick: () => act(C.markReviewed(ST, x.id, !x.reviewed)) }),
            delBtn('Hapus catatan', () => confirmDel('Hapus catatan kesalahan ini?', 'Hitungan penyebab kesalahan ikut berubah.', () => act(C.remove(ST, 'errors', x.id), null, 'Catatan dihapus'))))))) || empty('Belum ada catatan kesalahan.'))];
  }

  function cEval() {
    const t = today(), err = h('p', { class: 'err', role: 'alert' });
    const date = h('input', { type: 'date', name: 'date', value: t, max: t, required: true });
    const gain = h('textarea', { name: 'gain', maxlength: C.LIMIT.text, placeholder: 'mis. akurasi PK naik, lebih tenang saat mengerjakan' });
    const weak = h('select', { name: 'weak' }, h('option', { value: '', text: '— belum dipilih —' }), D.SUBTES.map(s => h('option', { value: s.code, text: `${s.code} · ${s.name}` })));
    const plan = h('textarea', { name: 'plan', maxlength: C.LIMIT.text, placeholder: 'mis. tambah satu sesi PM, ulangi catatan kesalahan penyebab 4' });
    const label = h('p', { class: 'bl-note' });
    const fill = () => {
      if (!C.isDate(date.value)) return;
      const key = C.weekStart(date.value), w = ST.weekly[key];
      label.textContent = `Minggu ${weekLabel(key)}${w ? ' · sudah ada isinya, menyimpan akan menggantinya' : ''}`;
      gain.value = w ? w.gain : ''; weak.value = w ? w.weak : ''; plan.value = w ? w.plan : '';
    };
    date.addEventListener('change', fill); fill();
    const wk = C.weakest(ST);
    const form = formOf(err, 'Simpan evaluasi', [
      field('Tanggal (hari apa pun di minggu itu)', date), label,
      field('Apa yang membaik minggu ini?', gain),
      field('Subtes terlemah', weak, wk ? `Dari datamu, akurasi ${wk} paling rendah.` : undefined),
      field('Rencana minggu depan', plan),
    ], d => { const r = C.saveWeekly(ST, d.date, d); if (!r.ok) return r; save(); render(); toast('Evaluasi minggu ini tersimpan'); });
    const list = C.weeklyList(ST).slice(0, 5);
    return [sec('', head('Evaluasi mingguan', null, 'hEv'), form),
      sec('', head('Evaluasi sebelumnya', null, 'hEvL'),
        rows(list.map(w => h('li', { class: 'bl-row' },
          h('div', { class: 'main' }, h('span', { text: 'Minggu ' + weekLabel(w.key) }), w.weak ? miniSub(w.weak) : null),
          h('div', { class: 'sub', text: [w.gain && 'Membaik: ' + w.gain, w.plan && 'Rencana: ' + w.plan].filter(Boolean).join(' · ') }),
          h('div', { class: 'acts' }, delBtn('Hapus evaluasi', () => confirmDel('Hapus evaluasi minggu ini?', '', () => act(C.removeWeekly(ST, w.key), null, 'Evaluasi dihapus'))))))) || empty('Belum ada evaluasi. Isi satu kali setiap minggu.'))];
  }

  /* ---------- tab: Progres ---------- */
  function trendChart(all) {
    const pts = all.slice(-12), W = 320, HH = 160, L = 30, R = 10, T = 10, B = 24;
    const x = i => (pts.length === 1 ? L + (W - L - R) / 2 : L + i * (W - L - R) / (pts.length - 1));
    const y = p => T + (100 - p) * (HH - T - B) / 100;
    const kids = [50, 0, 100].map(v => sv('g', {}, sv('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 2 }), sv('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end' }, v)));
    if (pts.length > 1) kids.push(sv('polyline', { points: pts.map((p, i) => `${x(i)},${y(p.pct)}`).join(' '), fill: 'none', stroke: 'var(--violet)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    pts.forEach((p, i) => kids.push(sv('circle', { cx: x(i), cy: y(p.pct), r: 5.5, 'data-c': p.kind === 'bagian' ? p.subtes : 'PU', style: p.kind === 'penuh' ? 'fill:var(--violet)' : 'fill:var(--c)', stroke: 'var(--surface)', 'stroke-width': 2 },
      sv('title', {}, `${shortDate(p.date)}: ${p.correct}/${p.total} (${p.pct}%)`))));
    kids.push(sv('text', { x: x(0), y: HH - 6, 'text-anchor': pts.length === 1 ? 'middle' : 'start' }, shortDate(pts[0].date)));
    if (pts.length > 1) kids.push(sv('text', { x: x(pts.length - 1), y: HH - 6, 'text-anchor': 'end' }, shortDate(pts[pts.length - 1].date)));
    return sv('svg', { class: 'bl-chart', viewBox: `0 0 ${W} ${HH}`, role: 'img', 'aria-label': `Tren persentase benar dari ${pts.length} tryout, terakhir ${pts[pts.length - 1].pct} persen` }, ...kids);
  }

  function vProgres() {
    const t = today(), ov = C.overall(ST), ss = C.subtesStats(ST), weak = C.weakest(ST), cc = C.causeCounts(ST), review = C.reviewList(ST);
    const trend = C.tryoutTrend(ST);
    const strip = C.weekStrip(ST, t).map((d, i) => h('div', { class: 'bl-day' + (d.active ? ' on' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : ''), 'aria-label': `${longDate(d.date)}${d.active ? ', aktif' : ''}` },
      h('i', {}, d.active ? ico('check') : String(Number(d.date.slice(8)))), h('span', { text: DAY3[i] })));
    const topCause = cc.total ? D.CAUSES.slice().sort((a, b) => cc.counts[b.id] - cc.counts[a.id])[0] : null;

    return [
      h('div', { class: 'bl-tiles' },
        tile(C.streak(ST, t), 'Hari beruntun'), tile(nf(ov.soal), 'Soal dikerjakan'), tile(pctTxt(ov.pct), 'Akurasi keseluruhan'), tile(ov.tryout, 'Tryout')),
      sec('', head('Minggu ini', `${C.weekStrip(ST, t).filter(d => d.active).length}/7 hari`, 'hWk'), h('div', { class: 'bl-week' }, strip)),
      sec('', head('Akurasi per subtes', null, 'hAcc'),
        h('div', { class: 'bl-bars' }, D.SUBTES.map(s => { const o = ss[s.code]; return h('div', { class: 'bl-bar', 'data-c': s.code },
          h('span', { class: 'bl-code', text: s.code }), bar(o.pct || 0, s.code),
          h('span', { class: 'val' }, o.soal ? [pctTxt(o.pct), ' ', h('small', { text: `· ${nf(o.soal)} soal` })] : h('small', { text: 'belum ada data' }), weak === s.code ? h('span', { class: 'bl-flag', text: 'terlemah' }) : null)); })),
        h('p', { class: 'bl-note', text: 'Dihitung dari sesi latihan dan tryout per bagian. Subtes terlemah baru ditandai setelah minimal 20 soal.' })),
      sec('', head('Tren tryout', trend.length ? `${trend.length} tryout` : null, 'hTr'),
        trend.length ? [trendChart(trend), h('p', { class: 'bl-note', text: 'Titik ungu: tryout penuh. Titik berwarna: tryout per bagian.' })]
          : empty('Belum ada tryout. Catat tryout pertamamu di tab Catat.')),
      sec('', head('Penyebab kesalahan', cc.total ? `${cc.total} catatan` : null, 'hCs'),
        cc.total ? [h('div', { class: 'bl-bars' }, D.CAUSES.map(c => h('div', { class: 'bl-bar', style: 'grid-template-columns:1fr' },
          h('div', { class: 'bl-head' }, h('span', { text: `${c.id}. ${c.name}`, style: 'font-weight:600;font-size:.92rem' }), h('span', { class: 'bl-count', text: `${cc.counts[c.id]} · ${Math.round(cc.counts[c.id] / cc.total * 100)}%` })),
          bar(cc.counts[c.id] / cc.total * 100)))),
          topCause && cc.counts[topCause.id] ? h('div', { class: 'bl-callout' }, h('strong', { text: 'Paling sering: ' + topCause.name }), h('p', { text: topCause.fix })) : null]
          : empty('Belum ada catatan kesalahan. Setiap kesalahan yang dicatat akan dikelompokkan di sini menurut penyebabnya.')),
      sec('', head('Pelajari lagi', review.length ? `${review.length} catatan` : null, 'hRv'),
        review.length ? h('ul', { class: 'bl-rows' }, review.slice(0, 8).map(x => h('li', { class: 'bl-row' },
          h('div', { class: 'main' }, miniSub(x.subtes), h('span', { text: x.topic })),
          h('div', { class: 'sub', text: [shortDate(x.date), CAUSE[x.cause].name].join(' · ') }),
          h('div', { class: 'acts' }, h('button', { class: 'bl-link', type: 'button', text: 'Dikuasai', onclick: () => act(C.markReviewed(ST, x.id, true)) })))))
          : empty(ST.errors.length ? 'Semua catatan kesalahan sudah dikuasai.' : 'Kesalahan yang belum dikuasai muncul di sini untuk diulang.')),
    ];
  }
  const tile = (v, label) => h('div', { class: 'bl-tile' }, h('b', { text: String(v) }), h('span', { text: label }));

  /* ---------- tab: Panduan ---------- */
  function vPanduan() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Pilih file cadangan',
      onchange: async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        if (f.size > 2 * 1024 * 1024) { toast('File terlalu besar untuk cadangan Belajar.'); return; }
        const r = C.parseBackup(await f.text());
        if (!r.ok) { toast(r.msg); return; }
        if (!(await Hub.confirmSheet({ title: 'Pulihkan cadangan?', body: `Data Belajar saat ini diganti dengan cadangan${r.date ? ' tanggal ' + r.date : ''}.`, confirm: 'Pulihkan' }))) return;
        ST = r.state; save(); render(); toast('Cadangan dipulihkan');
      } });
    const totalMin = D.DAILY.reduce((a, b) => [a[0] + b.min[0], a[1] + b.min[1]], [0, 0]);
    const groups = Object.keys(D.GROUPS);
    return [
      sec('', head('Pola belajar harian', '2–3 jam', 'hPola'),
        h('table', { class: 'bl-table' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Bagian' }), h('th', { scope: 'col', class: 'num', text: 'Menit' }))),
          h('tbody', {}, D.DAILY.map(b => h('tr', {}, h('td', {}, h('b', { text: b.name }), h('br'), h('span', { class: 'bl-note', text: b.note })), h('td', { class: 'num', text: `${b.min[0]}–${b.min[1]}` })))),
          h('tfoot', {}, h('tr', {}, h('td', { text: 'Total' }), h('td', { class: 'num', text: `${totalMin[0]}–${totalMin[1]}` })))),
        h('div', { class: 'bl-callout' }, D.PRINSIP.map(x => h('p', { text: x })))),
      sec('', head('Keputusan sistem belajar', null, 'hKep'), h('ol', { class: 'bl-ol' }, D.DECISIONS.map(x => h('li', { text: x })))),
      sec('', head('Lima penyebab kesalahan', null, 'hPen'),
        h('p', { class: 'bl-note', text: 'Jangan hanya mencatat berapa soal yang benar. Bedakan penyebabnya supaya yang diperbaiki akar masalahnya.' }),
        h('ol', { class: 'bl-ol' }, D.CAUSES.map(c => h('li', {}, h('b', { text: c.name }), h('br'), h('span', { class: 'bl-note', text: c.fix }))))),
      sec('', head('7 subtes UTBK-SNBT', '160 soal', 'hSub'),
        h('table', { class: 'bl-table' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Subtes' }), h('th', { scope: 'col', class: 'num', text: 'Soal' }), h('th', { scope: 'col', class: 'num', text: 'Menit' }))),
          groups.map(g => h('tbody', {},
            h('tr', {}, h('td', { colspan: 3 }, h('span', { class: 'bl-eyebrow', text: D.GROUPS[g] }))),
            D.SUBTES.filter(s => s.group === g).map(s => h('tr', {}, h('td', {}, miniSub(s.code), ' ', s.name), h('td', { class: 'num', text: String(s.soal) }), h('td', { class: 'num', text: nf(s.menit) }))))),
          h('tfoot', {}, h('tr', {}, h('td', { text: 'Total' }), h('td', { class: 'num', text: String(D.SUBTES.reduce((a, s) => a + s.soal, 0)) }), h('td', { class: 'num', text: nf(D.SUBTES.reduce((a, s) => a + s.menit, 0)) })))),
        h('p', { class: 'bl-note', text: 'Susunan ini mengikuti format SNBT 2026 sebagai acuan. Ketentuan 2027 bisa berbeda, jadi cek pengumuman resmi di snpmb.id.' })),
      sec('', head('Data dan cadangan', null, 'hData'),
        h('p', { class: 'bl-note', text: `Catatan Belajar tersimpan di browser ini untuk akun ${user.email}. Kalau pindah perangkat atau membersihkan data browser, unduh cadangan dulu lalu pulihkan di sana.` }),
        h('div', { class: 'bl-acts' },
          h('button', { class: 'btn', type: 'button', text: 'Unduh cadangan', onclick: () => {
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([C.serialize(ST)], { type: 'application/json' })); a.download = `belajar-utbk-${today()}.json`; a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Cadangan diunduh. Simpan di tempat aman.');
          } }),
          h('button', { class: 'btn quiet', type: 'button', text: 'Pulihkan cadangan', onclick: () => file.click() }), file),
        h('div', { class: 'bl-acts' }, h('button', { class: 'btn danger', type: 'button', text: 'Hapus semua data Belajar', onclick: async () => {
          if (!(await Hub.confirmSheet({ title: 'Hapus semua data Belajar?', body: 'Semua centang, sesi, tryout, kesalahan, evaluasi, dan topik di browser ini dihapus. Unduh cadangan dulu kalau masih perlu.', confirm: 'Hapus semua', danger: true }))) return;
          ST = C.empty(); save(); render(); toast('Data Belajar dihapus');
        } }))),
    ];
  }

  /* ---------- kerangka ---------- */
  const VIEWS = { belajar: vBelajar, rencana: vRencana, catat: vCatat, progres: vProgres, panduan: vPanduan };
  const fromHash = () => { const k = location.hash.slice(1); return VIEWS[k] ? k : 'belajar'; };

  function renderTabs() {
    $('#tabs').replaceChildren(...TABS.map(([k, l]) => h('a', { class: 'bl-tab', href: '#' + k, 'aria-current': k === tab ? 'page' : false, text: l })));
  }
  function render(focusKey) {
    const y = window.scrollY, view = $('#view');
    const kids = VIEWS[tab]();
    if (!storageOk) kids.unshift(h('p', { class: 'notice', text: 'Penyimpanan browser tidak bisa dipakai, jadi catatan hilang kalau halaman ditutup. Unduh cadangan di tab Panduan.' }));
    view.replaceChildren(...kids); renderTabs();
    document.title = (TABS.find(x => x[0] === tab) || TABS[0])[1] + ' · Belajar UTBK';
    if (focusKey) { const el = view.querySelector(`[data-k="${focusKey}"]`); if (el) el.focus({ preventScroll: true }); }
    window.scrollTo(0, y);
  }
  const measure = () => document.documentElement.style.setProperty('--bar-h', ($('#bar').offsetHeight || 68) + 'px');

  (async () => {
    const s = await Hub.session();
    if (!s) { location.href = '/'; return; }
    user = s.user;
    try { localStorage.setItem('pj_belajar_probe', '1'); localStorage.removeItem('pj_belajar_probe'); } catch (e) { storageOk = false; }
    load(); loadSyncState();
    $('#bar').replaceChildren(Menu.button('belajar'), h('h1', { text: 'Belajar UTBK' }));
    measure(); tab = fromHash(); render();
    addEventListener('hashchange', () => { tab = fromHash(); render(); window.scrollTo(0, 0); });
    addEventListener('resize', measure);
    addEventListener('online', scheduleSync);
    scheduleSync();
    // dua tab browser terbuka: ikuti perubahan dari tab lain
    addEventListener('storage', e => { if (e.key === KEY() && !document.querySelector('dialog[open]')) { load(); render(); } });
    let day = today();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && today() !== day) { day = today(); render(); } });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  })();
})();
