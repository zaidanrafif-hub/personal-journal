'use strict';
const supa = require('./supa');
const { callGemini } = require('./ai');
const { ApiError } = require('./errors');

const SUBTESTS = ['PU','PPU','PBM','PK','LBI','LBE','PM'];
const clean = (v,max=300) => String(v ?? '').replace(/[\\u0000-\\u001f]/g,' ').trim().slice(0,max);
const optionalNum = (v,min,max) => {
  if (v === null || v === undefined || v === '') return null;
  const n=Number(v); return Number.isFinite(n)&&n>=min&&n<=max?Math.round(n*100)/100:null;
};
const optionalInt = (v,min,max) => { if(v===null||v===undefined||v==='') return null; const n=Number(v); return Number.isInteger(n)&&n>=min&&n<=max?n:null; };
const stringList = v => Array.isArray(v) ? v.filter(x=>typeof x==='string').map(x=>clean(x,120)).filter(Boolean).slice(0,8) : [];

const schema = {
  type:'OBJECT',
  properties:{
    intent:{type:'STRING',description:'task atau utbk_session'},
    title:{type:'STRING',nullable:true},
    category:{type:'STRING',nullable:true},
    date:{type:'STRING',description:'Tanggal YYYY-MM-DD jika disebut; jika tidak gunakan tanggal hari ini.'},
    scheduled_time:{type:'STRING',nullable:true},
    subtest:{type:'STRING',nullable:true,description:'Salah satu PU, PPU, PBM, PK, LBI, LBE, PM'},
    topic:{type:'STRING',nullable:true},
    question_total:{type:'INTEGER',nullable:true},
    correct_count:{type:'INTEGER',nullable:true},
    wrong_count:{type:'INTEGER',nullable:true},
    unsure_count:{type:'INTEGER',nullable:true},
    duration_minutes:{type:'INTEGER',nullable:true},
    score:{type:'NUMBER',nullable:true},
    weak_concepts:{type:'ARRAY',items:{type:'STRING'}},
    mistake_causes:{type:'ARRAY',items:{type:'STRING'}},
    next_action:{type:'STRING',nullable:true},
    clarification:{type:'STRING',nullable:true}
  },
  required:['intent','date','weak_concepts','mistake_causes']
};

async function checkAI(ctx, body) {
  if(body.consent!==true) throw new ApiError(400,'Persetujuan pengiriman teks ke AI wajib dipilih.');
  const pref=await supa.rest('/rest/v1/upgrade_user_settings?select=ai_enabled&user_id=eq.'+ctx.userId,{token:ctx.token});
  if(!pref.ok) throw new ApiError(503,'Pengaturan privasi AI belum dapat diperiksa.');
  if((pref.json||[])[0]?.ai_enabled===false) throw new ApiError(403,'AI dinonaktifkan di Privasi & Perizinan.');
  if(!process.env.GEMINI_API_KEY) throw new ApiError(503,'AI belum dikonfigurasi di server.');
  const since=new Date(Date.now()-24*60*60*1000).toISOString();
  const usage=await supa.rest('/rest/v1/upgrade_ai_usage?select=id&user_id=eq.'+ctx.userId+'&created_at=gte.'+encodeURIComponent(since)+'&order=created_at.desc&limit=10',{token:ctx.token});
  if(!usage.ok) throw new ApiError(503,'Kuota AI belum dapat diperiksa.');
  if((usage.json||[]).length>=10) throw new ApiError(429,'Batas aplikasi 10 permintaan AI per 24 jam tercapai.');
  return usage;
}

