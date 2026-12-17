# upgrade.id — Personal Journal workspace

upgrade.id adalah modul pengembangan diri di dalam Personal Journal. Modul memakai sesi Supabase Auth yang sama, tetapi seluruh tabel data modul menggunakan awalan `upgrade_` agar terpisah dari data Personal Journal dan Food Log.

## Modul
- Beranda: ringkasan tujuan, kebiasaan, dan aktivitas.
- Tujuan: membuat, mengubah progres, mengarsipkan tujuan.
- Kebiasaan: membuat rutinitas dan mencatat check-in per tanggal.
- Ibadah Journey: mengelola kebiasaan ibadah sebelum, selama, dan setelah Ramadan menggunakan tabel kebiasaan, program, dan riwayat tanggal yang sama. Fase membantu mengelompokkan program; tidak membuat database atau riwayat terpisah.
- Kalender: membuka riwayat aktivitas berdasarkan tanggal, menampilkan tanggal Masehi dan Hijriah (estimasi Umm al-Qura). Tanggal penyimpanan tetap Masehi; awal bulan Hijriah Indonesia dapat berbeda mengikuti rukyat/sidang isbat.
- Jurnal pribadi: membuat, mengedit, dan menghapus refleksi privat.
- Program: membuat dan mengelola rencana bertahap; menetapkan satu tujuan utama, membagi rencana ke fase, menambah tugas dengan tenggat dan status selesai, menghubungkan kebiasaan/tujuan yang sudah ada, melihat progres otomatis, serta menulis evaluasi.
- Analisis & evaluasi: ringkasan check-in dan ekspor JSON.
- Komunitas: buat komunitas, bagikan kode/tautan undangan, bergabung, lihat daftar anggota, dan kirim pembaruan komunitas. Jurnal, keuangan, Food Log, tujuan, dan kebiasaan tidak dibagikan otomatis.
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

### Cara kerja progres Program
- Tugas program dihitung selesai ketika status tugas ditandai selesai.
- Tujuan terhubung memakai persentase progres dari modul Tujuan.
- Kebiasaan terhubung memakai konsistensi check-in 7 hari terakhir.
- Item kebiasaan dan tujuan tidak disalin; data sumber tetap berada di modul asal.
- Evaluasi program adalah catatan privat pemilik akun.

## Belum aktif
- Pengingat/notifikasi terjadwal.
- Partner: undangan email melalui aplikasi email perangkat (`mailto`), persetujuan/penolakan, daftar koneksi, pembatalan undangan, pemutusan koneksi, serta berbagi progres dengan persetujuan per kategori tersedia. Pengiriman email otomatis belum aktif.
- Pengingat/notifikasi terjadwal belum aktif.
- Pengujian sinkronisasi lintas perangkat dan alur dua akun secara end-to-end.

## Pengujian
Ikuti `tests/manual-test-plan.md`. Status deployment Vercel READY hanya menunjukkan proses build/deploy berhasil, bukan bukti semua alur aplikasi sudah lolos uji.


## Keamanan database

Browser role `authenticated` dibatasi pada SELECT, INSERT, UPDATE, dan DELETE yang tetap disaring oleh RLS. Hak `TRUNCATE`, `TRIGGER`, dan `REFERENCES` dicabut dari seluruh tabel `upgrade_*` karena tidak dibutuhkan aplikasi; khususnya TRUNCATE tidak tunduk pada RLS. Perubahan diterapkan melalui migrasi `upgrade_security_privileges_v1`.


## Komunitas v1
- Tabel terpisah: `upgrade_communities`, `upgrade_community_members`, `upgrade_community_posts`.
- Pemilik membuat dan mengubah detail komunitas melalui UI; anggota bergabung menggunakan kode unik atau tautan yang mengisi kode undangan.
- Anggota dapat melihat feed kiriman komunitas dan daftar anggota. Hanya anggota terdaftar yang dapat membaca komunitas; pemilik dapat mengubah nama dan deskripsi.
- Kiriman dibuat oleh akun sendiri; tidak ada akses otomatis ke jurnal, keuangan, Food Log, tujuan, atau kebiasaan.
- Undangan email dan berbagi progres modul pribadi belum aktif.


