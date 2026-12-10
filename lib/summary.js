'use strict';
/* Ringkasan mingguan dan bulanan Food Log.
   Angka dihitung dari data (tanpa AI). AI hanya menulis kalimat ringkasan dari angka itu,
   tidak diberi catatan bebas. Kalau AI tidak aktif atau gagal, dipakai teks dari angka saja. */
const { ApiError } = require('./errors');
const ai = require('./ai');

const DEFAULT_TARGET_KCAL = 2000;
const MEALS = { breakfast: 'Sarapan', lunch: 'Makan siang', dinner: 'Makan malam', snack: 'Camilan' };

/* Tanggal "YYYY-MM-DD" di zona Asia/Jakarta (WIB). */
function jakartaToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const g = t => parts.find(p => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

const addDays = (ymd, n) => {
  const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = ymd => new Date(ymd + 'T00:00:00Z').getUTCDay(); // 0 = Minggu, 1 = Senin

/* Periode yang sudah selesai, relatif terhadap tanggal hari ini (WIB).
   Mingguan: Senin sampai Minggu sebelumnya. Bulanan: bulan sebelumnya. */
function periodFor(type, today) {
  if (type === 'week') {
    const back = weekday(today) === 0 ? 7 : weekday(today); // dari Senin ini mundur ke Senin sebelumnya
    const thisMonday = addDays(today, -(back - 1));
    return { type, start: addDays(thisMonday, -7), end: addDays(thisMonday, -1) };
  }
  if (type === 'month') {
    const [y, m] = today.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 2, 1)); // awal bulan sebelumnya
    const start = first.toISOString().slice(0, 10);
    const last = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10); // hari terakhir bulan sebelumnya
    return { type, start, end: last };
  }
  throw new ApiError(400, 'Jenis ringkasan harus week atau month.');
}

/* Periode yang sedang berjalan, dari awal minggu (Senin) atau awal bulan sampai hari ini. */
function currentPeriod(type, today) {
  if (type === 'week') {
    const back = weekday(today) === 0 ? 7 : weekday(today);
    return { type, start: addDays(today, -(back - 1)), end: today };
  }
  if (type === 'month') return { type, start: today.slice(0, 8) + '01', end: today };
  throw new ApiError(400, 'Jenis ringkasan harus week atau month.');
}

const round = (n, d = 0) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;

/* logs: [{ date, meal_type, food_items: [{ food_name, calories, protein, carbs, fat }] }] */
function computeStats(logs, { targetKcal = DEFAULT_TARGET_KCAL } = {}) {
  const byDay = new Map();
  const byMeal = {}; const foods = new Map();
  let kcal = 0, protein = 0, carbs = 0, fat = 0, items = 0;
  for (const log of logs || []) {
    for (const it of log.food_items || []) {
      const k = Number(it.calories) || 0;
      kcal += k; protein += Number(it.protein) || 0; carbs += Number(it.carbs) || 0; fat += Number(it.fat) || 0; items++;
      byDay.set(log.date, (byDay.get(log.date) || 0) + k);
      byMeal[log.meal_type] = (byMeal[log.meal_type] || 0) + k;
      const name = String(it.food_name || '').trim().toLowerCase();
      if (name) foods.set(name, (foods.get(name) || 0) + 1);
    }
  }
  const daysLogged = [...byDay.keys()].length;
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, k]) => ({ date, kcal: Math.round(k) }));
  const onTarget = days.filter(d => d.kcal >= targetKcal * 0.9 && d.kcal <= targetKcal * 1.1).length;
  const over = days.filter(d => d.kcal > targetKcal * 1.1).length;
  const under = days.filter(d => d.kcal < targetKcal * 0.9).length;
  return {
    days_logged: daysLogged,
    items,
    total_kcal: Math.round(kcal),
    avg_kcal_per_day: daysLogged ? Math.round(kcal / daysLogged) : 0,
    target_kcal: targetKcal,
    days_on_target: onTarget,
    days_over_target: over,
    days_under_target: under,
    protein_g: round(protein), carbs_g: round(carbs), fat_g: round(fat),
    by_meal: Object.fromEntries(Object.entries(byMeal).map(([k, v]) => [k, Math.round(v)])),
    top_foods: [...foods.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count })),
    days,
  };
}

/* Teks ringkasan dari angka saja. Dipakai jika AI tidak aktif. */
function plainText(type, period, s) {
  const label = type === 'week' ? 'minggu ini' : 'bulan ini';
  if (!s.days_logged) return `Belum ada catatan makan pada periode ini.`;
  const lines = [
    `Ada ${s.days_logged} hari dengan catatan makan, rata-rata ${s.avg_kcal_per_day} kkal per hari (target ${s.target_kcal} kkal).`,
    `${s.days_on_target} hari sesuai target, ${s.days_over_target} hari melebihi, ${s.days_under_target} hari di bawah.`,
  ];
  if (s.top_foods.length) lines.push(`Makanan yang paling sering dicatat: ${s.top_foods.slice(0, 3).map(f => f.name).join(', ')}.`);
  return lines.join(' ');
}

const SUMMARY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    highlights: { type: 'ARRAY', items: { type: 'STRING' } },
    suggestions: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['summary'],
};

/* Menyusun teks dengan AI dari angka saja. Mengembalikan { text, highlights, suggestions, source }. */
async function summarize({ type, period, stats }) {
  const base = { text: plainText(type, period, stats), highlights: [], suggestions: [], source: 'angka' };
  if (!stats.days_logged || !ai.configured()) return base;
  const system = 'Kamu asisten gizi yang ramah. Tulis ringkasan pola makan dalam bahasa Indonesia yang hangat dan tidak menghakimi. Pakai hanya angka yang diberikan, jangan mengarang. Balas HANYA JSON sesuai skema.';
  const parts = [{ text: `Jenis: ${type === 'week' ? 'mingguan' : 'bulanan'}\nPeriode: ${period.start} s.d. ${period.end}\nData:\n${JSON.stringify({
    hari_tercatat: stats.days_logged, rata_rata_kkal: stats.avg_kcal_per_day, target_kkal: stats.target_kcal,
    hari_sesuai_target: stats.days_on_target, hari_melebihi: stats.days_over_target, hari_kurang: stats.days_under_target,
    protein_g: stats.protein_g, karbo_g: stats.carbs_g, lemak_g: stats.fat_g,
    per_waktu_makan: Object.fromEntries(Object.entries(stats.by_meal).map(([k, v]) => [MEALS[k] || k, v])),
    makanan_sering: stats.top_foods,
  })}` }];
  try {
    const r = await ai.callGemini({ system, parts, schema: SUMMARY_SCHEMA, timeoutMs: 20000 });
    const text = String(r.summary || '').trim();
    if (!text) return base;
    return {
      text: text.slice(0, 1200),
      highlights: (r.highlights || []).slice(0, 5).map(x => String(x).slice(0, 200)),
      suggestions: (r.suggestions || []).slice(0, 5).map(x => String(x).slice(0, 200)),
      source: 'ai',
    };
  } catch (e) {
    return base; // AI gagal: tetap ada ringkasan dari angka
  }
}

module.exports = { jakartaToday, periodFor, currentPeriod, computeStats, plainText, summarize, DEFAULT_TARGET_KCAL };
