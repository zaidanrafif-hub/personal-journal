# upgrade.id — daftar uji manual

## Identitas & sesi
- [ ] Tanpa sesi, halaman menampilkan pilihan kembali ke Personal Journal atau pratinjau lokal.
- [ ] Pratinjau hanya dibuka setelah tombol pratinjau dipilih.
- [ ] Jika sesi ada tetapi tabel upgrade_* belum tersedia, aplikasi menampilkan pesan error database dan TIDAK membuka data demo.
- [ ] Masuk ke Personal Journal, buka /upgrade/ tanpa login ulang.
- [ ] Muat ulang /upgrade/; sesi tetap terbaca.
- [ ] Keluar dari upgrade.id; sesi Personal Journal ikut keluar.
- [ ] Akun kedua tidak dapat membaca atau mengubah data akun pertama.

## Tujuan
- [ ] Buat tujuan, ubah progres, ubah detail, arsipkan.
- [ ] Tujuan berstatus selesai saat progres 100%.
- [ ] Tujuan yang diarsipkan tidak menghapus aktivitas historis.

## Kebiasaan & riwayat
- [ ] Buat kebiasaan.
- [ ] Tandai selesai untuk tanggal hari ini.
- [ ] Ubah tanggal ke hari sebelumnya; tandai aktivitas berbeda.
- [ ] Kembali ke tanggal lama; ubah status check-in.
- [ ] Pastikan hanya satu log per kebiasaan per tanggal.
- [ ] Arsipkan kebiasaan; pastikan log lama tetap ada.

## Jurnal
- [ ] Simpan catatan untuk satu tanggal.
- [ ] Edit catatan lama.
- [ ] Simpan lagi untuk tanggal yang sama; tidak membuat duplikat.
- [ ] Pastikan jurnal tidak pernah tampil di area komunitas.

## Program & analisis
- [ ] Buat, edit, dan arsipkan program.
- [ ] Tetapkan satu tujuan utama pada program.
- [ ] Buat beberapa tahap, misalnya Fondasi, Pengembangan, dan Evaluasi.
- [ ] Tambahkan tugas ke tahap, isi tenggat, lalu tandai selesai/belum selesai.
- [ ] Pastikan progres program berubah saat tugas diselesaikan atau dibuka kembali.
- [ ] Hubungkan kebiasaan yang sudah ada ke program.
- [ ] Pastikan progres kebiasaan mengikuti jadwal Harian, Hari kerja, atau Mingguan.
- [ ] Hubungkan tujuan yang sudah ada ke program dan pastikan persentase tujuan terbaca.
- [ ] Pastikan check-in dari program memperbarui kebiasaan asal, bukan membuat duplikat.
- [ ] Pastikan tugas, kebiasaan, dan tujuan tampil pada tahap yang tepat.
- [ ] Lepaskan item dari program; pastikan kebiasaan/tujuan asal tetap ada.
- [ ] Simpan evaluasi program, muat ulang halaman, dan pastikan catatan tetap ada.
- [ ] Periksa analisis mingguan setelah check-in dibuat dan diedit.
- [ ] Ekspor cadangan JSON; periksa file berisi data akun sendiri saja.

## Keamanan & rilis
- [ ] Role authenticated hanya memiliki SELECT/INSERT/UPDATE/DELETE pada tabel upgrade_*; TRUNCATE, TRIGGER, dan REFERENCES harus ditolak.
- [ ] RLS aktif pada seluruh tabel upgrade_*.
- [ ] Pengguna tanpa autentikasi tidak dapat membaca tabel.
- [ ] Periksa kebijakan RLS dengan dua akun berbeda.
- [ ] Preview Vercel lolos pemeriksaan visual dan konsol.
- [ ] Jangan promosikan preview ke produksi sebelum seluruh tes lulus.


## Panduan penggunaan
- [ ] Menu Panduan penggunaan tampil di navigasi desktop dan mobile.
- [ ] Pencarian panduan menyaring kartu berdasarkan judul dan isi.
- [ ] Semua tombol Buka mengarah ke modul yang benar.
- [ ] Status penyimpanan dan batas fitur dijelaskan dengan benar.
- [ ] FAQ dapat dibuka dan ditutup.


