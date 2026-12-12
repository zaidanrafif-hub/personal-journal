'use strict';
/* Modul admin: Modul buatan. Admin membuat modul dari template (checklist, catatan harian, rekap).
   Aturan validasi dan izin ada di fungsi database (migrasi 007); halaman ini hanya menampilkan dan mengirim perubahan. */
Admin.register({ id: 'custom-modules', name: 'Modul buatan', icon: 'layers', group: 'Aplikasi', order: 170, perm: 'custom.read',
  desc: 'Buat modul baru dari template: checklist harian, catatan harian, atau rekap. Modul yang aktif muncul di menu "Modul lain".',
  async render(el) {
    const { h } = UI, w = Admin.can('custom.write');
    const box = h('div');

    const TEMPLATES = [
      { value: 'checklist', label: 'Checklist harian', hint: 'Daftar centang yang diisi setiap hari.' },
      { value: 'daily_note', label: 'Catatan harian', hint: 'Teks bebas atau angka yang dicatat setiap hari.' },
      { value: 'recap', label: 'Rekap harian dan bulanan', hint: 'Mengambil isian dari modul lain dan merekapnya per hari atau per bulan.' },
    ];
    const FIELD_TYPES = { check: 'Centang', text: 'Teks pendek', textarea: 'Teks panjang', number: 'Angka', choice: 'Pilihan', scale: 'Skala', count: 'Hitungan' };
    const ICONS = ['check', 'book', 'heart', 'star', 'activity', 'moon', 'sun', 'droplet', 'calendar', 'wallet'];

    // Kunci sistem dibuat dari nama. Huruf kecil, angka, dan garis bawah saja.
    const slug = s => {
      let k = String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (/^[0-9]/.test(k)) k = 'm_' + k;
      return k.slice(0, 32);
    };

    // Format kolom: satu baris per kolom, "Label | jenis | pengaturan | satuan".
    //   Centang, Teks pendek, Teks panjang, Angka: cukup "Label | jenis"
    //   Pilihan:   "Gula | choice | 0,1,2"
    //   Skala:     "Energi | scale | 1-5"
    //   Hitungan:  "Air putih | count | 0-20 | gelas"
    const fieldsToText = fs => (fs || []).map(f => {
      const type = f.type || 'check';
      let extra = '';
      if (type === 'choice') extra = (f.options || []).join(',');
      if (type === 'scale' || type === 'count') extra = `${f.min ?? (type === 'scale' ? 1 : 0)}-${f.max ?? (type === 'scale' ? 5 : 50)}`;
      const parts = [f.label, type];
      if (extra || f.unit) parts.push(extra);
      if (f.unit) parts.push(f.unit);
      return parts.join(' | ');
    }).join('\n');
    function textToFields(text) {
      const seen = new Set(); const out = [];
      for (const raw of String(text || '').split('\n')) {
        const line = raw.trim(); if (!line) continue;
        const parts = line.split('|').map(s => s.trim());
        const [labelPart, typePart, extraPart, unitPart] = parts;
        const type = (typePart || 'text').toLowerCase();
        const key = slug(labelPart);
        if (!key || key.length < 2) throw new Error(`Kolom "${labelPart}" tidak bisa dibuat kuncinya. Pakai huruf atau angka.`);
        if (seen.has(key)) throw new Error(`Dua kolom menghasilkan kunci yang sama: ${key}. Ubah salah satu labelnya.`);
        if (!FIELD_TYPES[type]) throw new Error(`Jenis "${typePart}" tidak dikenal. Pilih: check, text, textarea, number, choice, scale, atau count.`);
        const field = { key, label: labelPart, type };
        if (type === 'choice') {
          const options = (extraPart || '').split(',').map(x => x.trim()).filter(Boolean);
          if (options.length < 2) throw new Error(`Kolom "${labelPart}" butuh minimal 2 pilihan, misalnya: 0,1,2`);
          field.options = options;
        }
        if (type === 'scale' || type === 'count') {
          const m = /^(\d+)\s*-\s*(\d+)$/.exec(extraPart || '');
          if (!m) throw new Error(`Kolom "${labelPart}" butuh rentang, misalnya ${type === 'scale' ? '1-5' : '0-20'}`);
          field.min = +m[1]; field.max = +m[2];
          if (unitPart) field.unit = unitPart;
        }
        seen.add(key); out.push(field);
      }
      return out;
    }

    function editModule(m) {
      const name = h('input', { class: 'inp', id: 'cmName', value: m ? m.name : '', maxlength: 60, placeholder: 'contoh: Ceklis harian' });
      const tpl = h('select', { class: 'inp', id: 'cmTemplate', disabled: !!m },
        TEMPLATES.map(t => h('option', { value: t.value, selected: m ? m.template === t.value : t.value === 'checklist' }, t.label)));
      const icon = h('select', { class: 'inp', id: 'cmIcon' },
        ICONS.map(i => h('option', { value: i, selected: m ? m.icon === i : i === 'check' }, i)));
      const fields = h('textarea', { class: 'inp', id: 'cmFields', rows: 6, placeholder: 'Minum air 2 liter | check\nOlahraga | check\nCatatan | textarea' }, fieldsToText(m ? m.fields : []));
      const sort = h('input', { class: 'inp', id: 'cmSort', type: 'number', value: m ? m.sort_order : 100 });
      const act = h('input', { type: 'checkbox', id: 'cmActive', checked: m ? m.active : true });
      const hint = h('p', { class: 'muted small' }, TEMPLATES.find(t => t.value === (m ? m.template : 'checklist')).hint);
      tpl.addEventListener('change', () => { hint.textContent = TEMPLATES.find(t => t.value === tpl.value).hint; });

      UI.dialog(m ? 'Ubah modul' : 'Modul baru', h('div', { class: 'stack' },
        UI.field('Nama modul', name),
        UI.field('Template', tpl, m ? 'Template tidak bisa diubah setelah dibuat.' : undefined), hint,
        UI.field('Kolom', fields, 'Satu baris per kolom: "Label | jenis | pengaturan | satuan". Jenis: check, text, textarea, number, choice (contoh: Gula | choice | 0,1,2), scale (Energi | scale | 1-5), atau count (Air | count | 0-20 | gelas).'),
        UI.field('Ikon', icon),
        UI.field('Urutan', sort),
        h('label', { class: 'row' }, act, 'Tampil di menu')),
        [{ label: 'Batal' }, { label: 'Simpan', kind: 'primary', id: 'cmSave', onclick: async () => {
          try {
            const payload = { key: m ? m.key : slug(name.value), name: name.value.trim(), icon: icon.value,
              template: tpl.value, fields: textToFields(fields.value), active: act.checked, sort_order: +sort.value || 100 };
            if (!payload.key || payload.key.length < 3) throw new Error('Nama modul harus memuat huruf atau angka, minimal 3 karakter.');
            await Admin.rpc('admin_upsert_custom_module', { p_id: m ? m.id : null, p: payload });
            UI.toast('Modul disimpan.'); draw();
          } catch (e) { UI.toast(e.message, 'err'); return false; }
        } }]);
    }

    async function removeModule(m) {
      if (!(await UI.confirm('Hapus modul?', `"${m.name}" dan semua isiannya akan dihapus permanen. Untuk sementara cukup nonaktifkan.`, { ok: 'Hapus', danger: true }))) return;
      try { await Admin.rpc('admin_delete_custom_module', { p_id: m.id }); UI.toast('Modul dihapus.'); draw(); }
      catch (e) { UI.toast(e.message, 'err'); }
    }

    async function draw() {
      await UI.load(box, () => Admin.select('custom_modules', 'select=*&order=sort_order.asc,name.asc'), rows => UI.table([
        { label: 'Modul', render: r => h('div', null, h('strong', null, r.name), h('div', { class: 'muted small' }, `${TEMPLATES.find(t => t.value === r.template)?.label || r.template} · ${(r.fields || []).length} kolom`)) },
        { label: 'Status', render: r => UI.badge(r.active ? 'Tampil' : 'Disembunyikan', r.active ? 'ok' : '') },
        w ? { label: 'Aksi', render: r => h('div', { class: 'toolbar' },
          h('button', { class: 'btn sm', 'data-act': 'edit', onclick: () => editModule(r) }, 'Ubah'),
          h('button', { class: 'btn sm danger', 'data-act': 'del', onclick: () => removeModule(r) }, 'Hapus')) } : null,
      ].filter(Boolean), rows, { empty: 'Belum ada modul buatan. Tekan "Modul baru" untuk membuat yang pertama.' }));
    }

    el.replaceChildren(
      UI.card(null,
        h('div', { class: 'toolbar' },
          h('div', null, h('h3', null, 'Modul buatan'), h('p', { class: 'muted small' }, 'Modul yang kamu buat muncul di menu "Modul lain" di hub, dan bisa diisi oleh pengguna.')),
          w ? h('button', { class: 'btn primary', id: 'cmNew', onclick: () => editModule(null) }, 'Modul baru') : null),
        box));
    draw();
  },
});
