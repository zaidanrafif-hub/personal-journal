'use strict';
/* Halaman satu modul buatan admin: checklist harian dan catatan harian. Isian disimpan per hari. */
(() => {
  const { $, h, toast } = Hub;
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const today = Hub.todayStr();
  const key = new URLSearchParams(location.search).get('key') || '';

  const S = { mod: null, all: [], date: today, data: {}, saving: false, dirty: false, status: '', loading: true, error: null, recapType: 'week', recap: null, recapLoading: false };
  let saveTimer = null;

  const label = ymd => {
    const d = new Date(ymd + 'T00:00:00Z');
    return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  };
  const dayLabel = ymd => (ymd === today ? 'Hari ini' : label(ymd));

  function defaultsFor(fields) {
    const out = {};
    (fields || []).forEach(f => { out[f.key] = f.type === 'check' ? false : (f.type === 'number' ? null : ''); });
    return out;
  }

  async function loadMod() {
    try {
      const list = await Hub.rpc('custom_modules_list');
      S.all = list.ok && Array.isArray(list.json) ? list.json : [];
      S.mod = S.all.find(m => m.key === key) || null;
    } catch (e) { S.mod = null; }
    if (S.mod) $('#title').textContent = S.mod.name;
    else S.error = 'Modul ini tidak ditemukan atau sudah dinonaktifkan.';
  }

  async function loadEntry() {
    if (!S.mod) return;
    S.loading = true; render();
    try {
      const j = await Hub.api(`/api/custom-entries?module_id=${S.mod.id}&date=${S.date}`);
      S.data = { ...defaultsFor(S.mod.fields), ...(j.data || {}) };
      S.error = null;
    } catch (e) {
      S.data = defaultsFor(S.mod.fields);
      S.error = e.message;
    }
    S.loading = false; S.status = ''; render();
  }

  async function save() {
    if (!S.mod) return;
    S.saving = true; S.status = 'Menyimpan…'; updateStatus();
    try {
      await Hub.api('/api/custom-entries', { method: 'POST', body: { module_id: S.mod.id, date: S.date, data: S.data } });
      S.status = 'Tersimpan'; S.dirty = false;
    } catch (e) {
      S.status = e.message; toast(e.message);
    }
    S.saving = false; updateStatus();
  }

  function scheduleSave() {
    S.dirty = true; S.status = 'Belum tersimpan'; updateStatus();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }

  function updateStatus() {
    const el = document.getElementById('cmStatus');
    if (el) el.textContent = S.status;
  }

  function shiftDate(n) {
    const d = new Date(S.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
    const next = d.toISOString().slice(0, 10);
    if (next > today) return; // tidak mengisi tanggal yang belum datang
    S.date = next; loadEntry();
  }

  function fieldRow(f) {
    const v = S.data[f.key];
    if (f.type === 'check') {
      const sw = h('button', { type: 'button', class: 'cm-switch', role: 'switch', 'aria-checked': String(!!v), 'aria-label': f.label,
        onclick: () => { S.data[f.key] = !S.data[f.key]; sw.setAttribute('aria-checked', String(!!S.data[f.key])); scheduleSave(); } });
      return h('div', { class: 'cm-row' }, h('label', null, f.label), sw);
    }
    if (f.type === 'number') {
      const inp = h('input', { type: 'number', inputmode: 'decimal', value: v === null || v === undefined ? '' : String(v), 'aria-label': f.label,
        oninput: () => { S.data[f.key] = inp.value === '' ? null : Number(inp.value); scheduleSave(); } });
      return h('div', { class: 'cm-row' }, h('label', null, f.label), inp);
    }
    const el = f.type === 'textarea'
      ? h('textarea', { 'aria-label': f.label, oninput: () => { S.data[f.key] = el.value; scheduleSave(); } }, v || '')
      : h('input', { type: 'text', value: v || '', 'aria-label': f.label, oninput: () => { S.data[f.key] = el.value; scheduleSave(); } });
    return h('div', { class: 'cm-row cm-col' }, h('label', null, f.label), el);
  }

  function render() {
    const view = $('#view');
    view.replaceChildren();
    if (S.error && !S.mod) {
      view.append(h('div', { class: 'cm-info' }, h('p', null, S.error), h('a', { href: '/', class: 'btn small' }, 'Kembali')));
      return;
    }
    if (S.mod && S.mod.template === 'recap') { renderRecap(view); return; }
    const nav = h('div', { class: 'cm-date' },
      h('button', { type: 'button', 'aria-label': 'Hari sebelumnya', onclick: () => shiftDate(-1) }, '‹'),
      h('div', { class: 'center' }, h('strong', null, dayLabel(S.date)), h('div', { class: 'muted small' }, S.date)),
      h('button', { type: 'button', 'aria-label': 'Hari berikutnya', disabled: S.date >= today, onclick: () => shiftDate(1) }, '›'));
    view.append(nav);
    if (S.date !== today) view.append(h('button', { type: 'button', class: 'btn small', onclick: () => { S.date = today; loadEntry(); } }, 'Kembali ke hari ini'));
    if (!S.mod) return;

    if (S.loading) { view.append(h('p', { class: 'muted center' }, 'Memuat isian…')); return; }
    if (S.error) view.append(h('p', { class: 'muted small' }, S.error));
    const fields = S.mod.fields || [];
    if (!fields.length) { view.append(h('div', { class: 'cm-info' }, 'Modul ini belum punya kolom. Minta admin menambahkannya.')); return; }
    view.append(h('div', { class: 'cm-list' }, fields.map(fieldRow)));
    view.append(h('p', { class: 'cm-status muted small', id: 'cmStatus', 'aria-live': 'polite' }, S.status));
  }

  /* ---------- rekap: dihitung dari checklist dan catatan harian milik sendiri ---------- */
  const addDaysStr = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function recapRange() {
    if (S.recapType === 'month') return { from: today.slice(0, 8) + '01', to: today };
    const dow = new Date(today + 'T00:00:00Z').getUTCDay();
    return { from: addDaysStr(today, -((dow + 6) % 7)), to: today }; // Senin ini sampai hari ini
  }
  const dayCount = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;

  async function loadRecap() {
    const r = recapRange();
    S.recapLoading = true; render();
    try {
      const j = await Hub.api(`/api/custom-entries?from=${r.from}&to=${r.to}`);
      S.recap = { ...r, entries: j.entries || [] };
    } catch (e) { S.recap = { ...r, entries: [], error: e.message }; }
    S.recapLoading = false; render();
  }

  function recapStats() {
    const { from, to, entries, error } = S.recap;
    const days = dayCount(from, to);
    const sources = S.all.filter(m => m.template === 'checklist' || m.template === 'daily_note');
    const rows = sources.map(m => {
      const mine = entries.filter(e => e.module_id === m.id);
      const checks = (m.fields || []).filter(f => f.type === 'check');
      let filledDays = 0, done = 0, possible = 0;
      const byDay = new Map();
      for (const e of mine) {
        const d = e.data || {};
        if (m.template === 'checklist') {
          const c = checks.filter(f => d[f.key] === true).length;
          done += c; possible += checks.length;
          if (c > 0) filledDays++;
          byDay.set(e.entry_date, checks.length ? c / checks.length : 0);
        } else {
          const filled = (m.fields || []).some(f => d[f.key] !== undefined && d[f.key] !== null && d[f.key] !== '' && d[f.key] !== false);
          if (filled) { filledDays++; byDay.set(e.entry_date, 1); }
        }
      }
      const pct = m.template === 'checklist'
        ? (possible ? Math.round(done / possible * 100) : 0)
        : Math.round(filledDays / days * 100);
      return { m, filledDays, pct, byDay, days };
    });
    return { rows, days, error };
  }

  function renderRecap(view) {
    view.append(h('div', { class: 'cm-seg', role: 'group', 'aria-label': 'Jenis rekap' },
      [['week', 'Minggu ini'], ['month', 'Bulan ini']].map(([v, t]) => h('button', {
        type: 'button', 'aria-pressed': String(S.recapType === v),
        onclick: () => { S.recapType = v; S.recap = null; loadRecap(); } }, t))));
    if (!S.recap && !S.recapLoading) { loadRecap(); return; }
    if (S.recapLoading || !S.recap) { view.append(h('p', { class: 'muted center' }, 'Menghitung rekap…')); return; }
    const { rows, days, error } = recapStats();
    if (error) { view.append(h('p', { class: 'muted small' }, error)); return; }
    if (!rows.length) { view.append(h('div', { class: 'cm-info' }, 'Belum ada checklist atau catatan harian untuk direkap. Buat modulnya dulu di admin.')); return; }
    const overall = rows.length ? Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) : 0;
    view.append(h('div', { class: 'cm-info' }, h('strong', null, `${overall}%`), ` rata-rata ${S.recapType === 'week' ? 'minggu ini' : 'bulan ini'} (${days} hari sampai hari ini)`));
    rows.forEach(r => {
      const strip = h('div', { class: 'cm-strip', 'aria-hidden': 'true' });
      for (let i = 0; i < r.days; i++) {
        const d = addDaysStr(S.recap.from, i);
        const v = r.byDay.get(d);
        const sq = h('span', { class: 'cm-sq', title: d + (v === undefined ? '' : ` · ${Math.round(v * 100)}%`) });
        if (v !== undefined) sq.style.opacity = String(0.25 + 0.75 * v);
        if (d > today) sq.classList.add('future');
        strip.append(sq);
      }
      view.append(h('div', { class: 'cm-rec' },
        h('div', { class: 'cm-row' }, h('label', null, r.m.name), h('strong', null, `${r.pct}%`)),
        h('div', { class: 'cm-bar' }, h('span', { style: `width:${r.pct}%` })),
        strip,
        h('p', { class: 'muted small' }, r.m.template === 'checklist' ? 'Dihitung dari jumlah centang' : `${r.filledDays} dari ${days} hari terisi`)));
    });
  }

  (async () => {
    const s = await Hub.session();
    if (!s) { location.href = '/'; return; }
    $('#bar').replaceChildren(Menu.button(key), h('h1', { id: 'title' }, 'Modul'));
    await loadMod();
    await loadEntry();
  })();
})();
