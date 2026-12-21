'use strict';
const supa=require('./supa');
const {callGemini}=require('./ai');
const {ApiError}=require('./errors');
const {randomUUID}=require('crypto');
const SUBTESTS=['PU','PPU','PBM','PK','LBI','LBE','PM'];
const DESTINATIONS=['task','goal','habit','ibadah','journal','program','utbk_session','reminder'];
const clean=(v,max=300)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
const arr=v=>Array.isArray(v)?v.filter(x=>typeof x==='string').map(x=>clean(x,48).replace(/^#/,'')).filter(Boolean).slice(0,8):[];
const num=(v,min,max)=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?Math.round(n*100)/100:null};
const int=(v,min,max)=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:null};
const dateOr=(v,fallback)=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v:fallback;
async function checkAI(ctx,body){
 if(body.consent!==true)throw new ApiError(400,'Persetujuan pengiriman teks ke AI wajib dipilih.');
 const pref=await supa.rest('/rest/v1/upgrade_user_settings?select=ai_enabled&user_id=eq.'+ctx.userId,{token:ctx.token});
 if(!pref.ok)throw new ApiError(503,'Pengaturan privasi AI belum dapat diperiksa.');
 if((pref.json||[])[0]?.ai_enabled===false)throw new ApiError(403,'AI dinonaktifkan di Privasi & Perizinan.');
 if(!process.env.GEMINI_API_KEY)throw new ApiError(503,'AI belum dikonfigurasi di server.');
 const since=new Date(Date.now()-86400000).toISOString();
 const usage=await supa.rest('/rest/v1/upgrade_ai_usage?select=id&user_id=eq.'+ctx.userId+'&created_at=gte.'+encodeURIComponent(since)+'&order=created_at.desc&limit=10',{token:ctx.token});
 if(!usage.ok)throw new ApiError(503,'Kuota AI belum dapat diperiksa.');
 if((usage.json||[]).length>=10)throw new ApiError(429,'Batas aplikasi 10 permintaan AI per 24 jam tercapai.');
 return usage;
}
const schema={type:'OBJECT',properties:{entries:{type:'ARRAY',items:{type:'OBJECT',properties:{
 destination:{type:'STRING',description:'Satu dari task, goal, habit, ibadah, journal, program, utbk_session, reminder'},
 title:{type:'STRING'},description:{type:'STRING',nullable:true},category:{type:'STRING',nullable:true},date:{type:'STRING',nullable:true},time:{type:'STRING',nullable:true},
 subtest:{type:'STRING',nullable:true},topic:{type:'STRING',nullable:true},question_total:{type:'INTEGER',nullable:true},correct_count:{type:'INTEGER',nullable:true},wrong_count:{type:'INTEGER',nullable:true},unsure_count:{type:'INTEGER',nullable:true},duration_minutes:{type:'INTEGER',nullable:true},score:{type:'NUMBER',nullable:true},
 weak_concepts:{type:'ARRAY',items:{type:'STRING'}},mistake_causes:{type:'ARRAY',items:{type:'STRING'}},next_action:{type:'STRING',nullable:true},keywords:{type:'ARRAY',items:{type:'STRING'}},clarification:{type:'STRING',nullable:true}
},required:['destination','title','keywords']}}},required:['entries']};
async function parseCommand(ctx,body){
 const text=clean(body.text,1800);if(!text)throw new ApiError(400,'Tulis aktivitas yang ingin dicatat.');
 const usage=await checkAI(ctx,body),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(new Date());
 const raw=await callGemini({system:'Kamu adalah Smart Capture untuk upgrade.id. Pecah satu teks menjadi beberapa entri yang berbeda dan relevan, masing-masing diarahkan ke modul yang tepat: task=Fokus Hari Ini, goal=Tujuan & Misi, habit=Kebiasaan, ibadah=Checklist Ibadah, journal=Jurnal Pribadi, program=Program, utbk_session=rekam sesi belajar UTBK, reminder=Pengingat. Jangan membuat entri yang sama dua kali. Jangan mengubah rencana menjadi aktivitas selesai. Catatan jurnal hanya jika pengguna menyampaikan refleksi/perasaan/pengalaman pribadi. Habit adalah rutinitas berulang; task adalah tindakan sekali. Ibadah diarahkan ke ibadah. Tujuan harus berupa hasil jangka menengah/panjang. Program adalah rangkaian tahapan. UTBK hanya jika jelas latihan UTBK. Pengingat hanya jika waktu disebut jelas. Jangan menebak angka, tanggal, skor, subtes atau fakta. Kata kunci singkat tanpa #, dinamis dan relevan; tambahkan kata kunci umum dan spesifik. Tanggal default hari ini '+today+'. Jika tidak ada entri yang bisa dipastikan, buat satu task sederhana dan beri clarification. Bahasa Indonesia.',
 parts:[{text:'Tanggal Asia/Jakarta: '+today+'\nTeks pengguna: '+text}],schema,timeoutMs:25000});
 const list=Array.isArray(raw.entries)?raw.entries.slice(0,12):[];
 const seenEntries=new Set();
 const entries=list.map((x,i)=>{
  const destination=DESTINATIONS.includes(x.destination)?x.destination:'task';
  const entry={id:'entry-'+i,destination,title:clean(x.title,180)||'Aktivitas baru',description:clean(x.description,1500),category:clean(x.category|| (destination==='ibadah'?'Ibadah':destination==='utbk_session'?'UTBK':'Pribadi'),60),date:dateOr(x.date,today),time:/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time||''))?x.time:null,
   subtest:SUBTESTS.includes(x.subtest)?x.subtest:null,topic:clean(x.topic,180),question_total:int(x.question_total,0,500),correct_count:int(x.correct_count,0,500),wrong_count:int(x.wrong_count,0,500),unsure_count:int(x.unsure_count,0,500),duration_minutes:int(x.duration_minutes,0,1440),score:num(x.score,0,1000),
   weak_concepts:arr(x.weak_concepts),mistake_causes:arr(x.mistake_causes),next_action:clean(x.next_action,500),keywords:arr(x.keywords),clarification:clean(x.clarification,240)};
  if(destination==='utbk_session'&&!entry.subtest)entry.clarification=entry.clarification||'Subtes belum jelas; pilih subtes sebelum menyimpan.';
  if(entry.question_total!==null&&[entry.correct_count,entry.wrong_count,entry.unsure_count].filter(v=>v!==null).reduce((a,b)=>a+b,0)>entry.question_total){entry.correct_count=entry.wrong_count=entry.unsure_count=null;entry.clarification='Jumlah benar/salah/ragu melebihi total soal. Periksa kembali.'}
  if(!entry.keywords.length)entry.keywords=[({task:'FokusHariIni',goal:'Tujuan',habit:'Konsistensi',ibadah:'Ibadah',journal:'Refleksi',program:'Program',utbk_session:'UTBK',reminder:'Pengingat'})[destination]];
  return entry;
 }).filter(entry=>{const key=[entry.destination,entry.date,entry.title.toLocaleLowerCase('id-ID').replace(/\\s+/g,' ').trim()].join('|');if(seenEntries.has(key))return false;seenEntries.add(key);return true;});
 if(!entries.length)throw new ApiError(422,'AI belum menemukan catatan yang bisa dipisahkan. Coba tulis lebih spesifik.');
 const logged=await supa.rest('/rest/v1/upgrade_ai_usage',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,feature:'daily_planner'},prefer:'return=minimal'});
 if(!logged.ok)throw new ApiError(503,'Kuota AI gagal dicatat.');
 return {entries,original_text:text,remaining_today:Math.max(0,9-(usage.json||[]).length)};
}
async function insert(ctx,table,row){
 const r=await supa.rest('/rest/v1/'+table,{method:'POST',token:ctx.token,body:row,prefer:'return=representation'});
 if(!r.ok)throw new ApiError(r.status>=500?503:400,r.json?.message||('Gagal menyimpan ke '+table+'.'));
 return r.json?.[0]||null;
}
async function saveEntry(ctx,p,original){
 const date=dateOr(p.date,null);if(!date)throw new ApiError(400,'Tanggal entri tidak valid.');
 const dest=DESTINATIONS.includes(p.destination)?p.destination:'task',title=clean(p.title,['goal','habit','ibadah','program'].includes(p.destination)?100:p.destination==='reminder'?120:180);
 if(!title)throw new ApiError(400,'Judul entri tidak boleh kosong.');
 let table,row;
 if(dest==='utbk_session'){
  if(!SUBTESTS.includes(p.subtest))throw new ApiError(400,'Subtes UTBK wajib dipastikan.');
  const total=int(p.question_total,0,500),counts=[int(p.correct_count,0,500),int(p.wrong_count,0,500),int(p.unsure_count,0,500)];
  if(total!==null&&counts.filter(v=>v!==null).reduce((a,b)=>a+b,0)>total)throw new ApiError(400,'Jumlah hasil melebihi total soal.');
  table='upgrade_utbk_sessions';row={user_id:ctx.userId,studied_on:date,subtest:p.subtest,topic:clean(p.topic,180)||null,question_total:total,correct_count:counts[0],wrong_count:counts[1],unsure_count:counts[2],duration_minutes:int(p.duration_minutes,0,1440),score:num(p.score,0,1000),weak_concepts:arr(p.weak_concepts),mistake_causes:arr(p.mistake_causes),next_action:clean(p.next_action,500)||null,source:'smart_capture',original_text:clean(original,1800)||null};
 }else if(dest==='goal'){table='upgrade_goals';row={user_id:ctx.userId,title,description:clean(p.description,1500),category:clean(p.category,60)||'Pribadi',due_date:null,progress:0,status:'active',archived:false}}
 else if(dest==='habit'||dest==='ibadah'){table='upgrade_habits';row={user_id:ctx.userId,name:title,category:dest==='ibadah'?'Ibadah':clean(p.category,60)||'Pribadi',frequency:'Harian',target:null,unit:'kali',archived:false}}
 else if(dest==='journal'){table='upgrade_journal_entries';const existing=await supa.rest('/rest/v1/upgrade_journal_entries?select=id,content&user_id=eq.'+ctx.userId+'&entry_date=eq.'+date,{token:ctx.token});if(!existing.ok)throw new ApiError(503,'Jurnal belum dapat diperiksa.');const old=(existing.json||[])[0];const content=clean(p.description||title,7500);if(old){const merged=clean(old.content+'\n\n'+content,8000);const r=await supa.rest('/rest/v1/upgrade_journal_entries?id=eq.'+old.id,{method:'PATCH',token:ctx.token,body:{content:merged},prefer:'return=representation'});if(!r.ok)throw new ApiError(400,'Jurnal gagal diperbarui.');const meta=await supa.rest('/rest/v1/upgrade_smart_capture_metadata',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,destination:dest,record_id:old.id,keywords:arr(p.keywords),original_text:clean(original,1800)||null},prefer:'return=minimal'});if(!meta.ok)throw new ApiError(503,'Jurnal diperbarui, tetapi kata kunci gagal disimpan.');return {destination:dest,record:old,keywords:arr(p.keywords)}}table='upgrade_journal_entries';row={user_id:ctx.userId,entry_date:date,mood:clean(p.category,40)||'Refleksi',content}}
 else if(dest==='program'){table='upgrade_programs';row={user_id:ctx.userId,title,category:clean(p.category,60)||'Pengembangan diri',description:clean(p.description,1500),start_date:date,status:'Berjalan',archived:false,evaluation:''}}
 else if(dest==='reminder'){if(!p.time)throw new ApiError(400,'Waktu pengingat belum disebut.');table='upgrade_reminders';row={user_id:ctx.userId,title,reminder_time:p.time,time_zone:'Asia/Jakarta',enabled:true}}
 else{table='upgrade_daily_tasks';row={user_id:ctx.userId,task_date:date,title,category:clean(p.category,60)||'Pribadi',status:'planned',scheduled_time:p.time,source_type:'manual',source_id:null,source_label:'Smart Capture',original_text:clean(original,1800)||null,sort_order:0,idempotency_key:randomUUID()}}
 const record=await insert(ctx,table,row);
 if(record?.id){const meta=await supa.rest('/rest/v1/upgrade_smart_capture_metadata',{method:'POST',token:ctx.token,body:{user_id:ctx.userId,destination:dest,record_id:record.id,keywords:arr(p.keywords),original_text:clean(original,1800)||null},prefer:'return=minimal'});if(!meta.ok)throw new ApiError(503,'Data tersimpan, tetapi kata kunci gagal disimpan.')}
 return {destination:dest,record,keywords:arr(p.keywords)};
}
async function saveCommand(ctx,body){
 const incoming=Array.isArray(body.entries)?body.entries:body.preview?[body.preview]:[];
 if(!incoming.length)throw new ApiError(400,'Tidak ada entri yang akan disimpan.');
 const seen=new Set();
 const entries=incoming.filter(entry=>{const date=dateOr(entry.date,null),title=clean(entry.title,180).toLocaleLowerCase('id-ID').replace(/\\s+/g,' ').trim(),key=[entry.destination,date,title].join('|');if(seen.has(key))return false;seen.add(key);return true;});
 const journal=entries.filter(entry=>entry.destination==='journal');
 const independent=entries.filter(entry=>entry.destination!=='journal');
 const saved=[];
 if(independent.length){const results=await Promise.all(independent.map(entry=>saveEntry(ctx,entry,body.original_text||entry.original_text)));saved.push(...results);}
 for(const entry of journal)saved.push(await saveEntry(ctx,entry,body.original_text||entry.original_text));
 return {saved:true,results:saved,deduplicated:incoming.length-entries.length};
}
async function listUtbk(ctx){
 const r=await supa.rest('/rest/v1/upgrade_utbk_sessions?select=*&user_id=eq.'+ctx.userId+'&order=studied_on.desc,created_at.desc&limit=30',{token:ctx.token});
 if(!r.ok)throw new ApiError(503,'Riwayat UTBK belum dapat dimuat.');return {sessions:r.json||[]};
}
module.exports={parseCommand,saveCommand,listUtbk};
