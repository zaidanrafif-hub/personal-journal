'use strict';
/* Menu modul (tombol berlogo): dipakai di halaman Akun dan Food Log. Tambah modul baru cukup menambah satu baris di MODULES. */
const Menu = (() => {
  const { h, icon, logoMark } = Hub;
  const T = (k, d, v) => (window.PJT ? PJT.t(k, d, v) : d); // teks dari admin, dibaca saat menu dibuka
  const MODULES = [
    { id: 'keuangan', name: 'Keuangan', desc: 'Dompet, anggaran, target tabungan', href: '/keuangan', icon: 'wallet', color: 'var(--violet)' },
    { id: 'foodlog', name: 'Food Log', desc: 'Catat makanan lewat WhatsApp atau di sini', href: '/foodlog', icon: 'fork', color: 'var(--lunch)' },
    { id: 'belajar', name: 'Belajar', desc: 'Jadwal dan latihan UTBK-SNBT 2027', href: '/belajar', icon: 'book', color: '#D6455D' },
    { id: 'akun', name: 'Akun', desc: 'Profil, pasangan, WhatsApp', href: '/', icon: 'user', color: 'var(--teal)' },
  ];
  let dlg = null;
  // Ikon yang tersedia di hub. Ikon lain dari admin diganti ikon sparkle.
  const ICON_OK = ['wallet', 'fork', 'book', 'plus', 'close', 'back', 'next', 'more', 'camera', 'trash', 'pencil', 'sparkle', 'chat', 'heart', 'user', 'out'];
  const iconOf = name => (ICON_OK.includes(name) ? name : 'sparkle');

  // Modul buatan admin (aktif saja). Kalau gagal dimuat, menu tetap tampil tanpa modul itu.
  async function customModules() {
    try { const r = await Hub.rpc('custom_modules_list'); return r.ok && Array.isArray(r.json) ? r.json : []; }
    catch (e) { return []; }
  }

  function build(current, custom) {
    const tiles = MODULES.map(m => h('a', { class: 'mod', href: m.href, 'aria-current': m.id === current ? 'page' : false },
      h('span', { class: 'tile', style: 'background:' + m.color }, icon(m.icon)),
      h('strong', { text: T('menu.' + m.id + '_nama', m.name) }), h('small', { text: T('menu.' + m.id + '_desc', m.desc) })));
    const tileFor = c => h('a', { class: 'mod', href: '/custom?key=' + encodeURIComponent(c.key), 'aria-current': c.key === current ? 'page' : false },
      h('span', { class: 'tile', style: 'background:var(--violet)' }, icon(iconOf(c.icon))),
      h('strong', { text: c.name }),
      h('small', { text: c.key === 'harian' ? T('menu.harian_desc', 'Tidur, air, mood, BAB, dan catatan') : (c.template === 'checklist' ? T('menu.checklist_desc', 'Checklist harian') : (c.template === 'recap' ? T('menu.rekap_desc', 'Rekap harian dan bulanan') : T('menu.catatan_desc', 'Catatan harian'))) }));
    // Form harian selalu tampil tepat setelah Food Log; modul buatan lain di bawahnya.
    const harian = custom.find(c => c.key === 'harian');
    if (harian) tiles.splice(2, 0, tileFor(harian));
    custom.filter(c => c.key !== 'harian').forEach(c => tiles.push(tileFor(c)));
    if (!custom.length) tiles.push(h('div', { class: 'mod soon', 'aria-hidden': 'true' },
      h('span', { class: 'tile' }, icon('plus')), h('strong', { text: T('menu.modul_lain', 'Modul lain') }), h('small', { text: T('menu.modul_lain_desc', 'Muncul di sini saat ditambahkan.') })));
    return h('dialog', { class: 'sheet', 'aria-label': 'Menu modul' },
      h('div', { class: 'sheet-in' },
        h('div', { class: 'sheet-head' }, h('h2', { text: T('menu.mau_ke_mana', 'Mau ke mana?') }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': T('menu.tutup', 'Tutup menu'), onclick: () => dlg.close() }, icon('close'))),
        h('div', { class: 'mods' }, tiles)));
  }

  async function open(current) {
    const custom = await customModules();
    if (dlg) dlg.remove();
    dlg = build(current, custom);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  }

  /** Tombol logo untuk bilah atas. */
  function button(current) {
    return h('button', { class: 'logo-btn', type: 'button', 'aria-label': T('menu.buka', 'Buka menu modul'), onclick: () => open(current) }, logoMark());
  }

  return { open, button, MODULES, iconOf };
})();
