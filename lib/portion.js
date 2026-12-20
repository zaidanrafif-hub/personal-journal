'use strict';
/* Fungsi murni (tanpa jaringan): baca porsi, skala gizi, normalisasi item, pencocokan nama, waktu makan. */
const { MEALS } = require('./validate');

const UNIT_RE = 'piring|mangkuk|mangkok|gelas|porsi|potong|buah|butir|bungkus|botol|cangkir|sendok|lembar|biji|iris|kotak|tusuk|kaleng|centong|genggam|sachet|cup|bowl|plate|glass|slice|piece|gram|gr|kg|ml|liter|g|l';
const UNIT_ALIAS = { mangkok: 'mangkuk', gr: 'gram', g: 'gram', l: 'liter', cup: 'gelas', glass: 'gelas', bowl: 'mangkuk', plate: 'piring', slice: 'iris', piece: 'buah' };
const WORD_NUM = { setengah: 0.5, seperempat: 0.25, sepertiga: 1 / 3, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11 };

const normUnit = u => { u = String(u || '').toLowerCase(); return u ? (UNIT_ALIAS[u] || u) : null; };
const okQty = q => (Number.isFinite(q) && q > 0 && q <= 5000 ? q : null);

/** "setengah piring" -> {qty:0.5, unit:'piring'}; "2 lembar" -> {qty:2, unit:'lembar'}; "1,5 gelas" -> {1.5,'gelas'} */
function parsePortion(text) {
  if (text === null || text === undefined) return null;
  const s = String(text).toLowerCase().trim().replace(/(\d),(\d)/g, '$1.$2');
  if (!s) return null;
  const unitAfter = rest => { const u = rest.match(new RegExp('^\\s*(' + UNIT_RE + ')\\b')); return u ? normUnit(u[1]) : null; };
  let m;
  if ((m = s.match(new RegExp('^se(' + UNIT_RE + ')\\b')))) return { qty: 1, unit: normUnit(m[1]) };
  if ((m = s.match(/^(setengah|seperempat|sepertiga|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas)\b(.*)$/))) {
    return { qty: okQty(WORD_NUM[m[1]]), unit: unitAfter(m[2]) };
  }
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)(.*)$/)) && +m[3]) return { qty: okQty(+m[1] + (+m[2]) / (+m[3])), unit: unitAfter(m[4]) };
  if ((m = s.match(/^(\d+)\/(\d+)(.*)$/)) && +m[2]) return { qty: okQty((+m[1]) / (+m[2])), unit: unitAfter(m[3]) };
  if ((m = s.match(/^(\d+(?:\.\d+)?)(.*)$/))) return { qty: okQty(parseFloat(m[1])), unit: unitAfter(m[2]) };
  if ((m = s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*(' + UNIT_RE + ')\\b')))) return { qty: okQty(parseFloat(m[1])), unit: normUnit(m[2]) };
  return null;
}

function formatQty(q) {
  if (q === 0.5) return 'setengah';
  if (q === 0.25) return 'seperempat';
  return String(Math.round(q * 100) / 100).replace('.', ',');
}
const formatPortion = (qty, unit) => (formatQty(qty) + (unit ? ' ' + unit : '')).slice(0, 60);

const clean = (v, max) => {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  return String(v).replace(/\s+/g, ' ').trim().slice(0, max);
};
const num = (v, min, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
};
const round1 = n => (n === null ? null : Math.round(n * 10) / 10);

/** Rapikan satu item dari sumber mana pun (AI, form, API). Mengembalikan null jika tidak punya nama. */
function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = clean(raw.food_name ?? raw.name, 120);
  if (!name) return null;
  const portion = clean(raw.portion, 60) || null;
  let qty = num(raw.qty, 0.01, 5000);
  let unit = clean(raw.unit, 20).toLowerCase() || null;
  if (unit) unit = normUnit(unit);
  if (portion && qty === null) {
    const p = parsePortion(portion);
    if (p && p.qty) { qty = p.qty; unit = unit || p.unit; }
  }
  const cal = num(raw.calories ?? raw.estimated_calories, 0, 20000);
  return {
    food_name: name,
    portion,
    qty,
    unit,
    calories: cal === null ? 0 : Math.round(cal),
    protein: round1(num(raw.protein, 0, 2000)),
    carbs: round1(num(raw.carbs, 0, 2000)),
    fat: round1(num(raw.fat, 0, 2000)),
    notes: clean(raw.notes, 200) || null,
    needs_review: raw.needs_review === true || cal === null,
    missing_calories: cal === null,
    nutrients: cleanNutrients(raw.nutrients),
  };
}

/* Kolom gizi tambahan dari pengguna atau tabel: kunci huruf kecil, nilai angka wajar, paling banyak 30. */
function cleanNutrients(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, val] of Object.entries(v).slice(0, 30)) {
    if (!/^[a-z][a-z0-9_]{1,31}$/.test(k)) continue;
    const n = Number(val);
    if (val === '' || val === null || !Number.isFinite(n) || n < 0 || n > 100000) continue;
    out[k] = Math.round(n * 100) / 100;
  }
  return out;
}

/** Hanya kolom yang ada di tabel food_items. */
function toDbItem(it, sortOrder = 0) {
  return {
    food_name: it.food_name, portion: it.portion, qty: it.qty, unit: it.unit,
    calories: it.calories, protein: it.protein, carbs: it.carbs, fat: it.fat,
    notes: it.notes, needs_review: !!it.needs_review, sort_order: sortOrder,
    nutrients: it.nutrients || {},
  };
}

