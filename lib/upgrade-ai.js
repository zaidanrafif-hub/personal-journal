'use strict';
const supa = require('./supa');
const { callGemini } = require('./ai');
const { ApiError } = require('./errors');

const schema = {
  type: 'OBJECT',
  properties: {
    heading: { type: 'STRING' },
    summary: { type: 'STRING' },
    insights: { type: 'ARRAY', items: { type: 'STRING' } },
    next_steps: { type: 'ARRAY', items: { type: 'STRING' } },
    caution: { type: 'STRING' }
  },
  required: ['heading','summary','insights','next_steps','caution']
};
const clean = (v, max=500) => String(v || '').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
const num = (v,max=100000) => Math.max(0,Math.min(max,Number(v)||0));

async function runUpgradeAI(ctx, body) {
  if (body.consent !== true) throw new ApiError(400,'Setujui pengiriman ringkasan data ke penyedia AI terlebih dahulu.');
  const preference = await supa.rest('/rest/v1/upgrade_user_settings?select=ai_enabled&user_id=eq.'+ctx.userId,{token:ctx.token});
  if (!preference.ok) throw new ApiError(503,'Pengaturan izin AI belum dapat diperiksa. Coba lagi nanti.');
  if ((preference.json||[])[0]?.ai_enabled === false) throw new ApiError(403,'AI Assistant dinonaktifkan. Aktifkan kembali melalui Privasi & Perizinan.');
  const feature = clean(body.feature,30);
  if (!['weekly_review','goal_plan','assistant'].includes(feature)) throw new ApiError(400,'Jenis bantuan AI tidak dikenal.');
  if (!process.env.GEMINI_API_KEY) throw new ApiError(503,'AI gratis belum dikonfigurasi di server. Tambahkan GEMINI_API_KEY dari Google AI Studio ke Vercel Environment Variables tanpa mengaktifkan billing.');
  const since = new Date(Date.now()-24*60*60*1000).toISOString();
  const usage = await supa.rest('/rest/v1/upgrade_ai_usage?select=id&user_id=eq.'+ctx.userId+'&created_at=gte.'+encodeURIComponent(since)+'&order=created_at.desc&limit=10',{token:ctx.token});
  if (!usage.ok) throw new ApiError(503,'Pembatasan penggunaan AI belum siap. Coba lagi nanti.');
  if ((usage.json||[]).length >= 10) throw new ApiError(429,'Batas gratis tercapai: maksimal 10 permintaan AI per 24 jam. Coba lagi besok.');
  let system, input;
  if (feature === 'weekly_review') {
    const s=body.stats||{};
    input={
      periode:'7 hari terakhir',
      total_checkin:num(s.total_checkin), hari_aktif:num(s.hari_aktif,7),
      checkin_minggu_lalu:num(s.checkin_minggu_lalu),
      kebiasaan_aktif:num(s.kebiasaan_aktif,100),
      tujuan:(Array.isArray(s.tujuan)?s.tujuan:[]).slice(0,8).map(x=>({nama:clean(x.nama,100),progres:num(x.progres,100)}))
    };
    system='Kamu adalah pendamping refleksi produktivitas upgrade.id. Analisis hanya angka yang diberikan. Jangan menghakimi, jangan mengarang sebab, jangan menyebut data yang tidak ada. Berikan 2-4 insight dan maksimal 3 langkah realistis. Bahasa Indonesia santai dan jelas.';
  } else if (feature === 'goal_plan') {
    input={tujuan:clean(body.goal,180),deskripsi:clean(body.description,500),tenggat:clean(body.due_date,20),waktu_tersedia:clean(body.available_time,100)};
    if (!input.tujuan) throw new ApiError(400,'Tuliskan tujuan yang ingin direncanakan.');
    system='Kamu adalah perencana tujuan personal. Pecah tujuan menjadi langkah kecil yang realistis dan terukur. Jangan menjanjikan hasil. Buat urutan langkah, indikator progres, dan risiko/hambatan yang perlu diantisipasi. Bahasa Indonesia.';
  } else {
    const message=clean(body.message,1200);
    if (!message) throw new ApiError(400,'Tulis pertanyaan terlebih dahulu.');
    input={pertanyaan:message,ringkasan_aktivitas:body.context&&typeof body.context==='object'?{
      checkin_7_hari:num(body.context.checkin_7_hari),
      kebiasaan_aktif:num(body.context.kebiasaan_aktif,100),
      tujuan_aktif:num(body.context.tujuan_aktif,100)
    }:{}};
    system='Kamu adalah AI Personal Assistant di upgrade.id. Bantu pengguna berpikir jernih, menyusun prioritas, dan membuat rencana praktis. Bedakan fakta dan asumsi. Jangan mengklaim mengetahui isi jurnal pribadi, keuangan, atau Food Log. Jawab ringkas dalam Bahasa Indonesia.';
  }
  const inserted=await supa.rest('/rest/v1/upgrade_ai_usage',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,feature},prefer:'return=minimal'});
  if (!inserted.ok) throw new ApiError(503,'Pencatatan kuota AI gagal. Coba lagi.');
  const result=await callGemini({
    system,
    parts:[{text:'Data yang diizinkan pengguna untuk permintaan ini:\n'+JSON.stringify(input)}],
    schema, timeoutMs:25000
  });
  const out={
    heading:clean(result.heading,100)||'Catatan untuk langkah berikutnya',
    summary:clean(result.summary,1200),
    insights:(Array.isArray(result.insights)?result.insights:[]).filter(x=>typeof x==='string').map(x=>clean(x,300)).slice(0,4),
    next_steps:(Array.isArray(result.next_steps)?result.next_steps:[]).filter(x=>typeof x==='string').map(x=>clean(x,300)).slice(0,5),
    caution:clean(result.caution,400)
  };
  return {result:out,remaining_today:Math.max(0,9-(usage.json||[]).length)};
}
module.exports = { runUpgradeAI };
