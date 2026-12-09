# Panduan Food Log

Satu alamat untuk semua: halaman pertama adalah masuk, lalu halaman **Akun**. Tombol berlogo di kiri atas membuka menu untuk pindah ke **Keuangan** atau **Food Log**. Aplikasi Keuangan pindah ke `/keuangan` dan memakai sesi masuk yang sama, jadi tidak perlu masuk dua kali.

## Cara pakai singkat

- **Di aplikasi:** buka Food Log, ketuk **Catat makanan**. Tulis bebas ("tadi makan nasi goreng 1 piring + es teh") atau tambahkan foto. AI merapikannya jadi nama, porsi, kalori, protein, karbo, lemak. Angka yang tidak pasti ditandai **perlu dicek**.
- **Lewat WhatsApp:** kirim teks atau foto ke nomor bot. Contoh: `sarapan roti 2 lembar`.
- **Mengubah:** ketuk item untuk mengubah satu bidang (mis. porsi `1 piring` jadi `0.5 piring`, kalori ikut menyesuaikan), hapus satu item, atau hapus satu waktu makan / satu hari penuh lewat tombol titik tiga.
- **Mengubah lewat WhatsApp:** `hapus es teh yang tadi`, `ubah nasi goreng jadi setengah piring`, `tambahin kerupuk ke makan siang tadi`, `rekap`.
- **Pasangan:** kalian saling melihat catatan, tetapi hanya pemilik yang bisa mengubah. Hubungan baru aktif setelah **kedua pihak** memasukkan email satu sama lain di halaman Akun.

## Gizi terisi otomatis (tanpa AI)

Food Log punya tabel gizi bawaan untuk ±130 makanan dan minuman Indonesia (nasi goreng, mie instan, bakso, tempe, es teh, kopi susu, buah, dan sejenisnya). Tabel ini jalan **tanpa AI dan tanpa internet**:

- **Form manual:** begitu nama makanan diketik, kalori, protein, karbo, dan lemak terisi sendiri. Porsi boleh kosong (dipakai porsi lazim, mis. mie instan = 1 bungkus). Kolom yang kamu isi sendiri tidak ditimpa.
- **Kotak "Tulis atau foto" dan WhatsApp:** kalimat biasa dibaca aturan sederhana, misalnya `tadi makan nasi goreng 1 piring + es teh manis`. Perintah `tambah`, `hapus`, dan `ubah ... jadi ...` juga jalan tanpa AI.
- **Foto:** foto saja baru bisa dikenali kalau AI aktif (`GEMINI_API_KEY`). Tanpa AI, kirim foto **dengan keterangan** (`makan siang mie instan goreng`), maka fotonya ikut tersimpan.
- **Angkanya perkiraan umum**, bukan hasil timbang. Tebakan kasar (nama hanya mirip, atau satuan porsi tidak cocok) ditandai **perlu dicek**. Makanan yang tidak ada di tabel tetap tersimpan dengan 0 kkal dan tanda perlu dicek, tinggal isi sendiri.
- **Kalau AI aktif:** makanan yang cocok persis dengan tabel tetap memakai tabel (cepat, hasilnya konsisten), sedangkan yang asing atau cuma mirip diserahkan ke AI. Kalau AI sedang error tetapi ada teks, pesan tetap dicatat lewat aturan sederhana.
- Menambah atau mengoreksi makanan di tabel: `lib/nutridb.js` (satu baris per makanan: nama, alias, kkal/protein/karbo/lemak per 100 g, satuan, berat tiap satuan).

## Pemasangan (sekali saja)

### 1. Jalankan migrasi database

Buka Supabase, proyek **database journal**, menu **SQL Editor**. Tempel isi `supabase/migrations/005_foodlog_hub.sql`, lalu **Run**. Aman dijalankan ulang. Migrasi ini tidak mengubah tabel Keuangan.

### 2. Isi variabel lingkungan di Vercel

Project `personal-journal` > **Settings** > **Environment Variables**. Isi untuk Production dan Preview.