async function parseCommand(ctx, body) {
  const text=clean(body.text,1800);
  if(!text) throw new ApiError(400,'Tulis aktivitas yang ingin dicatat.');
  const usage=await checkAI(ctx,body);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(new Date());
  const raw=await callGemini({
    system:'Kamu adalah parser aktivitas upgrade.id. Ubah teks pengguna menjadi data JSON yang akurat. Tentukan intent task jika hanya aktivitas/tugas umum; tentukan utbk_session hanya jika konteks jelas latihan/belajar UTBK. Jangan pernah mengarang jumlah soal, benar, salah, durasi, skor, topik, atau tanggal. Field yang tidak disebut harus null atau kosong. Untuk UTBK, subtest hanya PU, PPU, PBM, PK, LBI, LBE, PM. Jika subtest tidak jelas, jangan tebak; isi clarification. Jangan membuat catatan keuangan, kesehatan, atau Food Log. Bahasa Indonesia.',
    parts:[{text:'Tanggal hari ini Asia/Jakarta: '+today+'\nTeks pengguna: '+text}],
    schema,timeoutMs:20000
  });
  const intent=raw.intent==='utbk_session'?'utbk_session':'task';
  const date=/^\\d{4}-\\d{2}-\\d{2}$/.test(String(raw.date||''))?raw.date:today;
  const out={
    intent,date,
    title:clean(raw.title,180),
    category:clean(raw.category||'Pribadi',60)||'Pribadi',
    scheduled_time:/^([01]\\d|2[0-3]):[0-5]\\d$/.test(String(raw.scheduled_time||''))?raw.scheduled_time:null,
    subtest:SUBTESTS.includes(raw.subtest)?raw.subtest:null,
    topic:clean(raw.topic,180),
    question_total:optionalNum(raw.question_total,0,500),
    correct_count:optionalNum(raw.correct_count,0,500),
    wrong_count:optionalNum(raw.wrong_count,0,500),
    unsure_count:optionalNum(raw.unsure_count,0,500),
    duration_minutes:optionalNum(raw.duration_minutes,0,1440),
    score:optionalNum(raw.score,0,1000),
    weak_concepts:stringList(raw.weak_concepts),
    mistake_causes:stringList(raw.mistake_causes),
    next_action:clean(raw.next_action,500),
    clarification:clean(raw.clarification,300)
  };
  if(intent==='utbk_session'&&!out.subtest) out.clarification=out.clarification||'Subtes UTBK belum jelas. Pilih salah satu dari PU, PPU, PBM, PK, LBI, LBE, atau PM sebelum menyimpan.';
  if(out.question_total!==null){
    const counts=[out.correct_count,out.wrong_count,out.unsure_count].filter(x=>x!==null);
    if(counts.reduce((a,b)=>a+b,0)>out.question_total){
      out.correct_count=null;out.wrong_count=null;out.unsure_count=null;
      out.clarification='Jumlah benar, salah, dan ragu melebihi total soal. Periksa kembali sebelum menyimpan.';
    }
  }
  const logged=await supa.rest('/rest/v1/upgrade_ai_usage',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,feature:'daily_planner'},prefer:'return=minimal'});
  if(!logged.ok) throw new ApiError(503,'Kuota AI gagal dicatat.');
  return {preview:out,remaining_today:Math.max(0,9-(usage.json||[]).length)};
}

async function saveCommand(ctx, body) {
  const p=body.preview||{};
  const date=/^\\d{4}-\\d{2}-\\d{2}$/.test(String(p.date||''))?p.date:null;
  if(!date) throw new ApiError(400,'Tanggal aktivitas tidak valid.');
  if(p.intent==='utbk_session'){
    if(!SUBTESTS.includes(p.subtest)) throw new ApiError(400,'Subtes UTBK wajib dipastikan sebelum menyimpan.');
    const total=optionalInt(p.question_total,0,500),correct=optionalInt(p.correct_count,0,500),wrong=optionalInt(p.wrong_count,0,500),unsure=optionalInt(p.unsure_count,0,500);
    if(total!==null&&[correct,wrong,unsure].filter(x=>x!==null).reduce((a,b)=>a+b,0)>total) throw new ApiError(400,'Jumlah hasil melebihi total soal.');
    const row={user_id:ctx.userId,studied_on:date,subtest:p.subtest,topic:clean(p.topic,180)||null,question_total:total,correct_count:correct,wrong_count:wrong,unsure_count:unsure,duration_minutes:optionalInt(p.duration_minutes,0,1440),score:optionalNum(p.score,0,1000),weak_concepts:stringList(p.weak_concepts),mistake_causes:stringList(p.mistake_causes),next_action:clean(p.next_action,500)||null,source:'command_center',original_text:clean(body.original_text,1800)||null};
    const r=await supa.rest('/rest/v1/upgrade_utbk_sessions',{method:'POST',token:ctx.token,body:row,prefer:'return=representation'});
    if(!r.ok) throw new ApiError(r.status>=500?503:400,r.json?.message||'Catatan UTBK gagal disimpan.');
    return {saved:true,type:'utbk_session',record:r.json?.[0]||null};
  }
  const title=clean(p.title,180);
  if(!title) throw new ApiError(400,'Judul aktivitas kosong. Periksa pratinjau sebelum menyimpan.');
  const {randomUUID}=require('crypto');
  const row={user_id:ctx.userId,task_date:date,title,category:clean(p.category,60)||'Pribadi',status:'planned',scheduled_time:p.scheduled_time||null,source_type:'manual',source_id:null,source_label:'Command Center',original_text:clean(body.original_text,1800)||null,sort_order:0,idempotency_key:randomUUID()};
  const r=await supa.rest('/rest/v1/upgrade_daily_tasks',{method:'POST',token:ctx.token,body:row,prefer:'return=representation'});
  if(!r.ok) throw new ApiError(r.status>=500?503:400,r.json?.message||'Aktivitas gagal disimpan.');
  return {saved:true,type:'task',record:r.json?.[0]||null};
}

async function listUtbk(ctx) {
  const r=await supa.rest('/rest/v1/upgrade_utbk_sessions?select=*&user_id=eq.'+ctx.userId+'&order=studied_on.desc,created_at.desc&limit=30',{token:ctx.token});
  if(!r.ok) throw new ApiError(503,'Riwayat UTBK belum dapat dimuat.');
  return {sessions:r.json||[]};
}
module.exports={parseCommand,saveCommand,listUtbk};