## Partner v1
- Menu Partner mendukung undangan berbasis email, daftar partner, undangan masuk/keluar, serta persetujuan/penolakan.
- Undangan dibuat di database dengan token unik yang berlaku 7 hari; penerima wajib masuk menggunakan email yang diundang.
- Tombol undang membuat catatan undangan dan membuka aplikasi email perangkat (`mailto`) dengan pesan serta tautan siap kirim. Pengguna tetap menekan tombol Kirim di aplikasi email; pengiriman otomatis memerlukan layanan email/SMTP terkonfigurasi.
- Koneksi partner tidak otomatis membuka jurnal, keuangan, Food Log, tujuan, atau kebiasaan.


## Catatan audit Partner (17 Desember 2026)
- Audit menemukan pola regex validasi email pada fungsi `upgrade_create_partner_invitation` terlalu banyak escape sehingga alamat email valid gagal lolos uji SQL.
- Perbaikan disiapkan sebagai migrasi aditif `supabase/migrations/019_upgrade_partner_email_validation.sql` dan diselaraskan pada SQL instalasi `upgrade/partner-invitations-v1.sql` serta `upgrade/schema-complete.sql`.
- Migrasi belum diterapkan ke Supabase produksi. Jangan menganggap perbaikan aktif sebelum migrasi dijalankan dan RPC diuji dengan akun terautentikasi.
- Pengiriman undangan masih menggunakan aplikasi email pengguna (`mailto`); belum ada pengiriman email otomatis.


## Penghapusan permanen
Form edit untuk kebiasaan, tujuan, program, item program, dan jurnal menyediakan tindakan hapus dengan konfirmasi. Penghapusan mengikuti relasi foreign key yang sudah ada: riwayat check-in dan item yang bergantung pada kebiasaan/tujuan/program ikut terhapus sesuai aturan cascade database. Penghapusan item program tidak menghapus kebiasaan atau tujuan asal.

## Dashboard dan analisis
Dashboard menampilkan ringkasan check-in tujuh hari. Halaman analisis membandingkan tujuh hari terakhir dengan periode sebelumnya, menampilkan ringkasan bulanan, target check-in terjadwal, realisasi, dan evaluasi otomatis berbasis data.


## Template Ibadah dan Kalender Hijriah
- Halaman Ibadah menyediakan paket template Ibadah dasar, Sunnah, Ramadan, dan Setelah Ramadan.
- Penambahan paket melewati pemeriksaan nama untuk mencegah duplikasi. Item tetap berupa kebiasaan biasa yang dapat diedit, diarsipkan, atau dihapus.
- Tilawah tidak memiliki target halaman bawaan. Template adalah alat bantu pencatatan, bukan penetapan hukum ibadah.
- Kalender menampilkan tanggal Masehi dan tanggal Hijriah berdasarkan kalender Umm al-Qura browser. Tanggal Hijriah bersifat estimasi dan bukan pengganti keputusan resmi rukyat/sidang isbat Indonesia.

## Berbagi progres Partner
- Migrasi `020_upgrade_partner_progress_sharing`, `021_harden_partner_progress_sharing`, dan `022_partner_disconnect_revokes_sharing` membuat tabel izin berbagi terpisah dengan pilihan kebiasaan/check-in, tujuan, dan program serta memastikan akses berhenti saat koneksi diputus.
- Semua izin berbagi default `false`. Setiap pemilik akun mengatur apa yang dibagikan kepada masing-masing partner.
- Partner hanya dapat membaca kategori yang diizinkan selama koneksi aktif. RLS pada tabel sumber memeriksa izin sekaligus koneksi yang masih ada; pemutusan koneksi menghentikan akses baca.
- Jurnal pribadi, Keuangan, dan Food Log tidak termasuk cakupan berbagi.
- Data partner dimuat terpisah dari cache pribadi agar tidak mencemari dashboard, kalender, dan analisis akun sendiri.


