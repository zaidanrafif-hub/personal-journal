'use strict';
/* Mesin rapor kesehatan: menilai 8 komponen dari catatan makan dan catatan harian (tidur, aktivitas, air, keluhan).
   Semua skor dihitung dengan aturan di sini, bukan AI. AI (jika nanti dipakai) hanya boleh menerima angka ini.
   Target bawaan diambil dari contoh rapor; pemilik akun bisa mengubahnya dari admin. */

const { ApiError } = require('./errors');

const TARGET_LIMITS = { veg_portions: [1, 10], sweet_max: [0, 2], fried_max: [0, 2], protein_kinds: [1, 10], sleep_min: [0, 12], sleep_max: [0, 14], activity_days: [0, 7], water_l: [0.5, 6] };

/* Validasi target dari pengguna. Batasnya sama dengan fungsi database rapor_targets_save. */
function cleanTargets(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Target tidak valid.');
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    const lim = TARGET_LIMITS[k];
    if (!lim) throw new ApiError(400, `Target tidak dikenal: ${k}`);
    const n = Number(v);
    if (v === '' || v === null || v === undefined || !Number.isFinite(n)) throw new ApiError(400, `Target ${k} harus angka.`);
    if (n < lim[0] || n > lim[1]) throw new ApiError(400, `Target ${k} harus antara ${lim[0]} dan ${lim[1]}.`);
    out[k] = Math.round(n * 10) / 10;
  }
  return out;
}

const DEFAULT_TARGETS = { veg_portions: 3, sweet_max: 2, fried_max: 1, protein_kinds: 3, sleep_min: 7, sleep_max: 9, activity_days: 5, water_l: 2 };

const RX = {
  veg: /sayur|buncis|brokoli|brokoly|kangkung|bayam|timun|tomat|wortel|\bkol\b|selada|lalap|terong|labu|toge|jamur|pakcoy|buah|pisang|pepaya|melon|semangka|mangga|apel|jeruk|anggur|nanas|jambu|alpukat|salak|kiwi|stroberi|strawberry|\bpir\b/i,
  sweet: /\bjus\b|es teh|teh manis|kopi manis|susu kental|cokelat|coklat|\bkue\b|cake|cheese ?cake|es krim|donat|donut|permen|soda|sirup|es buah|minuman manis|boba|bubble tea|strawberry lemonade|lemonade/i,
  fried: /goreng|nugget|sosis|bakso|burger|corn ?dog|red ?dog|kerupuk|keripik|risol|martabak|dimsum|mie instan|indomie|seblak/i,
  protein: {
    telur: /telur/i, ayam: /ayam/i, ikan: /ikan|lele|nila|bandeng|gurame|tongkol|salmon|tuna|sarden/i,
    daging: /daging|sapi|kambing|rendang|empal|\biga\b/i, tahu_tempe: /tahu|tempe|tempeh/i,
    seafood: /cumi|udang|kerang|bekicot|kepiting|sotong/i, jeroan: /usus|\bhati\b|\bati\b|otak|paru/i,
  },
};

const LABEL = {
  veg: 'Sayur & buah', protein: 'Protein & variasi', sweet: 'Gula & minuman manis', fried: 'Makanan olahan & gorengan',
  regular: 'Keteraturan makan', sleep: 'Tidur', activity: 'Aktivitas fisik', water: 'Air minum',
};
const ORDER = ['veg', 'protein', 'sweet', 'fried', 'regular', 'sleep', 'activity', 'water'];
const FOCUS_TIP = {
  veg: 'tambah satu porsi sayur atau buah di tiap makan',
  protein: 'pilih lauk yang lebih beragam, misalnya telur, tempe, atau ikan',
  sweet: 'batasi minuman dan camilan manis, terutama di luar hari khusus',
  fried: 'ganti gorengan dengan rebus atau panggang beberapa hari dalam seminggu',
  regular: 'usahakan sarapan, makan siang, dan makan malam setiap hari',
  sleep: 'geser jam tidur ke waktu yang lebih tetap',
  activity: 'mulai dengan jalan kaki ringan beberapa kali dalam seminggu',
  water: 'bawa botol air dan minum sedikit-sedikit sepanjang hari',
};

function classify(name) {
  const n = String(name || '').toLowerCase();
  const sweet = RX.sweet.test(n);
  return {
    sweet,
    veg: !sweet && RX.veg.test(n),
    fried: RX.fried.test(n),
    proteins: Object.entries(RX.protein).filter(([, rx]) => rx.test(n)).map(([k]) => k),
  };
}

