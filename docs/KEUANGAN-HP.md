# Keuangan di HP: analisis kekurangan (dibuat dari tangkapan layar 390 px dan pemeriksaan kode)

## Yang sudah diperbaiki
1. **Notifikasi kosong muncul sebagai pil gelap** di atas navigasi bawah. Penyebabnya elemen `#toast` yang kosong tetap tampil. Sekarang disembunyikan saat kosong (`.toast:empty`).

## Kekurangan yang terlihat (belum diperbaiki)
2. **Bar atas (Menu, Keamanan, Keluar) dan menu horizontal** terpotong di layar sempit ("Angg..."), tanpa petunjuk bahwa bisa digeser.
3. **Daftar kosong tampak rusak.** Tabel "Catatan transaksi" menampilkan kepala kolom tanpa baris di akun baru.
4. **Dropdown kosong** (filter bulan, dompet, kategori) muncul sebelum ada data, dan tidak ada tulisan penjelas.
5. **Baris ekspor terlalu padat.** Dropdown kecil di sebelah tombol Ekspor tidak punya label.
6. **Kartu panjang tanpa jeda visual.** Ada lebih dari 15 kartu berurutan di satu halaman; sebagian bisa dilipat, sebagian belum.
7. **Tombol kecil** (+ Dompet, + Batas, + Tambah) sulit disentuh di HP.

## Rencana perbaikan berikutnya
- Empty state di setiap daftar ("Belum ada transaksi. Tekan Add Expense untuk mulai.").
- Sembunyikan kepala tabel saat kosong.
- Beri label pada dropdown ekspor, dan ukuran sentuh minimal 44 px untuk tombol kecil.
- Lipat kartu sekunder (Zakat, Cadangan, Keamanan) dengan pola tanda tanya seperti di Akun.
