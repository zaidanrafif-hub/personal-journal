'use strict';
/* Halaman satu modul buatan admin: checklist harian dan catatan harian. Isian disimpan per hari. */
(() => {
  const { $, h, toast } = Hub;
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const today = Hub.todayStr();
  const key = new URLSearchParams(location.search).get('key') || '';

  const S = { mod: null, date: today, data: {}, saving: false, dirty: false, status: '', loading: true, error: null };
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
      S.mod = (list.ok && Array.isArray(list.json) ? list.json : []).find(m => m.key === key) || null;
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
    const nav = h('div', { class: 'cm-date' },
      h('button', { type: 'button', 'aria-label': 'Hari sebelumnya', onclick: () => shiftDate(-1) }, '‹'),
      h('div', { class: 'center' }, h('strong', null, dayLabel(S.date)), h('div', { class: 'muted small' }, S.date)),
      h('button', { type: 'button', 'aria-label': 'Hari berikutnya', disabled: S.date >= today, onclick: () => shiftDate(1) }, '›'));
    view.append(nav);
    if (S.date !== today) view.append(h('button', { type: 'button', class: 'btn small', onclick: () => { S.date = today; loadEntry(); } }, 'Kembali ke hari ini'));
    if (!S.mod) return;

    if (S.mod.template === 'recap') {
      view.append(h('div', { class: 'cm-info' }, 'Rekap untuk modul ini akan muncul di sini. Isiannya dihitung dari modul lain yang kamu isi.'));
      return;
    }
    if (S.loading) { view.append(h('p', { class: 'muted center' }, 'Memuat isian…')); return; }
    if (S.error) view.append(h('p', { class: 'muted small' }, S.error));
    const fields = S.mod.fields || [];
    if (!fields.length) { view.append(h('div', { class: 'cm-info' }, 'Modul ini belum punya kolom. Minta admin menambahkannya.')); return; }
    view.append(h('div', { class: 'cm-list' }, fields.map(fieldRow)));
    view.append(h('p', { class: 'cm-status muted small', id: 'cmStatus', 'aria-live': 'polite' }, S.status));
  }

  (async () => {
    const s = await Hub.session();
    if (!s) { location.href = '/'; return; }
    $('#bar').replaceChildren(Menu.button(key), h('h1', { id: 'title' }, 'Modul'));
    await loadMod();
    await loadEntry();
  })();
})();
