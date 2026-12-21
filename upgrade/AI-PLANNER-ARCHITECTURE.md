# upgrade.id AI Command Center

Modul AI planner dikembangkan terpisah dari Food Log dan modul Personal Journal lainnya.

## Struktur
- `api/upgrade-assistant/index.js`: endpoint khusus AI Assistant.
- `lib/upgrade-planner.js`: parsing aktivitas bebas menjadi draft tugas terstruktur.
- `supabase/migrations/20261221000100_upgrade_daily_planner.sql`: tabel planner dan RLS.
- `upgrade/`: antarmuka upgrade.id (integrasi UI dilakukan bertahap).

## Prinsip data
- AI hanya membuat draft; tidak menyimpan tugas tanpa konfirmasi pengguna.
- Tugas harian disimpan di `public.upgrade_daily_tasks`.
- Setiap baris dimiliki satu user dan dilindungi RLS.
- Modul Habit, Program, Kalender, Food Log, dan Keuangan tetap berdiri sendiri.
- Kunci Gemini hanya dibaca server melalui `GEMINI_API_KEY`.

## API
POST `/api/upgrade-assistant`
```json
{
  "action": "parse_daily_plan",
  "consent": true,
  "task_date": "2026-12-21",
  "text": "Sudah dhuha, belajar UTBK belum selesai...",
}
```

Endpoint hanya mengembalikan draft; klien menyimpan setelah pengguna meninjau dan menyetujui.
