'use strict';
const supa = require('./supa');
const { callGemini } = require('./ai');
const { ApiError } = require('./errors');

const schema = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    focus: { type: 'STRING' },
    tasks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          category: { type: 'STRING' },
          status: { type: 'STRING', description: 'planned atau completed' },
          scheduled_time: { type: 'STRING', nullable: true, description: 'HH:mm atau null jika tidak disebut' },
          matched_habit: { type: 'STRING', nullable: true, description: 'Nama kebiasaan yang benar-benar cocok dari daftar, selain itu null' }
        },
        required: ['title','category','status']
      }
    }
  },
  required: ['summary','focus','tasks']
};
const clean = (v,max=500) => String(v ?? '').replace(/[\\u0000-\\u001f]/g,' ').trim().slice(0,max);
const validTime = v => typeof v === 'string' && /^([01]\\d|2[0-3]):[0-5]\\d$/.test(v) ? v : null;

async function parseDailyPlan(ctx, body) {
  if (body.consent !== true) throw new ApiError(400,'Persetujuan pengiriman teks aktivitas ke Google Gemini wajib dipilih.');
  const preference = await supa.rest('/rest/v1/upgrade_user_settings?select=ai_enabled&user_id=eq.'+ctx.userId,{token:ctx.token});
  if (!preference.ok) throw new ApiError(503,'Pengaturan izin AI belum dapat diperiksa.');
  if ((preference.json||[])[0]?.ai_enabled === false) throw new ApiError(403,'AI Assistant dinonaktifkan melalui Privasi & Perizinan.');
  const text = clean(body.text,4000);
  if (!text) throw new ApiError(400,'Tulis aktivitas atau rencana harian terlebih dahulu.');
  const taskDate = /^\\d{4}-\\d{2}-\\d{2}$/.test(body.task_date||'') ? body.task_date : new Date().toISOString().slice(0,10);
  const habitsResult = await supa.rest('/rest/v1/upgrade_habits?select=id,name,category&archived=eq.false&user_id=eq.'+ctx.userId,{token:ctx.token});
  if (!habitsResult.ok) throw new ApiError(503,'Daftar kebiasaan belum dapat dibaca.');
  const habits = (habitsResult.json||[]).slice(0,60).map(h=>({id:h.id,name:clean(h.name,100),category:clean(h.category,60)}));
  const since = new Date(Date.now()-24*60*60*1000).toISOString();
  const usage = await supa.rest('/rest/v1/upgrade_ai_usage?select=id&user_id=eq.'+ctx.userId+'&created_at=gte.'+encodeURIComponent(since)+'&order=created_at.desc&limit=10',{token:ctx.token});
  if (!usage.ok) throw new ApiError(503,'Pembatasan kuota AI belum siap.');
  if ((usage.json||[]).length >= 10) throw new ApiError(429,'Batas gratis tercapai: maksimal 10 permintaan AI per 24 jam.');
  const system = `Kamu adalah parser aktivitas harian untuk upgrade.id. Ubah teks Indonesia yang bebas, berantakan, berisi daftar, atau percakapan menjadi daftar tugas terstruktur. Kembalikan JSON sesuai skema.
Aturan:
- Pisahkan setiap aktivitas menjadi satu tugas, pertahankan maksud dan nama aktivitas pengguna.
- Status completed hanya jika pengguna jelas menyatakan sudah selesai (misalnya sudah, selesai, centang, done). Selain itu planned.
- Jangan menganggap aktivitas yang tidak disebut sebagai selesai atau direncanakan.
- Kategori pilih salah satu yang paling sesuai: Ibadah, Belajar, Pekerjaan, Kesehatan, Diri, Rumah, Sosial, Santai, Lainnya.
- Jadwal HH:mm hanya jika waktu eksplisit disebut; jangan mengarang waktu.
- matched_habit hanya boleh berisi nama persis dari daftar kebiasaan yang diberikan jika tugas memang aktivitas yang sama. Selain itu null.
- Jangan membuat tugas ganda dari kalimat yang sama. Jangan memberi penilaian moral; ringkasan dan fokus harus realistis.
- Tanggal rencana: ${taskDate}. Zona waktu Asia/Jakarta.
- Batasi maksimal 40 tugas. Bahasa Indonesia santai dan ringkas.`;
  const input = {tanggal:taskDate,teks_pengguna:text,kebiasaan_tersedia:habits.map(h=>({nama:h.name,kategori:h.category}))};
  const inserted = await supa.rest('/rest/v1/upgrade_ai_usage',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,feature:'daily_planner'},prefer:'return=minimal'});
  if (!inserted.ok) throw new ApiError(503,'Pencatatan kuota AI gagal.');
  const raw = await callGemini({system,parts:[{text:'Teks yang diizinkan pengguna:\\n'+JSON.stringify(input)}],schema,timeoutMs:25000});
  const tasks = (Array.isArray(raw.tasks)?raw.tasks:[]).slice(0,40).map((t,i)=>{
    const title=clean(t.title,180);
    if(!title) return null;
    const matched=habits.find(h=>h.name.toLowerCase()===clean(t.matched_habit,100).toLowerCase());
    return {title,category:clean(t.category,60)||'Lainnya',status:t.status==='completed'?'completed':'planned',scheduled_time:validTime(t.scheduled_time),source_type:matched?'habit':'manual',source_id:matched?.id||null,source_label:matched?.name||null,sort_order:i};
  }).filter(Boolean);
  return {date:taskDate,summary:clean(raw.summary,600),focus:clean(raw.focus,300),tasks,remaining_today:Math.max(0,9-(usage.json||[]).length)};
}
module.exports = { parseDailyPlan };
