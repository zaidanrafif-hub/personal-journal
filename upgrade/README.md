# upgrade.id — Personal Journal workspace

Modul ini berada di folder `upgrade/` dalam repository Personal Journal. Akses login memakai sesi Supabase Auth Personal Journal yang sudah ada; tidak membuat akun atau sistem autentikasi baru.

## Status awal

- UI workspace editorial berbahasa Indonesia.
- Beranda, Tujuan, Kebiasaan, Kalender, Jurnal pribadi, Program, Analisis, Komunitas (rancangan privasi).
- Data tujuan, kebiasaan, log harian, jurnal, dan program disiapkan untuk Supabase.
- Setiap check-in terikat pada `activity_date`; catatan tanggal lama tetap ada dan dapat diedit.
- Jurnal memiliki tabel dan kebijakan privat tersendiri.
- Komunitas belum aktif; tidak ada data yang dibagikan ke anggota lain pada versi ini.

## Menjalankan

Buka `/upgrade/` dari deployment preview yang memakai file `config.js` Personal Journal. Pengguna harus sudah login di Personal Journal pada browser yang sama.

## Aktivasi database

Tinjau `schema.sql` terlebih dahulu. Jalankan hanya setelah disetujui pemilik project. SQL hanya membuat tabel berawalan `upgrade_`, mengaktifkan RLS, dan memberi akses kepada role `authenticated` dengan kebijakan pemilik data. Tidak mengubah tabel Personal Journal/Food Log.

## Batasan versi ini

- Schema belum dijalankan di Supabase.
- Komunitas, undangan, tantangan bersama, dan sharing progres belum diaktifkan.
- Integrasi navigasi utama dan deployment Vercel belum dilakukan.
- Perlu pengujian browser dan keamanan sebelum digabungkan ke branch produksi.
