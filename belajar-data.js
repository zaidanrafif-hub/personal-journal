'use strict';
/* Isi tetap modul Belajar: timeline revisi UTBK-SNBT 2027, sistem intensitas, pola harian,
   penyebab kesalahan, dan keputusan sistem belajar. Hanya data, tanpa logika.
   Format dan jumlah soal 7 subtes mengikuti susunan SNBT 2026 sebagai acuan (ketentuan 2027 belum diumumkan SNPMB). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BelajarData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const START = '2026-12-14';

  const PRINSIP = [
    'Belajar materi dan mengerjakan soal harus berjalan bersamaan.',
    'Tujuannya bukan langsung mendapatkan skor tinggi, melainkan membangun kebiasaan, mengenali kemampuan awal, dan memperbaiki kelemahan sejak dini.',
  ];

  const PHASES = [
    {
      id: 'p1', no: 1, name: 'Adaptasi dan diagnostik', range: '14–31 Desember 2026', from: '2026-12-14', to: '2026-12-31',
      items: [
        'Mulai latihan 20 soal per sesi.',
        'Kenali karakteristik 7 subtes.',
        'Mulai tryout ringan atau per bagian.',
        'Pelajari fundamental sambil berlatih.',
        'Catat semua kesalahan.',
      ],
      target: 'Membangun konsistensi dan mengetahui kemampuan awal.',
    },
    {
      id: 'p2', no: 2, name: 'Pembangunan fondasi', range: 'Januari 2027', from: '2027-01-01', to: '2027-01-31',
      items: [
        'Belajar fundamental lebih mendalam.',
        'Latihan rutin 20 soal per sesi.',
        'Tryout mulai dilakukan secara berkala.',
        'Mulai latihan dengan batas waktu.',
        'Evaluasi perkembangan setiap minggu.',
      ],
      target: 'Pemahaman materi dan peningkatan akurasi.',
    },
    {
      id: 'p3', no: 3, name: 'Peningkatan intensitas', range: 'Februari 2027', from: '2027-02-01', to: '2027-02-28',
      items: [
        'Latihan soal lebih bervariasi.',
        'Tryout penuh sekitar 1 kali per minggu.',
        'Analisis nilai setiap subtes.',
        'Fokus pada materi yang masih lemah.',
      ],
      target: 'Meningkatkan kemampuan dan kecepatan.',
    },
    {
      id: 'p4', no: 4, name: 'Intensif', range: 'Maret 2027', from: '2027-03-01', to: '2027-03-31',
      items: [
        'Tryout penuh rutin setiap minggu.',
        'Simulasi waktu UTBK.',
        'Penguatan subtes terlemah.',
        'Evaluasi tren skor dan konsistensi.',
      ],
      target: 'Meningkatkan performa secara menyeluruh.',
    },
    {
      id: 'p5', no: 5, name: 'Pemantapan akhir', range: 'April 2027 – menjelang UTBK', from: '2027-04-01', to: null,
      items: [
        'Simulasi UTBK secara menyeluruh.',
        'Review catatan kesalahan.',
        'Latihan strategi pengerjaan.',
        'Menjaga kondisi dan pola belajar.',
      ],
      target: 'Siap menghadapi ujian sebenarnya.',
    },
  ];

  /* Sistem intensitas latihan. `month` dipakai untuk menandai baris bulan berjalan; April berlaku untuk bulan sesudahnya juga. */
  const INTENSITY = [
    { month: '2026-12', period: 'Desember', latihan: '20 soal/sesi', tryout: 'Ringan, bertahap' },
    { month: '2027-01', period: 'Januari', latihan: '20 soal/sesi', tryout: 'Mulai rutin' },
    { month: '2027-02', period: 'Februari', latihan: '20 soal/sesi + penguatan', tryout: '±1 kali/minggu' },
    { month: '2027-03', period: 'Maret', latihan: 'Latihan terarah', tryout: '±1 kali/minggu' },
    { month: '2027-04', period: 'April', latihan: 'Review dan simulasi', tryout: 'Sesuai kebutuhan' },
  ];

  /* Pola belajar harian: target 2–3 jam sehari. */
  const DAILY = [
    { id: 'fund', name: 'Fundamental', min: [45, 60], note: 'Belajar konsep dari subtes yang sedang difokuskan.' },
    { id: 'soal', name: 'Latihan 20 soal', min: [30, 45], note: 'Satu sesi, catat hasilnya di tab Catat.' },
    { id: 'koreksi', name: 'Koreksi dan pembahasan', min: [30, 40], note: 'Cocokkan jawaban, pahami kenapa salah.' },
    { id: 'eval', name: 'Evaluasi dan penguatan', min: [15, 20], note: 'Catat penyebab kesalahan, ulang yang lemah.' },
  ];

  /* Lima penyebab kesalahan. `fix` adalah langkah perbaikan singkat untuk tiap akar masalah. */
  const CAUSES = [
    { id: 1, name: 'Belum memahami konsep', fix: 'Kembali ke materi dasarnya, lalu kerjakan soal sejenis.' },
    { id: 2, name: 'Memahami konsep, tetapi salah menerapkan', fix: 'Tulis langkah penerapannya, lalu kerjakan ulang tanpa melihat pembahasan.' },
    { id: 3, name: 'Kurang teliti', fix: 'Periksa ulang angka, tanda, dan pilihan jawaban sebelum pindah soal.' },
    { id: 4, name: 'Kehabisan waktu', fix: 'Latih dengan batas waktu dan tentukan soal mana yang dilewati dulu.' },
    { id: 5, name: 'Belum memahami maksud soal', fix: 'Garis bawahi yang ditanyakan, lalu tulis ulang dengan kata sendiri.' },
  ];

  const DECISIONS = [
    'Mulai latihan sejak 14 Desember.',
    'Target 20 soal per sesi.',
    'Belajar 2–3 jam sehari.',
    'Semua 7 subtes tetap dipelajari.',
    'Tryout dimulai sejak Desember dengan intensitas rendah.',
    'Intensitas dinaikkan bertahap.',
    'Evaluasi dilakukan setiap minggu.',
  ];

  /* 7 subtes. Urutan sama seperti susunan tryout: Tes Potensi Skolastik dulu, lalu Tes Literasi. */
  const SUBTES = [
    { code: 'PU', name: 'Penalaran Umum', group: 'TPS', soal: 30, menit: 30 },
    { code: 'PPU', name: 'Pengetahuan dan Pemahaman Umum', group: 'TPS', soal: 20, menit: 15 },
    { code: 'PBM', name: 'Pemahaman Bacaan dan Menulis', group: 'TPS', soal: 20, menit: 25 },
    { code: 'PK', name: 'Pengetahuan Kuantitatif', group: 'TPS', soal: 20, menit: 20 },
    { code: 'LBI', name: 'Literasi dalam Bahasa Indonesia', group: 'Literasi', soal: 30, menit: 42.5 },
    { code: 'LBE', name: 'Literasi dalam Bahasa Inggris', group: 'Literasi', soal: 20, menit: 20 },
    { code: 'PM', name: 'Penalaran Matematika', group: 'Literasi', soal: 20, menit: 42.5 },
  ];
  const GROUPS = { TPS: 'Tes Potensi Skolastik', Literasi: 'Tes Literasi' };

  return { START, PRINSIP, PHASES, INTENSITY, DAILY, CAUSES, DECISIONS, SUBTES, GROUPS };
});
