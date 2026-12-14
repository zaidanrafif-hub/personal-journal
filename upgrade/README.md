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

## Mode data
- **Terhubung** berarti sesi Personal Journal dan tabel Supabase berhasil dimuat.
- **Pratinjau lokal** berarti data contoh/perubahan disimpan di localStorage browser ini saja; bukan sinkronisasi akun dan tidak otomatis berpindah perangkat.

## Database
Schema ada di `schema.sql`, `schema-v2.sql`, dan `schema-complete.sql`. Schema belum dijalankan di Supabase. Tinjau dan uji RLS sebelum aktivasi. Jangan mengubah tabel Personal Journal atau Food Log. Semua tabel baru wajib memakai awalan `upgrade_`.

## Belum aktif
- Pengingat/notifikasi terjadwal.
- Komunitas, kode undangan, tautan gabung, dan pembagian progres.
- Sinkronisasi lintas perangkat sebelum schema dipasang dan diuji.

## Pengujian
Ikuti `tests/manual-test-plan.md`. Status deployment Vercel READY hanya menunjukkan proses build/deploy berhasil, bukan bukti semua alur aplikasi sudah lolos uji.