## Komunitas v1
- [ ] Akun A membuat komunitas dengan nama dan deskripsi; komunitas muncul di daftar.
- [ ] Kode undangan unik tampil dan tombol salin menghasilkan tautan dengan kode yang terisi.
- [ ] Akun B masuk melalui tautan/kode, mengirim permintaan gabung, dan komunitas muncul di daftar B.
- [ ] Akun A dan B melihat anggota yang sama serta kiriman komunitas.
- [ ] Kiriman dari A tampil pada akun B setelah muat ulang; kiriman B tampil pada akun A.
- [ ] Akun C yang bukan anggota tidak dapat membaca komunitas, anggota, atau kiriman melalui Data API.
- [ ] Akun bukan pemilik tidak dapat mengubah detail komunitas.
- [ ] Jurnal pribadi, keuangan, Food Log, tujuan, dan kebiasaan tidak ikut terbuka.
- [ ] Uji kode salah, input kosong, nama terlalu pendek, dan pengguna yang sudah menjadi anggota.
- [ ] Uji mode pratinjau: data komunitas hanya lokal dan tidak dianggap tersinkron lintas akun/perangkat.


## Partner invitations v1
- [ ] Desktop sidebar can scroll vertically to every navigation item without scrolling the main page; mobile navigation remains horizontally scrollable.
- [ ] Signed-in account A enters a valid email and submits; an invitation record is created and the email client opens with recipient, subject, and unique invitation URL.
- [ ] Sender presses Send in their email client; UI makes clear that email delivery is user-confirmed, not automatic.
- [ ] Account B signs in using the exact invited email and opens the link; Partner page displays the pending invitation.
- [ ] Account B accepts; both A and B see the other account in Partner list and sender sees accepted status.
- [ ] Account B declines; sender sees declined status and no partner connection is created.
- [ ] Wrong email, self-invitation, duplicate pending invitation, expired token, and invalid token are rejected.
- [ ] Account C cannot accept an invitation addressed to A/B's email.
- [ ] RLS blocks direct inserts/updates and only authenticated RPCs create/accept invitations.
- [ ] Jurnal, keuangan, dan Food Log tidak pernah terbuka melalui koneksi partner; tujuan, kebiasaan, dan program hanya terbaca jika pemilik mengaktifkan izin kategori terkait.


## Ibadah Journey
- [ ] Menu Ibadah terbuka tanpa memengaruhi menu lain.
- [ ] Tambahkan kebiasaan dengan kategori Ibadah; kebiasaan muncul di halaman Ibadah.
- [ ] Check-in ibadah tersimpan berdasarkan tanggal yang dipilih.
- [ ] Ubah tanggal ke masa lalu; riwayat ibadah lama tetap muncul dan bisa diedit.
- [ ] Buat program dari fase Sebelum Ramadan, Selama Ramadan, dan Setelah Ramadan; kategori otomatis Ibadah.
- [ ] Program ibadah tetap memakai tabel program yang sama; tidak membuat salinan atau menghapus kebiasaan.
- [ ] Data Ibadah Journey tidak membuka data Keuangan atau Food Log.
- [ ] Tampilan menu di layar kecil dapat digeser secara horizontal dan seluruh menu tetap bisa dijangkau.


## Partner management
- [ ] Undangan terkirim menampilkan status dan masa berlaku; undangan yang melewati expires_at ditampilkan sebagai kedaluwarsa, bukan menunggu.
- [ ] Pengirim dapat membatalkan undangan pending; undangan tidak lagi dapat diterima setelah dibatalkan.
- [ ] Penerima dapat melihat undangan masuk dan menerima atau menolak hanya dengan akun email yang dituju.
- [ ] Pengirim dan penerima melihat koneksi setelah undangan diterima.
- [ ] Kedua pihak dapat memutus koneksi; tindakan meminta konfirmasi dan tidak menghapus data pribadi.
- [ ] Salin tautan dan buka aplikasi email dijelaskan sebagai tindakan manual; jangan mengklaim email otomatis terkirim.
- [ ] Pastikan akses partner tidak membuka data Keuangan, Food Log, jurnal, atau kebiasaan tanpa persetujuan berbagi yang terpisah.


## Validasi email undangan Partner
- [ ] Email valid seperti nama@example.com dan nama+tag@example.co.id lolos validasi RPC.
- [ ] Email tanpa domain/TLD, spasi, atau format rusak ditolak dengan pesan yang jelas.
- [ ] Undangan hanya bisa diterima oleh akun dengan email yang sama dengan invitee_email.


