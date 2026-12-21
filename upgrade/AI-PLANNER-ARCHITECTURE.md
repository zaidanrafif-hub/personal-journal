# upgrade.id AI Command Center

Pengembangan AI Planner dipisahkan secara logis dari Food Log dan modul Personal Journal lain.

## Struktur
- `lib/upgrade-planner.js`: parsing teks bebas menjadi draft tugas terstruktur.
- `api/food-log/index.js`: dispatcher API yang meneruskan aksi khusus planner ke service terpisah. Permintaan Food Log normal tetap melalui alur lamanya. Dispatcher bersama dipakai karena batas 12 Serverless Functions pada Vercel Hobby.
- `upgrade/`: antarmuka upgrade.id, pratinjau, daftar tugas, dan integrasi Dashboard/Kalender.
- `cloud/migrations/032_upgrade_daily_planner.sql`: tabel planner dan RLS.
- `cloud/migrations/033_upgrade_daily_planner_quota.sql`: perluasan kategori kuota AI.

## Prinsip data
- AI hanya membuat draft; tidak menyimpan tugas sebelum pengguna meninjau dan menyetujui.
- Tugas tersimpan di `public.upgrade_daily_tasks`.
- Setiap baris dimiliki satu pengguna dan dilindungi RLS.
- Tugas yang cocok dengan kebiasaan ditautkan melalui `source_type/source_id`; centang tugas tersebut juga memperbarui log kebiasaan.
- Modul Habit, Program, Kalender, Food Log, dan Keuangan tetap tersedia secara mandiri.
- Kunci Gemini hanya dibaca server melalui `GEMINI_API_KEY`.

## API
POST `/api/food-log` dengan `action: "upgrade_daily_planner"`. Dispatcher meneruskan permintaan ke `lib/upgrade-planner.js`; hasilnya hanya draft, lalu klien menyimpan setelah persetujuan pengguna.