function totals(items) {
  const t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const i of items || []) {
    t.calories += Number(i.calories) || 0;
    t.protein += Number(i.protein) || 0;
    t.carbs += Number(i.carbs) || 0;
    t.fat += Number(i.fat) || 0;
  }
  const out = { calories: Math.round(t.calories), protein: round1(t.protein), carbs: round1(t.carbs), fat: round1(t.fat) };
  const ext = {};
  for (const i of items || []) for (const [k, v] of Object.entries(i.nutrients || {})) ext[k] = (ext[k] || 0) + (Number(v) || 0);
  if (Object.keys(ext).length) out.nutrients = Object.fromEntries(Object.entries(ext).map(([k, v]) => [k, round1(v)]));
  return out;
}

/** Skala gizi saat porsi berubah. Null jika tidak bisa dihitung pasti (satuan beda / tidak ada angka). */
function scaleForPortion(item, newPortionText) {
  const nw = parsePortion(newPortionText);
  if (!nw || !nw.qty) return null;
  const old = Number(item.qty) > 0 ? { qty: Number(item.qty), unit: item.unit || null } : parsePortion(item.portion);
  if (!old || !old.qty) return null;
  if (old.unit && nw.unit && normUnit(old.unit) !== normUnit(nw.unit)) return null;
  const factor = nw.qty / old.qty;
  const unit = nw.unit || old.unit || null;
  const sc = n => (n === null || n === undefined ? null : Math.round(Number(n) * factor * 10) / 10);
  const text = clean(newPortionText, 60);
  return {
    factor, qty: nw.qty, unit,
    portion: nw.unit ? text : formatPortion(nw.qty, unit),
    calories: Math.round(Number(item.calories || 0) * factor),
    protein: sc(item.protein), carbs: sc(item.carbs), fat: sc(item.fat),
  };
}

const STOP = new Set(['yang', 'tadi', 'itu', 'nya', 'saja', 'aja', 'di', 'ke', 'dari', 'untuk', 'dong', 'deh', 'ya', 'sih', 'tolong', 'hapus', 'ubah', 'ganti', 'tambah', 'tambahin', 'makan', 'siang', 'malam', 'pagi', 'sarapan', 'camilan', 'snack', 'item', 'kemarin', 'hari', 'ini', 'jadi', 'dan', 'sama']);
const tokens = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(t => t && !STOP.has(t));

/** Skor kemiripan nama makanan dengan kata kunci (0 = tidak cocok). */
function scoreName(query, name) {
  const q = tokens(query), n = tokens(name);
  if (!q.length || !n.length) return 0;
  const qj = q.join(''), nj = n.join('');
  if (qj === nj) return 4;
  if (nj.includes(qj) || qj.includes(nj)) return 3;
  const ns = new Set(n);
  const overlap = q.filter(t => ns.has(t) || [...ns].some(x => x.length > 3 && t.length > 3 && (x.includes(t) || t.includes(x)))).length / q.length;
  return overlap >= 0.5 ? 1 + overlap : 0;
}

/** 04-09 sarapan, 10-14 makan siang, 15-17 camilan, 18-22 makan malam, selain itu camilan. */
function mealFromHour(h) {
  if (h >= 4 && h < 10) return 'breakfast';
  if (h >= 10 && h < 15) return 'lunch';
  if (h >= 15 && h < 18) return 'snack';
  if (h >= 18 && h < 23) return 'dinner';
  return 'snack';
}

function nowInTz(tz = 'Asia/Jakarta', d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'long' }).formatToParts(d);
  const g = t => (parts.find(p => p.type === t) || {}).value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: +g('hour'), minute: +g('minute'), weekday: g('weekday') };
}

/** Angka yang ditulis SETELAH nama makanan di teks asli ("telur dua" = 2 butir, "es teh 3 botol" = 3 botol).
 *  Hanya mengisi kalau teks memang menyebut angka itu. */
const NUM_TOKEN = '(\\d+(?:[.,]\\d+)?|' + Object.keys(WORD_NUM).join('|') + ')';
function countAfterName(text, foodName) {
  if (typeof text !== 'string' || typeof foodName !== 'string') return null;
  const t = text.toLowerCase();
  const words = foodName.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
  for (const w of words) {
    const re = new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+' + NUM_TOKEN + '(?:\\s*(' + UNIT_RE + ')\\b)?', 'i');
    const m = t.match(re);
    if (!m) continue;
    const raw = m[1].replace(',', '.');
    const qty = /^\d/.test(raw) ? okQty(parseFloat(raw)) : okQty(WORD_NUM[raw]);
    if (!qty) continue;
    return { qty, unit: m[2] ? normUnit(m[2]) : null };
  }
  return null;
}

/** Isi qty dan porsi item dari angka yang ditulis di teks asli. Mengubah array items di tempat. */
function fillCountsFromText(items, text) {
  for (const it of items || []) {
    const c = countAfterName(text, it.food_name);
    if (!c) continue;
    it.qty = c.qty;
    it.unit = c.unit || it.unit || null;
    it.portion = formatPortion(c.qty, it.unit);
  }
  return items;
}

module.exports = { UNIT_RE, MEALS, parsePortion, formatPortion, normalizeItem, toDbItem, totals, scaleForPortion, scoreName, mealFromHour, nowInTz, clean, num, normUnit, cleanNutrients, countAfterName, fillCountsFromText };