## Penghapusan data dari form edit
- [ ] Form edit kebiasaan menampilkan Arsipkan dan Hapus permanen.
- [ ] Hapus kebiasaan menghapus riwayat check-in dan item program terkait sesuai relasi database.
- [ ] Hapus tujuan menghapus milestone dan item program terkait.
- [ ] Hapus program menghapus tahapan/item di dalam program, tanpa menghapus kebiasaan atau tujuan asal.
- [ ] Hapus item program tidak menghapus kebiasaan atau tujuan asal.
- [ ] Penghapusan jurnal tetap meminta konfirmasi.
- [ ] Penghapusan data pengguna lain ditolak oleh RLS.

## Dashboard dan analisis Tahap 2–3
- [ ] Dashboard menampilkan ringkasan check-in tujuh hari.
- [ ] Kalender dapat berpindah bulan/tahun dan membuka tanggal historis.
- [ ] Analisis membandingkan tujuh hari terakhir dengan tujuh hari sebelumnya.
- [ ] Ringkasan bulanan menampilkan target terjadwal dan realisasi.
- [ ] Evaluasi otomatis hanya menyimpulkan hal yang didukung data.
- [ ] Data historis setelah edit/hapus tercermin setelah pemuatan ulang.


## Habit Tracker dan Kalender
- [ ] Setiap kebiasaan menampilkan ringkasan 7 hari sesuai jadwalnya.
- [ ] Hari di luar jadwal tidak dihitung sebagai target.
- [ ] Kalender menampilkan total check-in, hari aktif, dan jurnal pada bulan terpilih.
- [ ] Tanggal yang dipilih terlihat jelas dan catatan sesuai tanggal tersebut.


## Partner berbagi progres dengan persetujuan
- [ ] Koneksi partner tidak otomatis membagikan data.
- [ ] Pemilik akun dapat memilih berbagi kebiasaan/check-in, tujuan, dan program secara terpisah.
- [ ] Partner hanya dapat membaca kategori yang diizinkan.
- [ ] Mencabut izin menghentikan akses baca partner.
- [ ] Jurnal, keuangan, dan Food Log tidak pernah ikut terbagi.
- [ ] Data partner tidak ikut masuk ke dashboard, kalender, dan analisis pribadi pemilik akun.
- [ ] Uji dengan dua akun nyata: izin A ke B dan izin B ke A bersifat independen.

## Template ibadah dan kalender Hijriah
- [ ] Paket template menambah kebiasaan secara massal tanpa duplikasi.
- [ ] Kebiasaan template bisa diedit dan dihapus.
- [ ] Template tilawah tidak menetapkan target halaman.
- [ ] Kalender menampilkan tanggal Masehi dan Hijriah dengan label estimasi Umm al-Qura.
- [ ] Catatan dan check-in tetap menggunakan tanggal Masehi sebagai penyimpanan utama.

- [ ] Putus koneksi menghapus izin berbagi kedua arah; jika akun tersambung lagi, izin harus diaktifkan ulang secara eksplisit.


## Template Ibadah
- [ ] Klik Tambahkan paket membuka pratinjau isi tanpa menulis data terlebih dahulu.
- [ ] Item yang sudah ada ditandai dan tidak bisa ditambahkan duplikat.
- [ ] Item dapat dipilih/dibatalkan satu per satu; Simpan tanpa pilihan menampilkan validasi.
- [ ] Setelah persetujuan, hanya item terpilih yang tersimpan.

## Program bersama Partner
- [ ] Dua akun yang terhubung melihat program bersama yang sama.
- [ ] Kedua akun dapat menambah tugas dan melihat progres yang sama.
- [ ] Kedua akun dapat menandai tugas selesai/belum selesai.
- [ ] Putus koneksi menghentikan akses ke program dan tugas bersama.
- [ ] Akun yang tidak terlibat tidak dapat membaca/mengubah program bersama.

## Pengingat
- [ ] Buat pengingat dengan waktu valid dan pastikan tersimpan setelah refresh.
- [ ] Aktif/nonaktif mengubah status tanpa menghapus data.
- [ ] Hapus pengingat menghilangkan item.
- [ ] Izin browser dapat diminta melalui tombol; notifikasi muncul saat waktu tiba dan aplikasi terbuka.
- [ ] Pengingat tidak mengklaim berfungsi ketika browser ditutup.


