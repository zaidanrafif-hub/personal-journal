'use strict';
/* Pembaca pesan TANPA AI: memecah kalimat biasa ("sarapan nasi goreng 1 piring, es teh") menjadi item,
   dan mengenali perintah sederhana (tambah, hapus, ubah ... jadi ...).
   Hasilnya berbentuk sama dengan ai.interpret, jadi bot WhatsApp dan API memakainya dengan cara yang sama.
   Angka gizi TIDAK dihitung di sini; itu tugas fillMissing (lib/foodlog.js) lewat tabel gizi bawaan. */
const P = require('./portion');
const N = require('./nutridb');
const { addDays } = require('./validate');

const MEAL_RES = [
  ['breakfast', /\b(sarapan|makan pagi)\b/],
  ['lunch', /\b(makan siang)\b/],
  ['dinner', /\b(makan malam|makan malem)\b/],
  ['snack', /\b(camilan|ngemil|nyemil|makan sore)\b/],
];
const MEAL_WORD = 'sarapan|makan pagi|makan siang|makan malam|makan malem|camilan|ngemil|nyemil|makan sore';
const FILLERS = /\b(tadi|barusan|baru saja|baru aja|baru|habis|abis|aku|saya|gue|gw|nih|dong|deh|ya|sih|tolong|catat(?:in|kan)?|makan|minum|ngopi|jajan|santap|pagi|siang|malam|malem|sore|hari ini|kemarin|kemaren|semalam)\b/g;
const SPLIT = /\s*(?:,|;|\n|\+|&|\/|\bdan\b|\bsama\b|\bplus\b|\bdengan\b|\bserta\b)\s*/;
const NUM_WORDS = 'setengah|seperempat|sepertiga|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas';

const mealOf = s => { for (const [m, re] of MEAL_RES) if (re.test(s)) return m; return null; };
const titleCase = s => s.replace(/\b[a-z]/g, c => c.toUpperCase());

function dateOf(s, today) {
  if (/\b(kemarin|kemaren)\b/.test(s)) return addDays(today, -1);
  return null;
}

/** "nasi goreng 1 piring" -> { name: 'nasi goreng', portion: '1 piring' }. Angka tanpa satuan ("2 telur") ikut jadi porsi. */
function parseChunk(raw) {
  const s = String(raw).toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)(gram|gr|g|kg|ml|l|liter)\b/g, '$1 $2');
  const toks = s.split(/\s+/).filter(Boolean);
  const UNIT = new RegExp('^(' + P.UNIT_RE + ')$');
  const SE = new RegExp('^se(' + P.UNIT_RE.split('|').filter(u => u.length >= 3).join('|') + ')$');
  const NUM = new RegExp('^(\\d+(?:\\.\\d+)?|\\d+\\/\\d+|' + NUM_WORDS + ')$');
  let portion = null; const rest = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (portion === null) {
      if (SE.test(t)) { portion = '1 ' + t.slice(2); continue; }
      if (NUM.test(t)) {
        if (toks[i + 1] && UNIT.test(toks[i + 1])) { portion = t + ' ' + toks[i + 1]; i++; } else portion = t;
        continue;
      }
    }
    rest.push(t);
  }
  const name = rest.join(' ').replace(/^(porsi|buah)\s+/, '').trim();
  return { name, portion };
}

function parseItems(text) {
  const s = String(text).toLowerCase().replace(FILLERS, ' ').replace(new RegExp('\\b(' + MEAL_WORD + ')\\b', 'g'), ' ');
  const items = [];
  for (const chunk of s.split(SPLIT)) {
    const { name, portion } = parseChunk(chunk);
    if (!name || name.length < 2 || /^\d+$/.test(name)) continue;
    items.push({ food_name: titleCase(name).slice(0, 120), portion: portion || null });
  }
  return items.slice(0, 15);
}

const stripTarget = s => P.clean(String(s).toLowerCase().replace(/\b(tadi|yang|itu|nya|item|catatan|minum|makan|dari|di|pada|hari ini|kemarin)\b/g, ' '), 80) || null;
const PORTION_ONLY = new RegExp('^(?:(?:\\d+(?:[.,]\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|' + NUM_WORDS + ')(?:\\s*(?:' + P.UNIT_RE + '))?|se(?:' + P.UNIT_RE + '))$');

