# upgrade.id — Personal Journal workspace

upgrade.id adalah modul pengembangan diri di dalam Personal Journal. Modul memakai sesi Supabase Auth yang sama, tetapi seluruh tabel data modul menggunakan awalan `upgrade_` agar terpisah dari data Personal Journal dan Food Log.

## Modul
- Beranda: ringkasan tujuan, kebiasaan, dan aktivitas.
- Tujuan: membuat, mengubah progres, mengarsipkan tujuan.
- Kebiasaan: membuat rutinitas dan mencatat check-in per tanggal.
- Kalender: membuka riwayat aktivitas berdasarkan tanggal.
- Jurnal pribadi: membuat, mengedit, dan menghapus refleksi privat.
- Program: membuat, mengubah, dan mengarsipkan program; menghubungkan kebiasaan dan tujuan yang sudah ada melalui `upgrade_program_items`.
- Analisis & evaluasi: ringkasan check-in dan ekspor JSON.
- Komunitas: halaman informasi; fitur anggota, undangan, dan berbagi progres belum aktif.
- Panduan penggunaan: petunjuk modul, alur pemakaian, status fitur, privasi, dan FAQ.

## Koneksi dan mode data
- **Terhubung** memakai sesi Supabase Auth Personal Journal dan tabel Supabase.
- **Pratinjau lokal** menyimpan data contoh/perubahan di localStorage browser ini saja; bukan sinkronisasi akun dan tidak otomatis berpindah perangkat.
- Konfigurasi aplikasi pada `config.js` sudah mengarah ke project Supabase `database journal` dan menggunakan publishable key. Jangan pernah menaruh secret/service-role key di browser.

## Database
- Skema upgrade.id sudah dipasang pada project Supabase `database journal`.
- Delapan tabel baru memakai awalan `upgrade_`; RLS aktif pada semuanya.
- Kebijakan membatasi akses baris ke pemilik data melalui `auth.uid() = user_id`.
- Hak akses tabel diberikan kepada `authenticated`; akses `anon` dan `PUBLIC` dicabut.
- Tidak ada perubahan pada tabel Personal Journal atau Food Log.
- `schema-complete.sql` adalah sumber skema lengkap untuk reproduksi dan audit.

## Belum aktif
- Pengingat/notifikasi terjadwal.
- Komunitas, kode undangan, tautan gabung, dan pembagian progres.
- Pengujian sinkronisasi lintas perangkat dan alur akun secara end-to-end.

## Pengujian
Ikuti `tests/manual-test-plan.md`. Status deployment Vercel READY hanya menunjukkan proses build/deploy berhasil, bukan bukti semua alur aplikasi sudah lolos uji.
