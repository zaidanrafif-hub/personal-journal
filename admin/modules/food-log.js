'use strict';
/* Modul admin: Food Log. Waktu makan, kolom gizi, dan tabel makanan disimpan di database (migrasi 006).
   Aturan (validasi, izin, log audit) ada di fungsi database; halaman ini hanya menampilkan dan mengirim perubahan. */
Admin.register({ id: 'food-log', name: 'Food Log', icon: 'box', group: 'Aplikasi', order: 160, perm: 'food.read',
  desc: 'Atur waktu makan, kolom gizi, dan tabel makanan. Perubahan langsung dipakai di Food Log.',
  async render(el) {
    const { h } = UI, w = Admin.can('food.write');
    const mealBox = h('div'), nutBox = h('div'), foodBox = h('div');
    const CORE_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
    let nutrients = [];

    /* ---------- waktu makan ---------- */
    function editMeal(m) {
      const key = h('input', { class: 'inp', id: 'fmKey', value: m ? m.key : '', disabled: !!m, placeholder: 'contoh: supper', maxlength: 32 });
      const label = h('input', { class: 'inp', id: 'fmLabel', value: m ? m.label : '', maxlength: 40 });
      const sort = h('input', { class: 'inp', id: 'fmSort', type: 'number', value: m ? m.sort_order : 100 });
      const act = h('input', { type: 'checkbox', id: 'fmActive', checked: m ? m.active : true });
      UI.dialog(m ? 'Ubah waktu makan' : 'Waktu makan baru', h('div', { class: 'stack' },
        UI.field('Kunci (huruf kecil)', key, m ? 'Kunci tidak bisa diubah.' : 'Dipakai sistem. Pilih kata singkat tanpa spasi.'),
        UI.field('Nama yang tampil', label), UI.field('Urutan', sort), h('label', { class: 'row' }, act, 'Tampil di Food Log')),
        [{ label: 'Batal' }, { label: 'Simpan', kind: 'primary', id: 'fmSave', onclick: async () => {
          try { await Admin.rpc('admin_upsert_meal_type', { p_key: key.value.trim(), p_label: label.value.trim(), p_sort: +sort.value || 100, p_active: act.checked }); UI.toast('Waktu makan disimpan.'); drawMeals(); }
          catch (e) { UI.toast(e.message, 'err'); return false; } } }]);
    }
    async function deleteMeal(r) {
      const ok = await UI.confirm('Hapus waktu makan?', `"${r.label}" akan dihapus. Hanya bisa kalau belum dipakai catatan apa pun.`, { ok: 'Hapus', danger: true });
      if (!ok) return;
      try { await Admin.rpc('admin_delete_meal_type', { p_key: r.key }); UI.toast('Waktu makan dihapus.'); drawMeals(); }
      catch (e) { UI.toast(e.message, 'err'); }
    }
    async function drawMeals() {
      await UI.load(mealBox, () => Admin.select('food_meal_types', 'select=*&order=sort_order.asc'), rows => UI.table([
        { label: 'Waktu makan', render: r => h('div', null, h('strong', null, r.label), h('div', { class: 'muted small' }, r.key)) },
        { label: 'Urutan', render: r => r.sort_order },
        { label: 'Status', render: r => UI.badge(r.active ? 'Tampil' : 'Disembunyikan', r.active ? 'ok' : '') },
        w ? { label: 'Aksi', render: r => h('div', { class: 'toolbar' }, h('button', { class: 'btn sm', 'data-act': 'edit', onclick: () => editMeal(r) }, 'Ubah'), CORE_MEALS.includes(r.key) ? null : h('button', { class: 'btn sm danger', 'data-act': 'delete', onclick: () => deleteMeal(r) }, 'Hapus')) } : null,
      ].filter(Boolean), rows, { empty: 'Belum ada waktu makan.' }));
    }

    /* ---------- kolom gizi ---------- */
    function editNutrient(n) {
      const key = h('input', { class: 'inp', id: 'fnKey', value: n ? n.key : '', disabled: !!n, placeholder: 'contoh: fiber', maxlength: 32 });
      const label = h('input', { class: 'inp', id: 'fnLabel', value: n ? n.label : '', maxlength: 40 });
      const unit = h('input', { class: 'inp', id: 'fnUnit', value: n ? n.unit : 'g', maxlength: 10 });
      const sort = h('input', { class: 'inp', id: 'fnSort', type: 'number', value: n ? n.sort_order : 100 });
      const act = h('input', { type: 'checkbox', id: 'fnActive', checked: n ? n.active : true, disabled: !!(n && n.core) });
      const tgt = h('input', { class: 'inp', id: 'fnTarget', type: 'number', min: '0', step: 'any', value: n && n.target != null ? n.target : '', placeholder: 'Kosongkan kalau tidak perlu' });
      const kind = h('select', { class: 'inp', id: 'fnKind' }, h('option', { value: '' }, 'Tanpa target'), h('option', { value: 'min' }, 'Minimal per hari'), h('option', { value: 'max' }, 'Maksimal per hari'));
      kind.value = n && n.target_kind ? n.target_kind : '';
      UI.dialog(n ? 'Ubah kolom gizi' : 'Kolom gizi baru', h('div', { class: 'stack' },
        UI.field('Kunci (huruf kecil)', key, n ? 'Kunci tidak bisa diubah.' : 'Dipakai sistem, contoh: fiber, sugar, sodium.'),
        UI.field('Nama yang tampil', label), UI.field('Satuan', unit), UI.field('Urutan', sort),
        UI.field('Target harian', tgt, 'Dipakai untuk menilai rapor. Contoh: serat minimal 25 g per hari.'), UI.field('Arah target', kind),
        h('label', { class: 'row' }, act, n && n.core ? 'Kolom dasar, tidak bisa disembunyikan' : 'Tampil di Food Log')),
        [{ label: 'Batal' }, { label: 'Simpan', kind: 'primary', id: 'fnSave', onclick: async () => {
          try { await Admin.rpc('admin_upsert_nutrient', { p_key: key.value.trim(), p_label: label.value.trim(), p_unit: unit.value.trim(), p_sort: +sort.value || 100, p_active: act.checked, p_target: tgt.value === '' ? null : +tgt.value, p_target_kind: kind.value || null }); UI.toast('Kolom gizi disimpan.'); await loadNutrients(); drawNutrients(); drawFoods(); }
          catch (e) { UI.toast(e.message, 'err'); return false; } } }]);
    }
    async function loadNutrients() { nutrients = await Admin.select('food_nutrients', 'select=*&order=sort_order.asc').catch(() => []); }
    function drawNutrients() {
      UI.load(nutBox, async () => nutrients, rows => UI.table([
        { label: 'Kolom', render: r => h('div', null, h('strong', null, r.label), h('div', { class: 'muted small' }, r.key + ' · ' + r.unit)) },
        { label: 'Status', render: r => UI.badge(r.core ? 'Dasar' : (r.active ? 'Tampil' : 'Disembunyikan'), r.active ? 'ok' : '') },
        { label: 'Target', render: r => r.target != null && r.target_kind ? `${r.target_kind === 'min' ? 'Minimal' : 'Maksimal'} ${r.target} ${r.unit}/hari` : 'Tanpa target' },
        w ? { label: 'Aksi', render: r => h('div', { class: 'toolbar' }, h('button', { class: 'btn sm', 'data-act': 'edit', onclick: () => editNutrient(r) }, 'Ubah')) } : null,
      ].filter(Boolean), rows, { empty: 'Belum ada kolom gizi.' }));
    }

    /* ---------- tabel makanan ---------- */
    function parseUnits(text) {
      const out = {};
      for (const part of text.split(',').map(s => s.trim()).filter(Boolean)) {
        const [k, v] = part.split(':').map(s => s.trim());
        if (!k || !(Number(v) > 0)) throw new Error(`Satuan "${part}" tidak valid. Contoh: piring:250, mangkuk:160`);
        out[k.toLowerCase()] = Number(v);
      }
      return out;
    }
    async function editFood(f) {
      await loadNutrients();
      const name = h('input', { class: 'inp', id: 'ffName', value: f ? f.name : '', maxlength: 80 });
      const aliases = h('input', { class: 'inp', id: 'ffAliases', value: f ? (f.aliases || []).join(', ') : '', placeholder: 'mie instan, indomie' });
      const unit = h('input', { class: 'inp', id: 'ffUnit', value: f ? f.unit_default : 'porsi', maxlength: 20 });
      const units = h('input', { class: 'inp', id: 'ffUnits', value: f ? Object.entries(f.units || {}).map(([k, v]) => k + ':' + v).join(', ') : '', placeholder: 'piring:250, mangkuk:160' });
      const act = h('input', { type: 'checkbox', id: 'ffActive', checked: f ? f.active : true });
      const nutIn = {};
      const nutFields = nutrients.filter(n => n.active).map(n => {
        nutIn[n.key] = h('input', { class: 'inp', type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: f && f.per100 && f.per100[n.key] != null ? f.per100[n.key] : '' });
        return UI.field(`${n.label} (${n.unit}) per 100 g`, nutIn[n.key]);
      });
      UI.dialog(f ? 'Ubah makanan' : 'Makanan baru', h('div', { class: 'stack' },
        UI.field('Nama makanan', name), UI.field('Nama lain (pisahkan dengan koma)', aliases, 'Dipakai saat pengguna mengetik. Tidak wajib.'),
        h('div', { class: 'row2' }, UI.field('Satuan bawaan', unit, 'contoh: piring, bungkus, buah'), UI.field('Berat per satuan', units, 'piring:250, mangkuk:160 (gram atau ml)')),
        h('p', { class: 'hint' }, 'Angka gizi per 100 gram atau 100 ml:'),
        h('div', { class: 'row2' }, nutFields),
        h('label', { class: 'row' }, act, 'Tampil di Food Log')),
        [{ label: 'Batal' }, { label: 'Simpan', kind: 'primary', id: 'ffSave', onclick: async () => {
          let p;
          try {
            const per100 = {};
            for (const [k, el] of Object.entries(nutIn)) if (el.value !== '') per100[k] = Number(el.value);
            p = { name: name.value.trim(), aliases: aliases.value.split(',').map(s => s.trim()).filter(Boolean), unit_default: unit.value.trim() || 'porsi',
                  units: parseUnits(units.value), nutrients: per100, active: act.checked, sort_order: f ? f.sort_order : 100 };
            await Admin.rpc('admin_upsert_food', { p_id: f ? f.id : null, p });
            UI.toast('Makanan disimpan.'); drawFoods();
          } catch (e) { UI.toast(e.message, 'err'); return false; } } }], { wide: true });
    }
    async function importSeed() {
      if (!window.FOOD_SEED) { UI.toast('Daftar bawaan tidak ditemukan di halaman ini.', 'err'); return; }
      if (!(await UI.confirm('Muat daftar bawaan?', `${window.FOOD_SEED.length} makanan akan ditambahkan. Makanan yang namanya sama akan diperbarui sesuai daftar bawaan.`, { ok: 'Muat' }))) return;
      try {
        const r = await Admin.rpc('admin_import_food_catalog', { p_rows: window.FOOD_SEED });
        const errs = (r.errors || []).map(e => `Baris ${e.row}: ${e.message}`);
        UI.dialog('Hasil impor', h('div', { class: 'stack' }, h('p', null, `Baru: ${r.inserted}. Diperbarui: ${r.updated}. Gagal: ${errs.length}.`),
          errs.length ? h('ul', { class: 'plain' }, errs.map(x => h('li', null, x))) : null), [{ label: 'Tutup' }]);
        drawFoods();
      } catch (e) { UI.toast(e.message, 'err'); }
    }
    async function drawFoods() {
      await UI.load(foodBox, () => Admin.select('food_catalog', 'select=*&order=name.asc'), rows => {
        const q = h('input', { class: 'inp', id: 'ffSearch', placeholder: 'Cari makanan…', 'aria-label': 'Cari makanan', type: 'search' });
        const table = h('div');
        const paint = () => {
          const s = q.value.trim().toLowerCase();
          const shown = rows.filter(r => !s || r.name.toLowerCase().includes(s) || (r.aliases || []).some(a => a.includes(s)));
          table.replaceChildren(UI.table([
            { label: 'Makanan', render: r => h('div', null, h('strong', null, r.name), h('div', { class: 'muted small' }, `${r.per100.kcal ?? '-'} kkal/100 g` + ((r.aliases || []).length ? ' · ' + r.aliases.slice(0, 3).join(', ') : ''))) },
            { label: 'Satuan', render: r => Object.keys(r.units || {}).join(', ') || r.unit_default },
            { label: 'Status', render: r => UI.badge(r.active ? 'Tampil' : 'Disembunyikan', r.active ? 'ok' : '') },
            w ? { label: 'Aksi', render: r => h('div', { class: 'toolbar' },
              h('button', { class: 'btn sm', 'data-act': 'edit', onclick: () => editFood(r) }, 'Ubah'),
              h('button', { class: 'btn sm danger', 'data-act': 'del', onclick: async () => {
                if (!(await UI.confirm('Hapus makanan?', `"${r.name}" dihapus dari tabel.`, { ok: 'Hapus', danger: true }))) return;
                try { await Admin.rpc('admin_delete_food', { p_id: r.id }); UI.toast('Makanan dihapus.'); drawFoods(); } catch (e) { UI.toast(e.message, 'err'); }
              } }, 'Hapus')) } : null,
          ].filter(Boolean), shown, { empty: 'Tidak ada makanan yang cocok.' }));
        };
        q.addEventListener('input', paint); paint();
        return h('div', { class: 'stack' }, q, h('p', { class: 'muted small' }, `${rows.length} makanan.`), table);
      });
    }

    el.append(
      UI.card(null, h('h3', { text: 'Waktu makan' }), h('p', { class: 'hint', text: 'Pilihan waktu makan di Food Log. Yang disembunyikan tidak tampil, tapi catatan lama tetap aman.' }),
        mealBox),
      UI.card(null, h('h3', { text: 'Kolom gizi' }), h('p', { class: 'hint', text: 'Kalori, protein, karbo, dan lemak selalu ada. Kolom tambahan bisa ditampilkan dan diisi per makanan.' }),
        h('div', { class: 'toolbar' }, w ? h('button', { class: 'btn primary', id: 'fnNew', onclick: () => editNutrient(null) }, UI.icon('plus', 14), 'Kolom baru') : null), nutBox),
      UI.card(null, h('h3', { text: 'Tabel makanan' }), h('p', { class: 'hint', text: 'Dipakai untuk menghitung gizi otomatis. Angka per 100 gram atau 100 ml. Ini perkiraan umum, bukan hasil timbang.' }),
        h('div', { class: 'toolbar' },
          w ? h('button', { class: 'btn primary', id: 'ffNew', onclick: () => editFood(null) }, UI.icon('plus', 14), 'Makanan baru') : null,
          w ? h('button', { class: 'btn', id: 'ffImport', onclick: importSeed }, 'Muat daftar bawaan') : null), foodBox));

    await loadNutrients();
    drawMeals(); drawNutrients(); drawFoods();
  } });
