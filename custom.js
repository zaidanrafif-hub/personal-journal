'use strict';
/* Halaman satu modul buatan admin: checklist harian dan catatan harian. Isian disimpan per hari. */
(() => {
  const { $, h, toast } = Hub;
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const today = Hub.todayStr();
  let key = '';

  const S = { view: null, title: null, mod: null, all: [], date: today, data: {}, saving: false, dirty: false, status: '', loading: true, error: null, recapType: 'week', recap: null, recapLoading: false };
  let saveTimer = null;

  const label = ymd => {
    const d = new Date(ymd + 'T00:00:00Z');
    return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  };
  const dayLabel = ymd => (ymd === today ? 'Hari ini' : label(ymd));

  function defaultsFor(fields) {
    const out = {};
    (fields || []).forEach(f => { out[f.key] = f.type === 'check' ? false : (['number', 'choice', 'scale', 'count'].includes(f.type) ? null : ''); });
    return out;
  }

  // Kolom yang tampil untuk orang ini: urutan dan sembunyi sesuai pengaturannya sendiri.
  function visibleFields() {
    const all = S.mod.fields || [];
    const hidden = new Set(S.mod.hidden || []);
    const order = S.mod.order || [];
    const rank = k => { const i = order.indexOf(k); return i === -1 ? 10000 : i; };
    return all.map((f, i) => ({ f, i }))
      .filter(x => !hidden.has(x.f.key) && (x.f.key !== 'fase_haid' || S.cycleOn))
      .sort((a, b) => (rank(a.f.key) - rank(b.f.key)) || (a.i - b.i))
      .map(x => x.f);
  }

  async function savePrefs(hidden, order) {
    S.mod.hidden = hidden; S.mod.order = order;
    const r = await Hub.rpc('custom_pref_save', { p_module_id: S.mod.id, p_hidden: hidden, p_order: order });
    if (!r.ok) toast('Pengaturan belum tersimpan. Coba lagi.');
  }

  async function loadMod() {
    try {
      const list = await Hub.rpc('custom_modules_list');
      S.all = list.ok && Array.isArray(list.json) ? list.json : [];
      S.mod = S.all.find(m => m.key === key) || null;
    } catch (e) { S.mod = null; }
    if (S.mod && S.title) S.title.textContent = S.mod.name;
    else S.error = 'Modul ini tidak ditemukan atau sudah dinonaktifkan.';
  }

  async function loadEntry() {
    if (!S.mod) return;
    const slot = S.mod.id + '|' + S.date;
    const first = S.loadedFor !== slot;
    if (first) { S.loading = true; render(); }
    try {
      const j = await Hub.api(`/api/custom-entries?module_id=${S.mod.id}&date=${S.date}`);
      S.data = { ...defaultsFor(S.mod.fields), ...(j.data || {}) };
      S.error = null;
    } catch (e) {
      S.data = defaultsFor(S.mod.fields);
      S.error = e.message;
    }
    S.loadedFor = slot;
    S.loading = false; if (first) S.status = ''; render();
  }

  // Simpan: tanggal dan isian diambil saat tombol/penjadwalan dipanggil, jadi pindah hari tidak mengubah isi yang sedang disimpan.
  async function save() {
    if (!S.mod) return;
    clearTimeout(saveTimer); saveTimer = null;
    const mod = S.mod, date = S.date, data = S.data;
    S.saving = true; if (S.date === date) S.status = 'Menyimpan…'; updateStatus();
    try {
      await Hub.api('/api/custom-entries', { method: 'POST', body: { module_id: mod.id, date, data } });
      // Periksa ulang: baca lagi dari server dan bandingkan dengan yang dikirim.
      const back = await Hub.api(`/api/custom-entries?module_id=${mod.id}&date=${date}`);
      const same = entriesMatch(data, back && back.data);
      if (S.date === date) {
        if (same) { S.dirty = false; S.savedAt = new Date(); S.status = 'Tersimpan pukul ' + hhmm(S.savedAt); }
        else { S.dirty = true; S.status = 'Tersimpan, tapi server menyimpan nilai yang berbeda. Muat ulang halaman ini.'; }
      }
    } catch (e) {
      if (S.date === date) { S.dirty = true; S.status = 'Belum tersimpan: ' + e.message; }
    }
    S.saving = false; updateStatus();
  }

  function hhmm(d) { return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); }
  // Bandingkan isian yang dikirim dengan yang dibaca ulang; kosong dan null dianggap sama.
  function entriesMatch(sent, got) {
    if (!got) return false;
    return Object.keys(sent || {}).every(k => {
      const a = sent[k] == null ? '' : String(sent[k]), b = got[k] == null ? '' : String(got[k]);
      return a === b;
    });
  }

  function scheduleSave() {
    if (S.draft && S.draftDate === S.date) { S.dirty = true; S.status = 'Draf belum disimpan. Tekan Simpan.'; updateStatus(); return; }
    S.dirty = true; S.status = 'Belum tersimpan…'; updateStatus();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }

  // Kalau ada perubahan yang masih menunggu, simpan sekarang (dipakai saat pindah hari atau meninggalkan halaman).
  function flushSave() {
    if (saveTimer && S.mod && !(S.draft && S.draftDate === S.date)) save();
  }

  function updateStatus() {
    const el = document.getElementById('cmStatus');
    if (el) el.textContent = S.status;
    const btn = document.getElementById('cmSaveNow');
    if (btn) btn.hidden = !S.dirty || S.saving || (S.draft && S.draftDate === S.date);
  }

  function shiftDate(n) {
    const d = new Date(S.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
    const next = d.toISOString().slice(0, 10);
    if (next > today) return; // tidak mengisi tanggal yang belum datang
    flushSave();
    S.date = next; loadEntry();
  }

  function choiceRow(f, v) {
    const opts = f.options || [];
    const group = h('div', { class: 'cm-opts', role: 'group', 'aria-label': f.label },
      opts.map(o => h('button', { type: 'button', 'aria-pressed': String(v === o),
        onclick: () => { S.data[f.key] = v === o ? null : o; render(); scheduleSave(); } }, o)));
    return h('div', { class: 'cm-row cm-col' }, h('label', null, f.label), group);
  }

  function scaleRow(f, v) {
    const min = f.min ?? 1, max = f.max ?? 5;
    const nums = []; for (let n = min; n <= max; n++) nums.push(n);
    const group = h('div', { class: 'cm-opts', role: 'group', 'aria-label': f.label },
      nums.map(n => h('button', { type: 'button', 'aria-pressed': String(v === n),
        onclick: () => { S.data[f.key] = v === n ? null : n; render(); scheduleSave(); } }, String(n))));
    return h('div', { class: 'cm-row cm-col' }, h('label', null, f.label), group);
  }

  function countRow(f, v) {
    const min = f.min ?? 0, max = f.max ?? 50;
    const cur = typeof v === 'number' ? v : min;
    const set = n => { S.data[f.key] = Math.max(min, Math.min(max, n)); render(); scheduleSave(); };
    const unit = f.unit ? ` ${f.unit}` : '';
    return h('div', { class: 'cm-row' }, h('label', null, f.label),
      h('div', { class: 'cm-stepper' },
        h('button', { type: 'button', 'aria-label': `Kurangi ${f.label}`, disabled: cur <= min, onclick: () => set(cur - 1) }, '−'),
        h('output', { 'aria-live': 'polite' }, `${cur}${unit}`),
        h('button', { type: 'button', 'aria-label': `Tambah ${f.label}`, disabled: cur >= max, onclick: () => set(cur + 1) }, '+')));
  }

  // Tidur: dua isian jam, disimpan sebagai rentang "22.00-05.00" (format yang dibaca Rapor).
  function sleepHours(v) {
    const m = /^(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})$/.exec(String(v || '').trim());
    if (!m) return null;
    let a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    if (b <= a) b += 1440;
    return Math.round((b - a) / 6) / 10;
  }
  function sleepRow(f, v) {
    const m = /^\s*(\d{1,2}[.:]\d{2})\s*[-–]\s*(\d{1,2}[.:]\d{2})\s*$/.exec(String(v || ''));
    const a = h('input', { type: 'text', inputmode: 'numeric', placeholder: '22.00', value: m ? m[1] : String(v || ''), 'aria-label': f.label + ': jam tidur', class: 'cm-time' });
    const b = h('input', { type: 'text', inputmode: 'numeric', placeholder: '05.00', value: m ? m[2] : '', 'aria-label': f.label + ': jam bangun', class: 'cm-time' });
    const sync = () => {
      const x = a.value.trim().replace(':', '.'), y = b.value.trim().replace(':', '.');
      S.data[f.key] = x && y ? x + '-' + y : (x || y);
      scheduleSave();
    };
    a.oninput = sync; b.oninput = sync;
    return h('div', { class: 'cm-row cm-col' }, h('label', null, f.label), h('div', { class: 'cm-time-pair' }, a, h('span', { 'aria-hidden': 'true' }, '–'), b));
  }

  function fieldRow(f) {
    const v = S.data[f.key];
    if (f.key === 'tidur_malam' || f.key === 'tidur_siang') return sleepRow(f, v);
    if (f.type === 'choice') return choiceRow(f, v);
    if (f.type === 'scale') return scaleRow(f, v);
    if (f.type === 'count') return countRow(f, v);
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

  // Volume minuman: angka yang ditulis (ml atau L) dipakai langsung; satuan wadah memakai acuan perkiraan.
  const WORD_N = { setengah: 0.5, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10 };
  // Acuan dari sumber: gelas 250 ml, kemasan gelas air mineral 220 ml, mug sedang 300 ml, mug besar 375 ml, botol 600 ml.
  const UNIT_ML = [['botol aqua', 600], ['botol besar', 1500], ['botol kecil', 330], ['kemasan gelas', 220], ['gelas air mineral', 220],
    ['mug besar', 375], ['mug', 300], ['cangkir', 300], ['gelas', 250], ['botol', 600], ['kaleng', 330], ['cup', 400], ['sachet', 200]];
  function drinkPart(part) {
    const p = part.toLowerCase().trim();
    if (!p) return null;
    const ml = /(\d+(?:[.,]\d+)?)\s*ml\b/.exec(p);
    const l = /(\d+(?:[.,]\d+)?)\s*(?:l|liter|ltr)\b/.exec(p);
    const q = /(\d+(?:[.,]\d+)?|setengah|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)/.exec(p);
    const n = q ? (WORD_N[q[1]] !== undefined ? WORD_N[q[1]] : Number(q[1].replace(',', '.'))) : 1;
    let total;
    if (ml) total = Number(ml[1].replace(',', '.'));
    else if (l) total = Number(l[1].replace(',', '.')) * 1000;
    else {
      const u = UNIT_ML.find(([k]) => p.includes(k));
      total = (Number.isFinite(n) ? n : 1) * (u ? u[1] : 250);
    }
    if (!Number.isFinite(total) || total <= 0) return null;
    return { water: /air/.test(p), ml: total, label: part.trim().slice(0, 60) };
  }
  function drinkVolumes(text) {
    let water = 0, other = 0;
    for (const part of String(text || '').split(/[,;\n]+/)) {
      const d = drinkPart(part);
      if (!d) continue;
      if (d.water) water += d.ml; else other += d.ml;
    }
    return { water, other };
  }
  function fmtVol(ml) {
    if (ml >= 1000) return (Math.round(ml / 100) / 10).toFixed(1).replace('.', ',').replace(',0', '') + ' L';
    return Math.round(ml) + ' ml';
  }

  // Form Harian: tulisan bebas, lalu hasil yang dikenali per baris (ketuk untuk mengubah), lalu kolom lain.
  const HARIAN_SUM = ['minuman', 'air', 'olahraga', 'tidur_malam', 'catatan'];
  function renderHarian(view, fields, fold) {
    view.append(fold('Tulis bebas', 'Tulis apa pun yang kamu alami hari ini, atau tambahkan foto. AI mengisi baris di bawah.', parseBox()));
    const byKey = k => fields.find(f => f.key === k);
    const sumRow = (title, valueText, right, keys, note) => {
      const body = h('div', { class: 'cm-sumrow-body' },
        note ? h('p', { class: 'muted small' }, note) : null,
        ...keys.map(byKey).filter(Boolean).map(fieldRow));
      return h('details', { class: 'cm-sumrow' },
        h('summary', { class: 'cm-sumrow-s' },
          h('span', { class: 'cm-sumrow-t' }, h('strong', null, title), h('small', { class: 'muted' }, valueText || 'Belum diisi')),
          h('span', { class: 'cm-sumrow-v' }, right || ''),
          h('span', { class: 'cm-sumrow-go', 'aria-hidden': 'true' }, '›')),
        body);
    };
    const lp = S.lastParsed && S.lastParsed.date === S.date ? S.lastParsed : null;
    const makan = lp && lp.makan && lp.makan.length ? lp.makan.join(', ') : '';
    const air = S.data.air;
    const airGelas = typeof air === 'number' ? air : (typeof air === 'string' && air.trim() !== '' && Number.isFinite(Number(air)) ? Number(air) : 0);
    const vol = drinkVolumes(S.data.minuman);
    const waterMl = airGelas > 0 ? airGelas * 250 : vol.water;
    const otherMl = vol.other;
    const totalMl = waterMl + otherMl;
    const minumText = [waterMl > 0 ? `Air putih ${fmtVol(waterMl)}` : '', otherMl > 0 ? `Minuman lain ${fmtVol(otherMl)}` : ''].filter(Boolean).join(' · ');
    const hours = sleepHours(S.data.tidur_malam);
    const catatan = typeof S.data.catatan === 'string' ? S.data.catatan.trim() : '';
    const card = h('section', { class: 'cm-result', 'aria-label': 'Hasil pencatatan' },
      h('div', { class: 'cm-result-head' },
        h('strong', null, 'Hasil pencatatan'),
        h('p', { class: 'muted small' }, 'Ketuk baris untuk melihat atau mengubah isinya.')),
      sumRow('Makanan', makan, '', [], 'Makanan dicatat di tab Makan. Yang terbaca dari tulisan ini ditampilkan di sini.'),
      sumRow('Minuman', minumText, totalMl > 0 ? fmtVol(totalMl) : '', ['minuman', 'air'],
        'Perkiraan dari acuan: gelas 250 ml, kemasan gelas air mineral 220 ml, mug sedang 300 ml, mug besar 375 ml, botol 600 ml. Tulis ml atau L untuk angka pasti.'),
      sumRow('Olahraga', S.data.olahraga || '', '', ['olahraga']),
      sumRow('Tidur', S.data.tidur_malam || '', hours !== null ? `${hours} jam` : '', ['tidur_malam'], 'Isi jam tidur dan jam bangun. Rapor membaca rentang ini.'),
      sumRow('Catatan lainnya', catatan, '', ['catatan']));
    const rest = fields.filter(f => !HARIAN_SUM.includes(f.key));
    view.append(card);
    if (rest.length) {
      view.append(h('details', { class: 'cm-more' },
        h('summary', { class: 'btn small cm-more-btn' }, 'Catat lainnya'),
        h('div', { class: 'cm-list' }, rest.map(fieldRow))));
    }
  }

  function render() {
    const view = S.view;
    if (!view || !view.isConnected) return;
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
    if (S.date !== today) view.append(h('button', { type: 'button', class: 'btn small', onclick: () => { flushSave(); S.date = today; loadEntry(); } }, 'Kembali ke hari ini'));
    if (!S.mod) return;

    if (S.loading) { view.append(h('div', { class: 'loading-box', role: 'status' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), h('span', null, 'Memuat isian…'))); return; }
    if (S.error) view.append(h('p', { class: 'muted small' }, S.error));
    const fields = visibleFields();
    if (!(S.mod.fields || []).length) { view.append(h('div', { class: 'cm-info' }, 'Modul ini belum punya kolom. Minta admin menambahkannya.')); return; }
    // Bagian bisa dilipat dengan tanda tanya (sama seperti di Rapor dan Akun).
    const fold = (title, hint, body) => h('details', { class: 'fold cm-fold', open: true },
      h('summary', { class: 'fold-sum' }, h('span', { class: 'fold-title', text: title }), h('span', { class: 'fold-q', 'aria-hidden': 'true', text: '?' })),
      h('div', { class: 'fold-body' }, h('p', { class: 'fold-hint muted small', text: hint }), body));
    if (key === 'harian') {
      renderHarian(view, fields, fold);
    } else {
      view.append(fold('Isian harian', 'Isi per kolom. Ketuk "Atur kolom saya" untuk mengubah kolom yang tampil.', h('div', { class: 'cm-list' }, fields.map(fieldRow))));
    }
    view.append(h('button', { type: 'button', class: 'btn small cm-arrange', onclick: () => { S.arranging = true; render(); } }, 'Atur kolom saya'));
    view.append(h('div', { class: 'cm-savebar', role: 'status', 'aria-live': 'polite' },
      h('span', { class: 'cm-status small', id: 'cmStatus' }, S.status),
      h('button', { type: 'button', class: 'btn small', id: 'cmSaveNow', hidden: !S.dirty || (S.draft && S.draftDate === S.date),
        onclick: () => save() }, 'Simpan sekarang')));
    if (S.arranging) renderArrange(view);
  }

  /* ---------- atur kolom milik sendiri: tampil/sembunyi dan urutan ---------- */
  /* ---------- susun draf form harian dari catatan bebas (AI) ---------- */
  // Mengecilkan foto di perangkat (maks 1280 px, JPEG) supaya ringan dikirim ke server.
  function shrinkImage(file) {
    if (!file.type || !file.type.startsWith('image/')) return Promise.reject(new Error('File ini bukan gambar.'));
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        resolve({ mimeType: 'image/jpeg', data: out.split(',')[1], url: out });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Foto tidak bisa dibaca. Coba foto lain.')); };
      img.src = url;
    });
  }

  // Rangkuman hasil AI: hanya isian yang benar-benar terisi dan kolomnya sedang tampil.
  function parsedSummary(p) {
    const labels = new Map(visibleFields().map(f => [f.key, f.label]));
    const rows = Object.entries(p.data || {})
      .filter(([k, v]) => labels.has(k) && v !== '' && v != null)
      .map(([k, v]) => h('li', null, h('span', { class: 'cm-sum-k' }, labels.get(k)), h('span', { class: 'cm-sum-v' }, String(v))));
    if (p.makan && p.makan.length) rows.push(h('li', null, h('span', { class: 'cm-sum-k' }, 'Makan'), h('span', { class: 'cm-sum-v' }, p.makan.length + ' item, akan dicatat di tab Makan')));
    if (!rows.length) return h('div', { class: 'cm-sum' }, h('p', { class: 'muted small' }, 'AI belum menemukan isian untuk form ini. Coba tulis lebih jelas.'));
    return h('div', { class: 'cm-sum', role: 'status' }, h('strong', null, 'Rangkuman dari AI'), h('ul', { class: 'cm-sum-list' }, ...rows));
  }

  // Tulis bebas + foto. AI menyusun draf dan rangkuman; tidak ada yang tersimpan sebelum Simpan.
  function parseBox() {
    const ta = h('textarea', { class: 'inp cm-ai-text', rows: '3', maxlength: '2000', 'aria-label': 'Catatan bebas hari ini',
      placeholder: 'Contoh: air putih 2 L, es teh 3 botol, tidur 00.20-04.00, lari 2 km, telur setengah butir' });
    const err = h('p', { class: 'muted small rp-tg-err', 'aria-live': 'polite' });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    const thumb = h('div', { class: 'cm-ai-photo', hidden: true });
    let photo = null;
    const clearPhoto = () => { photo = null; file.value = ''; thumb.hidden = true; thumb.replaceChildren(); };
    file.onchange = async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      err.textContent = '';
      try {
        photo = await shrinkImage(f);
        thumb.hidden = false;
        thumb.replaceChildren(h('img', { src: photo.url, alt: 'Foto yang akan dibaca AI' }),
          h('button', { type: 'button', class: 'btn small ghost', onclick: clearPhoto }, 'Hapus foto'));
      } catch (e) { clearPhoto(); err.textContent = e.message; }
    };
    const pickBtn = h('button', { type: 'button', class: 'btn small ghost' }, 'Tambah foto');
    pickBtn.onclick = () => file.click();
    const btn = h('button', { type: 'button', class: 'btn small' }, 'Susun dengan AI');
    btn.onclick = async () => {
      const text = ta.value.trim();
      if (!text && !photo) { err.textContent = 'Tulis catatan atau tambahkan foto dulu.'; return; }
      btn.disabled = true; btn.textContent = 'Menyusun…'; err.textContent = '';
      // Indikator proses: langkah berganti tiap beberapa detik supaya tidak terasa macet.
      const steps = ['Membaca catatanmu…', 'Mengenali air dan minuman…', 'Menyusun form harian…', 'Hampir selesai…'];
      const prog = h('div', { class: 'cm-progress', role: 'status', 'aria-live': 'polite' },
        h('span', { class: 'cm-progress-bar', 'aria-hidden': 'true' }), h('span', { class: 'cm-progress-text', text: steps[0] }));
      btn.parentNode && btn.parentNode.insertBefore(prog, btn);
      let stepIdx = 0;
      const tick = setInterval(() => { stepIdx = Math.min(stepIdx + 1, steps.length - 1); prog.querySelector('.cm-progress-text').textContent = steps[stepIdx]; }, 2200);
      const stopProg = () => { clearInterval(tick); prog.remove(); };
      try {
        const body = { text };
        if (photo) body.image = { mimeType: photo.mimeType, data: photo.data };
        const r = await Hub.api('/api/custom-entries?kind=parse', { method: 'POST', body });
        // Hasil AI langsung masuk ke isian dan tersimpan, supaya sampai ke Rapor tanpa menekan Simpan lagi.
        S.before = null; S.data = { ...S.data, ...(r.data || {}) };
        S.draft = false; S.draftDate = S.date; S.dirty = true; S.draftMakan = Array.isArray(r.makan) ? r.makan : [];
        S.lastParsed = { data: r.data || {}, makan: S.draftMakan, date: S.date };
        S.status = 'Menyimpan hasil AI…';
        stopProg();
        render();
        await save();
      } catch (e) {
        stopProg();
        err.textContent = e.message; btn.disabled = false; btn.textContent = 'Susun dengan AI';
      }
    };
    const box = h('section', { class: 'cm-ai' },
      h('div', { class: 'cm-ai-head' },
        h('strong', null, 'Tulis bebas'),
        h('p', { class: 'muted small' }, 'Tulis seperti biasa, atau tambahkan foto. AI mengisi form sebagai draf. Belum ada yang tersimpan sampai kamu menekan Simpan.')),
      ta, thumb, file,
      h('div', { class: 'cm-ai-actions' }, pickBtn, btn),
      err);
    if (S.draft && S.draftDate === S.date) {
      const save_ = h('button', { type: 'button', class: 'btn small' }, 'Simpan');
      save_.onclick = () => { S.draft = false; S.before = null; save(); render(); };
      const undo = h('button', { type: 'button', class: 'btn small ghost' }, 'Buang draf');
      undo.onclick = () => { S.data = S.before || S.data; S.draft = false; S.before = null; S.draftMakan = []; S.lastParsed = null; S.status = ''; render(); };
      box.append(h('div', { class: 'cm-draft' }, h('strong', null, 'Draf dari AI belum tersimpan'), h('div', { class: 'cm-draft-btns' }, save_, undo)));
    }
    if (S.lastParsed && S.lastParsed.date === S.date) box.append(parsedSummary(S.lastParsed));
    const makanNow = S.draftMakan || [];
    if (makanNow.length && S.draftDate === S.date) {
      const catatMakan = h('button', { type: 'button', class: 'btn small ghost' }, 'Catat makanan ini ke tab Makan');
      catatMakan.onclick = async () => {
        // Tombol menampilkan animasi putar selama proses, supaya pengguna tahu sedang berjalan.
        catatMakan.disabled = true; catatMakan.setAttribute('aria-busy', 'true');
        catatMakan.replaceChildren(h('span', { class: 'spin', 'aria-hidden': 'true' }), h('span', { text: ' Mencatat…' }));
        try {
          await Hub.api('/api/food-log', { method: 'POST', body: { text: makanNow.join(', '), date: S.date } });
          S.draftMakan = []; toast('Makanan dicatat ke tab Makan.'); render();
        } catch (e) {
          toast(e.message); catatMakan.disabled = false; catatMakan.removeAttribute('aria-busy');
          catatMakan.textContent = 'Catat makanan ini ke tab Makan';
        }
      };
      box.append(h('div', { class: 'cm-draft' }, h('strong', null, 'Makanan yang terbaca (dicatat di tab Makan, bukan di form ini)'),
        h('p', { class: 'muted small' }, makanNow.join(' · ')), h('div', { class: 'cm-draft-btns' }, catatMakan)));
    }
    return box;
  }

  function renderArrange(view) {
    const all = S.mod.fields || [];
    const byKey = new Map(all.map(f => [f.key, f]));
    const full = visibleOrder();            // semua kolom, sesuai urutan sekarang
    const hidden = new Set(S.mod.hidden || []);
    const close = () => { S.arranging = false; render(); };
    const move = (idx, dir) => {
      const o = full.slice(); const j = idx + dir;
      if (j < 0 || j >= o.length) return;
      [o[idx], o[j]] = [o[j], o[idx]];
      savePrefs([...hidden], o).then(render);
    };
    const toggle = key => {
      const hs = new Set(hidden);
      if (hs.has(key)) hs.delete(key); else hs.add(key);
      savePrefs([...hs], full).then(render);
    };
    const rows = full.map((k, idx) => {
      const f = byKey.get(k); const on = !hidden.has(k);
      return h('div', { class: 'cm-row cm-arrange-row' + (on ? '' : ' off') },
        h('label', null, f.label),
        h('button', { type: 'button', class: 'cm-mini', 'aria-label': `Naikkan ${f.label}`, disabled: idx === 0, onclick: () => move(idx, -1) }, '↑'),
        h('button', { type: 'button', class: 'cm-mini', 'aria-label': `Turunkan ${f.label}`, disabled: idx === full.length - 1, onclick: () => move(idx, 1) }, '↓'),
        h('button', { type: 'button', class: 'cm-switch', role: 'switch', 'aria-checked': String(on), 'aria-label': `Tampilkan ${f.label}`, onclick: () => toggle(k) }));
    });
    view.append(h('div', { class: 'cm-sheet', role: 'dialog', 'aria-label': 'Atur kolom saya' },
      h('div', { class: 'cm-sheet-head' }, h('strong', null, 'Atur kolom saya'), h('button', { type: 'button', class: 'btn small', onclick: close }, 'Selesai')),
      h('p', { class: 'muted small' }, 'Kolom yang dimatikan tidak tampil di form kamu. Data lama tetap tersimpan.'),
      rows));
  }

  // Urutan kolom sekarang: kolom tampil sesuai urutan, lalu sisanya (termasuk yang tersembunyi).
  function visibleOrder() {
    const all = (S.mod.fields || []).map(f => f.key);
    const order = (S.mod.order || []).filter(k => all.includes(k));
    return [...order, ...all.filter(k => !order.includes(k))];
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

  // Dipakai Food Log (tab Form harian) dan halaman standalone /custom.
  if (!window.__cmFlush) {
    window.__cmFlush = true;
    window.addEventListener('pagehide', () => flushSave());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  }

  // Tampilan pasangan: hanya baca, tanpa form dan tanpa simpan.
  function shiftDay(d, n) {
    const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function showValue(f, v) {
    if (f.type === 'check') return v ? 'Ya' : 'Tidak';
    if (v === null || v === undefined || v === '') return '—';
    return String(v);
  }
  async function mountPartner(view, date) {
    let d = date || today;
    const body = h('div', { class: 'cm-partner-body' }, h('p', { class: 'muted small', text: 'Memuat…' }));
    const nav = h('div', { class: 'cm-partner-nav' },
      h('button', { type: 'button', class: 'btn small ghost', onclick: () => { d = shiftDay(d, -1); draw(); } }, '‹ Sehari sebelumnya'),
      h('strong', { class: 'cm-partner-date' }),
      h('button', { type: 'button', class: 'btn small ghost', onclick: () => { d = shiftDay(d, 1); draw(); } }, 'Sehari berikutnya ›'));
    view.append(h('p', { class: 'muted small', text: 'Isian pasangan. Hanya bisa dilihat, tidak bisa diubah.' }), nav, body);
    async function draw() {
      nav.querySelector('.cm-partner-date').textContent = d;
      body.replaceChildren(h('p', { class: 'muted small', text: 'Memuat…' }));
      try {
        const list = await Hub.rpc('custom_modules_list');
        const mod = list.ok && Array.isArray(list.json) ? list.json.find(m => m.key === 'harian') : null;
        if (!mod) throw new Error('Modul Harian tidak ditemukan.');
        const j = await Hub.api(`/api/custom-entries?module_id=${mod.id}&date=${d}&owner=partner`);
        const data = (j && j.data) || {};
        const rows = (mod.fields || []).filter(f => f.key !== 'fase_haid' || data.fase_haid !== undefined)
          .map(f => h('div', { class: 'cm-partner-row' }, h('span', { class: 'cm-partner-k', text: f.label || f.key }), h('span', { class: 'cm-partner-v', text: showValue(f, data[f.key]) })));
        body.replaceChildren(...(rows.length ? rows : [h('p', { class: 'muted small', text: 'Belum ada isian pasangan untuk tanggal ini.' })]));
      } catch (e) {
        body.replaceChildren(h('p', { class: 'muted small', text: e.message || 'Isian pasangan belum bisa dimuat.' }));
      }
    }
    draw();
  }

  async function mount(view, modKey, title) {
    key = modKey; S.view = view; S.title = title || null;
    S.mod = null; S.error = null; S.loading = true; S.date = today;
    try { S.cycleOn = !!(await Hub.api('/api/rapor?kind=settings')).show_cycle; } catch (e) { S.cycleOn = false; }
    await loadMod();
    await loadEntry();
  }
  window.PJCustom = { mount, mountPartner, flush: flushSave };

  // Halaman standalone: hanya jalan kalau tidak dipasang di Food Log.
  (async () => {
    if (window.PJ_EMBED) return;
    const s = await Hub.session();
    if (!s) { location.href = '/'; return; }
    const k = new URLSearchParams(location.search).get('key') || '';
    if (k === 'harian') { location.replace('/foodlog#harian'); return; }
    $('#bar').replaceChildren(Menu.button(k), h('h1', { id: 'title' }, 'Modul'));
    await mount($('#view'), k, $('#title'));
  })();
})();
