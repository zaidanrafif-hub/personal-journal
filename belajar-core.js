'use strict';
/* Logika murni modul Belajar: tanggal, fase, validasi, statistik, cadangan. Tanpa DOM, jadi bisa diuji di Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./belajar-data'));
  else root.BelajarCore = factory(root.BelajarData);
})(typeof self !== 'undefined' ? self : this, function (D) {
  const TZ = 'Asia/Jakarta';
  const CODES = D.SUBTES.map(s => s.code);
  const BLOCKS = D.DAILY.map(b => b.id);
  const LIMIT = { text: 200, topic: 80, perSubtes: 40, list: 2000 };

  /* ---------- tanggal (kalender murni, tanpa zona waktu) ---------- */
  const pd = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const fd = ms => new Date(ms).toISOString().slice(0, 10);
  const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fd(pd(s)) === s;
  const addDays = (s, n) => fd(pd(s) + n * 864e5);
  const diffDays = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const weekStart = s => addDays(s, -((new Date(pd(s)).getUTCDay() + 6) % 7));
  const todayJakarta = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

  /* ---------- fase ---------- */
  const phaseFor = date => {
    if (!isDate(date) || date < D.START) return null;
    return D.PHASES.find(p => date >= p.from && (!p.to || date <= p.to)) || null;
  };
  const phaseStatus = (p, date) => (date < p.from ? 'next' : (!p.to || date <= p.to) ? 'now' : 'done');
  const dayNumber = date => (isDate(date) && date >= D.START ? diffDays(D.START, date) + 1 : 0);
  const intensityFor = date => {
    const m = String(date).slice(0, 7);
    const last = D.INTENSITY[D.INTENSITY.length - 1];
    return D.INTENSITY.find(r => r.month === m) || (m > last.month ? last : null);
  };

  /* ---------- keadaan ---------- */
  const uid = () => Math.random().toString(36).slice(2, 10);
  const empty = () => ({ v: 1, utbk: '', plan: {}, days: {}, sessions: [], tryouts: [], errors: [], weekly: {}, topics: [] });
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const int = v => (v === '' || v == null || isNaN(Number(v)) ? NaN : Math.round(Number(v)));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  /* Bentuk data apa pun (dari penyimpanan atau cadangan) dibersihkan; entri rusak dibuang, bukan dibiarkan merusak halaman. */
  function normalize(raw) {
    const st = empty();
    if (!isObj(raw)) return st;
    if (isDate(raw.utbk)) st.utbk = raw.utbk;
    if (isObj(raw.plan)) for (const [k, v] of Object.entries(raw.plan)) if (v === true && /^p\d+:\d+$/.test(k)) st.plan[k] = true;
    if (isObj(raw.days)) for (const [d, v] of Object.entries(raw.days)) {
      if (!isDate(d) || !isObj(v)) continue;
      const b = {}; if (isObj(v.blocks)) BLOCKS.forEach(id => { if (v.blocks[id] === true) b[id] = true; });
      const topic = str(v.topic, LIMIT.topic);
      if (Object.keys(b).length || topic) st.days[d] = { blocks: b, topic };
    }
    const arr = (a, f) => (Array.isArray(a) ? a.slice(-LIMIT.list).map(f).filter(Boolean) : []);
    const base = x => (isObj(x) && isDate(x.date) ? { id: str(x.id, 16) || uid(), date: x.date } : null);
    st.sessions = arr(raw.sessions, x => {
      const b = base(x); const total = int(x && x.total), correct = int(x && x.correct), minutes = int(x && x.minutes);
      if (!b || !CODES.includes(x.subtes) || !(total >= 1 && total <= 200) || !(correct >= 0 && correct <= total)) return null;
      return { ...b, subtes: x.subtes, total, correct, minutes: minutes >= 0 && minutes <= 600 ? minutes : 0, note: str(x.note, LIMIT.text) };
    });
    st.tryouts = arr(raw.tryouts, x => {
      const b = base(x); const total = int(x && x.total), correct = int(x && x.correct), minutes = int(x && x.minutes);
      const kind = x && x.kind === 'penuh' ? 'penuh' : 'bagian';
      if (!b || !(total >= 1 && total <= 400) || !(correct >= 0 && correct <= total)) return null;
      if (kind === 'bagian' && !CODES.includes(x.subtes)) return null;
      return { ...b, kind, subtes: kind === 'penuh' ? 'ALL' : x.subtes, total, correct, minutes: minutes >= 0 && minutes <= 600 ? minutes : 0, note: str(x.note, LIMIT.text) };
    });
    st.errors = arr(raw.errors, x => {
      const b = base(x); const cause = int(x && x.cause);
      if (!b || !CODES.includes(x.subtes) || !D.CAUSES.some(c => c.id === cause)) return null;
      return { ...b, subtes: x.subtes, cause, topic: str(x.topic, LIMIT.topic), fix: str(x.fix, LIMIT.text), reviewed: x.reviewed === true };
    });
    if (isObj(raw.weekly)) for (const [k, v] of Object.entries(raw.weekly)) {
      if (!isDate(k) || weekStart(k) !== k || !isObj(v)) continue;
      const weak = CODES.includes(v.weak) ? v.weak : '';
      const w = { gain: str(v.gain, LIMIT.text), weak, plan: str(v.plan, LIMIT.text) };
      if (w.gain || w.weak || w.plan) st.weekly[k] = w;
    }
    st.topics = arr(raw.topics, x => {
      if (!isObj(x) || !CODES.includes(x.subtes)) return null;
      const title = str(x.title, LIMIT.topic); if (!title) return null;
      return { id: str(x.id, 16) || uid(), subtes: x.subtes, title, done: x.done === true };
    });
    return st;
  }

  /* ---------- perubahan (mengubah st langsung; mengembalikan { ok } atau { ok:false, msg }) ---------- */
  const fail = msg => ({ ok: false, msg });
  const checkDate = (d, today) => (!isDate(d) ? 'Tanggal belum valid.' : d > today ? 'Tanggal tidak boleh di masa depan.' : null);

  function setBlock(st, date, id, on) {
    if (!isDate(date) || !BLOCKS.includes(id)) return fail('Bagian tidak dikenal.');
    const day = (st.days[date] ||= { blocks: {}, topic: '' });
    if (on) day.blocks[id] = true; else delete day.blocks[id];
    if (!Object.keys(day.blocks).length && !day.topic) delete st.days[date];
    return { ok: true };
  }
  function setDayTopic(st, date, topic) {
    if (!isDate(date)) return fail('Tanggal belum valid.');
    const day = (st.days[date] ||= { blocks: {}, topic: '' });
    day.topic = str(topic, LIMIT.topic);
    if (!Object.keys(day.blocks).length && !day.topic) delete st.days[date];
    return { ok: true };
  }
  function togglePlan(st, phaseId, idx, on) {
    const p = D.PHASES.find(x => x.id === phaseId);
    if (!p || !(idx >= 0 && idx < p.items.length)) return fail('Butir rencana tidak dikenal.');
    const k = phaseId + ':' + idx;
    if (on) st.plan[k] = true; else delete st.plan[k];
    return { ok: true };
  }
  const planProgress = (st, p) => ({ done: p.items.filter((_, i) => st.plan[p.id + ':' + i]).length, total: p.items.length });

  function setUtbk(st, date) {
    if (date === '' || date == null) { st.utbk = ''; return { ok: true }; }
    if (!isDate(date)) return fail('Tanggal UTBK belum valid.');
    st.utbk = date; return { ok: true };
  }

  function addSession(st, f, today) {
    const e = checkDate(f.date, today); if (e) return fail(e);
    if (!CODES.includes(f.subtes)) return fail('Pilih subtes.');
    const total = int(f.total), correct = int(f.correct), minutes = f.minutes === '' || f.minutes == null ? 0 : int(f.minutes);
    if (!(total >= 1 && total <= 200)) return fail('Jumlah soal harus antara 1 dan 200.');
    if (!(correct >= 0 && correct <= total)) return fail('Jawaban benar tidak boleh lebih dari jumlah soal.');
    if (!(minutes >= 0 && minutes <= 600)) return fail('Waktu pengerjaan harus antara 0 dan 600 menit.');
    const item = { id: uid(), date: f.date, subtes: f.subtes, total, correct, minutes, note: str(f.note, LIMIT.text) };
    st.sessions.push(item); return { ok: true, item };
  }
  function addTryout(st, f, today) {
    const e = checkDate(f.date, today); if (e) return fail(e);
    const kind = f.kind === 'penuh' ? 'penuh' : 'bagian';
    if (kind === 'bagian' && !CODES.includes(f.subtes)) return fail('Pilih subtes untuk tryout per bagian.');
    const total = int(f.total), correct = int(f.correct), minutes = f.minutes === '' || f.minutes == null ? 0 : int(f.minutes);
    if (!(total >= 1 && total <= 400)) return fail('Jumlah soal harus antara 1 dan 400.');
    if (!(correct >= 0 && correct <= total)) return fail('Jawaban benar tidak boleh lebih dari jumlah soal.');
    if (!(minutes >= 0 && minutes <= 600)) return fail('Waktu pengerjaan harus antara 0 dan 600 menit.');
    const item = { id: uid(), date: f.date, kind, subtes: kind === 'penuh' ? 'ALL' : f.subtes, total, correct, minutes, note: str(f.note, LIMIT.text) };
    st.tryouts.push(item); return { ok: true, item };
  }
  function addError(st, f, today) {
    const e = checkDate(f.date, today); if (e) return fail(e);
    if (!CODES.includes(f.subtes)) return fail('Pilih subtes.');
    const topic = str(f.topic, LIMIT.topic);
    if (!topic) return fail('Tulis topik atau soal yang salah.');
    const cause = int(f.cause);
    if (!D.CAUSES.some(c => c.id === cause)) return fail('Pilih penyebab kesalahan.');
    const item = { id: uid(), date: f.date, subtes: f.subtes, cause, topic, fix: str(f.fix, LIMIT.text), reviewed: false };
    st.errors.push(item); return { ok: true, item };
  }
  function saveWeekly(st, date, f) {
    if (!isDate(date)) return fail('Tanggal belum valid.');
    const key = weekStart(date);
    const w = { gain: str(f.gain, LIMIT.text), weak: CODES.includes(f.weak) ? f.weak : '', plan: str(f.plan, LIMIT.text) };
    if (!w.gain && !w.weak && !w.plan) return fail('Isi minimal satu kolom evaluasi.');
    st.weekly[key] = w; return { ok: true, key };
  }
  function addTopic(st, subtes, title) {
    if (!CODES.includes(subtes)) return fail('Pilih subtes.');
    const t = str(title, LIMIT.topic); if (!t) return fail('Tulis nama topiknya.');
    if (st.topics.filter(x => x.subtes === subtes).length >= LIMIT.perSubtes) return fail('Topik untuk subtes ini sudah penuh (' + LIMIT.perSubtes + ').');
    if (st.topics.some(x => x.subtes === subtes && x.title.toLowerCase() === t.toLowerCase())) return fail('Topik itu sudah ada.');
    const item = { id: uid(), subtes, title: t, done: false };
    st.topics.push(item); return { ok: true, item };
  }
  const toggleTopic = (st, id, on) => { const t = st.topics.find(x => x.id === id); if (!t) return fail('Topik tidak ditemukan.'); t.done = !!on; return { ok: true }; };
  const markReviewed = (st, id, on) => { const x = st.errors.find(e => e.id === id); if (!x) return fail('Catatan tidak ditemukan.'); x.reviewed = !!on; return { ok: true }; };
  function remove(st, list, id) {
    if (!['sessions', 'tryouts', 'errors', 'topics'].includes(list)) return fail('Daftar tidak dikenal.');
    const n = st[list].length; st[list] = st[list].filter(x => x.id !== id);
    return st[list].length < n ? { ok: true } : fail('Catatan tidak ditemukan.');
  }
  function removeWeekly(st, key) { if (!st.weekly[key]) return fail('Evaluasi tidak ditemukan.'); delete st.weekly[key]; return { ok: true }; }

  /* ---------- statistik ---------- */
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);

  /** Akurasi per subtes dari sesi latihan dan tryout per bagian. Tryout penuh hanya masuk ke total keseluruhan. */
  function subtesStats(st) {
    const out = {}; CODES.forEach(c => { out[c] = { soal: 0, benar: 0, sesi: 0, pct: null }; });
    st.sessions.forEach(x => { const o = out[x.subtes]; if (o) { o.soal += x.total; o.benar += x.correct; o.sesi++; } });
    st.tryouts.forEach(x => { const o = x.kind === 'bagian' && out[x.subtes]; if (o) { o.soal += x.total; o.benar += x.correct; } });
    CODES.forEach(c => { out[c].pct = pct(out[c].benar, out[c].soal); });
    return out;
  }
  function overall(st) {
    let soal = 0, benar = 0;
    [...st.sessions, ...st.tryouts].forEach(x => { soal += x.total; benar += x.correct; });
    return { soal, benar, pct: pct(benar, soal), sesi: st.sessions.length, tryout: st.tryouts.length };
  }
  /** Subtes terlemah, hanya jika sudah ada cukup soal (minimal 20) supaya tidak menyesatkan. */
  function weakest(st, minSoal = 20) {
    const s = subtesStats(st);
    const c = CODES.filter(k => s[k].soal >= minSoal).sort((a, b) => s[a].pct - s[b].pct || s[b].soal - s[a].soal);
    return c.length >= 2 ? c[0] : null;
  }
  function activeDates(st) {
    const set = new Set();
    for (const [d, v] of Object.entries(st.days)) if (Object.keys(v.blocks).length) set.add(d);
    [...st.sessions, ...st.tryouts].forEach(x => set.add(x.date));
    return set;
  }
  /** Hari aktif beruntun sampai hari ini. Kalau hari ini belum dicatat, hitungan masih hidup lewat kemarin. */
  function streak(st, today) {
    const act = activeDates(st); let d = act.has(today) ? today : addDays(today, -1), n = 0;
    while (act.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function weekStrip(st, today) {
    const ws = weekStart(today), act = activeDates(st);
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(ws, i), blocks = st.days[date] ? Object.keys(st.days[date].blocks).length : 0;
      return { date, active: act.has(date), blocks, today: date === today, future: date > today };
    });
  }
  const soalOn = (st, date) => st.sessions.filter(x => x.date === date).reduce((a, x) => a + x.total, 0);
  const soalInWeek = (st, today) => { const ws = weekStart(today), we = addDays(ws, 6); return st.sessions.filter(x => x.date >= ws && x.date <= we).reduce((a, x) => a + x.total, 0); };
  const tryoutTrend = st => st.tryouts.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map(x => ({ id: x.id, date: x.date, kind: x.kind, subtes: x.subtes, pct: pct(x.correct, x.total), correct: x.correct, total: x.total }));
  function causeCounts(st) {
    const n = {}; D.CAUSES.forEach(c => { n[c.id] = 0; });
    st.errors.forEach(e => { n[e.cause]++; });
    return { counts: n, total: st.errors.length };
  }
  const reviewList = st => st.errors.filter(e => !e.reviewed).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const weeklyList = st => Object.entries(st.weekly).sort((a, b) => b[0].localeCompare(a[0])).map(([key, w]) => ({ key, ...w }));
  const weeklyDone = (st, today) => !!st.weekly[weekStart(today)];
  const recent = (list, n) => list.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, n);

  /* ---------- cadangan ---------- */
  const serialize = st => JSON.stringify({ app: 'personal-journey-belajar', v: 1, date: todayJakarta(), data: st }, null, 1);
  function parseBackup(text) {
    let x; try { x = JSON.parse(text); } catch (e) { return fail('Bukan file JSON yang valid.'); }
    if (!isObj(x) || x.app !== 'personal-journey-belajar' || !isObj(x.data)) return fail('Bukan file cadangan modul Belajar.');
    return { ok: true, state: normalize(x.data), date: typeof x.date === 'string' ? x.date : '' };
  }


  /* ---------- sinkronisasi: tiap bagian data menjadi satu catatan berkunci (cocok dengan fungsi belajar_sync di server) ---------- */
  const SYNC_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const SYNC_MAX = 3900;   // batas nilai per catatan di server 4000 karakter
  function toRecords(st) {
    const m = {};
    if (st.utbk) m.utbk = st.utbk;
    for (const [k, v] of Object.entries(st.plan || {})) if (v === true && /^p\d+:\d+$/.test(k)) m['plan:' + k] = true;
    for (const [d, v] of Object.entries(st.days || {})) if (isDate(d)) m['dt:' + d] = v;
    for (const [p, arr] of [['ses', st.sessions], ['try', st.tryouts], ['err', st.errors], ['tp', st.topics]]) {
      for (const x of arr || []) if (x && SYNC_ID.test(String(x.id || ''))) m[p + ':' + x.id] = x;
    }
    for (const [d, v] of Object.entries(st.weekly || {})) if (isDate(d)) m['wk:' + d] = v;
    for (const k of Object.keys(m)) if (JSON.stringify(m[k]).length > SYNC_MAX) delete m[k];   // terlalu besar: tetap aman di perangkat, tidak dikirim
    return m;
  }
  function fromRecords(m) {
    const st = empty();
    for (const [k, v] of Object.entries(m)) {
      if (k === 'utbk') st.utbk = v;
      else if (k.startsWith('plan:')) st.plan[k.slice(5)] = true;
      else if (k.startsWith('dt:')) st.days[k.slice(3)] = v;
      else if (k.startsWith('ses:')) st.sessions.push(v);
      else if (k.startsWith('try:')) st.tryouts.push(v);
      else if (k.startsWith('err:')) st.errors.push(v);
      else if (k.startsWith('tp:')) st.topics.push(v);
      else if (k.startsWith('wk:')) st.weekly[k.slice(3)] = v;
    }
    return normalize(st);
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* Perubahan lokal yang belum terkirim: dibandingkan dengan keadaan yang sudah ada di server (snap). */
  function diffRecords(snap, cur) {
    const rows = [];
    for (const k of Object.keys(cur)) if (!(k in snap) || !same(snap[k], cur[k])) rows.push({ key: k, value: cur[k], deleted: false });
    for (const k of Object.keys(snap)) if (!(k in cur)) rows.push({ key: k, value: null, deleted: true });
    return rows;
  }
  /* Terapkan catatan dari server. Catatan yang masih punya perubahan lokal belum terkirim tidak ditimpa.
     Mengembalikan keadaan baru: base (dipakai membangun data) dan snap (keadaan yang sudah ada di server). */
  function applyRemote(snap, cur, rows) {
    const base = { ...cur }, next = { ...snap };
    let changed = 0;
    for (const r of rows || []) {
      if (!r || typeof r.key !== 'string') continue;
      const k = r.key;
      const localPending = (k in cur) !== (k in snap) || (k in cur && !same(cur[k], snap[k]));
      if (localPending) continue;
      if (r.deleted) { delete base[k]; delete next[k]; }
      else { base[k] = r.value; next[k] = r.value; }
      changed++;
    }
    return { base, snap: next, changed };
  }
  return {
    TZ, CODES, BLOCKS, LIMIT,
    isDate, addDays, diffDays, weekStart, todayJakarta,
    phaseFor, phaseStatus, dayNumber, intensityFor,
    empty, normalize,
    setBlock, setDayTopic, togglePlan, planProgress, setUtbk,
    addSession, addTryout, addError, saveWeekly, addTopic, toggleTopic, markReviewed, remove, removeWeekly,
    subtesStats, overall, weakest, streak, weekStrip, soalOn, soalInWeek, tryoutTrend, causeCounts, reviewList, weeklyList, weeklyDone, recent,
    serialize, parseBackup,
    SYNC_ID, toRecords, fromRecords, diffRecords, applyRemote,
  };
});