## Program bersama dan pengingat
- Partner yang sudah terhubung dapat membuat program bersama, menambah tugas, menandai penyelesaian, dan melihat persentase progres yang sama.
- Program bersama dan itemnya hanya dapat diakses dua akun yang terlibat selama koneksi Partner aktif. Pemutusan koneksi menghentikan akses.
- Pengingat harian dapat dibuat, diaktifkan, dinonaktifkan, dan dihapus. Data pengingat disimpan di Supabase per akun.
- Notifikasi browser berjalan ketika upgrade.id terbuka. Pengingat tidak dijamin muncul jika browser/tab ditutup; notifikasi latar belakang memerlukan push service dan service worker yang belum disiapkan.
- Template Ibadah sekarang membuka pratinjau isi paket terlebih dahulu. Pengguna dapat memilih item sebelum menambahkannya.


## AI Assistant (gratis dengan kuota)
- AI Weekly Review, Goal Planner, dan Personal Assistant menggunakan Gemini Flash-Lite melalui endpoint server-side.
- Maksimum 10 permintaan per pengguna per 24 jam pada lapisan aplikasi.
- Memerlukan GEMINI_API_KEY di Vercel. Gunakan proyek Google AI Studio yang tetap berada di Free Tier dan jangan menghubungkan billing jika ingin memastikan tidak ada tagihan.
- Persetujuan diminta setiap permintaan. Data yang dikirim hanya ringkasan aktivitas agregat atau teks tujuan/pertanyaan yang pengguna masukkan; jurnal pribadi, Keuangan, dan Food Log tidak dikirim.
- Konten pada Gemini API Free Tier dapat dipakai Google untuk peningkatan produk. Jangan kirim informasi sensitif.
- Tidak ada fallback otomatis ke model berbayar. Kuota Google habis berarti tunggu kuota pulih.

## Komunitas
- Profil komunitas memiliki nama tampilan dan bio yang hanya bisa dibaca oleh anggota komunitas yang sama.
- Tantangan komunitas memiliki periode, keanggotaan, dan check-in harian yang terpisah per anggota.
- Jurnal pribadi, Keuangan, dan Food Log tidak termasuk data komunitas.


## Pusat Privasi & Perizinan
- Menu **Privasi & Perizinan** menggabungkan pengaturan notifikasi, AI, visibilitas profil komunitas, izin berbagi progres per partner, serta informasi peran admin.
- Preferensi AI dan notifikasi disimpan per akun pada `upgrade_user_settings` dan dilindungi RLS pemilik akun.
- Menonaktifkan AI di pusat izin juga diperiksa ulang pada endpoint server; persetujuan per permintaan tetap wajib saat AI aktif.
- Visibilitas profil komunitas dapat dimatikan. RLS mencegah anggota komunitas lain membaca profil yang disembunyikan.
- Izin notifikasi browser tetap dikendalikan browser/perangkat. Aplikasi dapat meminta izin, tetapi tidak dapat mencabut izin sistem secara otomatis.
- Hak admin hanya dapat diberikan oleh admin yang berwenang; pengguna tidak dapat menaikkan perannya sendiri.
- Migrasi database: `029_upgrade_permission_center_v1.sql`.

- Seluruh 57 kebijakan RLS pada tabel `upgrade_*` memeriksa status akun aktif melalui `public.is_active_user()`.
- Keenam RPC `SECURITY DEFINER` upgrade.id juga memeriksa sesi dan status akun aktif karena fungsi jenis ini melewati pemeriksaan RLS biasa.
- Hak akses tabel langsung untuk role `anon` dicabut dari seluruh tabel `upgrade_*`; akses aplikasi memerlukan sesi terautentikasi.
- Fungsi admin tetap menggunakan pemeriksaan peran/permission dan autentikasi tingkat kedua (AAL2) yang sudah ada.
- Migrasi database berikutnya: `030_upgrade_active_account_permission_hardening.sql`.

- Anggota dapat keluar dari komunitas melalui halaman Komunitas. Jika pemilik keluar, kepemilikan dialihkan ke anggota paling awal; jika pemilik adalah anggota terakhir, komunitas dihapus.
- Keluar menghentikan akses dan aktivitas komunitas berikutnya. Postingan dan check-in lama tetap menjadi riwayat komunitas yang dibagikan.
- RPC keluar komunitas memeriksa akun aktif dan hanya dapat dijalankan oleh anggota komunitas yang bersangkutan.

- Migrasi keluar komunitas: `031_upgrade_community_leave_and_owner_transfer.sql` (diterapkan dengan nama `upgrade_community_leave_and_owner_transfer`).