## Partner — progres program per anggota
1. Masuk menggunakan akun A dan akun B yang sudah terhubung sebagai Partner.
2. Dari akun A, buat satu program bersama dan tambahkan minimal dua tugas.
3. Centang tugas pertama hanya dari akun A. Pastikan progres A bertambah, sedangkan progres B tetap 0.
4. Masuk ke akun B, buka program yang sama, lalu centang tugas kedua.
5. Pastikan akun B hanya mengubah progresnya sendiri dan kedua akun melihat ringkasan progres masing-masing.
6. Batalkan centang dari akun A; pastikan status akun B tidak berubah.
7. Cabut izin berbagi progres pribadi; pastikan data kebiasaan/tujuan/program pribadi tidak lagi dapat dibaca partner.
8. Putuskan hubungan Partner; pastikan program bersama tidak lagi dapat diakses atau diubah oleh kedua akun setelah relasi terputus.
9. Pastikan jurnal pribadi, Keuangan, dan Food Log tidak muncul pada data Partner.


## AI Assistant — free tier and privacy
1. Confirm the AI Assistant page appears for a signed-in account.
2. Submit Weekly Review without consent; it must be blocked.
3. Submit each feature with consent and verify a structured result is rendered.
4. Confirm only aggregate check-in stats and explicitly entered goal/question data are sent; journal, finance, and Food Log content are never included.
5. Confirm more than 10 requests in 24 hours are rejected with a quota message.
6. Confirm missing GEMINI_API_KEY returns a setup message and no paid fallback is attempted.
7. Confirm AI calls use the existing /api/food-log serverless function with action=upgrade_ai; normal Food Log POST behavior remains unchanged.

## Community profiles and challenges
1. Join a community with two accounts. Save a display name and bio from each account.
2. Confirm members in the same community can see each other's display name and bio, while non-members cannot query those profiles.
3. Create a challenge and join from a second account.
4. Record a daily check-in from account A; confirm account B sees the progress but cannot edit or delete A's check-in.
5. Cancel a same-day check-in; confirm only the current user's row is removed.
6. Delete a challenge as its creator; confirm its member and log records cascade away.
7. Confirm community data never exposes personal journal, finance, or Food Log records.

## Export and theme
1. Export JSON backup and CSV history; verify UTF-8 Indonesian text and dates.
2. Use Print / PDF and verify navigation and controls are hidden in print layout.
3. Toggle dark mode, reload the page, and confirm the selected theme persists.


## Pusat Privasi & Perizinan
- [ ] Pengaturan AI dan notifikasi tersimpan pada akun, bukan hanya browser.
- [ ] Mematikan AI di pusat izin memblokir permintaan dari UI dan endpoint server.
- [ ] Mengaktifkan AI tetap meminta persetujuan untuk setiap permintaan.
- [ ] Visibilitas profil komunitas dapat dimatikan; akun anggota lain tidak dapat membaca profil tersebut.
- [ ] Partner hanya melihat progres jika pemilik akun mengaktifkan izin; mematikan izin mencabut akses baca.
- [ ] Pengguna biasa tidak dapat mengubah peran menjadi admin.
- [ ] Izin browser yang ditolak dijelaskan dan dapat diubah melalui pengaturan situs browser.
- [ ] Modul Keuangan, Food Log, dan jurnal pribadi tetap tidak terbuka ke partner/komunitas.

- [ ] Akun dengan status dinonaktifkan tidak dapat membaca/menulis tabel upgrade.id melalui REST meski masih memiliki token sesi.
- [ ] RPC Partner dan Komunitas menolak akun yang tidak aktif.
- [ ] Role anon tidak memiliki privilege tabel langsung pada tabel `upgrade_*`.
- [ ] Seluruh kebijakan RLS tabel upgrade.id tetap memeriksa pemilik/keanggotaan/izin dan status akun aktif.
- [ ] Fungsi admin tetap menolak pengguna tanpa peran yang sesuai dan autentikasi tingkat kedua.

- [ ] Anggota biasa dapat keluar dari komunitas; setelah keluar, akses baca/tulis ke komunitas tersebut berhenti.
- [ ] Jika pemilik keluar dan masih ada anggota, kepemilikan berpindah ke anggota paling awal.
- [ ] Jika pemilik adalah anggota terakhir, komunitas dihapus dan data turunan komunitas mengikuti aturan cascade.
- [ ] Keluar tidak menghapus postingan/check-in lama; pesan konfirmasi menjelaskan bahwa riwayat lama tetap menjadi arsip komunitas.
- [ ] Akun nonaktif dan pengguna yang bukan anggota tidak dapat menjalankan RPC keluar komunitas.