| Nama | Wajib | Isi |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | ya | Supabase > Project Settings > API Keys > **secret** / service_role. Rahasia: hanya dipakai server untuk webhook WhatsApp dan tautan foto. |
| `GEMINI_API_KEY` | ya | Kunci dari Google AI Studio. Tanpa ini hanya form manual yang jalan. |
| `WHATSAPP_TOKEN` | untuk WhatsApp | Token akses Cloud API. Untuk jangka panjang, buat lewat System User di Meta Business, bukan token sementara 24 jam. |
| `WHATSAPP_PHONE_NUMBER_ID` | untuk WhatsApp | ID nomor telepon (bukan nomornya) dari halaman API Setup. |
| `WHATSAPP_VERIFY_TOKEN` | untuk WhatsApp | Kata acak buatanmu sendiri. Harus sama dengan yang diisi di Meta. |
| `WHATSAPP_APP_SECRET` | untuk WhatsApp | App Secret dari Meta (App settings > Basic). Dipakai memeriksa tanda tangan setiap pesan masuk. Tanpa ini webhook menolak semua pesan. |
| `WHATSAPP_BOT_NUMBER` | disarankan | Nomor bot untuk tombol "Buka WhatsApp" di halaman Akun, mis. `6281234567890`. |
| `GEMINI_MODEL` | tidak | Timpa model bawaan (`gemini-3.5-flash-lite`). |
| `APP_TZ` | tidak | Zona waktu bawaan `Asia/Jakarta`. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | tidak | Sudah terisi bawaan untuk proyek ini. |

Setelah mengubah variabel, **Redeploy** agar berlaku.

### 3. Hubungkan webhook WhatsApp

Di Meta for Developers > aplikasimu > **WhatsApp** > **Configuration** > **Webhook**:

1. **Callback URL:** `https://ALAMAT-KAMU/webhook`
2. **Verify token:** sama persis dengan `WHATSAPP_VERIFY_TOKEN`. Meta memanggil `GET /webhook` untuk memverifikasi.
3. Aktifkan langganan (subscribe) untuk bidang **messages**.

Catatan Meta: nomor uji hanya bisa berkomunikasi dengan nomor yang kamu daftarkan sebagai penerima. Bot membalas dalam jendela 24 jam sejak pesan terakhirmu, jadi kirim pesan dulu ke bot.

### 4. Tautkan nomor WhatsApp ke akun

Di halaman **Akun** > **WhatsApp** > **Buat kode tautan**. Kirim `daftar KODE` ke nomor bot dalam 10 menit (atau ketuk **Buka WhatsApp**). Halaman berubah jadi "Tertaut" otomatis. Lakukan juga untuk akun pasanganmu dengan nomornya sendiri.

## Keamanan yang sudah dijaga

- Aturan akses ada di database (RLS), bukan hanya di aplikasi: pemilik bisa baca dan ubah; pasangan hanya bisa baca dan hanya jika **saling** terhubung.
- Pesan WhatsApp diterima hanya jika tanda tangan Meta (`X-Hub-Signature-256`) cocok. Pesan yang sama tidak dicatat dua kali.
- Nomor asing tidak bisa mencatat apa pun; menebak kode tautan dibatasi per jam, dan kode berlaku 10 menit sekali pakai.
- Foto disimpan di bucket **privat** dan ditampilkan lewat tautan bertanda tangan yang cepat kedaluwarsa. Server hanya menandatangani foto milik pemilik catatan.
- `SUPABASE_SERVICE_ROLE_KEY` hanya ada di server, tidak pernah dikirim ke browser.

## Jika ada masalah

- **Halaman Akun bilang "Data akun Food Log belum siap":** migrasi `005` belum dijalankan.
- **"AI belum diaktifkan di server":** `GEMINI_API_KEY` belum diisi atau belum redeploy. Form manual tetap bisa dipakai.
- **Meta gagal memverifikasi webhook:** `WHATSAPP_VERIFY_TOKEN` tidak sama, atau belum redeploy setelah mengisinya.
- **Bot diam:** cek Vercel > Logs untuk `/webhook`. Penyebab umum: `WHATSAPP_APP_SECRET` salah (webhook menjawab 401), token kedaluwarsa, atau nomor belum tertaut (bot membalas petunjuk "daftar KODE").
- **Foto tidak terbaca AI:** kirim foto yang lebih terang dan dekat; angkanya akan ditandai "perlu dicek".

## Untuk pengembang

- Uji: `node --test tests/foodlog.test.js tests/api.test.js` (logika, API, webhook; tanpa jaringan).
- Uji aturan database: `tests/sql/` (butuh Postgres lokal; `00_stubs.sql` hanya untuk uji, jangan dijalankan di Supabase asli).
- Menambah modul baru ke menu: tambah satu baris di `MODULES` pada `menu.js`.
