'use strict';
/* Analisis rapor (Gemini): analisis singkat, fokus minggu depan, dan catatan per kondisi kesehatan yang dipilih pengguna.
   Hanya membaca angka yang sudah dihitung server. Hasilnya tidak disimpan. Bukan diagnosis. */
const { callGemini } = require('./ai');
const { drinkMentions } = require('./rapor-data');

const SYSTEM = `Kamu menulis analisis rapor kesehatan pribadi dari angka yang sudah dihitung aplikasi.
Bahasa Indonesia, hangat, tidak menghakimi.
Aturan keras:
- Pakai hanya angka dan keterangan yang diberikan. Jangan menambah data.
- Jangan mendiagnosis penyakit. Jangan memberi dosis, nama obat, atau rencana pengobatan.
- Untuk setiap kondisi kesehatan yang diberikan, tulis catatan singkat: bagaimana kebiasaan minggu ini (makan, minum, tidur, aktivitas) berkaitan secara umum dengan kondisi itu, dan apa yang sebaiknya dibicarakan dengan dokter. Jika data tidak cukup, katakan tidak cukup data.
- Field "name" di "conditions" harus sama persis dengan nama kondisi yang diberikan.
- "isian_harian" berisi catatan harian per hari (minuman, catatan, olahraga, dan angka). Baca semuanya. Sebut minuman manis, jumlah air, dan hal penting dari catatan bebas jika ada.
- "minuman_tercatat" adalah minuman selain air yang sudah dihitung dari catatan. Sebutkan jumlahnya jika relevan.
Balas HANYA JSON sesuai skema: "analysis" 2 sampai 4 kalimat; "focus" paling banyak 2 saran singkat; "conditions" satu catatan per kondisi.`;

const schema = {
  type: 'OBJECT',
  properties: {
    analysis: { type: 'STRING' },
    focus: { type: 'ARRAY', items: { type: 'STRING' } },
    conditions: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, note: { type: 'STRING' } } },
    },
  },
};

function input(r, extra = {}) {
  const out = {
    period: r.period, coverage: r.coverage, overall: r.overall, status: r.status,
    components: (r.components || []).map(c => ({ label: c.label, value: c.value, score: c.score, status: c.status, note: c.note })),
    focus_terbaca: (r.focus || []).map(f => f.label),
    data_notes: r.data_notes || [],
  };
  if (extra.conditions && extra.conditions.length) out.kondisi_kesehatan = extra.conditions.map(c => c.name);
  if (extra.cycle && extra.cycle.length) out.fase_haid_tercatat = extra.cycle;
  if (extra.harian && extra.harian.length) {
    out.isian_harian = extra.harian;
    const d = drinkMentions(extra.harian.map(x => x.minuman).filter(Boolean));
    out.minuman_tercatat = { jumlah: d.count, daftar: d.items };
  }
  return out;
}

function sanitize(raw, conditionNames = []) {
  const analysis = raw && typeof raw.analysis === 'string' ? raw.analysis.trim().slice(0, 600) : '';
  const focus = raw && Array.isArray(raw.focus)
    ? raw.focus.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 200)).slice(0, 2)
    : [];
  const conditions = raw && Array.isArray(raw.conditions)
    ? raw.conditions
      .filter(x => x && conditionNames.includes(x.name) && typeof x.note === 'string' && x.note.trim())
      .map(x => ({ name: x.name, note: x.note.trim().slice(0, 400) }))
    : [];
  return { analysis, focus, conditions };
}

async function draftAnalysis(r, extra = {}) {
  const cov = r.coverage || {};
  if (!(cov.food_days > 0 || cov.daily_days > 0)) {
    return { analysis: 'Belum ada catatan pada periode ini, jadi belum ada yang bisa dianalisis.', focus: [], conditions: [] };
  }
  const conditions = extra.conditions || [];
  const raw = await callGemini({
    system: SYSTEM,
    parts: [{ text: 'Data rapor: ' + JSON.stringify(input(r, extra)) }],
    schema, timeoutMs: 25000,
  });
  return sanitize(raw, conditions.map(c => c.name));
}

module.exports = { draftAnalysis, sanitize, input };
