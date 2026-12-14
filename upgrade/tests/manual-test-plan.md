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
