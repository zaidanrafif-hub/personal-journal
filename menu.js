'use strict';
/* Menu modul (tombol berlogo): dipakai di halaman Akun dan Food Log. Tambah modul baru cukup menambah satu baris di MODULES. */
const Menu = (() => {
  const { h, icon, logoMark } = Hub;
  const MODULES = [
    { id: 'keuangan', name: 'Keuangan', desc: 'Dompet, anggaran, target tabungan', href: '/keuangan', icon: 'wallet', color: 'var(--violet)' },
    { id: 'foodlog', name: 'Food Log', desc: 'Catat makanan lewat WhatsApp atau di sini', href: '/foodlog', icon: 'fork', color: 'var(--lunch)' },
    { id: 'akun', name: 'Akun', desc: 'Profil, pasangan, WhatsApp', href: '/', icon: 'user', color: 'var(--teal)' },
  ];
  let dlg = null;

  function build(current) {
    const tiles = MODULES.map(m => h('a', { class: 'mod', href: m.href, 'aria-current': m.id === current ? 'page' : false },
      h('span', { class: 'tile', style: 'background:' + m.color }, icon(m.icon)),
      h('strong', { text: m.name }), h('small', { text: m.desc })));
    tiles.push(h('div', { class: 'mod soon', 'aria-hidden': 'true' },
      h('span', { class: 'tile' }, icon('plus')), h('strong', { text: 'Modul lain' }), h('small', { text: 'Muncul di sini saat ditambahkan.' })));
    return h('dialog', { class: 'sheet', 'aria-label': 'Menu modul' },
      h('div', { class: 'sheet-in' },
        h('div', { class: 'sheet-head' }, h('h2', { text: 'Mau ke mana?' }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Tutup menu', onclick: () => dlg.close() }, icon('close'))),
        h('div', { class: 'mods' }, tiles)));
  }

  function open(current) {
    if (dlg) dlg.remove();
    dlg = build(current);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  }

  /** Tombol logo untuk bilah atas. */
  function button(current) {
    return h('button', { class: 'logo-btn', type: 'button', 'aria-label': 'Buka menu modul', onclick: () => open(current) }, logoMark());
  }

  return { open, button, MODULES };
})();