// "00.20", "00:20", "15.5". Menit satu digit (15.5) dianggap puluhan menit dan ditandai tidak jelas.
function timeToMin(t) {
  const m = /^(\d{1,2})[.:](\d{1,2})$/.exec(String(t).trim());
  if (!m) return null;
  const hh = +m[1]; let mm = +m[2], unclear = false;
  if (m[2].length === 1) { mm *= 10; unclear = true; }
  if (hh > 24 || mm > 59) return null;
  return { min: hh * 60 + mm, unclear };
}

// "00.20-04.00" atau "09.00-10.10/15.5-16.30" -> total menit tidur.
// Jarak dalam km dari catatan olahraga, misalnya "lari ±4,24 km" -> 4.24. Tidak ada -> null.
function parseKm(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*km\b/i.exec(String(text || ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseSleep(text) {
  let minutes = 0, unclear = false, segments = 0;
  String(text || '').split(/[\/,;]|\bdan\b/).forEach(part => {
    const m = /(\d{1,2}[.:]\d{1,2})\s*[-–]\s*(\d{1,2}[.:]\d{1,2})/.exec(part);
    if (!m) return;
    const a = timeToMin(m[1]), b = timeToMin(m[2]);
    if (!a || !b) { unclear = true; return; }
    unclear = unclear || a.unclear || b.unclear;
    let d = b.min - a.min; if (d < 0) d += 1440;
    if (d > 0 && d <= 16 * 60) { minutes += d; segments++; }
  });
  return { minutes, segments, unclear };
}

function dateRange(from, to) {
  const out = []; const d = new Date(from + 'T00:00:00Z'), end = new Date(to + 'T00:00:00Z');
  for (; d <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

const round1 = n => Math.round(n * 10) / 10;
// Isi air di form harian dihitung per gelas. Anggap 1 gelas = 0,25 liter.
const GELAS_L = 0.25;
const filled = v => v !== null && v !== undefined && v !== '';
// Sayur & buah dari form harian dihitung per jenis yang ditulis (dipisah koma, titik koma, baris baru, '+', atau 'dan').
function parseVeg(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  return s.split(/[,;\n+]|\bdan\b/i).map(x => x.trim()).filter(Boolean).length;
}
const statusOf = s => (s >= 4 ? 'Bagus' : s === 3 ? 'Cukup' : 'Waspada');

/* Skor satu kolom gizi tambahan dari rata-rata harian dan targetnya (min = minimal, max = maksimal). */
function scoreNutrient(avg, target, kind) {
  if (avg == null || target == null || !kind) return null;
  if (target === 0) return kind === 'max' ? (avg === 0 ? 5 : 2) : (avg > 0 ? 5 : 1);
  const r = avg / target;
  if (kind === 'min') return r >= 1 ? 5 : r >= 0.8 ? 4 : r >= 0.6 ? 3 : r >= 0.4 ? 2 : 1;
  return r <= 1 ? 5 : r <= 1.2 ? 4 : r <= 1.5 ? 3 : r <= 2 ? 2 : 1;
}

function buildRapor({ from, to, items = [], daily = [], targets = {}, nutrients = [] }) {
  const T = { ...DEFAULT_TARGETS, ...targets };
  const days = dateRange(from, to), nDays = days.length;
  const byDay = Object.fromEntries(days.map(d => [d, { meals: new Set(), veg: 0, sweet: 0, fried: 0, kinds: new Set(), items: 0 }]));
  for (const it of items) {
    const d = byDay[it.date]; if (!d) continue;
    const c = classify(it.food_name);
    d.items++; d.meals.add(it.meal_type);
    if (c.veg) d.veg++;
    if (c.sweet) d.sweet++;
    if (c.fried) d.fried++;
    c.proteins.forEach(k => d.kinds.add(k));
  }
  const foodDays = days.filter(d => byDay[d].items > 0);
  const avg = key => foodDays.length ? foodDays.reduce((s, d) => s + byDay[d][key], 0) / foodDays.length : null;

  const dl = daily.filter(x => days.includes(x.date));
  const sleep = dl.map(x => ({ date: x.date, ...parseSleep(x.sleep_night), nap: parseSleep(x.sleep_nap) }))
    .map(x => ({ ...x, total: x.minutes + x.nap.minutes, unclear: x.unclear || x.nap.unclear }))
    .filter(x => x.total > 0);
  const sleepAvg = sleep.length ? sleep.reduce((s, x) => s + x.total, 0) / sleep.length / 60 : null;
  const activityDays = dl.filter(x => String(x.activity || '').trim()).length;
  const waterVals = dl.filter(x => filled(x.water_l)).map(x => Number(x.water_l)).filter(v => Number.isFinite(v) && v >= 0);
  const waterAvg = waterVals.length ? waterVals.reduce((s, v) => s + v, 0) / waterVals.length : null;
  const fullDays = days.filter(d => ['breakfast', 'lunch', 'dinner'].every(m => byDay[d].meals.has(m))).length;
  const kindsAvg = foodDays.length ? foodDays.reduce((s, d) => s + byDay[d].kinds.size, 0) / foodDays.length : null;
  const kindSet = [...new Set(foodDays.flatMap(d => [...byDay[d].kinds]))];

  const C = {};
  const put = (id, value, score, note) => { C[id] = { id, label: LABEL[id], value: value === null ? null : round1(value), score, status: score == null ? null : statusOf(score), note }; };

  const vegDaily = dl.filter(x => filled(x.veg_count)).map(x => Number(x.veg_count)).filter(n => Number.isFinite(n) && n >= 0);
  const v = vegDaily.length ? vegDaily.reduce((a, b) => a + b, 0) / vegDaily.length : avg('veg');
  put('veg', v, v == null ? null : v >= T.veg_portions ? 5 : v >= 0.75 * T.veg_portions ? 4 : v >= 0.5 * T.veg_portions ? 3 : 2,
    v == null ? 'Belum ada catatan makan.' : `${vegDaily.length ? 'Dari form harian' : 'Dari catatan makan'}: rata-rata ${round1(v)} ${vegDaily.length ? 'jenis' : 'porsi'} sayur dan buah per hari (target ${T.veg_portions}).`);

  const k = kindsAvg;
  put('protein', k, k == null ? null : k >= T.protein_kinds ? 5 : k >= 2 ? 4 : k >= 1 ? 3 : 2,
    k == null ? 'Belum ada catatan makan.' : `Rata-rata ${round1(k)} jenis protein per hari (target ${T.protein_kinds}).${kindSet.length ? ' Sumber yang tercatat: ' + kindSet.join(', ') + '.' : ''}`);

  // Minuman manis dari tulisan minuman harian, dan gorengan dari form harian (0 tidak, 1 sedikit, 2 banyak); kalau tidak ada, dari catatan makan.
  const gulaVals = dl.filter(x => Number.isFinite(x.sugar)).map(x => x.sugar);
  const goreVals = dl.filter(x => filled(x.gorengan)).map(x => Number(x.gorengan)).filter(v => Number.isFinite(v) && v >= 0 && v <= 2);
  const sw = gulaVals.length ? gulaVals.reduce((a, b) => a + b, 0) / gulaVals.length : avg('sweet');
  put('sweet', sw, sw == null ? null : sw <= 1 ? 5 : sw <= T.sweet_max ? 4 : sw <= 3 ? 3 : 2,
    gulaVals.length ? `Dari minuman yang dicatat: rata-rata ${round1(sw)} (0 tidak, 1 sedikit, 2 banyak minuman manis per hari).` : sw == null ? 'Belum ada catatan makan.' : `Rata-rata ${round1(sw)} minuman atau camilan manis per hari (batas ${T.sweet_max}).`);

  const fr = goreVals.length ? goreVals.reduce((a, b) => a + b, 0) / goreVals.length : avg('fried');
  put('fried', fr, fr == null ? null : fr <= 0.5 ? 5 : fr <= T.fried_max ? 4 : fr <= 2 ? 3 : 2,
    goreVals.length ? `Dari form harian: rata-rata ${round1(fr)} (0 tidak, 1 sedikit, 2 banyak).` : fr == null ? 'Belum ada catatan makan.' : `Rata-rata ${round1(fr)} makanan olahan atau gorengan per hari (batas ${T.fried_max}).`);

  const ratio = nDays ? fullDays / nDays : 0;
  put('regular', foodDays.length ? ratio * 100 : null, foodDays.length ? 1 + Math.round(4 * ratio) : null,
    foodDays.length ? `Makan lengkap (sarapan, siang, malam) di ${fullDays} dari ${nDays} hari.` : 'Belum ada catatan makan.');

  const unclearSleep = sleep.some(x => x.unclear);
  put('sleep', sleepAvg, sleepAvg == null ? null : (sleepAvg >= T.sleep_min && sleepAvg <= T.sleep_max) ? 5
      : Math.min(Math.abs(sleepAvg - (sleepAvg < T.sleep_min ? T.sleep_min : T.sleep_max))) <= 0.5 ? 4
      : Math.abs(sleepAvg - (sleepAvg < T.sleep_min ? T.sleep_min : T.sleep_max)) <= 1.5 ? 3 : 2,
    sleepAvg == null ? 'Belum ada catatan tidur.' : `Rata-rata tidur ${round1(sleepAvg)} jam (target ${T.sleep_min}-${T.sleep_max} jam).${unclearSleep ? ' Sebagian jam tidur tidak jelas formatnya, cek penulisannya.' : ''}`);

  put('activity', activityDays, dl.length ? (activityDays >= T.activity_days ? 5 : activityDays >= T.activity_days - 1 ? 4 : activityDays >= T.activity_days - 2 ? 3 : activityDays >= 1 ? 2 : 1) : null,
    dl.length ? `Aktivitas tercatat di ${activityDays} dari ${nDays} hari (target ${T.activity_days} hari).` : 'Belum ada catatan aktivitas.');

  put('water', waterAvg, waterAvg == null ? null : waterAvg >= T.water_l ? 5 : waterAvg >= T.water_l * 0.75 ? 4 : waterAvg >= T.water_l * 0.5 ? 3 : waterAvg > 0 ? 2 : 1,
    waterAvg == null ? 'Belum ada catatan air minum.' : `Rata-rata minum ${round1(waterAvg)} liter per hari (target ${T.water_l} liter).`);

  // Kolom gizi tambahan yang punya target dari admin ikut dinilai.
  for (const n of nutrients) {
    const id = 'nut_' + n.key;
    const score = scoreNutrient(n.avg, n.target, n.kind);
    const unit = n.unit ? ' ' + n.unit : '';
    const note = n.avg == null ? 'Belum ada catatan makan.'
      : `Rata-rata ${round1(n.avg)}${unit} per hari makan (target ${n.kind === 'min' ? 'minimal' : 'maksimal'} ${n.target}${unit}).`;
    C[id] = { id, label: n.label, value: n.avg == null ? null : round1(n.avg), score, status: score == null ? null : statusOf(score), note };
  }
  const ids = [...ORDER, ...nutrients.map(n => 'nut_' + n.key).filter(id => C[id])];
  const components = ids.map(id => C[id]);
  const scored = components.filter(c => c.score != null);
  // Rata-rata keseluruhan hanya dari 8 komponen lama, supaya skor yang sudah ada tidak berubah.
  // Zat gizi tambahan tetap tampil dan dinilai sendiri.
  const coreScored = ORDER.map(id => C[id]).filter(c => c && c.score != null);
  const overall = coreScored.length ? round1(coreScored.reduce((s, c) => s + c.score, 0) / coreScored.length) : null;
  const highlights = scored.filter(c => c.score >= 4).map(c => c.label);
  const focus = [...scored].sort((a, b) => a.score - b.score || ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).slice(0, 2)
    .filter(c => c.score <= 3).map(c => ({ label: c.label, tip: FOCUS_TIP[c.id] || `perhatikan ${c.label.toLowerCase()} di makan berikutnya` }));

  const notes = {
    keluhan: dl.filter(x => String(x.complaint || '').trim()).map(x => ({ date: x.date, text: String(x.complaint).trim().slice(0, 300) })),
    catatan: dl.filter(x => String(x.notes || '').trim()).map(x => ({ date: x.date, text: String(x.notes).trim().slice(0, 300) })),
  };
  // Olahraga yang tercatat per hari, dengan jarak (km) kalau ada di catatan. Hanya membaca; skor tidak berubah.
  const activities = dl.filter(x => String(x.activity || '').trim()).map(x => ({ date: x.date, text: String(x.activity).trim().slice(0, 200), km: parseKm(x.activity) }));
  const activityKm = Math.round(activities.reduce((n, a) => n + (a.km || 0), 0) * 100) / 100;
  const dataNotes = [];
  if (!foodDays.length) dataNotes.push('Belum ada catatan makan pada periode ini.');
  if (!dl.length) dataNotes.push('Belum ada catatan harian (tidur, aktivitas, air) pada periode ini.');
  if (unclearSleep) dataNotes.push('Format jam tidur sebagian tidak jelas, misalnya "15.5". Dihitung sebagai menit puluhan.');

  return {
    period: { from, to, days: nDays },
    coverage: { food_days: foodDays.length, daily_days: dl.length },
    components, overall, status: overall == null ? null : statusOf(Math.round(overall)),
    highlights, focus, notes, data_notes: dataNotes,
    activities, activity_km: activityKm,
  };
}

module.exports = { buildRapor, classify, parseSleep, parseKm, parseVeg, timeToMin, dateRange, DEFAULT_TARGETS, TARGET_LIMITS, cleanTargets, LABEL, ORDER, GELAS_L };
