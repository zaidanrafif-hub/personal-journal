# Catatan perubahan Personal Journal

Setiap perubahan yang masuk ke produksi dicatat di sini, terbaru di atas.

## Belum dirilis (branch gabung)
- **Modul Ibadah (baru):** kebiasaan ibadah ditentukan sendiri per akun, dengan centang harian dan catatan. Data hanya bisa dilihat pemilik akun (`ibadah_items`, `ibadah_logs`).
- **Keamanan (migrasi 020):** fungsi internal tidak bisa dipanggil anon, fungsi `admin_*` tidak bisa dipanggil anon, dan `search_path` dikunci pada tiga fungsi.
- **Keuangan di HP:** tabel menyembunyikan kolom Hari dan Status di layar kecil, tombol ringkasan dan grafik menyesuaikan lebar layar.
- **Kontrak modul:** tes otomatis untuk semua modul, termasuk modul dari AI atau pengembang lain.
- **Belajar UTBK** digabung ke branch ini (dari `belajar-utbk`).