function blank(extra) {
  return { action: 'unknown', date: null, meal_type: null, items: [], target_item: null, new_portion: null, new_name: null, new_calories: null, confirmed: false, confidence: 0.6, ...extra };
}

/** Pahami pesan teks (atau keterangan foto) tanpa AI. */
function interpret({ text = '', now, tz = 'Asia/Jakarta' } = {}) {
  const t = now || P.nowInTz(tz);
  const raw = P.clean(text, 1000);
  const s = raw.toLowerCase().replace(/[!.]+$/, '').trim();
  if (!s) return blank();
  const date = dateOf(s, t.date);
  let m;

  if (/^(?:hapus|buang)\s+semua\b/.test(s)) return blank({ action: 'delete_day', date, confirmed: /\b(yakin|iya|ya|lanjut)\b/.test(s), confidence: 0.9 });
  if ((m = s.match(new RegExp('^(?:hapus|buang)\\s+(?:catatan\\s+)?(' + MEAL_WORD + ')\\b')))) return blank({ action: 'delete_log', meal_type: mealOf(m[1]), date, confidence: 0.9 });
  if ((m = s.match(/^(?:hapusin|hapus|buang|batalin|batal|gak jadi|nggak jadi|ga jadi)\s*(.*)$/))) return blank({ action: 'remove_item', target_item: stripTarget(m[1]), date, confidence: 0.8 });

  if ((m = s.match(/^(?:ubah|ganti|koreksi|edit|revisi)\s+(.+?)\s+(?:jadi|menjadi|ke)\s+(.+)$/)) || (m = s.match(/^(?:ubah|ganti|koreksi|edit|revisi)\s+()(?:jadi|menjadi)\s+(.+)$/))) {
    const target = stripTarget(m[1]), to = m[2].trim();
    const out = blank({ action: 'edit_item', target_item: target, date, confidence: 0.8 });
    const kc = to.match(/^(\d+(?:[.,]\d+)?)\s*(?:kkal|kal|kalori)$/);
    if (kc) out.new_calories = P.num(kc[1].replace(',', '.'), 0, 20000);
    else if (PORTION_ONLY.test(to)) out.new_portion = to;
    else out.new_name = titleCase(to).slice(0, 80);
    return out;
  }

  if ((m = s.match(/^(?:tambah(?:in|kan)?|nambah(?:in)?|plus)\s+(.+)$/))) {
    let body = m[1], meal = null;
    const to = body.match(new RegExp('\\s+(?:ke|di|untuk)\\s+(' + MEAL_WORD + ')(?:\\s+tadi)?$'));
    if (to) { meal = mealOf(to[1]); body = body.slice(0, to.index); }
    const items = parseItems(body);
    return items.length ? blank({ action: 'add_item', items, meal_type: meal, date, confidence: 0.8 }) : blank({ action: 'add_item' });
  }

  if (/^(?:rekap|ringkasan|total)\b/.test(s)) return blank({ action: 'show_summary', date, confidence: 0.9 });
  if (/^(?:bantuan|help|menu|\?)$/.test(s)) return blank({ action: 'help', confidence: 0.9 });
  if (/\?$/.test(s) || /^(berapa|apa|gimana|kenapa|kapan|siapa)\b/.test(s)) return blank();

  // Tanpa kata kerja makan/minum, hanya terima yang jelas makanan: dikenal tabel, atau ada porsinya ("halo" tidak dicatat).
  const eating = /\b(makan|minum|sarapan|ngemil|nyemil|ngopi|jajan|santap|camilan|habis|abis)\b/.test(s);
  const items = parseItems(s).filter(it => eating || it.portion || N.findFood(it.food_name));
  if (!items.length) return blank();
  return blank({ action: 'log', items, meal_type: mealOf(s), date, confidence: 0.7 });
}

module.exports = { interpret, parseItems, parseChunk };
