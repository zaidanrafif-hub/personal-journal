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

## Memasang modul dari AI atau pengembang lain

Modul bisa dibuat siapa saja (termasuk AI lain) asal mengikuti kontrak di atas. Urutannya:

1. Salin `docs/module-template/` ke folder baru, misalnya `kesehatan/`, dan isi `index.html`.
2. Kalau modul butuh tabel: tulis `kesehatan/schema.sql`. Setiap tabel diawali `kesehatan_`, RLS aktif, dan `revoke all ... from anon`. Contoh lengkap: `upgrade/schema.sql`.
3. Tambahkan satu entri ke `modules.json` (id, name, desc, href, icon, color). Ikon harus salah satu dari daftar `ICON_OK` di `menu.js`.
4. Jalankan `node --test tests/*.test.js`. Tes `module-contract` memeriksa otomatis: halaman ada, awalan tabel, RLS, anon, dan tidak ada kunci rahasia. Kalau ada yang gagal, pesannya menunjuk ke berkas dan aturan yang dilanggar.
5. Catat perubahan di `CHANGELOG.md`.
6. Jalankan migrasi di Supabase sekali, setelah disetujui. Lalu push ke branch preview dan cek di Vercel Preview sebelum produksi.

Modul tidak perlu mengubah `menu.js`, `hub.js`, atau kode inti lain.
