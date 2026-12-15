# Panduan modul Personal Journal

Modul adalah web kecil yang masuk ke satu aplikasi Personal Journal. Satu pemasangan di HP mencakup semua modul.

## Menambah modul baru (3 langkah)

1. **Buat folder di root proyek**, misalnya `upgrade/`, dengan `index.html` di dalamnya. Mulai dari `docs/module-template/`.
2. **Tambahkan satu entri di `modules.json`**:
   ```json
   { "id": "upgrade", "name": "upgrade.id", "desc": "Tujuan, kebiasaan, dan jurnal", "href": "/upgrade/", "icon": "sparkle", "color": "var(--violet)" }
   ```
3. **Tambahkan tabel modul lewat migrasi**, di folder modul (mis. `upgrade/schema.sql`), lalu jalankan sekali di Supabase.

Setelah produksi diperbarui, modul muncul di menu hub untuk semua akun. Tidak perlu mengubah `menu.js`.

## Aturan

- **Tabel sendiri dengan awalan** modul: `upgrade_goals`, `upgrade_habits`. Jangan menyentuh tabel modul lain atau tabel inti (`food_*`, `journal_data`, dsb.).
- **RLS aktif** di setiap tabel, dengan kebijakan `auth.uid() = user_id` (atau yang sesuai, mis. untuk partner).
- **Hanya kunci publishable (anon) di browser.** Kunci service_role dan sb_secret tidak boleh ada di folder modul.
- **Sesi bersama.** Login memakai sesi yang sama dari `localStorage` (`pj_cloud_session`), lewat `Hub.session()` di `hub-core.js`.
- **Halaman modul memakai `/hub-core.js` dan `/menu.js`** (jalur absolut), supaya tombol logo dan menu tetap sama.
- **Migrasi disimpan di folder modul**, dan diberi nomor atau nama yang jelas. Migrasi harus aman diulang.
- **Tidak mengubah data modul lain.** Data antarmodul hanya dibagikan lewat keputusan eksplisit yang tertulis di panduan modul itu.

## Yang dijalankan otomatis

- `vercel.json` memakai `cleanUrls`, jadi `/upgrade/` otomatis membuka `upgrade/index.html`.
- Menu membaca `modules.json` setiap dibuka. Entri yang tidak valid dilewati, dan kalau berkas gagal dimuat, menu memakai daftar bawaan.
- Uji `tests/modules.test.js` memeriksa: format entri, id dan jalur unik, halaman tujuan ada, dan tidak ada kunci rahasia di folder modul.

## Sebelum menambah modul ke produksi

1. Modul dibuat dan diuji di branch preview (mis. `upgrade-id-dev`).
2. Jalankan `node --test tests/*.test.js`.
3. Migrasi dijalankan di Supabase (sekali).
4. Digabung ke produksi setelah disetujui.
