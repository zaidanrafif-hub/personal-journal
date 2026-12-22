'use strict';
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const base = String((window.PJ_CONFIG || {}).url || '').replace(/\/+$/,'');
const gate = $('#gate'), app = $('#app'), view = $('#view');
let session = null, user = null, page = 'beranda', selectedDate = isoToday(), monthCursor = new Date(), commandPreview = null, commandParsing = false, commandSaving = false, cache = {tasks:[],captureMeta:[],goals:[],habits:[],logs:[],journals:[],programs:[],programItems:[],communities:[],communityMembers:[],communityPosts:[],communityProfiles:[],communityProfile:null,communityChallenges:[],communityChallengeMembers:[],communityChallengeLogs:[],reminders:[],settings:{notifications_enabled:true,ai_enabled:true}}, toastTimer, selectedCommunityId=null, partnerData={partners:[],sent:[],received:[],shares:[],progress:{},sharedPrograms:[],sharedProgramItems:[],sharedCompletions:[]};
const today = new Date();
function isoToday(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function niceDate(v){return new Date(v+'T12:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}
function showToast(s){const t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
async function confirmDelete(message,title='Konfirmasi penghapusan'){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');
  const heading=document.createElement('h3');heading.textContent=title;
  const copy=document.createElement('p');copy.textContent=message;
  const actions=document.createElement('div');actions.className='modal-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='btn light';cancel.textContent='Batal';
  const proceed=document.createElement('button');proceed.type='button';proceed.className='btn danger';proceed.textContent='Ya, hapus permanen';
  let settled=false;
  const finish=value=>{if(settled)return;settled=true;if(dialog.open)dialog.close();dialog.remove();resolve(value)};
  cancel.addEventListener('click',()=>finish(false));
  proceed.addEventListener('click',()=>finish(true));
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false)});
  dialog.append(heading,copy,actions);actions.append(cancel,proceed);
  document.body.append(dialog);dialog.showModal();
 });
}
async function authToken(){
  if(typeof Hub==='undefined') throw new Error('Modul autentikasi Personal Journal belum dimuat.');
  session=await Hub.session();
  if(!session) throw new Error('Sesi Personal Journal tidak ditemukan. Masuk kembali melalui aplikasi utama.');
  return session;
}
let demoMode=false;
const DEMO_KEY='upgrade_id_preview_data_v1';
const demoTables=['upgrade_daily_tasks','upgrade_smart_capture_metadata','upgrade_goals','upgrade_habits','upgrade_habit_logs','upgrade_journal_entries','upgrade_programs','upgrade_program_items','upgrade_communities','upgrade_community_members','upgrade_community_posts','upgrade_community_profiles','upgrade_community_challenges','upgrade_community_challenge_members','upgrade_community_challenge_logs','upgrade_reminders','upgrade_user_settings','upgrade_shared_programs','upgrade_shared_program_items'];
function demoSeed(){
 const today=isoToday();
 return {
  upgrade_daily_tasks:[],upgrade_smart_capture_metadata:[],upgrade_goals:[{id:'demo-goal-1',user_id:'preview-user',title:'Mempersiapkan UTBK',description:'Belajar konsisten dan mengevaluasi hasil latihan.',category:'Pendidikan',progress:35,status:'active',due_date:'2027-04-01',archived:false,created_at:new Date().toISOString()}],
  upgrade_habits:[{id:'demo-habit-1',user_id:'preview-user',name:'Belajar 30 menit',category:'Belajar',frequency:'Harian',target:30,archived:false,created_at:new Date().toISOString()},{id:'demo-habit-2',user_id:'preview-user',name:'Membaca Al-Qur’an',category:'Ibadah',frequency:'Harian',target:null,archived:false,created_at:new Date().toISOString()}],
  upgrade_habit_logs:[],upgrade_journal_entries:[],upgrade_program_items:[],
  upgrade_programs:[{id:'demo-program-1',user_id:'preview-user',title:'Learning Journey',category:'Pendidikan',description:'Program membangun kebiasaan belajar.',status:'Berjalan',archived:false,created_at:new Date().toISOString()}],upgrade_communities:[],upgrade_community_members:[],upgrade_community_posts:[],upgrade_community_profiles:[],upgrade_community_challenges:[],upgrade_community_challenge_members:[],upgrade_community_challenge_logs:[],upgrade_reminders:[],upgrade_user_settings:[{user_id:'preview-user',notifications_enabled:true,ai_enabled:true}],upgrade_shared_programs:[],upgrade_shared_program_items:[]
 };
}
function readDemo(){try{const v=JSON.parse(localStorage.getItem(DEMO_KEY)||'null');if(!v||typeof v!=='object')return demoSeed();for(const k of demoTables)if(!Array.isArray(v[k]))v[k]=[];return v}catch{return demoSeed()}}
function writeDemo(v){try{localStorage.setItem(DEMO_KEY,JSON.stringify(v))}catch(e){}}
async function api(table,{method='GET',query='',body,prefer='return=representation'}={}){
 if(demoMode){
  if(!demoTables.includes(table))throw new Error('Tabel preview tidak dikenal: '+table);
  const db=readDemo(),rows=db[table],params=new URLSearchParams(query.startsWith('?')?query.slice(1):query);
  if(method==='GET'){
   let result=rows.filter(row=>{for(const [k,v] of params){if(k==='select'||k==='order'||k==='limit')continue;const [op,...rest]=v.split('.');const expected=rest.join('.');if(op==='eq'&&String(row[k])!==expected)return false;if(op==='gte'&&String(row[k])<expected)return false;}return true;});
   const order=params.get('order');if(order){const [key,dir]=order.split('.');result.sort((a,b)=>String(a[key]??'').localeCompare(String(b[key]??''))*(dir==='desc'?-1:1));}
   const limit=Number(params.get('limit'));if(limit)result=result.slice(0,limit);
   return result;
  }
  if(method==='POST'){const items=Array.isArray(body)?body:[body];const added=items.map(x=>({id:crypto.randomUUID(),created_at:new Date().toISOString(),...x}));db[table].push(...added);writeDemo(db);return added;}
  const matchesFilters=row=>{for(const [key,value] of params){if(['select','order','limit'].includes(key))continue;const [op,...parts]=value.split('.');const expected=parts.join('.');if(op==='eq'&&String(row[key])!==expected)return false;if(op==='gte'&&String(row[key])<expected)return false;}return true;};
  if(method==='PATCH'){const changed=[];db[table]=rows.map(row=>{if(matchesFilters(row)){const next={...row,...body,updated_at:new Date().toISOString()};changed.push(next);return next;}return row;});writeDemo(db);return changed;}
  if(method==='DELETE'){const deleted=rows.filter(matchesFilters);db[table]=rows.filter(row=>!matchesFilters(row));writeDemo(db);return deleted;}
  throw new Error('Metode preview tidak didukung.');
 }
 const response=await Hub.user('/rest/v1/'+table+query,{method,body,prefer});
 if(!response.ok) throw new Error(response.json?.message||response.json?.hint||('Permintaan gagal ('+response.status+').'));
 return response.json;
}
async function loadAll(){
  const own='&user_id=eq.'+encodeURIComponent(user.id);
  const [tasks,captureMeta,goals,habits,logs,journals,programs,programItems,reminders,settings,communityProfile]=await Promise.all([
    api('upgrade_daily_tasks',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)+'&task_date=eq.'+isoToday()+'&status=neq.cancelled&order=task_date.asc,sort_order.asc'}),
    api('upgrade_smart_capture_metadata',{query:'?select=destination,record_id,keywords&user_id=eq.'+encodeURIComponent(user.id)+'&order=created_at.desc'}),
    api('upgrade_goals',{query:'?select=*&archived=eq.false'+own+'&order=created_at.desc'}),
    api('upgrade_habits',{query:'?select=*&archived=eq.false'+own+'&order=created_at.desc'}),
    api('upgrade_habit_logs',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)+'&order=activity_date.desc'}),
    api('upgrade_journal_entries',{query:'?select=id,entry_date,mood,content,updated_at&user_id=eq.'+encodeURIComponent(user.id)+'&order=entry_date.desc&limit=100'}),
    api('upgrade_programs',{query:'?select=*&archived=eq.false'+own+'&order=created_at.desc'}),
    api('upgrade_program_items',{query:'?select=*&archived=eq.false'+own+'&order=sort_order.asc,created_at.asc'}),
    api('upgrade_reminders',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)+'&order=reminder_time.asc'}),
    api('upgrade_user_settings',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)}),
    api('upgrade_community_profiles',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)})
  ]);
  cache={...cache,tasks:tasks||[],captureMeta:captureMeta||[],goals:goals||[],habits:habits||[],logs:logs||[],journals:journals||[],programs:programs||[],programItems:programItems||[],reminders:reminders||[],settings:(settings||[])[0]||{notifications_enabled:true,ai_enabled:true},communityProfile:(communityProfile||[])[0]||null};
}
function pageTitle(p){return ({beranda:'Beranda',tujuan:'Tujuan',kebiasaan:'Kebiasaan',ibadah:'Ibadah',kalender:'Kalender',jurnal:'Jurnal pribadi',program:'Program',analisis:'Analisis & evaluasi',komunitas:'Komunitas',partner:'Partner',pengingat:'Pengingat',panduan:'Panduan penggunaan',ai:'AI Assistant',settings:'Privasi & Perizinan'})[p]||'Beranda'}
function nav(p){page=p;if(p==='kalender')monthCursor=new Date(selectedDate+'T12:00:00');Array.from(document.querySelectorAll('.nav-item')).forEach(b=>b.classList.toggle('active',b.dataset.page===p));$('#pageTitle').textContent=pageTitle(p);render();if(p==='komunitas')loadCommunityData();if(p==='partner'||p==='settings')loadPartnerData();if(p==='ai')loadUtbkHistory()}
function logsFor(date){return cache.logs.filter(x=>x.activity_date===date)}
function isDone(h,date){return logsFor(date).some(x=>x.habit_id===h.id&&x.completed)}
function pct(a,b){return b?Math.round(a/b*100):0}
function empty(title,desc){return '<div class="empty"><strong>'+title+'</strong>'+desc+'</div>'}
function captureTags(destination,id){const row=(cache.captureMeta||[]).find(x=>x.destination===destination&&x.record_id===id);return row?.keywords?.length?'<span class="capture-tags">'+row.keywords.map(k=>'<span class="tag">#'+esc(k)+'</span>').join(' ')+'</span>':''}
function taskMarkup(t){return '<div class="list-row">'+bulkPick('task',t.id,'Pilih tugas')+'<button class="check '+(t.status==='completed'?'done':'')+'" data-task-check="'+t.id+'" aria-label="Tandai tugas selesai">'+(t.status==='completed'?'✓':'')+'</button><div class="grow"><b>'+esc(t.title)+'</b><small>'+esc(t.category||'Pribadi')+' · '+esc(t.task_date)+(t.scheduled_time?' · '+String(t.scheduled_time).slice(0,5):'')+'</small>'+captureTags('task',t.id)+'</div></div>'}
function goalMarkup(g){const progress=Math.max(0,Math.min(100,Number(g.progress||0)));return '<div class="goal-row"><div class="goal-top"><div><b>'+esc(g.title)+'</b><br><small>'+esc(g.category||'Pribadi')+(g.due_date?' · Target '+niceDate(g.due_date):'')+'</small>'+captureTags('goal',g.id)+'</div><small>'+progress+'%</small></div><div class="progress"><span style="width:'+progress+'%"></span></div></div>'}
function habitMarkup(h,date){const done=isDone(h,date),dest=String(h.category||'').toLowerCase().includes('ibadah')?'ibadah':'habit';return '<div class="list-row"><button class="check '+(done?'done':'')+'" data-check="'+h.id+'" data-date="'+date+'" aria-label="Tandai selesai">'+(done?'✓':'')+'</button><div class="grow"><b>'+esc(h.name)+'</b><small>'+esc(h.category||'Kebiasaan')+' · '+esc(h.frequency||'Harian')+'</small>'+captureTags(dest,h.id)+'</div><button class="icon-btn" data-edit-habit="'+h.id+'" title="Edit">⋯</button></div>'}
function renderHome(){const done=cache.habits.filter(h=>isDone(h,isoToday())).length,active=cache.goals.filter(g=>g.status==='active').length,rate=pct(done,cache.habits.length),openTasks=cache.tasks.filter(t=>t.status!=='completed');const last7=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const iso=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return {date:iso,count:logsFor(iso).filter(x=>x.completed).length}});const weeklyDone=last7.reduce((n,x)=>n+x.count,0);const weeklyActive=last7.filter(x=>x.count>0).length;
return '<div class="hero"><div><p class="eyebrow">HARI INI · '+niceDate(isoToday()).toUpperCase()+'</p><h2>Hal besar tumbuh dari langkah kecil.</h2><p>Mulai dari satu hal yang ingin kamu selesaikan hari ini.</p></div><div class="hero-note">“Konsistensi lebih penting daripada kesempurnaan.”</div></div><div class="grid">'+
'<article class="card span-3"><div class="metric-label">Progres hari ini</div><div class="metric-value">'+rate+'%</div><div class="metric-foot">'+done+' dari '+cache.habits.length+' kebiasaan selesai</div></article>'+
'<article class="card span-3"><div class="metric-label">Tujuan aktif</div><div class="metric-value">'+active+'</div><div class="metric-foot">Tujuan yang sedang dikerjakan</div></article>'+
'<article class="card span-3"><div class="metric-label">Kebiasaan aktif</div><div class="metric-value">'+cache.habits.length+'</div><div class="metric-foot">Rutinitas yang kamu bangun</div></article>'+
'<article class="card span-3"><div class="metric-label">Hari tercatat</div><div class="metric-value">'+new Set(cache.logs.map(x=>x.activity_date)).size+'</div><div class="metric-foot">Riwayat aktivitas tersimpan</div></article>'+
'<article class="card span-7"><div class="card-head"><div><h3>Fokus hari ini</h3><p>Centang setelah kamu menyelesaikannya.</p></div><button class="btn light" data-go="kebiasaan">Kelola</button></div><div class="list">'+(openTasks.length?openTasks.map(taskMarkup).join(''):'')+(cache.habits.length?cache.habits.map(h=>habitMarkup(h,isoToday())).join(''):(!openTasks.length?empty('Belum ada fokus hari ini','Tambahkan tugas atau kebiasaan melalui Smart Capture atau menu terkait.'):''))+'</div></article>'+
'<article class="card span-5"><div class="card-head"><div><h3>Tujuanmu</h3><p>Hal yang sedang kamu perjuangkan.</p></div><button class="btn light" data-go="tujuan">Lihat semua</button></div>'+(cache.goals.length?cache.goals.slice(0,4).map(goalMarkup).join(''):empty('Belum ada tujuan','Tulis satu hal yang ingin kamu capai.'))+'</article>'+
'<article class="card span-12"><div class="card-head"><div><h3>Ringkasan 7 hari</h3><p>'+weeklyDone+' check-in selesai · aktivitas tercatat '+weeklyActive+' dari 7 hari.</p></div><button class="btn light" data-go="analisis">Lihat analisis</button></div><div class="bar-list">'+last7.map(x=>'<div class="bar-line"><span>'+new Date(x.date+'T12:00:00').toLocaleDateString('id-ID',{weekday:'short'})+'</span><div class="progress"><span style="width:'+pct(x.count,Math.max(1,...last7.map(y=>y.count)))+'%"></span></div><b>'+x.count+'</b></div>').join('')+'</div></article>'+
'<article class="card span-12"><div class="card-head"><div><h3>Program berjalan</h3><p>Ruang untuk perjalanan yang lebih terarah.</p></div><button class="btn light" data-go="program">Jelajahi program</button></div><div class="grid">'+(cache.programs.length?cache.programs.slice(0,3).map(p=>'<div class="card program-card span-4"><div><p class="eyebrow">'+esc(p.category||'PROGRAM')+'</p><h3>'+esc(p.title)+'</h3><p>'+esc(p.description||'Program pengembangan diri.')+'</p></div><span class="tag">'+esc(p.status||'Berjalan')+'</span></div>').join(''):empty('Belum ada program','Buat program belajar, Ramadan, kesehatan, atau keuangan.'))+'</div></article></div>'}
function renderGoals(){return '<div class="hero"><div><p class="eyebrow">ARAH & PRIORITAS</p><h2>Tentukan arah, lalu pecah menjadi langkah.</h2><p>Tujuan yang jelas membuat progres lebih mudah dievaluasi.</p></div><button class="btn dark" data-add="goal">＋ Tujuan baru</button></div><div class="grid"><article class="card span-12"><div class="card-head"><div><h3>Semua tujuan</h3><p>Perbarui progres atau arsipkan tujuan yang selesai.</p></div><span class="tag">'+cache.goals.length+' tujuan</span></div>'+(cache.goals.length?cache.goals.map(g=>'<div class="goal-row">'+bulkPick('goal',g.id,'Pilih tujuan')+'<div class="goal-top"><div><b>'+esc(g.title)+'</b><br><small>'+esc(g.description||g.category||'')+'</small>'+captureTags('goal',g.id)+'</div><div><small>'+Number(g.progress||0)+'%</small> <button class="icon-btn" data-edit-goal="'+g.id+'">⋯</button></div></div><div class="progress"><span style="width:'+Math.min(100,Number(g.progress||0))+'%"></span></div><div class="goal-top" style="margin-top:7px"><small>'+esc(g.category||'Pribadi')+' · '+(g.due_date?'Batas '+niceDate(g.due_date):'Tanpa batas waktu')+'</small><small>'+esc(g.status||'active')+'</small></div></div>').join(''):empty('Belum ada tujuan','Klik “Tujuan baru” untuk menuliskan target pertamamu.'))+'</article></div>'}
function habitWeekSummary(h){
 const today=new Date(),days=[];
 for(let i=6;i>=0;i--){const d=new Date(today);d.setDate(d.getDate()-i);const iso=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const created=String(h.created_at||'').slice(0,10);const weekday=d.getDay();const active=(!created||iso>=created);const scheduled=active&&(h.frequency!=='Hari kerja'||(weekday!==0&&weekday!==6));days.push({iso,scheduled,done:isDone(h,iso)})}
 if(h.frequency==='Mingguan'){
  const weeks=new Map();
  for(const day of days){if(!day.scheduled)continue;const d=new Date(day.iso+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const entry=weeks.get(key)||{done:false,first:day.iso};entry.done=entry.done||day.done;weeks.set(key,entry)}
  const markers=new Set([...weeks.values()].map(x=>x.first));
  const mapped=days.map(day=>{const week=new Date(day.iso+'T12:00:00');week.setDate(week.getDate()-((week.getDay()+6)%7));const key=[week.getFullYear(),String(week.getMonth()+1).padStart(2,'0'),String(week.getDate()).padStart(2,'0')].join('-');const entry=weeks.get(key);return {...day,scheduled:markers.has(day.iso),done:markers.has(day.iso)&&!!entry?.done}});
  const done=[...weeks.values()].filter(x=>x.done).length;
  return {days:mapped,eligible:weeks.size,done,rate:pct(done,weeks.size)};
 }
 const eligible=days.filter(x=>x.scheduled),done=eligible.filter(x=>x.done).length;
 return {days,eligible:eligible.length,done,rate:pct(done,eligible.length)};
}
function renderHabits(){
 const summaries=cache.habits.map(h=>({habit:h,stats:habitWeekSummary(h)}));
 const scheduled=summaries.reduce((n,x)=>n+x.stats.eligible,0),completed=summaries.reduce((n,x)=>n+x.stats.done,0);
 const cards=summaries.map(({habit:h,stats})=>'<article class="habit-detail">'+bulkPick('habit',h.id,'Pilih kebiasaan')+'<div class="list-row">'+habitMarkup(h,selectedDate)+'</div><div class="habit-week"><div class="goal-top"><small>7 hari terakhir</small><b>'+stats.done+'/'+stats.eligible+' · '+stats.rate+'%</b></div><div class="habit-week-days">'+stats.days.map(d=>'<span class="'+(d.done?'done':d.scheduled?'scheduled':'unscheduled')+'" title="'+niceDate(d.iso)+'">'+new Date(d.iso+'T12:00:00').toLocaleDateString('id-ID',{weekday:'narrow'})+'</span>').join('')+'</div></div></article>').join('');
 return '<div class="hero"><div><p class="eyebrow">RUTINITAS HARIAN</p><h2>Bangun sistem yang mendukung tujuanmu.</h2><p>Setiap tanggal memiliki catatan sendiri. Riwayat lama tetap bisa dibuka dan diedit.</p></div><button class="btn dark" data-add="habit">＋ Kebiasaan baru</button></div><div class="grid"><article class="card span-8"><div class="card-head"><div><h3>Daftar kebiasaan</h3><p>Catatan untuk '+niceDate(selectedDate)+'.</p></div><input id="habitDate" type="date" value="'+selectedDate+'" style="border:1px solid var(--line);border-radius:7px;padding:7px"></div><div class="habit-summary"><b>'+completed+' dari '+scheduled+'</b><span>check-in terjadwal tercatat dalam 7 hari terakhir</span></div><div class="habit-detail-list">'+(cards||empty('Belum ada kebiasaan','Tambahkan kebiasaan pertamamu.'))+'</div></article><article class="card span-4"><div class="card-head"><h3>Prinsip pencatatan</h3></div><p style="font:18px var(--serif)">Satu hari, satu catatan.</p><p style="font-size:11px;color:var(--muted)">Mengubah tanggal tidak menghapus aktivitas sebelumnya. Kamu bisa kembali ke tanggal mana pun dan memperbaiki catatannya. Analisis akan dihitung ulang dari log yang tersimpan.</p><p style="font-size:11px;color:var(--muted)">Lingkaran terisi menandakan selesai; lingkaran kosong menandakan jadwal yang belum dicatat.</p></article></div>'
}
function hijriParts(iso,style='short'){
 const date=new Date(iso+'T12:00:00');
 try{
  const formatter=new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura',{day:'numeric',month:style,year:'numeric'});
  const parts=formatter.formatToParts(date);
  return {day:parts.find(x=>x.type==='day')?.value||'',month:parts.find(x=>x.type==='month')?.value||'',year:parts.find(x=>x.type==='year')?.value||'',full:formatter.format(date)};
 }catch(e){return {day:'',month:'',year:'',full:'Tanggal Hijriah tidak tersedia di browser ini.'}}
}
function renderCalendar(){
 const y=monthCursor.getFullYear(),m=monthCursor.getMonth(),first=new Date(y,m,1),start=(first.getDay()+6)%7,days=new Date(y,m+1,0).getDate(),prev=new Date(y,m,0).getDate();
 let cells='';
 for(let i=0;i<42;i++){
  let d,mm=m,other=false;
  if(i<start){d=prev-start+i+1;mm=m-1;other=true}else if(i>=start+days){d=i-start-days+1;mm=m+1;other=true}else d=i-start+1;
  const date=new Date(y,mm,d),iso=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const hijri=hijriParts(iso),logCount=logsFor(iso).filter(x=>x.completed).length,has=logCount>0||cache.journals.some(x=>x.entry_date===iso);
  cells+='<button class="cal-day '+(other?'muted ':'')+(iso===isoToday()?'today ':'')+(iso===selectedDate?'selected ':'')+'" data-date="'+iso+'" aria-label="'+niceDate(iso)+', '+hijri.full+', '+logCount+' aktivitas selesai"><span class="cal-gregorian">'+d+'</span><small class="cal-hijri">'+esc(hijri.day)+'</small>'+(has?'<span class="dot"></span>':'')+'</button>';
 }
 const prefix=y+'-'+String(m+1).padStart(2,'0'),monthLogs=cache.logs.filter(x=>x.completed&&String(x.activity_date).startsWith(prefix)),activeDays=new Set(monthLogs.map(x=>x.activity_date)).size,monthJournals=cache.journals.filter(x=>String(x.entry_date).startsWith(prefix)).length,selectedLogs=logsFor(selectedDate).filter(x=>x.completed),selectedHijri=hijriParts(selectedDate,'long');
 const currentHijri=hijriParts(isoToday(),'long');
 return '<div class="hero"><div><p class="eyebrow">RIWAYAT & WAKTU</p><h2>Lihat perjalananmu, hari demi hari.</h2><p>Pilih tanggal untuk membuka dan mengedit catatan aktivitas.</p></div></div><div class="calendar-dual-date"><div><small>TANGGAL MASEHI</small><b>'+niceDate(selectedDate)+'</b></div><div><small>TANGGAL HIJRIAH</small><b>'+esc(selectedHijri.full)+'</b></div></div><div class="muted-note">Hari ini: '+niceDate(isoToday())+' · '+esc(currentHijri.full)+'. Tanggal Hijriah menggunakan kalender Umm al-Qura sebagai estimasi; penetapan awal bulan di Indonesia dapat berbeda mengikuti keputusan rukyat/sidang isbat.</div><div class="grid calendar-summary"><article class="card span-4"><div class="metric-label">Check-in bulan ini</div><div class="metric-value">'+monthLogs.length+'</div></article><article class="card span-4"><div class="metric-label">Hari aktif</div><div class="metric-value">'+activeDays+'</div></article><article class="card span-4"><div class="metric-label">Jurnal tercatat</div><div class="metric-value">'+monthJournals+'</div></article></div><article class="card"><div class="card-head"><div class="month-nav"><button data-month="-1" aria-label="Bulan sebelumnya">‹</button><h3>'+new Date(y,m,1).toLocaleDateString('id-ID',{month:'long',year:'numeric'})+'</h3><button data-month="1" aria-label="Bulan berikutnya">›</button></div><span class="tag">Masehi + Hijriah</span></div><div class="cal-head">'+['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="calendar calendar-dual">'+cells+'</div><p class="calendar-legend">Angka besar: tanggal Masehi · angka kecil: tanggal Hijriah. Titik menandakan ada check-in atau jurnal.</p></article><article class="card" style="margin-top:15px"><div class="card-head"><div><h3>Catatan '+niceDate(selectedDate)+'</h3><p>'+selectedLogs.length+' kebiasaan selesai pada tanggal ini.</p></div><button class="btn light" data-go="kebiasaan">Edit aktivitas</button></div><div class="list">'+(cache.habits.length?cache.habits.map(h=>habitMarkup(h,selectedDate)).join(''):empty('Belum ada rutinitas','Tambahkan kebiasaan untuk mulai mencatat.'))+'</div></article>';
}
function renderJournal(){return '<div class="hero"><div><p class="eyebrow">RUANG PRIBADI</p><h2>Tuliskan hal yang ingin kamu ingat.</h2><p>Jurnal ini hanya dapat dilihat oleh pemilik akun.</p></div><button class="btn dark" data-add="journal">＋ Tulis jurnal</button></div><div class="grid"><article class="card span-12"><div class="card-head"><div><h3>Catatan pribadimu</h3><p>Refleksi tidak dibagikan ke komunitas.</p></div><span class="tag">Privat</span></div>'+(cache.journals.length?cache.journals.map(j=>'<div class="journal-entry">'+bulkPick('journal',j.id,'Pilih jurnal')+'<time>'+niceDate(j.entry_date)+' · '+esc(j.mood||'Refleksi')+'</time><button class="icon-btn" style="float:right" data-edit-journal="'+j.id+'">⋯</button><p>'+esc(j.content)+'</p>'+captureTags('journal',j.id)+'</div>').join(''):empty('Belum ada tulisan','Mulai dengan refleksi singkat hari ini.'))+'</article></div>'}
function itemProgress(item){
 if(item.item_type==='task')return item.is_completed?100:0;
 if(item.item_type==='goal'){const g=cache.goals.find(x=>x.id===item.goal_id);return Math.max(0,Math.min(100,Number(g?.progress||0)))}
 if(item.item_type==='habit'){
  const habit=cache.habits.find(x=>x.id===item.habit_id);if(!habit)return 0;
  const end=new Date(),start=new Date(end);start.setDate(start.getDate()-6);
  const from=[start.getFullYear(),String(start.getMonth()+1).padStart(2,'0'),String(start.getDate()).padStart(2,'0')].join('-');
  const created=String(habit.created_at||'').slice(0,10);
  const activeDays=[];for(let i=0;i<7;i++){const day=new Date(start);day.setDate(start.getDate()+i);const iso=[day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');if(created&&iso<created)continue;if(habit.frequency==='Hari kerja'&&(day.getDay()===0||day.getDay()===6))continue;activeDays.push(iso)}
  const count=cache.logs.filter(x=>x.habit_id===item.habit_id&&x.completed&&x.activity_date>=from&&x.activity_date<=isoToday()).length;
  if(habit.frequency==='Mingguan')return count>0?100:0;
  return activeDays.length?Math.min(100,Math.round(count/activeDays.length*100)):0;
 }
 return 0;
}
function programProgress(p){
 const items=cache.programItems.filter(x=>x.program_id===p.id);
 if(!items.length){const g=cache.goals.find(x=>x.id===p.main_goal_id);return Number(g?.progress||0)}
 return Math.round(items.reduce((sum,x)=>sum+itemProgress(x),0)/items.length);
}
function renderPrograms(){
 const cards=cache.programs.map(p=>{
  const items=cache.programItems.filter(x=>x.program_id===p.id);
  const mainGoal=cache.goals.find(x=>x.id===p.main_goal_id);
  const groups=Object.groupBy?Object.groupBy(items,x=>x.phase_title||'Tahap 1'):items.reduce((a,x)=>{(a[x.phase_title||'Tahap 1']??=[]).push(x);return a},{});
  const phaseMarkup=Object.entries(groups).map(([phase,phaseItems])=>{
   const rows=phaseItems.map(item=>{
    const habit=item.habit_id?cache.habits.find(x=>x.id===item.habit_id):null;
    const goal=item.goal_id?cache.goals.find(x=>x.id===item.goal_id):null;
    const label=habit?.name||goal?.title||item.title;
    const type=item.item_type==='habit'?'Kebiasaan':item.item_type==='goal'?'Tujuan':'Tugas';
    const trailing=habit?'<button class="check '+(isDone(habit,isoToday())?'done':'')+'" data-check="'+habit.id+'" data-date="'+isoToday()+'" aria-label="Check-in kebiasaan hari ini">'+(isDone(habit,isoToday())?'✓':'')+'</button>':goal?'<span class="tag">'+Number(goal.progress||0)+'% tercapai</span>':'<button class="check '+(item.is_completed?'done':'')+'" data-complete-item="'+item.id+'" aria-label="Ubah status tugas">'+(item.is_completed?'✓':'')+'</button>';
    const due=item.due_date?' · '+niceDate(item.due_date):'';
    return '<div class="list-row program-item-row">'+bulkPick('programItem',item.id,'Pilih item program')+trailing+'<div class="grow"><b>'+esc(label)+'</b><small>'+type+due+'</small></div><button class="icon-btn" data-edit-program-item="'+item.id+'" title="Edit item">⋯</button></div>';
   }).join('');
   return '<section class="program-phase"><div class="card-head"><b>'+esc(phase)+'</b><span class="tag">'+phaseItems.filter(x=>x.item_type==='task'&&x.is_completed).length+'/'+phaseItems.filter(x=>x.item_type==='task').length+' tugas selesai</span></div><div class="list">'+rows+'</div></section>';
  }).join('');
  const progress=programProgress(p),tasks=items.filter(x=>x.item_type==='task'),done=tasks.filter(x=>x.is_completed).length;
  return '<article class="card program-card span-6">'+bulkPick('program',p.id,'Pilih program')+'<div><p class="eyebrow">'+esc(p.category||'PROGRAM')+'</p><h3>'+esc(p.title)+'</h3>'+captureTags('program',p.id)+'<p>'+esc(p.description||'')+'</p></div><div class="card-head"><span class="tag">'+esc(p.status||'Berjalan')+'</span><button class="icon-btn" data-edit-program="'+p.id+'" title="Edit program">⋯</button></div>'+(mainGoal?'<p class="program-main-goal"><small>Tujuan utama</small><br><b>'+esc(mainGoal.title)+'</b></p>':'')+'<div class="program-progress"><div class="goal-top"><b>Progres program</b><strong>'+progress+'%</strong></div><div class="progress"><span style="width:'+progress+'%"></span></div><small>'+done+' dari '+tasks.length+' tugas selesai'+(items.some(x=>x.item_type==='habit')?' · Kebiasaan dinilai dari konsistensi 7 hari':'')+'</small></div><div class="program-items"><div class="card-head"><div><b>Rencana & tahapan</b><p>'+items.length+' item dalam '+Object.keys(groups).length+' tahap</p></div><div class="program-actions"><button class="btn light" data-add-program-task="'+p.id+'">＋ Tugas</button><button class="btn light" data-add-program-item="'+p.id+'">＋ Hubungkan</button></div></div>'+(phaseMarkup||empty('Belum ada langkah','Tambahkan tugas atau hubungkan kebiasaan yang sudah kamu miliki.'))+'</div><details class="program-evaluation"><summary>Evaluasi program</summary><p>'+(p.evaluation?esc(p.evaluation):'Belum ada evaluasi. Klik menu edit program untuk menambahkan catatan evaluasi.')+'</p></details></article>';
 }).join('');
 return '<div class="hero"><div><p class="eyebrow">PERJALANAN TERARAH</p><h2>Ubah tujuan menjadi langkah yang bisa dijalankan.</h2><p>Bagi rencana ke dalam tahap, tambahkan tugas, dan hubungkan kebiasaan atau tujuan yang sudah ada. Progres dihitung dari aktivitas yang tercatat.</p></div><button class="btn dark" data-add="program">＋ Program baru</button></div><div class="grid">'+(cards||'<article class="card span-12">'+empty('Belum ada program','Buat program pertama untuk mulai menyusun tahapan dan aktivitasmu.')+'</article>')+'</div>';
}
function renderAnalysis(){
 const todayDate=new Date(),todayIso=isoToday();
 const dayIso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const startWeek=new Date(todayDate);startWeek.setHours(0,0,0,0);startWeek.setDate(startWeek.getDate()-6);
 const prevStart=new Date(startWeek);prevStart.setDate(prevStart.getDate()-7);
 const weekDates=Array.from({length:7},(_,i)=>{const d=new Date(startWeek);d.setDate(d.getDate()+i);return dayIso(d)});
 const prevDates=Array.from({length:7},(_,i)=>{const d=new Date(prevStart);d.setDate(d.getDate()+i);return dayIso(d)});
 const doneOn=date=>cache.logs.filter(x=>x.activity_date===date&&x.completed).length;
 const weekDone=weekDates.reduce((n,d)=>n+doneOn(d),0),prevDone=prevDates.reduce((n,d)=>n+doneOn(d),0);
 const weekActive=weekDates.filter(d=>doneOn(d)>0).length,prevActive=prevDates.filter(d=>doneOn(d)>0).length;
 const monthStart=new Date(todayDate.getFullYear(),todayDate.getMonth(),1),monthEnd=new Date(todayDate.getFullYear(),todayDate.getMonth()+1,0);
 const monthDates=Array.from({length:monthEnd.getDate()},(_,i)=>{const d=new Date(monthStart);d.setDate(i+1);return dayIso(d)});
 const monthDone=monthDates.reduce((n,d)=>n+doneOn(d),0);
 const monthActive=monthDates.filter(d=>doneOn(d)>0).length;
 const monthTarget=cache.habits.reduce((n,h)=>{
  const created=String(h.created_at||'').slice(0,10);
  const eligible=monthDates.filter(d=>d<=todayIso&&(!created||d>=created));
  if(h.frequency==='Mingguan'){
   const weeks=new Set(eligible.map(d=>{const date=new Date(d+'T12:00:00');date.setDate(date.getDate()-((date.getDay()+6)%7));return dayIso(date)}));
   return n+weeks.size;
  }
  return n+eligible.filter(d=>{const weekday=new Date(d+'T12:00:00').getDay();return h.frequency!=='Hari kerja'||(weekday!==0&&weekday!==6)}).length;
 },0);
 const completedHabitDays=cache.logs.filter(x=>x.completed&&x.activity_date>=monthDates[0]&&x.activity_date<=todayIso).length;
 const monthProgress=pct(completedHabitDays,monthTarget);
 const max=Math.max(1,...weekDates.map(doneOn));
 const total=cache.logs.filter(x=>x.completed).length;
 const activeDays=new Set(cache.logs.filter(x=>x.completed).map(x=>x.activity_date)).size;
 const delta=weekDone-prevDone;
 const trend=delta>0?'naik '+delta+' check-in':delta<0?'turun '+Math.abs(delta)+' check-in':'sama dengan minggu sebelumnya';
 const reflection=weekDone===0?'Belum ada check-in pada tujuh hari terakhir. Mulai dari satu kebiasaan kecil yang realistis.':weekActive>=5?'Aktivitas tercatat pada '+weekActive+' dari 7 hari. Pertahankan ritme yang terasa masuk akal.':'Aktivitas tercatat pada '+weekActive+' dari 7 hari. Coba pilih satu rutinitas inti untuk dijaga lebih konsisten.';
 const weekBars=weekDates.map(d=>'<div class="bar-line"><span>'+new Date(d+'T12:00:00').toLocaleDateString('id-ID',{weekday:'short'})+'</span><div class="progress"><span style="width:'+pct(doneOn(d),max)+'%"></span></div><b>'+doneOn(d)+'</b></div>').join('');
 const recent=cache.logs.slice().sort((a,b)=>String(b.activity_date).localeCompare(String(a.activity_date))).slice(0,8);
 const recentRows=recent.map(log=>{const h=cache.habits.find(x=>x.id===log.habit_id);return '<div class="list-row"><span class="check '+(log.completed?'done':'')+'">'+(log.completed?'✓':'–')+'</span><div class="grow"><b>'+esc(h?.name||'Kebiasaan diarsipkan')+'</b><small>'+niceDate(log.activity_date)+' · '+(log.completed?'Selesai':'Belum selesai')+'</small></div></div>'}).join('');
 return '<div class="hero"><div><p class="eyebrow">DATA, BUKAN PENILAIAN DIRI</p><h2>Evaluasi untuk memahami pola.</h2><p>Bandingkan target dengan catatan nyata, lalu gunakan hasilnya untuk menyesuaikan rencana.</p></div><button class="btn dark" data-export>Ekspor cadangan</button></div>'+
 '<div class="grid">'+
 '<article class="card span-3"><div class="metric-label">Check-in sepanjang waktu</div><div class="metric-value">'+total+'</div><div class="metric-foot">Catatan selesai tersimpan</div></article>'+
 '<article class="card span-3"><div class="metric-label">Hari aktif</div><div class="metric-value">'+activeDays+'</div><div class="metric-foot">Tanggal dengan check-in selesai</div></article>'+
 '<article class="card span-3"><div class="metric-label">Check-in minggu ini</div><div class="metric-value">'+weekDone+'</div><div class="metric-foot">'+trend+'</div></article>'+
 '<article class="card span-3"><div class="metric-label">Tujuan aktif</div><div class="metric-value">'+cache.goals.filter(g=>g.status==='active').length+'</div><div class="metric-foot">Sedang dikerjakan</div></article>'+
 '<article class="card span-7"><div class="card-head"><div><h3>Perkembangan 7 hari terakhir</h3><p>Jumlah kebiasaan yang ditandai selesai setiap hari.</p></div><span class="tag">'+weekActive+'/7 hari aktif</span></div><div class="bar-list">'+weekBars+'</div><div class="analysis-compare"><span>Minggu ini <b>'+weekDone+'</b></span><span>Minggu sebelumnya <b>'+prevDone+'</b></span><span>Selisih <b>'+(delta>0?'+':'')+delta+'</b></span></div></article>'+
 '<article class="card span-5"><div class="card-head"><div><h3>Ringkasan bulan ini</h3><p>'+monthStart.toLocaleDateString('id-ID',{month:'long',year:'numeric'})+'</p></div></div><div class="metric-value">'+monthProgress+'%</div><div class="progress"><span style="width:'+monthProgress+'%"></span></div><div class="metric-foot">'+completedHabitDays+' check-in selesai dari '+monthTarget+' peluang kebiasaan terjadwal sampai hari ini.</div><div class="analysis-compare"><span>Hari aktif <b>'+monthActive+'</b></span><span>Check-in bulan ini <b>'+monthDone+'</b></span></div></article>'+
 '<article class="card span-7"><div class="card-head"><div><h3>Evaluasi otomatis</h3><p>Kesimpulan berbasis catatan yang tersimpan, bukan penilaian kepribadian.</p></div></div><p class="analysis-reflection">'+esc(reflection)+'</p><p class="metric-foot">Minggu ini: '+weekDone+' check-in; minggu sebelumnya: '+prevDone+'.</p></article>'+
 '<article class="card span-5"><div class="card-head"><div><h3>Target dan realisasi</h3><p>Perkiraan kesempatan check-in bulan berjalan.</p></div></div><div class="analysis-compare"><span>Target terjadwal <b>'+monthTarget+'</b></span><span>Realisasi <b>'+completedHabitDays+'</b></span><span>Belum tercatat <b>'+Math.max(0,monthTarget-completedHabitDays)+'</b></span></div><small class="metric-foot">Jadwal mingguan dihitung pada hari Senin sebagai satu kesempatan mingguan. Angka ini mengukur check-in, bukan kualitas aktivitas.</small></article>'+
 '<article class="card span-12"><div class="card-head"><div><h3>Riwayat terbaru</h3><p>Delapan catatan aktivitas terakhir.</p></div></div><div class="list">'+(recentRows||empty('Belum ada riwayat','Check-in kebiasaan akan muncul di sini.'))+'</div></article></div>';
}
function openPartnerEmail(email,token){const inviteUrl=location.origin+location.pathname+'?partner_invite='+encodeURIComponent(token);const subject='Undangan menjadi partner di Personal Journal';const body='Halo! Aku mengundangmu menjadi partner di Personal Journal.\n\nBuka tautan ini, masuk menggunakan email yang menerima undangan, lalu tekan Terima undangan:\n'+inviteUrl+'\n\nJika kamu tidak mengenal undangan ini, abaikan pesan ini.';location.href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}
async function handlePartnerDecision(fn,token){try{if(demoMode)throw new Error('Fitur ini membutuhkan akun Personal Journal yang terhubung.');const response=await Hub.user('/rest/v1/rpc/'+fn,{method:'POST',body:{p_token:token}});if(!response.ok)throw new Error(response.json?.message||'Undangan gagal diproses.');const url=new URL(location.href);url.searchParams.delete('partner_invite');history.replaceState({},'',url);showToast(fn.includes('accept')?'Partner berhasil terhubung.':'Undangan ditolak.');await loadPartnerData()}catch(e){showToast(e.message||'Terjadi kesalahan saat memproses undangan.')}}
async function loadPartnerData(){
 if(demoMode){partnerData={partners:[],sent:[],received:[],shares:[],progress:{},sharedPrograms:[],sharedProgramItems:[],sharedCompletions:[]};if(page==='partner'||page==='settings')render();return}
 try{
  const response=await Hub.user('/rest/v1/rpc/upgrade_list_partner_data',{method:'POST',body:{}});
  if(!response.ok)throw new Error(response.json?.message||'Gagal memuat data partner.');
  partnerData=response.json||{partners:[],sent:[],received:[]};
  partnerData.shares=[];partnerData.progress={};partnerData.sharedPrograms=[];partnerData.sharedProgramItems=[];partnerData.sharedCompletions=[];
  const shareResponse=await Hub.user('/rest/v1/upgrade_partner_shares?select=*&or=(owner_id.eq.'+user.id+',partner_id.eq.'+user.id+')');
  if(!shareResponse.ok)throw new Error(shareResponse.json?.message||'Gagal memuat izin berbagi partner.');
  partnerData.shares=shareResponse.json||[];
  const sharedResponse=await Hub.user('/rest/v1/upgrade_shared_programs?select=*&or=(created_by.eq.'+user.id+',partner_id.eq.'+user.id+')&order=created_at.desc');if(!sharedResponse.ok)throw new Error(sharedResponse.json?.message||'Gagal memuat program bersama.');partnerData.sharedPrograms=sharedResponse.json||[];
  if(partnerData.sharedPrograms.length){const ids=partnerData.sharedPrograms.map(x=>x.id).join(',');const itemResponse=await Hub.user('/rest/v1/upgrade_shared_program_items?select=*&program_id=in.('+ids+')&order=sort_order.asc,created_at.asc');if(!itemResponse.ok)throw new Error(itemResponse.json?.message||'Gagal memuat tugas program bersama.');partnerData.sharedProgramItems=itemResponse.json||[];if(partnerData.sharedProgramItems.length){const itemIds=partnerData.sharedProgramItems.map(x=>x.id).join(',');const completionResponse=await Hub.user('/rest/v1/upgrade_shared_program_item_completions?select=*&item_id=in.('+itemIds+')');if(!completionResponse.ok)throw new Error(completionResponse.json?.message||'Gagal memuat progres masing-masing anggota. Pastikan migrasi progres personal sudah diterapkan.');partnerData.sharedCompletions=completionResponse.json||[];}}
  const since=new Date();since.setDate(since.getDate()-6);
  const sinceIso=[since.getFullYear(),String(since.getMonth()+1).padStart(2,'0'),String(since.getDate()).padStart(2,'0')].join('-');
  await Promise.all((partnerData.partners||[]).map(async p=>{
   const incoming=partnerData.shares.find(x=>x.owner_id===p.user_id&&x.partner_id===user.id);
   if(!incoming)return;
   const progress={habits:[],logs:[],goals:[],programs:[],items:[]};
   const requests=[];
   if(incoming.share_habits){
    requests.push(Hub.user('/rest/v1/upgrade_habits?select=id,name,frequency,category&user_id=eq.'+p.user_id+'&archived=eq.false&order=created_at.asc').then(r=>{if(!r.ok)throw new Error(r.json?.message||'Gagal membaca kebiasaan partner.');progress.habits=r.json||[]}));
    requests.push(Hub.user('/rest/v1/upgrade_habit_logs?select=habit_id,activity_date,completed&user_id=eq.'+p.user_id+'&activity_date=gte.'+sinceIso).then(r=>{if(!r.ok)throw new Error(r.json?.message||'Gagal membaca check-in partner.');progress.logs=r.json||[]}));
   }
   if(incoming.share_goals)requests.push(Hub.user('/rest/v1/upgrade_goals?select=id,title,progress,status,due_date&user_id=eq.'+p.user_id+'&archived=eq.false').then(r=>{if(!r.ok)throw new Error(r.json?.message||'Gagal membaca tujuan partner.');progress.goals=r.json||[]}));
   if(incoming.share_programs){
    requests.push(Hub.user('/rest/v1/upgrade_programs?select=id,title,status&user_id=eq.'+p.user_id+'&archived=eq.false').then(r=>{if(!r.ok)throw new Error(r.json?.message||'Gagal membaca program partner.');progress.programs=r.json||[]}));
    requests.push(Hub.user('/rest/v1/upgrade_program_items?select=id,program_id,title,item_type,is_completed&user_id=eq.'+p.user_id+'&archived=eq.false').then(r=>{if(!r.ok)throw new Error(r.json?.message||'Gagal membaca tahapan program partner.');progress.items=r.json||[]}));
   }
   await Promise.all(requests);partnerData.progress[p.user_id]=progress;
  }));
  if(page==='partner'||page==='settings')render();
 }catch(e){showToast('Partner gagal dimuat: '+e.message)}
}
function partnerStatus(s,expiresAt){if(s==='pending'&&expiresAt&&new Date(expiresAt).getTime()<Date.now())return 'expired';return ({pending:'Menunggu jawaban',accepted:'Diterima',declined:'Ditolak',cancelled:'Dibatalkan',expired:'Kedaluwarsa'})[s]||s}
function renderPartner(){
 const inviteToken=new URLSearchParams(location.search).get('partner_invite')||'';
 const incoming=partnerData.received.filter(x=>partnerStatus(x.status,x.expires_at)==='pending');
 const sent=partnerData.sent.filter(x=>partnerStatus(x.status,x.expires_at)==='pending');
 const partnerRows=partnerData.partners.length?partnerData.partners.map(p=>{
  const own=partnerData.shares.find(x=>x.owner_id===user.id&&x.partner_id===p.user_id)||{};
  const their=partnerData.shares.find(x=>x.owner_id===p.user_id&&x.partner_id===user.id)||{};
  const progress=partnerData.progress[p.user_id]||{};
  const hasShare=!!(their.share_habits||their.share_goals||their.share_programs);
  const habitRows=(progress.habits||[]).map(h=>{const done=(progress.logs||[]).filter(l=>l.habit_id===h.id&&l.completed).length;return '<div class="partner-progress-line"><span>'+esc(h.name)+'</span><b>'+done+' check-in / 7 hari</b></div>'}).join('');
  const goalRows=(progress.goals||[]).map(g=>'<div class="partner-progress-line"><span>'+esc(g.title)+'</span><b>'+Math.max(0,Math.min(100,Number(g.progress||0)))+'%</b></div>').join('');
  const programRows=(progress.programs||[]).map(g=>{const items=(progress.items||[]).filter(x=>x.program_id===g.id),done=items.filter(x=>x.item_type==='task'&&x.is_completed).length,total=items.filter(x=>x.item_type==='task').length;return '<div class="partner-progress-line"><span>'+esc(g.title)+'</span><b>'+(total?done+'/'+total+' tugas':'Program aktif')+'</b></div>'}).join('');
  const shareSummary=hasShare?'<div class="partner-progress"><div class="partner-progress-head"><b>Progres yang dibagikan</b><span class="tag">Izin aktif</span></div><div class="partner-progress-stats">'+(their.share_habits?'<span><b>'+(progress.habits||[]).length+'</b> kebiasaan</span>':'')+(their.share_goals?'<span><b>'+(progress.goals||[]).length+'</b> tujuan</span>':'')+(their.share_programs?'<span><b>'+(progress.programs||[]).length+'</b> program</span>':'')+'</div>'+(habitRows||'')+(goalRows||'')+(programRows||'')+'</div>':'<div class="partner-progress muted-note">Partner belum membagikan progres. Mereka dapat mengaktifkan izin dari akunnya sendiri.</div>';
  return '<article class="partner-card"><div class="partner-row"><span class="partner-avatar">'+esc((p.email||'?').slice(0,1).toUpperCase())+'</span><div class="grow"><b>'+esc(p.email||'Partner')+'</b><small>Terhubung sejak '+new Date(p.connected_at).toLocaleDateString('id-ID',{dateStyle:'medium'})+'</small></div><button class="btn light" type="button" data-partner-remove="'+esc(p.user_id)+'" data-partner-email="'+esc(p.email||'partner')+'">Hapus partner</button></div>'+shareSummary+
  '<form class="partner-share-form" data-partner-share="'+esc(p.user_id)+'"><b>Bagikan progres saya kepada partner ini</b><label class="partner-share-master"><input type="checkbox" name="share_all_progress" '+((own.share_habits&&own.share_goals&&own.share_programs)?'checked':'')+'> Izinkan melihat progres saya</label><small>'+((own.share_habits||own.share_goals||own.share_programs)&&!(own.share_habits&&own.share_goals&&own.share_programs)?'Saat ini hanya sebagian kategori yang dibagikan. Aktifkan sakelar untuk membagikan semua progres, atau matikan untuk mencabut seluruh izin. ':'')+'Jika aktif, partner dapat melihat kebiasaan, tujuan, dan program. Jurnal pribadi, Keuangan, dan Food Log tetap tertutup.</small><div class="partner-share-foot"><small>Pengaturan bisa dimatikan kapan saja.</small><button class="btn dark" type="submit">Simpan</button></div></form></article>';
 }).join(''):'<div class="empty"><strong>Belum ada partner terhubung</strong>Undang rekan melalui email untuk mulai menghubungkan akun.</div>';
 const sharedProgramRows=(partnerData.sharedPrograms||[]).map(sp=>{const items=(partnerData.sharedProgramItems||[]).filter(x=>x.program_id===sp.id),otherId=sp.created_by===user.id?sp.partner_id:sp.created_by,other=partnerData.partners.find(p=>p.user_id===otherId),myDone=items.filter(it=>partnerData.sharedCompletions.some(c=>c.item_id===it.id&&c.user_id===user.id&&c.completed)).length,otherDone=items.filter(it=>partnerData.sharedCompletions.some(c=>c.item_id===it.id&&c.user_id===otherId&&c.completed)).length,myRate=items.length?Math.round(myDone/items.length*100):0,otherRate=items.length?Math.round(otherDone/items.length*100):0;return '<article class="shared-program-card"><div class="shared-program-head"><div><p class="eyebrow">PROGRAM BERSAMA · 2 ANGGOTA</p><h3>'+esc(sp.title)+'</h3><p>'+esc(sp.description||'')+'</p></div><span class="tag">'+items.length+' tugas</span></div><div class="shared-member-progress"><div><div class="shared-member-progress-head"><b>Kamu</b><strong>'+myDone+'/'+items.length+' · '+myRate+'%</strong></div><div class="shared-program-progress"><span style="width:'+myRate+'%"></span></div></div><div><div class="shared-member-progress-head"><b>'+esc(other?.email||'Partner')+'</b><strong>'+otherDone+'/'+items.length+' · '+otherRate+'%</strong></div><div class="shared-program-progress partner-progress-track"><span style="width:'+otherRate+'%"></span></div></div></div><div class="shared-program-tasks">'+(items.map(it=>{const mine=partnerData.sharedCompletions.some(c=>c.item_id===it.id&&c.user_id===user.id&&c.completed),theirs=partnerData.sharedCompletions.some(c=>c.item_id===it.id&&c.user_id===otherId&&c.completed);return '<div class="shared-task-row shared-task-row-personal"><label><input type="checkbox" data-shared-task-toggle="'+it.id+'" '+(mine?'checked':'')+'><span class="'+(mine?'is-complete':'')+'">'+esc(it.title)+'</span></label><div class="shared-task-member-status"><small>Kamu: <b>'+(mine?'Selesai':'Belum')+'</b></small><small>'+esc(other?.email||'Partner')+': <b>'+(theirs?'Selesai':'Belum')+'</b></small></div>'+(it.due_date?'<small>'+niceDate(it.due_date)+'</small>':'')+'<button class="icon-btn" type="button" data-shared-task-edit="'+it.id+'" aria-label="Edit tugas">✎</button><button class="icon-btn" type="button" data-shared-task-delete="'+it.id+'" aria-label="Hapus tugas">×</button></div>'}).join('')||'<p class="muted-note">Belum ada tugas.</p>')+'</div><form class="shared-task-form" data-shared-task-create="'+sp.id+'"><input name="title" required maxlength="180" placeholder="Tambah tugas bersama"><input name="due_date" type="date" aria-label="Batas waktu"><button class="btn light" type="submit">Tambah tugas</button></form></article>'}).join('');
 const receivedRows=partnerData.received.length?partnerData.received.map(x=>{const status=partnerStatus(x.status,x.expires_at);return '<div class="partner-invite-row"><div class="grow"><b>'+esc(x.email||'Partner')+'</b><small>'+(status==='pending'?'Mengundangmu':partnerStatus(status))+' · '+new Date(x.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})+'</small></div>'+(status==='pending'?'<button class="btn dark" type="button" data-partner-accept="'+esc(x.token)+'">Terima</button><button class="btn light" type="button" data-partner-decline="'+esc(x.token)+'">Tolak</button>':'<span class="tag">'+partnerStatus(status)+'</span>')+'</div>'}).join(''):'<div class="muted-note">Tidak ada undangan masuk.</div>';
 const sentRows=partnerData.sent.length?partnerData.sent.map(x=>{const status=partnerStatus(x.status,x.expires_at);return '<div class="partner-invite-row"><div class="grow"><b>'+esc(x.email)+'</b><small>'+partnerStatus(status)+' · '+new Date(x.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})+'</small></div>'+(status==='pending'?'<button class="btn light" type="button" data-partner-resend="'+esc(x.token)+'" data-partner-email="'+esc(x.email)+'">Buka email</button><button class="btn light" type="button" data-partner-copy="'+esc(x.token)+'">Salin tautan</button>':'<span class="tag">'+partnerStatus(status)+'</span>')+'<button class="btn light" type="button" data-partner-cancel="'+esc(x.id)+'" data-invite-status="'+esc(status)+'">'+(status==='pending'?'Hapus undangan':'Hapus riwayat')+'</button>'+'</div>'}).join(''):'<div class="muted-note">Belum ada undangan yang dikirim.</div>';
 const inviteRecord=partnerData.received.find(x=>String(x.token)===inviteToken);
 const linkInvite=inviteRecord&&partnerStatus(inviteRecord.status,inviteRecord.expires_at)==='pending';
 const inviteState=inviteRecord?partnerStatus(inviteRecord.status,inviteRecord.expires_at):'invalid';
 const inviteSpotlight=inviteToken?'<section class="partner-invite-spotlight" role="dialog" aria-modal="true" aria-labelledby="partnerInviteTitle"><div class="partner-invite-spotlight-card"><div class="partner-invite-symbol">'+(linkInvite?'✉':'!')+'</div><p class="eyebrow">UNDANGAN PARTNER PERSONAL JOURNAL</p><h2 id="partnerInviteTitle">'+(linkInvite?'Kamu mendapat undangan partner':'Undangan tidak dapat digunakan')+'</h2><p>'+(linkInvite?'Undangan dikirim ke <b>'+esc(user.email||'akun ini')+'</b>. Hubungkan akunmu untuk mulai menyusun progres bersama.':inviteRecord?'Status undangan: <b>'+esc(inviteState)+'</b>. Minta pengirim mengirim undangan baru jika kamu masih ingin terhubung.':'Undangan tidak ditemukan untuk akun ini. Pastikan kamu masuk dengan email penerima atau minta pengirim memeriksa tautannya.')+'</p>'+(linkInvite?'<div class="partner-invite-spotlight-actions"><button class="btn dark partner-invite-accept" type="button" data-partner-accept="'+esc(inviteToken)+'">Terima undangan</button><button class="btn light" type="button" data-partner-decline="'+esc(inviteToken)+'">Tolak undangan</button></div>':'<div class="partner-invite-spotlight-actions"><a class="btn light" href="/upgrade/">Kembali ke Partner</a></div>')+'<small>'+(linkInvite?'Persetujuan berbagi progres tetap bisa diatur terpisah setelah terhubung.':'Demi keamanan, undangan hanya dapat diproses oleh akun email yang dituju.')+'</small></div></section>':'';
 return inviteSpotlight+'<div class="hero"><div><p class="eyebrow">KONEKSI PRIBADI</p><h2>Bangun progres bersama partner.</h2><p>Undang rekan dengan email mereka. Koneksi aktif setelah penerima menyetujui undangan. Berbagi progres selalu membutuhkan persetujuan terpisah.</p></div></div>'+
 (inviteToken?'<article class="card partner-invite-banner"><b>Undangan partner tersedia</b><p>'+(linkInvite?'Undangan ini ditujukan untuk akun '+esc(user.email)+'.':'Tautan undangan terdeteksi. Pastikan kamu masuk dengan email yang menerima undangan; sistem akan memeriksa kecocokan email saat kamu menyetujui.')+'</p><button class="btn dark" type="button" data-partner-accept="'+esc(inviteToken)+'">Terima undangan</button><button class="btn light" type="button" data-partner-decline="'+esc(inviteToken)+'">Tolak undangan</button></article>':'')+
 '<article class="card shared-programs-section"><div class="card-head"><div><h3>Program bersama</h3><p>Susun target, bagi tugas, dan lihat progres dari kedua akun.</p></div><span class="tag">'+(partnerData.sharedPrograms||[]).length+' program</span></div>'+(sharedProgramRows||'<p class="muted-note">Belum ada program bersama. Pilih partner yang sudah terhubung untuk memulainya.</p>')+'<form class="shared-program-create" data-shared-program-create><h3>Bangun program bersama</h3><div class="field"><label>Partner</label><select name="partner_id" required><option value="">Pilih partner</option>'+partnerData.partners.map(p=>'<option value="'+esc(p.user_id)+'">'+esc(p.email||'Partner')+'</option>').join('')+'</select></div><div class="field"><label>Nama program</label><input name="title" required maxlength="120" placeholder="Contoh: 30 hari konsisten belajar"></div><div class="field"><label>Deskripsi</label><textarea name="description" rows="2" maxlength="500" placeholder="Apa yang ingin dicapai bersama?"></textarea></div><div class="field"><label>Batas waktu (opsional)</label><input name="due_date" type="date"></div><button class="btn dark" type="submit" '+(!partnerData.partners.length?'disabled':'')+'>＋ Buat program bersama</button></form></article>'+
 '<div class="grid partner-grid"><article class="card span-7"><div class="card-head"><div><h3>Partner saya</h3><p>'+partnerData.partners.length+' akun terhubung</p></div><span class="tag">'+partnerData.partners.length+' aktif</span></div><div class="partner-list">'+partnerRows+'</div>'+
 '<form class="partner-invite-form" data-partner-invite><h3>Undang partner melalui email</h3><p>Masukkan email yang digunakan rekan untuk akun Personal Journal.</p><label for="partnerEmail">Alamat email partner</label><input id="partnerEmail" name="email" type="email" autocomplete="email" placeholder="nama@email.com" required maxlength="254"><button class="btn dark" type="submit">Buat undangan email</button><small>Undangan disimpan di akunmu. Aplikasi email akan terbuka dengan pesan siap kirim; kamu tetap perlu menekan Kirim di aplikasi email.</small></form></article>'+
 '<article class="card span-5"><div class="card-head"><div><h3>Undangan masuk</h3><p>Persetujuan dari rekanmu</p></div><span class="tag">'+incoming.length+' menunggu</span></div><div class="partner-list">'+receivedRows+'</div></article></div>'+
 '<article class="card partner-sent-card"><div class="card-head"><div><h3>Undangan terkirim</h3><p>Pantau status undangan yang kamu kirim.</p></div><span class="tag">'+sent.length+' menunggu</span></div><div class="partner-list">'+sentRows+'</div></article>'+
 '<p class="partner-privacy">Privasi: jurnal pribadi, keuangan, Food Log, dan komunitas tidak dibagikan melalui Partner. Setiap akun mengatur izin berbagi masing-masing; mencabut izin akan menghentikan akses progres berikutnya.</p>';
}

function communityCard(c){
 return '<button class="community-choice '+(c.id===selectedCommunityId?'selected':'')+'" type="button" data-select-community="'+c.id+'"><span><b>'+esc(c.name)+'</b><small>'+esc(c.description||'Komunitas')+'</small></span><span class="tag">'+(c.my_role==='owner'?'Pemilik':'Anggota')+'</span></button>';
}
async function loadCommunityData(){
 try{
  let memberships=[];
  if(demoMode){memberships=await api('upgrade_community_members',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)});}
  else{const mr=await Hub.user('/rest/v1/upgrade_community_members?select=community_id,role,joined_at&user_id=eq.'+encodeURIComponent(user.id));if(!mr.ok)throw new Error(mr.json?.message||'Gagal memuat keanggotaan komunitas.');memberships=mr.json||[];}
  const ids=memberships.map(x=>x.community_id);
  let communities=[];
  if(ids.length){
   if(demoMode){for(const id of ids){const rows=await api('upgrade_communities',{query:'?select=*&id=eq.'+encodeURIComponent(id)});communities.push(...rows)}}
   else{const cr=await Hub.user('/rest/v1/upgrade_communities?select=*&id=in.('+ids.join(',')+')&order=created_at.desc');if(!cr.ok)throw new Error(cr.json?.message||'Gagal memuat komunitas.');communities=cr.json||[];}
  }
  cache.communities=communities.map(c=>({...c,my_role:memberships.find(m=>m.community_id===c.id)?.role||'member'}));
  if(!cache.communities.some(c=>c.id===selectedCommunityId))selectedCommunityId=cache.communities[0]?.id||null;
  cache.communityMembers=[];cache.communityPosts=[];cache.communityProfiles=[];cache.communityChallenges=[];cache.communityChallengeMembers=[];cache.communityChallengeLogs=[];
  if(selectedCommunityId){
   const q='?select=*&community_id=eq.'+encodeURIComponent(selectedCommunityId);
   if(demoMode){
    cache.communityMembers=await api('upgrade_community_members',{query:q});
    cache.communityPosts=await api('upgrade_community_posts',{query:q+'&order=created_at.desc'});
    cache.communityChallenges=await api('upgrade_community_challenges',{query:q+'&order=created_at.desc'});
   }else{
    const [mr,pr,chr]=await Promise.all([
     Hub.user('/rest/v1/upgrade_community_members?select=*&community_id=eq.'+selectedCommunityId+'&order=joined_at.asc'),
     Hub.user('/rest/v1/upgrade_community_posts?select=*&community_id=eq.'+selectedCommunityId+'&order=created_at.desc'),
     Hub.user('/rest/v1/upgrade_community_challenges?select=*&community_id=eq.'+selectedCommunityId+'&order=created_at.desc')
    ]);
    for(const r of [mr,pr,chr])if(!r.ok)throw new Error(r.json?.message||'Gagal memuat detail komunitas.');
    cache.communityMembers=mr.json||[];cache.communityPosts=pr.json||[];cache.communityChallenges=chr.json||[];
   }
   const memberIds=cache.communityMembers.map(x=>x.user_id);
   if(memberIds.length&&!demoMode){
    const pr=await Hub.user('/rest/v1/upgrade_community_profiles?select=*&user_id=in.('+memberIds.join(',')+')');
    if(!pr.ok)throw new Error(pr.json?.message||'Gagal memuat profil anggota.');
    cache.communityProfiles=pr.json||[];
   }else if(demoMode){for(const id of memberIds){const rows=await api('upgrade_community_profiles',{query:'?select=*&user_id=eq.'+id});cache.communityProfiles.push(...rows)}}
   for(const challenge of cache.communityChallenges){
    let members,logs;
    if(demoMode){members=await api('upgrade_community_challenge_members',{query:'?select=*&challenge_id=eq.'+challenge.id});logs=await api('upgrade_community_challenge_logs',{query:'?select=*&challenge_id=eq.'+challenge.id});}
    else{
     const [cm,cl]=await Promise.all([
      Hub.user('/rest/v1/upgrade_community_challenge_members?select=*&challenge_id=eq.'+challenge.id),
      Hub.user('/rest/v1/upgrade_community_challenge_logs?select=*&challenge_id=eq.'+challenge.id+'&order=activity_date.desc')
     ]);
     if(!cm.ok||!cl.ok)throw new Error('Gagal memuat progres tantangan.');
     members=cm.json||[];logs=cl.json||[];
    }
    cache.communityChallengeMembers.push(...members);cache.communityChallengeLogs.push(...logs);
   }
  }
  if(page==='komunitas')render();
 }catch(e){showToast(e.message||'Komunitas belum berhasil dimuat.')}
}

function renderCommunity(){
 const invitedCode=new URLSearchParams(location.search).get('join')||'';
 const active=cache.communities.find(c=>c.id===selectedCommunityId);
 const list=cache.communities.length?cache.communities.map(communityCard).join(''):empty('Belum tergabung komunitas','Buat komunitas sendiri atau masukkan kode undangan untuk bergabung.');
 const posts=cache.communityPosts.length?cache.communityPosts.map(p=>{const profile=cache.communityProfiles.find(x=>x.user_id===p.author_id);return '<div class="community-post"><div class="community-post-meta"><b>'+esc(p.author_id===user.id?'Kamu':profile?.display_name||'Anggota komunitas')+'</b><small>'+new Date(p.created_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})+'</small></div><p>'+esc(p.content)+'</p></div>'}).join(''):empty('Belum ada aktivitas','Jadilah yang pertama membagikan kabar di komunitas ini.');
 const members=cache.communityMembers.length?cache.communityMembers.map(m=>{const profile=cache.communityProfiles.find(p=>p.user_id===m.user_id),name=m.user_id===user.id?'Kamu':profile?.display_name||'Anggota komunitas';return '<div class="community-member"><span class="member-avatar">'+esc(name.slice(0,1).toUpperCase())+'</span><span class="community-member-meta"><b>'+esc(name)+'</b><small>'+(profile?.bio?esc(profile.bio):'Belum ada bio')+'</small></span><span class="tag">'+(m.role==='owner'?'Pemilik':m.role==='moderator'?'Moderator':'Anggota')+'</span></div>'}).join(''):empty('Belum ada anggota','');
 return '<div class="hero"><div><p class="eyebrow">RUANG BERTUMBUH BERSAMA</p><h2>Bangun progres bersama.</h2><p>Buat kelompok, bagikan kode undangan, dan diskusikan perkembangan bersama anggota.</p></div></div>'+
 '<div class="grid community-grid"><article class="card span-4"><div class="card-head"><div><h3>Komunitas saya</h3><p>'+cache.communities.length+' komunitas diikuti</p></div></div><div class="community-choices">'+list+'</div>'+
 '<form class="community-form" data-community-create><h3>Buat komunitas</h3><label>Nama komunitas</label><input name="name" required minlength="3" maxlength="60" placeholder="Contoh: Persiapan UTBK"><label>Deskripsi (opsional)</label><textarea name="description" maxlength="500" rows="2" placeholder="Tujuan kelompok ini"></textarea><button class="btn dark" type="submit">＋ Buat komunitas</button></form>'+
 '<form class="community-form" data-community-join><h3>Gabung komunitas</h3><label>Kode undangan</label><input name="join_code" required maxlength="12" value="'+esc(invitedCode)+'" placeholder="Masukkan kode"><button class="btn light" type="submit">Gabung</button></form></article>'+
 '<article class="card span-8">'+(active?'<div class="card-head"><div><p class="eyebrow">KOMUNITAS</p><h3>'+esc(active.name)+'</h3><p>'+esc(active.description||'Tidak ada deskripsi')+'</p></div><span class="tag">'+cache.communityMembers.length+' anggota</span></div>'+
 '<div class="community-invite"><div><b>Kode undangan</b><p>'+esc(active.join_code)+'</p><small>Bagikan kode ini kepada orang yang ingin bergabung.</small></div><button class="btn light" type="button" data-copy-invite="'+esc(active.join_code)+'">Salin tautan undangan</button></div>'+
 '<div class="community-access-actions"><p>Keluar akan menghentikan akses dan aktivitas komunitas berikutnya. Postingan dan check-in lama tetap menjadi riwayat komunitas.</p><button class="btn light" type="button" data-community-leave="'+esc(active.id)+'">Keluar dari komunitas</button></div>'+
 '<form class="community-post-form" data-community-post><textarea name="content" maxlength="1500" required rows="3" placeholder="Bagikan kabar atau progres untuk anggota komunitas..."></textarea><button class="btn dark" type="submit">Kirim aktivitas</button></form>'+
 (active.my_role==='owner'?'<form class="community-form community-edit-form" data-community-edit><h3>Pengaturan komunitas</h3><label>Nama</label><input name="name" required minlength="3" maxlength="60" value="'+esc(active.name)+'"><label>Deskripsi</label><textarea name="description" maxlength="500" rows="2">'+esc(active.description||'')+'</textarea><button class="btn light" type="submit">Simpan perubahan</button></form>':'')+'<div class="community-section"><h3>Aktivitas komunitas</h3>'+posts+'</div><div class="community-section"><h3>Anggota</h3>'+members+'</div><form class="community-form community-profile-form" data-community-profile><h3>Profil saya di komunitas</h3><label>Nama tampilan</label><input name="display_name" required maxlength="60" value="'+esc(cache.communityProfiles.find(p=>p.user_id===user.id)?.display_name||user.email?.split('@')[0]||'Anggota')+'"><label>Bio singkat</label><textarea name="bio" maxlength="240" rows="2" placeholder="Ceritakan fokus atau tujuanmu">'+esc(cache.communityProfiles.find(p=>p.user_id===user.id)?.bio||'')+'</textarea><label class="permission-toggle"><span><b>Tampilkan profil ke anggota komunitas</b><small>Matikan jika kamu tidak ingin nama dan bio terlihat oleh anggota lain.</small></span><input type="checkbox" name="visible_to_community" '+(cache.communityProfiles.find(p=>p.user_id===user.id)?.visible_to_community!==false?'checked':'')+'></label><button class="btn light" type="submit">Simpan profil</button></form><div class="community-section"><div class="card-head"><div><h3>Tantangan komunitas</h3><p>Progres setiap anggota tercatat secara terpisah.</p></div></div><form class="community-form" data-challenge-create><label>Nama tantangan</label><input name="title" required maxlength="100" placeholder="Contoh: 7 hari membaca"><label>Deskripsi</label><textarea name="description" maxlength="500" rows="2"></textarea><div class="form-grid"><div class="field"><label>Mulai</label><input name="starts_on" type="date" required value="'+isoToday()+'"></div><div class="field"><label>Selesai</label><input name="ends_on" type="date" required value="'+isoToday()+'"></div></div><button class="btn dark" type="submit">＋ Buat tantangan</button></form><div class="community-challenges">'+(cache.communityChallenges.length?cache.communityChallenges.map(ch=>{const enrolled=cache.communityChallengeMembers.some(m=>m.challenge_id===ch.id&&m.user_id===user.id),todayLog=cache.communityChallengeLogs.find(l=>l.challenge_id===ch.id&&l.user_id===user.id&&l.activity_date===isoToday()),participants=cache.communityChallengeMembers.filter(m=>m.challenge_id===ch.id),logs=cache.communityChallengeLogs.filter(l=>l.challenge_id===ch.id),progress=participants.map(m=>{const p=cache.communityProfiles.find(x=>x.user_id===m.user_id);return '<div class="challenge-progress-row"><span>'+esc(m.user_id===user.id?'Kamu':p?.display_name||'Anggota')+'</span><b>'+logs.filter(l=>l.user_id===m.user_id).length+' hari</b></div>'}).join('');return '<article class="community-challenge"><div class="card-head"><div><h3>'+esc(ch.title)+'</h3><p>'+esc(ch.description||'Tantangan komunitas')+'</p></div><span class="tag">'+participants.length+' peserta</span></div><small>'+niceDate(ch.starts_on)+' – '+niceDate(ch.ends_on)+'</small><div class="challenge-progress-list">'+progress+'</div>'+(enrolled?'<button class="btn '+(todayLog?'light':'dark')+'" type="button" data-challenge-checkin="'+ch.id+'" '+(todayLog?'disabled':'')+'>'+(todayLog?'Sudah dicatat hari ini':'Catat progres hari ini')+'</button><button class="btn light" type="button" data-challenge-undo="'+ch.id+'" '+(!todayLog?'disabled':'')+'>Batalkan catatan hari ini</button>':'<button class="btn dark" type="button" data-challenge-join="'+ch.id+'">Ikut tantangan</button>')+(ch.created_by===user.id?'<button class="icon-btn" type="button" data-challenge-delete="'+ch.id+'" aria-label="Hapus tantangan">×</button>':'')+'</article>'}).join(''):'<p class="muted-note">Belum ada tantangan. Buat tantangan pertama untuk komunitas ini.</p>')+'</div></div>'
 :'<div class="community-empty-detail"><h3>Pilih atau buat komunitas</h3><p>Setelah bergabung, ruang diskusi dan daftar anggota akan muncul di sini.</p></div>')+
 '</article></div><p class="community-privacy">Privasi: komunitas hanya menampilkan nama kelompok, daftar anggota, dan kiriman yang dibuat di komunitas. Jurnal pribadi, keuangan, Food Log, tujuan, dan kebiasaan tidak dibagikan otomatis.</p>';
}



const IBADAH_TEMPLATES={
 dasar:[
  ['Salat Subuh','Harian'],['Salat Zuhur','Harian'],['Salat Asar','Harian'],['Salat Magrib','Harian'],['Salat Isya','Harian'],['Tilawah Al-Qur’an','Harian'],['Dzikir pagi','Harian'],['Dzikir petang','Harian']
 ],
 sunnah:[
  ['Salat Dhuha','Harian'],['Salat Rawatib','Harian'],['Salat Witir','Harian'],['Salat Tahajud','Mingguan'],['Puasa sunnah','Mingguan'],['Sedekah','Mingguan']
 ],
 ramadan:[
  ['Puasa Ramadan','Harian'],['Salat Tarawih','Harian'],['Salat Witir','Harian'],['Sahur','Harian'],['Tilawah Al-Qur’an','Harian'],['Sedekah','Harian'],['Doa dan dzikir','Harian']
 ],
 lanjutan:[
  ['Puasa Syawal','Mingguan'],['Tilawah Al-Qur’an','Harian'],['Salat Dhuha','Harian'],['Salat Witir','Harian'],['Sedekah','Mingguan'],['Silaturahmi','Mingguan']
 ]
};
function applyIbadahTemplate(pack){
 const entries=IBADAH_TEMPLATES[pack];if(!entries)return;
 const existing=new Set(cache.habits.map(h=>String(h.name||'').trim().toLocaleLowerCase('id-ID')));
 const label=({dasar:'Ibadah dasar harian',sunnah:'Ibadah sunnah',ramadan:'Paket Ramadan',lanjutan:'Setelah Ramadan'})[pack];
 const rows=entries.map(([name,frequency])=>({name,frequency,exists:existing.has(name.toLocaleLowerCase('id-ID'))}));
 $('#modalTitle').textContent=label;$('#modalEyebrow').textContent='PRATINJAU TEMPLATE IBADAH';
 $('#modalBody').innerHTML='<p class="field-hint">Periksa isi paket ini terlebih dahulu. Hilangkan centang pada kebiasaan yang tidak ingin kamu tambahkan. Data yang sudah ada akan dilewati.</p><div class="template-preview-list">'+rows.map((x,i)=>'<label class="template-preview-item '+(x.exists?'already-added':'')+'"><input type="checkbox" name="template_item" value="'+i+'" '+(x.exists?'disabled':'checked')+'><span><b>'+esc(x.name)+'</b><small>'+esc(x.frequency)+(x.exists?' · Sudah ada, tidak akan diduplikasi':'')+'</small></span></label>').join('')+'</div><p class="field-hint" id="templateSelectionCount">'+rows.filter(x=>!x.exists).length+' kebiasaan tersedia.</p>';
 const form=$('#modalForm');form.dataset.kind='ibadahTemplate';form.dataset.templatePack=pack;form.dataset.id='';form.querySelector('.modal-danger-zone')?.remove();form.querySelector('[data-item-action]')?.remove();$('#modalSave').textContent='Tambahkan pilihan';$('#modal').showModal();
 const update=()=>$('#templateSelectionCount').textContent=$('#modalBody [name="template_item"]:checked').length+' kebiasaan dipilih.';
 $('#modalBody [name="template_item"]').forEach(x=>x.addEventListener('change',update));
}
function renderIbadah(){
 const ibadahHabits=cache.habits.filter(h=>String(h.category||'').toLocaleLowerCase('id-ID').includes('ibadah')||/(salat|sholat|tilawah|alqur|al-qur|puasa|tahajud|sedekah|tarawih|witir|masjid|dzikir|zikir)/i.test(String(h.name||'')));
 const done=ibadahHabits.filter(h=>isDone(h,selectedDate)).length;
 const last7=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});
 const weeklyStats=ibadahHabits.map(h=>{
  const created=String(h.created_at||'').slice(0,10),dates=last7.filter(date=>!created||date>=created);
  if(h.frequency==='Mingguan'){
   const weeks=new Set(dates.map(date=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10)}));
   const completed=[...weeks].filter(week=>dates.some(date=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10)===week&&isDone(h,date)})).length;
   return {target:weeks.size,done:completed};
  }
  const eligible=dates.filter(date=>h.frequency!=='Hari kerja'||![0,6].includes(new Date(date+'T12:00:00').getDay()));
  return {target:eligible.length,done:eligible.filter(date=>isDone(h,date)).length};
 });
 const totalChecks=weeklyStats.reduce((n,x)=>n+x.target,0),completedChecks=weeklyStats.reduce((n,x)=>n+x.done,0),weeklyRate=pct(completedChecks,totalChecks);
 const ibadahPrograms=cache.programs.filter(p=>String(p.category||'').toLocaleLowerCase('id-ID').includes('ibadah')||/ramadan|ramadhan/i.test(p.title||''));
 const phases=[{title:'Sebelum Ramadan',kicker:'Persiapan',desc:'Bangun kebiasaan secara bertahap sebelum Ramadan tiba.',examples:'Salat terjaga, tilawah, puasa sunnah, dan target yang realistis.'},{title:'Selama Ramadan',kicker:'Penguatan',desc:'Catat ibadah Ramadan tanpa membuat riwayat terpisah.',examples:'Puasa, salat wajib, tarawih, witir, tilawah, sedekah, dan refleksi.'},{title:'Setelah Ramadan',kicker:'Keberlanjutan',desc:'Pilih kebiasaan baik yang ingin tetap dijaga.',examples:'Puasa Syawal, tilawah rutin, salat sunnah, dan sedekah.'}];
 const packs=[{id:'dasar',title:'Ibadah dasar harian',desc:'Salat lima waktu, tilawah, dan dzikir.',count:IBADAH_TEMPLATES.dasar.length},{id:'sunnah',title:'Ibadah sunnah',desc:'Dhuha, rawatib, witir, tahajud, puasa sunnah, dan sedekah.',count:IBADAH_TEMPLATES.sunnah.length},{id:'ramadan',title:'Paket Ramadan',desc:'Puasa Ramadan, tarawih, sahur, tilawah, dan sedekah.',count:IBADAH_TEMPLATES.ramadan.length},{id:'lanjutan',title:'Setelah Ramadan',desc:'Puasa Syawal dan kebiasaan baik yang berkelanjutan.',count:IBADAH_TEMPLATES.lanjutan.length}];
 return '<div class="hero"><div><p class="eyebrow">IBADAH JOURNEY · SEPANJANG TAHUN</p><h2>Jaga kebiasaan baik, dari persiapan hingga setelah Ramadan.</h2><p>Satu riwayat ibadah untuk semua fase. Catatan harian tetap tersimpan dan bisa dibuka kembali.</p></div><button class="btn dark" data-add="habit">＋ Kebiasaan ibadah</button></div>'+
 '<div class="grid ibadah-metrics"><article class="card span-4"><div class="metric-label">Ibadah tercatat</div><div class="metric-value">'+done+'/'+ibadahHabits.length+'</div><div class="metric-foot">Pada '+niceDate(selectedDate)+'</div></article><article class="card span-4"><div class="metric-label">Konsistensi 7 hari</div><div class="metric-value">'+weeklyRate+'%</div><div class="metric-foot">'+completedChecks+' dari '+totalChecks+' kesempatan terjadwal</div></article><article class="card span-4"><div class="metric-label">Program ibadah</div><div class="metric-value">'+ibadahPrograms.length+'</div><div class="metric-foot">Program persiapan, Ramadan, atau lanjutan</div></article>'+
 '<article class="card span-12"><div class="card-head"><div><h3>Template ibadah</h3><p>Pilih paket yang sesuai. Kebiasaan yang sudah ada tidak akan digandakan dan semua item tetap bisa diedit atau dihapus.</p></div><span class="tag">Siap digunakan</span></div><div class="ibadah-template-grid">'+packs.map(p=>'<article class="ibadah-template"><p class="eyebrow">'+p.count+' KEBIASAAN</p><h3>'+p.title+'</h3><p>'+p.desc+'</p><button class="btn light" type="button" data-ibadah-template="'+p.id+'">Tambahkan paket</button></article>').join('')+'</div><p class="muted-note">Template adalah alat bantu pencatatan, bukan penetapan hukum atau kewajiban. Sesuaikan dengan amalan dan panduan yang kamu ikuti. Tilawah tidak memakai target halaman bawaan.</p></article>'+
 '<article class="card span-12"><div class="card-head"><div><h3>Perjalanan ibadah</h3><p>Tiga fase, satu perjalanan dan satu riwayat aktivitas.</p></div><span class="tag">Terintegrasi</span></div><div class="ibadah-phase-grid">'+phases.map((phase,i)=>'<section class="ibadah-phase"><p class="eyebrow">FASE 0'+(i+1)+' · '+phase.kicker.toUpperCase()+'</p><h3>'+phase.title+'</h3><p>'+phase.desc+'</p><small>'+phase.examples+'</small><button class="btn light" type="button" data-ibadah-program="'+phase.title+'">＋ Buat program fase ini</button></section>').join('')+'</div><p class="muted-note">Fase di atas membantu mengelompokkan program. Aktivitas harian tetap menggunakan kebiasaan dan kalender yang sama, sehingga riwayat sebelum, selama, dan setelah Ramadan tidak terputus.</p></article>'+
 '<article class="card span-7"><div class="card-head"><div><h3>Checklist ibadah</h3><p>Centang setelah aktivitas dilakukan. Riwayat tanggal lama tetap bisa diedit.</p></div><input id="ibadahDate" type="date" value="'+selectedDate+'" aria-label="Pilih tanggal ibadah" style="border:1px solid var(--line);border-radius:7px;padding:7px"></div><div class="list">'+(ibadahHabits.length?ibadahHabits.map(h=>habitMarkup(h,selectedDate)).join(''):empty('Belum ada kebiasaan ibadah','Pilih salah satu template di atas atau tambahkan kebiasaan sendiri.'))+'</div><div class="ibadah-actions"><button class="btn dark" data-add="habit">＋ Tambah kebiasaan</button><button class="btn light" data-go="kalender">Buka kalender</button></div></article>'+
 '<article class="card span-5"><div class="card-head"><div><h3>Program ibadahmu</h3><p>Susun target berdasarkan fase dan rentang tanggal.</p></div><button class="btn light" data-add="program">＋ Program</button></div>'+(ibadahPrograms.length?ibadahPrograms.map(p=>'<div class="goal-row"><div class="goal-top"><div><b>'+esc(p.title)+'</b><br><small>'+(p.start_date?niceDate(p.start_date):'')+(p.end_date?' – '+niceDate(p.end_date):'')+'</small></div><small>'+programProgress(p)+'%</small></div><div class="progress"><span style="width:'+programProgress(p)+'%"></span></div></div>').join(''):empty('Belum ada program ibadah','Buat program persiapan Ramadan, program selama Ramadan, atau program menjaga kebiasaan setelahnya.'))+'</article></div>';
}

function renderReminders(){
 const enabled=cache.reminders.filter(x=>x.enabled).length,permission=typeof Notification==='undefined'?'Tidak didukung':Notification.permission==='granted'?'Diizinkan':Notification.permission==='denied'?'Diblokir':'Belum diizinkan';
 return '<div class="hero"><div><p class="eyebrow">PENGINGAT PRIBADI</p><h2>Jadwalkan hal yang tidak ingin kamu lewatkan.</h2><p>Atur pengingat harian, lalu aktifkan atau nonaktifkan kapan saja.</p></div><button class="btn dark" type="button" data-reminder-permission>Aktifkan notifikasi browser</button></div><div class="grid reminder-summary"><article class="card span-4"><div class="metric-label">Pengingat aktif</div><div class="metric-value">'+enabled+'</div></article><article class="card span-4"><div class="metric-label">Total pengingat</div><div class="metric-value">'+cache.reminders.length+'</div></article><article class="card span-4"><div class="metric-label">Izin browser</div><div class="metric-value reminder-permission">'+permission+'</div></article></div><article class="card"><div class="card-head"><div><h3>Tambah pengingat</h3><p>Waktu mengikuti zona waktu perangkatmu.</p></div></div><form class="reminder-create-form" data-reminder-create><div class="field"><label>Nama pengingat</label><input name="title" required maxlength="120" placeholder="Contoh: Tilawah setelah Subuh"></div><div class="field"><label>Waktu</label><input name="reminder_time" type="time" required value="05:00"></div><button class="btn dark" type="submit">＋ Simpan pengingat</button></form></article><article class="card"><div class="card-head"><div><h3>Daftar pengingat</h3><p>Pengingat nonaktif tetap tersimpan.</p></div></div><div class="reminder-list">'+(cache.reminders.length?cache.reminders.map(r=>'<div class="reminder-row">'+bulkPick('reminder',r.id,'Pilih pengingat')+'<div class="reminder-time">'+esc(String(r.reminder_time).slice(0,5))+'</div><div class="grow"><b>'+esc(r.title)+'</b><small>'+(r.enabled?'Aktif setiap hari':'Nonaktif')+'</small>'+captureTags('reminder',r.id)+'</div><label class="switch"><input type="checkbox" data-reminder-toggle="'+r.id+'" '+(r.enabled?'checked':'')+'><span></span><em>'+(r.enabled?'Aktif':'Nonaktif')+'</em></label><button class="icon-btn" type="button" data-reminder-delete="'+r.id+'" aria-label="Hapus pengingat">×</button></div>').join(''):'<div class="empty"><strong>Belum ada pengingat</strong>Buat pengingat pertamamu di atas.</div>')+'</div></article><p class="muted-note">Notifikasi berjalan saat aplikasi terbuka di browser. Jika tab atau browser ditutup, pengingat tidak dijamin muncul. Notifikasi latar belakang membutuhkan layanan push dan service worker terpisah.</p>';
}
async function requestReminderPermission(){if(typeof Notification==='undefined'){showToast('Browser ini belum mendukung notifikasi.');return}try{const p=await Notification.requestPermission();showToast(p==='granted'?'Notifikasi browser diizinkan.':p==='denied'?'Izin diblokir di pengaturan browser.':'Izin belum diberikan.');render()}catch(e){showToast('Tidak dapat meminta izin notifikasi.')}}
function checkDueReminders(){if(cache.settings?.notifications_enabled===false||!cache.reminders?.length)return;const now=new Date(),time=[String(now.getHours()).padStart(2,'0'),String(now.getMinutes()).padStart(2,'0')].join(':'),date=isoToday();for(const r of cache.reminders){if(!r.enabled||String(r.reminder_time).slice(0,5)!==time)continue;const key='upgrade-reminder-fired:'+user.id+':'+r.id+':'+date;if(localStorage.getItem(key)==='1')continue;localStorage.setItem(key,'1');if(typeof Notification!=='undefined'&&Notification.permission==='granted'){try{new Notification('upgrade.id · Pengingat',{body:r.title,tag:'upgrade-'+r.id})}catch(e){showToast('Pengingat: '+r.title)}}else showToast('Pengingat: '+r.title)}}

function renderAI(){
 const active=cache.habits.filter(h=>!h.archived),weekDates=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});
 const weekDone=weekDates.reduce((n,d)=>n+logsFor(d).filter(x=>x.completed).length,0),weekActive=weekDates.filter(d=>logsFor(d).some(x=>x.completed)).length;
 return '<div class="hero"><div><p class="eyebrow">PENDAMPING BERBASIS AI</p><h2>Gunakan AI untuk menyusun langkah berikutnya.</h2><p>Weekly Review, perencana tujuan, dan asisten pribadi. Tidak ada data jurnal, keuangan, atau Food Log yang dikirim otomatis.</p></div><span class="tag">Gratis · kuota terbatas</span></div>'+
 '<article class="card span-12 command-center-card"><div class="card-head"><div><p class="eyebrow">00 · SATU PINTU INPUT</p><h3>AI Command Center</h3><p>Tulis aktivitas dengan bahasa sehari-hari. Periksa hasil pembacaan AI sebelum data disimpan.</p></div><span class="tag">Pratinjau sebelum simpan</span></div><form class="ai-form" data-command-center><div class="field"><label>Aktivitas yang ingin dicatat</label><textarea name="command_text" required maxlength="1800" rows="3" placeholder="Contoh: Hari ini saya latihan PU 20 soal, benar 14. Saya ingin lolos UTBK 2027, mulai belajar 30 menit tiap pagi, dan malam ini refleksi tentang progres saya."></textarea></div><label class="ai-consent"><input type="checkbox" name="command_consent" required> Saya setuju teks aktivitas ini dikirim ke Google Gemini untuk diubah menjadi data terstruktur. Data tidak akan disimpan sebelum saya menekan tombol konfirmasi.</label><button class="btn dark" type="submit">Baca aktivitas & tampilkan pratinjau</button></form><div id="commandPreview" class="command-preview" hidden></div></article>'+
 '<article class="card span-12"><div class="card-head"><div><p class="eyebrow">REKAM BELAJAR</p><h3>Riwayat sesi UTBK</h3><p>Catatan latihan dipisahkan dari checklist tugas. Angka yang tidak kamu sebut tidak akan diisi otomatis.</p></div><a class="btn light" href="/belajar">Buka Belajar UTBK</a></div><div id="utbkHistory"><p class="metric-foot">Memuat riwayat sesi…</p></div></article>'+
 '<div class="grid ai-grid">'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">01 · REFLEKSI</p><h3>AI Weekly Review</h3><p>Analisis 7 hari terakhir dari check-in dan tujuan.</p></div></div><div class="ai-stats"><span><b>'+weekDone+'</b><small>check-in</small></span><span><b>'+weekActive+'/7</b><small>hari aktif</small></span><span><b>'+active.length+'</b><small>kebiasaan</small></span></div><form data-ai-request="weekly_review"><label class="ai-consent"><input type="checkbox" name="ai_consent" required> Saya setuju ringkasan aktivitas ini dikirim ke Google Gemini untuk dianalisis.</label><button class="btn dark" type="submit">Buat Weekly Review</button></form></article>'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">02 · PERENCANAAN</p><h3>AI Goal Planner</h3><p>Pecah tujuan menjadi langkah yang terukur.</p></div></div><form class="ai-form" data-ai-request="goal_plan"><div class="field"><label>Tujuan yang ingin dicapai</label><input name="goal" required maxlength="180" placeholder="Contoh: Lolos UTBK 2027"></div><div class="field"><label>Keterangan tambahan</label><textarea name="description" rows="2" maxlength="500" placeholder="Kondisi sekarang, prioritas, atau hambatan"></textarea></div><div class="field"><label>Tenggat (opsional)</label><input name="due_date" type="date"></div><div class="field"><label>Waktu tersedia (opsional)</label><input name="available_time" maxlength="100" placeholder="Contoh: 2 jam per hari"></div><label class="ai-consent"><input type="checkbox" name="ai_consent" required> Saya setuju data tujuan ini dikirim ke Google Gemini.</label><button class="btn dark" type="submit">Susun rencana</button></form></article>'+
 '<article class="card span-12"><div class="card-head"><div><p class="eyebrow">03 · TANYA & DISKUSI</p><h3>AI Personal Assistant</h3><p>Tanyakan strategi, kebiasaan, prioritas, atau cara mengatasi hambatan.</p></div></div><form class="ai-form" data-ai-request="assistant"><div class="field"><label>Pertanyaanmu</label><textarea name="message" required maxlength="1200" rows="3" placeholder="Contoh: Bagaimana membagi waktu belajar dan istirahat supaya lebih konsisten?"></textarea></div><label class="ai-consent"><input type="checkbox" name="ai_consent" required> Saya setuju pertanyaan dan ringkasan progres umum dikirim ke Google Gemini. Jangan masukkan data rahasia atau informasi sensitif.</label><button class="btn dark" type="submit">Tanya AI</button></form></article>'+
 '<article class="card span-12 ai-result-card" id="aiResult" hidden></article></div>'+
 '<p class="ai-privacy-note">Privasi & biaya: fitur AI memakai Gemini API free tier jika akun server memenuhi syarat. Maksimal 10 permintaan per pengguna dalam 24 jam. Google menyatakan konten penggunaan free tier dapat digunakan untuk meningkatkan produknya; karena itu persetujuan diminta setiap kali. Jangan kirim informasi kesehatan, keuangan, kata sandi, atau rahasia pribadi. Jika kuota Google habis, fitur menunggu hingga kuota pulih—tidak otomatis beralih ke layanan berbayar.</p>';
}

function renderPermissionCenter(){
 const settings=cache.settings||{notifications_enabled:true,ai_enabled:true};
 const browserPermission=typeof Notification==='undefined'?'Tidak didukung browser':Notification.permission==='granted'?'Sudah diizinkan':Notification.permission==='denied'?'Diblokir browser':'Belum diminta';
 const profile=cache.communityProfile||cache.communityProfiles.find(x=>x.user_id===user.id)||{};
 const partnerRows=(partnerData.partners||[]).map(p=>{
  const own=partnerData.shares.find(x=>x.owner_id===user.id&&x.partner_id===p.user_id)||{};
  const count=[own.share_habits,own.share_goals,own.share_programs].filter(Boolean).length;
  const enabled=count===3;
  const status=count===3?'Semua progres dibagikan':count===0?'Belum ada progres yang dibagikan':'Sebagian progres dibagikan ('+count+'/3 kategori)';
  return '<form class="partner-share-form permission-partner-form" data-partner-share="'+esc(p.user_id)+'"><b>'+esc(p.email||'Partner')+'</b><label class="partner-share-master"><input type="checkbox" name="share_all_progress" '+(enabled?'checked':'')+'> Izinkan partner melihat semua progres saya</label><small><b>Status: '+status+'.</b> Sakelar ini mengatur tiga kategori sekaligus: kebiasaan, tujuan, dan program. Jika dicentang, ketiganya dibagikan. Jika dimatikan, seluruh izin progres dicabut.</small><small>Jurnal pribadi, Keuangan Personal Journal, dan Food Log tidak ikut dibagikan. Pengaturan berlaku hanya untuk partner ini.</small><div class="partner-share-foot"><small>Perubahan bisa disimpan dan dicabut kapan saja.</small><button class="btn light" type="submit">Simpan izin</button></div></form>';
 }).join('');
 return '<div class="hero"><div><p class="eyebrow">PUSAT KENDALI AKUN</p><h2>Privasi & perizinan</h2><p>Kelola pengingat, penggunaan AI, profil komunitas, dan progres yang kamu bagikan. Setiap pengaturan memiliki ruang lingkup berbeda; perubahan izin tidak menghapus data pribadimu.</p></div><span class="tag">Kontrol akun</span></div>'+
 '<article class="card permission-intro"><div class="card-head"><div><p class="eyebrow">PANDUAN SINGKAT</p><h3>Bagaimana kontrol ini bekerja?</h3></div></div><div class="permission-explain"><p><b>Pengaturan akun</b> mengatur fitur pada akunmu. <b>Izin browser</b> mengatur apakah perangkat boleh menampilkan notifikasi. <b>Berbagi partner</b> mengatur progres yang dapat dilihat partner tertentu. <b>Profil komunitas</b> mengatur tampilan nama dan bio di komunitas.</p><p>Mematikan satu izin tidak menghapus catatan atau riwayat yang sudah tersimpan. Untuk menghapus atau menghentikan akses pada data komunitas yang sudah dibagikan, gunakan pengaturan komunitas terkait.</p></div></article>'+
 '<div class="grid permission-grid">'+
 '<article class="card span-12"><div class="card-head"><div><p class="eyebrow">01 · PREFERENSI AKUN</p><h3>Pengingat dan fitur AI</h3><p>Preferensi ini tersimpan pada akunmu dan berlaku lintas perangkat.</p></div></div><form class="permission-settings-form" data-user-settings><label class="permission-toggle"><span><b>Pengingat upgrade.id</b><small>Jika aktif, pengingat yang kamu buat dapat muncul saat aplikasi terbuka. Ini bukan notifikasi push saat browser ditutup.</small></span><input type="checkbox" name="notifications_enabled" '+(settings.notifications_enabled!==false?'checked':'')+'></label><label class="permission-toggle"><span><b>Fitur AI Assistant</b><small>Jika nonaktif, permintaan AI dari upgrade.id akan dihentikan. Jika aktif, persetujuan tetap diminta setiap kali data dikirim.</small></span><input type="checkbox" name="ai_enabled" '+(settings.ai_enabled!==false?'checked':'')+'></label><div class="permission-actions"><small>Jurnal pribadi, Keuangan, dan Food Log tidak dikirim otomatis ke AI. Hindari memasukkan rahasia atau data sensitif ke kolom permintaan.</small><button class="btn dark" type="submit">Simpan preferensi</button></div></form></article>'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">02 · PROFIL KOMUNITAS</p><h3>Visibilitas profil</h3><p>Atur apakah nama tampilan dan bio-mu dapat dilihat anggota komunitas.</p></div></div><p class="permission-explain">Pengaturan ini hanya mengatur profil. Postingan, tantangan, dan rekap check-in yang kamu bagikan di komunitas mengikuti aturan komunitas dan dapat tetap menjadi arsip bagi anggota. Keluar dari komunitas menghentikan keanggotaan dan akses berikutnya, tetapi tidak otomatis menghapus riwayat komunitas.</p><button class="btn light" type="button" data-go="komunitas">Kelola komunitas</button><form class="community-form" data-community-profile><label>Nama tampilan</label><input name="display_name" required maxlength="60" value="'+esc(profile.display_name||user.email?.split('@')[0]||'Anggota')+'"><label>Bio singkat</label><textarea name="bio" maxlength="240" rows="2">'+esc(profile.bio||'')+'</textarea><label class="permission-toggle"><span><b>Tampilkan profil ke anggota komunitas</b><small>Jika dimatikan, nama tampilan dan bio tidak ditampilkan kepada anggota lain sesuai kebijakan akses profil.</small></span><input type="checkbox" name="visible_to_community" '+(profile.visible_to_community!==false?'checked':'')+'></label><button class="btn light" type="submit">Simpan profil & izin</button></form></article>'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">03 · IZIN PERANGKAT</p><h3>Notifikasi browser</h3><p>Status izin pada browser/perangkat yang sedang digunakan.</p></div><span class="tag">'+browserPermission+'</span></div><p class="permission-explain">Ada dua pengaturan yang harus sama-sama mendukung notifikasi: sakelar pengingat akun di atas dan izin browser di perangkat ini. Jika browser memblokir notifikasi, ubah izin situs melalui ikon pengaturan di samping alamat website.</p><button class="btn light" type="button" data-reminder-permission>Periksa / minta izin browser</button><p class="muted-note">Aplikasi tidak dapat mencabut izin sistem browser secara otomatis. Untuk mematikannya, ubah izin situs dari pengaturan browser.</p></article>'+
 '<article class="card span-12"><div class="card-head"><div><p class="eyebrow">04 · BERBAGI DENGAN PARTNER</p><h3>Izin berbagi progres</h3><p>Atur akses secara terpisah untuk setiap partner yang sudah terhubung.</p></div><button class="btn light" type="button" data-go="partner">Buka Partner</button></div><p class="permission-explain">Saat diaktifkan, partner dapat melihat kebiasaan, check-in kebiasaan, tujuan, dan program yang kamu buat. Izin dapat dicabut kapan saja. Partner tidak mendapatkan akses ke jurnal pribadi, Keuangan, atau Food Log.</p>'+(partnerRows||empty('Belum ada partner terhubung','Setelah partner terhubung, pengaturan izin masing-masing akan muncul di sini.'))+'</article>'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">05 · PERAN & ADMIN</p><h3>Akses khusus</h3></div><span class="tag">Dikelola admin</span></div><p class="permission-explain">Akses admin tidak bisa diaktifkan sendiri. Hanya admin utama yang dapat memberikan atau mencabut peran. Pengguna biasa tidak dapat melihat data atau pengaturan admin.</p></article>'+
 '<article class="card span-6"><div class="card-head"><div><p class="eyebrow">06 · DATA PRIBADI</p><h3>Yang tetap privat</h3></div><span class="tag">Privat secara default</span></div><ul class="permission-list"><li>Jurnal pribadi dan catatan refleksi</li><li>Data Keuangan Personal Journal</li><li>Food Log dan catatan makanan</li><li>Data lain yang tidak kamu bagikan secara eksplisit</li></ul><p class="muted-note">Partner dan komunitas tidak memperoleh akses otomatis ke bagian-bagian tersebut. Akses tetap dibatasi oleh izin dan kebijakan database.</p></article></div>';
}
function renderHelp(){
 const topics=[
  {title:'Mulai dari tujuan',text:'Tulis hasil yang ingin dicapai, tentukan tanggal target bila ada, lalu perbarui progres secara berkala.',page:'tujuan',label:'Buka Tujuan'},
  {title:'Bangun kebiasaan',text:'Tambahkan rutinitas, pilih jadwal dan satuan target. Centang aktivitas pada tanggal yang benar.',page:'kebiasaan',label:'Buka Kebiasaan'},
  {title:'Catat perjalanan ibadah',text:'Kelola kebiasaan ibadah sebelum, selama, dan setelah Ramadan dalam satu riwayat yang berkelanjutan.',page:'ibadah',label:'Buka Ibadah'},
  {title:'Buat program',text:'Tentukan satu tujuan utama, bagi rencana menjadi tahap, tambahkan tugas beserta tenggat, lalu hubungkan kebiasaan yang sudah ada. Progres tugas, tujuan, dan konsistensi kebiasaan dihitung dari catatan yang tersimpan.',page:'program',label:'Buka Program'},
  {title:'Catat refleksi',text:'Jurnal menyimpan suasana hati dan tulisan pribadi berdasarkan tanggal. Jurnal tidak dibagikan ke komunitas.',page:'jurnal',label:'Buka Jurnal'},
  {title:'Lihat riwayat',text:'Pilih tanggal di kalender untuk membuka aktivitas pada hari tersebut. Riwayat yang sudah tercatat tetap tersimpan.',page:'kalender',label:'Buka Kalender'},
  {title:'Evaluasi progres',text:'Analisis merangkum check-in yang tersimpan. Gunakan ekspor cadangan untuk mengunduh data yang sedang tersedia.',page:'analisis',label:'Buka Analisis'}
 ];
 return '<div class="hero"><div><p class="eyebrow">PUSAT BANTUAN</p><h2>Kenali cara kerja ruang bertumbuhmu.</h2><p>Panduan singkat untuk menggunakan setiap bagian upgrade.id.</p></div></div>'+
 '<article class="card help-search-card"><label for="helpSearch"><b>Cari panduan</b></label><input id="helpSearch" type="search" placeholder="Contoh: cara mengedit kebiasaan, jurnal, atau ekspor data" autocomplete="off"><small id="helpCount">6 panduan tersedia</small></article>'+
 '<div class="grid help-grid">'+topics.map((x,i)=>'<article class="card span-4 help-topic" data-help-item data-search="'+esc((x.title+' '+x.text).toLowerCase())+'"><p class="eyebrow">PANDUAN '+String(i+1).padStart(2,'0')+'</p><h3>'+esc(x.title)+'</h3><p>'+esc(x.text)+'</p><button class="btn light" data-go="'+x.page+'">'+x.label+' →</button></article>').join('')+
 '<article class="card span-6"><div class="card-head"><h3>Alur penggunaan yang disarankan</h3></div><ol class="help-steps"><li><b>Tentukan tujuan.</b> Tulis hasil yang ingin kamu capai.</li><li><b>Pilih kebiasaan.</b> Pecah tujuan menjadi rutinitas kecil.</li><li><b>Catat setiap hari.</b> Centang hanya setelah aktivitas selesai.</li><li><b>Gunakan kalender.</b> Periksa kembali tanggal yang terlewat atau perlu diperbaiki.</li><li><b>Evaluasi berkala.</b> Lihat pola, lalu sesuaikan target agar tetap realistis.</li></ol></article>'+
 '<article class="card span-6"><div class="card-head"><h3>Penyimpanan & privasi</h3><span class="tag">Penting</span></div><ul class="help-list"><li>Jika status menunjukkan <b>Terhubung</b>, data dibaca dan disimpan melalui akun Personal Journal setelah tabel upgrade.id tersedia di Supabase.</li><li>Jika status menunjukkan <b>Pratinjau lokal</b>, data hanya tersimpan di browser/perangkat ini dan tidak tersinkron ke akun atau perangkat lain.</li><li>Jangan hapus data browser sebelum mengekspor cadangan saat memakai mode pratinjau.</li><li>Jurnal pribadi tidak ditampilkan kepada anggota komunitas.</li></ul></article>'+
 '<article class="card span-12"><div class="card-head"><h3>Fitur dan statusnya</h3><p>Transparan tentang apa yang sudah tersedia.</p></div><div class="help-status-list"><div><b>Tujuan, kebiasaan, kalender, jurnal, program bertahap, analisis, ekspor</b><span class="tag">Fungsi dasar tersedia</span></div><div><b>Panduan penggunaan</b><span class="tag">Tersedia</span></div><div><b>Pengingat terjadwal</b><span class="tag">Tersedia saat aplikasi terbuka</span></div><div><b>Komunitas dan partner</b><span class="tag">Fungsi dasar tersedia</span></div><div><b>Berbagi progres pribadi antarpartner</b><span class="tag">Tersedia dengan izin</span></div><div><b>Sinkronisasi lintas perangkat</b><span class="tag">Memerlukan Supabase aktif</span></div></div></article>'+
 '<article class="card span-12"><div class="card-head"><h3>Pertanyaan umum</h3></div><details><summary>Apakah data kemarin akan hilang saat berganti hari?</summary><p>Tidak. Check-in disimpan berdasarkan tanggal. Pilih tanggal lama di kalender untuk melihat atau memperbaikinya.</p></details><details><summary>Apakah jurnal bisa dibaca anggota komunitas?</summary><p>Tidak. Jurnal pribadi berada di tabel terpisah dengan kebijakan akses pemilik.</p></details><details><summary>Kenapa tertulis Pratinjau lokal?</summary><p>Aplikasi belum berhasil memakai sesi dan database Personal Journal pada browser tersebut. Perubahan di mode ini hanya berada di browser yang sama.</p></details><details><summary>Bagaimana cara kembali ke Personal Journal?</summary><p>Gunakan tombol “Menu utama” di bagian kanan atas halaman upgrade.id.</p></details></article>';
}

async function loadUtbkHistory(){const box=$('#utbkHistory');if(!box||demoMode)return;try{const data=await Hub.api('/api/food-log?resource=upgrade_utbk_sessions');const rows=data.sessions||[];box.innerHTML=rows.length?'<div class="command-history">'+rows.map(r=>'<div class="command-history-row"><div><b>'+esc(r.subtest)+(r.topic?' · '+esc(r.topic):'')+'</b><small>'+esc(r.studied_on)+' · '+(r.question_total===null?'jumlah soal belum dicatat':esc(String(r.question_total))+' soal')+'</small>'+captureTags('utbk_session',r.id)+'</div><div class="command-history-score">'+(r.correct_count===null?'—':esc(String(r.correct_count)))+' benar</div></div>').join('')+'</div>':'<p class="metric-foot">Belum ada sesi UTBK yang disimpan lewat Smart Capture.</p>'}catch(err){box.innerHTML='<p class="metric-foot">Riwayat UTBK belum dapat dimuat.</p>'}}
const DEST_LABELS={task:'Fokus Hari Ini',goal:'Tujuan & Misi',habit:'Kebiasaan',ibadah:'Checklist Ibadah',journal:'Jurnal Pribadi',program:'Program',utbk_session:'Rekam Belajar UTBK',reminder:'Pengingat'};
function renderCommandPreview(){const box=$('#commandPreview');if(!box||!commandPreview)return;const rows=commandPreview.entries||[];box.hidden=false;box.innerHTML='<div class="command-preview-head"><div><p class="eyebrow">HASIL PEMBACAAN · PERIKSA DULU</p><h4>'+rows.length+' catatan ditemukan</h4><small>Setiap catatan diarahkan ke modulnya sendiri. Judul dan kata kunci bisa diubah.</small></div><span class="tag">Smart Capture</span></div>'+(rows.length?rows.map((p,i)=>'<section class="smart-capture-item" data-capture-item="'+i+'"><div class="smart-capture-item-head"><label class="bulk-pick" title="Pilih hasil"><input type="checkbox" data-preview-select="'+i+'"><span></span></label><div><b>'+esc(DEST_LABELS[p.destination]||p.destination)+'</b><small>Catatan '+(i+1)+'</small></div><button class="icon-btn" type="button" data-capture-remove="'+i+'" aria-label="Hapus dari pratinjau">×</button></div><div class="form-grid"><div class="field"><label>Judul</label><input data-capture-title="'+i+'" maxlength="180" value="'+esc(p.title)+'"></div><div class="field"><label>Tanggal</label><input data-capture-date="'+i+'" type="date" value="'+esc(p.date)+'"></div>'+(['task','goal','habit','ibadah','program','reminder'].includes(p.destination)?'<div class="field"><label>Kategori</label><input data-capture-category="'+i+'" maxlength="60" value="'+esc(p.category||'Pribadi')+'"></div>':'')+(['goal','journal','program'].includes(p.destination)?'<div class="field"><label>Keterangan / isi catatan</label><textarea data-capture-description="'+i+'" rows="2" maxlength="1500">'+esc(p.description||'')+'</textarea></div>':'')+(p.destination==='reminder'?'<div class="field"><label>Waktu pengingat</label><input data-capture-time="'+i+'" type="time" value="'+esc(p.time||'')+'"></div>':'')+(p.destination==='utbk_session'?'<div class="field"><label>Subtes</label><select data-capture-subtest="'+i+'">'+['PU','PPU','PBM','PK','LBI','LBE','PM'].map(x=>'<option '+(p.subtest===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div><div class="field"><label>Topik</label><input data-capture-topic="'+i+'" value="'+esc(p.topic||'')+'"></div>'+[['question_total','Total soal'],['correct_count','Benar'],['wrong_count','Salah'],['unsure_count','Ragu'],['duration_minutes','Durasi (menit)'],['score','Skor']].map(([k,l])=>'<div class="field"><label>'+l+'</label><input type="number" data-capture-num="'+k+'" data-capture-index="'+i+'" value="'+(p[k]??'')+'"></div>').join('')+'<p class="metric-foot">Konsep lemah: '+esc((p.weak_concepts||[]).join(', ')||'Belum disebut')+' · Penyebab: '+esc((p.mistake_causes||[]).join(', ')||'Belum disebut')+'</p>':'')+'<div class="field capture-keywords"><label>Kata kunci · pisahkan dengan koma</label><input data-capture-keywords="'+i+'" value="'+esc((p.keywords||[]).join(', '))+'"><small class="capture-keyword-chips">'+(p.keywords||[]).map(k=>'<span class="tag">#'+esc(k)+'</span>').join(' ')+'</small></div></div>'+(p.clarification?'<p class="ai-caution">'+esc(p.clarification)+'</p>':'')+'</section>').join(''):'<p class="ai-caution">Semua catatan dihapus dari pratinjau. Silakan tulis ulang jika ingin memprosesnya.</p>')+'<div class="command-preview-actions"><button class="btn light" type="button" data-preview-bulk-remove>Hapus pilihan</button><button class="btn dark" type="button" data-command-save '+(!rows.length?'disabled':'')+'>Simpan semua ke modul</button><button class="btn light" type="button" data-command-cancel>Batalkan</button></div><small class="metric-foot">Tidak ada yang disimpan sebelum tombol Simpan semua ditekan.</small>'}
function boxValue(selector){return document.querySelector(selector)?.value??''}
async function saveCommandPreview(){if(!commandPreview||commandSaving)return;commandSaving=true;const entries=(commandPreview.entries||[]).map((p,i)=>{const get=attr=>boxValue('[data-capture-'+attr+'="'+i+'"]');const out={...p,title:get('title')||p.title,date:get('date')||p.date,category:get('category')||p.category,description:get('description')||p.description,time:get('time')||null,keywords:(get('keywords')||'').split(',').map(x=>x.trim().replace(/^#/,'')).filter(Boolean)};if(p.destination==='utbk_session'){out.subtest=get('subtest')||p.subtest;out.topic=get('topic')||p.topic;for(const k of ['question_total','correct_count','wrong_count','unsure_count','duration_minutes','score']){const el=document.querySelector('[data-capture-num="'+k+'"][data-capture-index="'+i+'"]');out[k]=el&&el.value!==''?Number(el.value):null}}return out});const button=$('[data-command-save]');if(button){button.disabled=true;button.textContent='Menyimpan catatan…'}const cancelButton=$('[data-command-cancel]');if(cancelButton)cancelButton.disabled=true;const previewBox=$('#commandPreview');if(previewBox)previewBox.setAttribute('aria-busy','true');try{const result=await Hub.api('/api/food-log',{method:'POST',body:{action:'upgrade_command_save',entries,original_text:commandPreview.original_text}});commandPreview=null;const box=$('#commandPreview');if(box){box.hidden=true;box.innerHTML=''}const labels=(result.results||[]).map(x=>DEST_LABELS[x.destination]||x.destination);showToast((result.results||[]).length+' catatan disimpan: '+[...new Set(labels)].join(', '));await loadAll();render();await loadUtbkHistory()}catch(err){if(button){button.disabled=false;button.textContent='Coba simpan lagi'}if(cancelButton)cancelButton.disabled=false;if(previewBox)previewBox.removeAttribute('aria-busy');showToast(err.message||'Data gagal disimpan. Periksa modul tujuan sebelum mencoba lagi.')}finally{commandSaving=false}}



let bulkSelection={kind:null,ids:new Set()};
function bulkPick(kind,id,label){const checked=bulkSelection.kind===kind&&bulkSelection.ids.has(String(id));return '<label class="bulk-pick" title="'+esc(label)+'"><input type="checkbox" data-bulk-kind="'+kind+'" data-bulk-id="'+esc(id)+'" '+(checked?'checked':'')+'><span></span></label>'}
function bulkToolbar(){if(!bulkSelection.ids.size)return '';const labels={task:'tugas',goal:'tujuan',habit:'kebiasaan/ibadah',journal:'jurnal',program:'program',programItem:'item program',reminder:'pengingat'};return '<div class="bulk-toolbar" role="region" aria-label="Aksi data terpilih"><b>'+bulkSelection.ids.size+' '+(labels[bulkSelection.kind]||'data')+' dipilih</b><button class="btn light" type="button" data-bulk-select-all>Pilih semua di halaman</button><button class="btn light" type="button" data-bulk-clear>Batalkan pilihan</button><button class="btn danger" type="button" data-bulk-delete>Hapus permanen</button></div>'}
async function deleteBulkSelection(){
 const kind=bulkSelection.kind,ids=[...bulkSelection.ids].map(String);
 const cfg={task:{table:'upgrade_daily_tasks',dest:'task',label:'tugas'},goal:{table:'upgrade_goals',dest:'goal',label:'tujuan'},habit:{table:'upgrade_habits',dest:'habit',label:'kebiasaan'},journal:{table:'upgrade_journal_entries',dest:'journal',label:'jurnal'},program:{table:'upgrade_programs',dest:'program',label:'program'},programItem:{table:'upgrade_program_items',dest:null,label:'item program'},reminder:{table:'upgrade_reminders',dest:'reminder',label:'pengingat'}}[kind];
 if(!cfg||!ids.length)return;
 if(!user?.id){showToast('Sesi akun tidak ditemukan. Masuk kembali lalu coba lagi.');return}
 const records={task:cache.tasks,goal:cache.goals,habit:cache.habits,journal:cache.journals,program:cache.programs,programItem:cache.programItems,reminder:cache.reminders}[kind]||[];
 const names=ids.map(id=>{const row=records.find(x=>String(x.id)===id);return row?.title||row?.name||'Data terpilih'}).slice(0,4);
 const suffix=ids.length>4?' dan '+(ids.length-4)+' lainnya':'';
 const impact=kind==='habit'?' Riwayat check-in dan hubungan item program yang terhubung ikut terhapus sesuai relasi database.':kind==='goal'?' Milestone dan hubungan item program yang terhubung ikut terhapus.':kind==='program'?' Item-item di dalam program ikut terhapus.':kind==='task'?' Catatan tugas yang dipilih saja yang dihapus.':'';
 const message='Hapus permanen '+ids.length+' '+cfg.label+'?\n\n'+names.join('\n')+suffix+'.'+impact+'\n\nTindakan ini tidak dapat dibatalkan.';
 if(!await confirmDelete(message))return;
 const deleteButton=$('[data-bulk-delete]');
 if(deleteButton){deleteButton.disabled=true;deleteButton.textContent='Menghapus…'}
 try{
  const deleted=await api(cfg.table,{method:'DELETE',query:'?user_id=eq.'+encodeURIComponent(user.id)+'&id=in.('+ids.map(encodeURIComponent).join(',')+')',prefer:'return=representation'});
  if(!Array.isArray(deleted)||!deleted.length)throw new Error('Tidak ada data yang terhapus. Pastikan pilihan masih tersedia dan akun yang benar sedang masuk.');
  if(cfg.dest){
   const deletedIds=deleted.map(row=>String(row.id));
   const destinations=kind==='habit'?['habit','ibadah']:[cfg.dest];
   for(const destination of destinations){
    try{await api('upgrade_smart_capture_metadata',{method:'DELETE',query:'?user_id=eq.'+encodeURIComponent(user.id)+'&destination=eq.'+destination+'&record_id=in.('+deletedIds.map(encodeURIComponent).join(',')+')',prefer:'return=minimal'});}
    catch(metaError){console.warn('[upgrade.id] Metadata penghapusan tidak ikut dibersihkan:',metaError)}
   }
  }
  bulkSelection={kind:null,ids:new Set()};
  await loadAll();render();
  showToast(deleted.length+' dari '+ids.length+' '+cfg.label+' berhasil dihapus.');
 }catch(err){
  if(deleteButton){deleteButton.disabled=false;deleteButton.textContent='Hapus permanen'}
  showToast(err.message||'Penghapusan gagal. Coba lagi.');
 }
}
function render(){
 const renderers={beranda:renderHome,tujuan:renderGoals,kebiasaan:renderHabits,ibadah:renderIbadah,kalender:renderCalendar,jurnal:renderJournal,program:renderPrograms,analisis:renderAnalysis,ai:renderAI,komunitas:renderCommunity,partner:renderPartner,pengingat:renderReminders,panduan:renderHelp,settings:renderPermissionCenter};
 try{
  const renderer=renderers[page];
  if(typeof renderer!=='function')throw new Error('Halaman "'+page+'" belum memiliki renderer.');
  view.innerHTML=renderer()+bulkToolbar();
  $('#todayLabel').textContent='RUANG KERJA / '+pageTitle(page).toUpperCase();
 }catch(error){
  console.error('[upgrade.id] Gagal merender halaman:',error);
  view.innerHTML='<article class="card"><h2>Bagian ini belum berhasil ditampilkan.</h2><p>Terjadi kesalahan saat memuat tampilan. Muat ulang halaman. Jika masalah berulang, hubungi pengelola dengan pesan Console: '+esc(error?.message||'Kesalahan tidak diketahui')+'</p><button class="btn light" type="button" onclick="location.reload()">Muat ulang</button></article>';
 }
}
function field(label,name,type='text',value='',extra=''){return '<div class="field"><label>'+label+'</label><input name="'+name+'" type="'+type+'" value="'+esc(value??'')+'" '+extra+'></div>'}
function mountDeleteZone(kind,id){
 const old=$('#modalForm .modal-danger-zone');old?.remove();
 const labels={goal:'tujuan',habit:'kebiasaan',journal:'catatan jurnal',program:'program',programItem:'item program'};
 const zone=document.createElement('section');zone.className='modal-danger-zone';
 const copy=document.createElement('div');copy.className='modal-danger-copy';
 const heading=document.createElement('b');heading.textContent='Zona penghapusan';
 const note=document.createElement('small');note.textContent='Menghapus '+labels[kind]+' bersifat permanen dan tidak bisa dibatalkan.';
 copy.append(heading,note);
 const button=document.createElement('button');button.type='button';button.className='btn danger';button.textContent='Hapus '+labels[kind];button.addEventListener('click',()=>kind==='journal'?deleteJournal(id):deleteRecord(kind,id));
 zone.append(copy,button);
 $('#modalForm .modal-actions').before(zone);
}
function openProgramItemModal(programId,id=null){
 const item=cache.programItems.find(x=>x.id===id)||{},program=cache.programs.find(x=>x.id===programId);
 if(!program){showToast('Program tidak ditemukan.');return}
 const habits=cache.habits.map(h=>'<option value="'+h.id+'" '+(item.habit_id===h.id?'selected':'')+'>'+esc(h.name)+'</option>').join('')+(item.habit_id&&!cache.habits.some(h=>h.id===item.habit_id)?'<option value="'+item.habit_id+'" selected>'+esc(item.title||'Kebiasaan diarsipkan')+'</option>':'');
 const goals=cache.goals.map(g=>'<option value="'+g.id+'" '+(item.goal_id===g.id?'selected':'')+'>'+esc(g.title)+'</option>').join('')+(item.goal_id&&!cache.goals.some(g=>g.id===item.goal_id)?'<option value="'+item.goal_id+'" selected>'+esc(item.title||'Tujuan diarsipkan')+'</option>':'');
 const type=item.item_type||'habit';
 $('#modalTitle').textContent=id?'Ubah item program':'Tambah item program';$('#modalSave').textContent='Simpan';
 $('#modalEyebrow').textContent='ISI PROGRAM · '+esc(program.title).toUpperCase();
 $('#modalBody').innerHTML='<div class="field"><label>Jenis item</label><select name="item_type"><option value="task" '+(type==='task'?'selected':'')+'>Tugas program</option><option value="habit" '+(type==='habit'?'selected':'')+'>Kebiasaan yang sudah ada</option><option value="goal" '+(type==='goal'?'selected':'')+'>Tujuan yang sudah ada</option></select></div><div class="field"><label>Nama tugas / item</label><input name="title" maxlength="140" value="'+esc(item.title||'')+'" placeholder="Contoh: Selesaikan 3 tryout"></div><div class="field"><label>Tahap</label><input name="phase_title" maxlength="80" value="'+esc(item.phase_title||'Tahap 1')+'" placeholder="Contoh: Fondasi"></div><div class="field"><label>Pilih kebiasaan</label><select name="habit_id"><option value="">Pilih kebiasaan</option>'+habits+'</select></div><div class="field"><label>Pilih tujuan</label><select name="goal_id"><option value="">Pilih tujuan</option>'+goals+'</select></div><div class="field"><label>Batas waktu (opsional)</label><input name="due_date" type="date" value="'+esc(item.due_date||'')+'"></div><div class="field"><label>Status tugas</label><select name="is_completed"><option value="false" '+(!item.is_completed?'selected':'')+'>Belum selesai</option><option value="true" '+(item.is_completed?'selected':'')+'>Selesai</option></select></div><div class="field"><label>Catatan (opsional)</label><textarea name="description" maxlength="500">'+esc(item.description||'')+'</textarea></div><p class="field-hint">Tugas memiliki status sendiri. Kebiasaan dan tujuan tetap mengambil progres dari modul asalnya.</p>';
 const syncItemFields=()=>{const selected=$('#modalBody [name=item_type]')?.value||'habit';const habitField=$('#modalBody [name=habit_id]')?.closest('.field');const goalField=$('#modalBody [name=goal_id]')?.closest('.field');const statusField=$('#modalBody [name=is_completed]')?.closest('.field');if(habitField)habitField.hidden=selected!=='habit';if(goalField)goalField.hidden=selected!=='goal';if(statusField)statusField.hidden=selected!=='task';};
 $('#modalBody [name=item_type]')?.addEventListener('change',syncItemFields);syncItemFields();
 const form=$('#modalForm');form.dataset.kind='programItem';form.dataset.id=id||'';form.dataset.programId=programId;
 const actions=form.querySelector('.modal-actions');actions.querySelector('[data-item-action]')?.remove();form.querySelector('.modal-danger-zone')?.remove();
 if(id){
  const action=document.createElement('button');action.type='button';action.className='btn light';action.dataset.itemAction='1';action.textContent='Lepaskan dari program';action.addEventListener('click',()=>archiveItem('programItem',id));actions.prepend(action);
  mountDeleteZone('programItem',id);
 }
 $('#modal').showModal();
}
function openModal(kind,id=null){
 let item=null, title='', body='';
 if(kind==='goal'){item=cache.goals.find(x=>x.id===id)||{};title=id?'Ubah tujuan':'Tujuan baru';body=field('Nama tujuan','title','text',item.title,'required maxlength="100"')+field('Kategori','category','text',item.category||'Pribadi')+field('Tanggal target','due_date','date',item.due_date||'')+field('Progres (%)','progress','number',item.progress||0,'min="0" max="100"')+'<div class="field"><label>Deskripsi</label><textarea name="description">'+esc(item.description||'')+'</textarea></div>'}
 if(kind==='habit'){item=cache.habits.find(x=>x.id===id)||{};title=id?'Ubah kebiasaan':'Kebiasaan baru';body=field('Nama kebiasaan','name','text',item.name,'required maxlength="100"')+field('Kategori','category','text',item.category||(page==='ibadah'?'Ibadah':'Pribadi'))+'<div class="field"><label>Jadwal</label><select name="frequency"><option '+((item.frequency||'Harian')==='Harian'?'selected':'')+'>Harian</option><option '+(item.frequency==='Hari kerja'?'selected':'')+'>Hari kerja</option><option '+(item.frequency==='Mingguan'?'selected':'')+'>Mingguan</option></select></div>'+field('Target (opsional)','target','number',item.target||'','min="1"')+field('Satuan','unit','text',item.unit||'kali')}
 if(kind==='journal'){item=cache.journals.find(x=>x.id===id)||{};title=id?'Ubah jurnal':'Tulis jurnal';body=field('Tanggal','entry_date','date',item.entry_date||selectedDate,'required')+'<div class="field"><label>Suasana hati</label><select name="mood"><option>Senang</option><option>Tenang</option><option>Biasa</option><option>Lelah</option><option>Berat</option></select></div><div class="field"><label>Catatan</label><textarea name="content" required maxlength="8000" placeholder="Apa yang kamu pikirkan hari ini?">'+esc(item.content||'')+'</textarea></div>'}
 if(kind==='program'){item=cache.programs.find(x=>x.id===id)||{};title=id?'Ubah program':'Program baru';const goalOptions=cache.goals.map(g=>'<option value="'+g.id+'" '+(item.main_goal_id===g.id?'selected':'')+'>'+esc(g.title)+'</option>').join('');body=field('Nama program','title','text',item.title,'required maxlength="100"')+field('Kategori','category','text',item.category||(page==='ibadah'?'Ibadah':'Pengembangan diri'))+'<div class="field"><label>Tujuan utama (opsional)</label><select name="main_goal_id"><option value="">Pilih tujuan utama</option>'+goalOptions+'</select></div>'+field('Tanggal mulai','start_date','date',item.start_date||isoToday())+field('Tanggal selesai','end_date','date',item.end_date||'')+'<div class="field"><label>Deskripsi</label><textarea name="description">'+esc(item.description||'')+'</textarea></div><div class="field"><label>Evaluasi / hasil yang ingin dicapai</label><textarea name="evaluation" maxlength="3000" placeholder="Apa indikator keberhasilan program ini?">'+esc(item.evaluation||'')+'</textarea></div>'}
 $('#modalTitle').textContent=title;$('#modalEyebrow').textContent=kind.toUpperCase();$('#modalBody').innerHTML=body;$('#modalSave').textContent='Simpan';const form=$('#modalForm');form.dataset.kind=kind;form.dataset.id=id||'';
 const actions=form.querySelector('.modal-actions');actions.querySelector('[data-item-action]')?.remove();form.querySelector('.modal-danger-zone')?.remove();
 if(id){
  if(kind!=='journal'){
   const action=document.createElement('button');action.type='button';action.className='btn light';action.dataset.itemAction='1';action.textContent='Arsipkan';action.addEventListener('click',()=>archiveItem(kind,id));actions.prepend(action);
  }
  mountDeleteZone(kind,id);
 }
 if(kind==='journal'&&item.mood){form.elements.mood.value=item.mood}$('#modal').showModal();
}
async function saveModal(e){e.preventDefault();const f=e.currentTarget,kind=f.dataset.kind,id=f.dataset.id,fd=new FormData(f),v=Object.fromEntries(fd.entries());for(const key of ['due_date','start_date','end_date'])if(v[key]==='')v[key]=null;try{
 if(kind==='ibadahTemplate'){const pack=f.dataset.templatePack,entries=IBADAH_TEMPLATES[pack]||[],chosen=$$('#modalBody [name="template_item"]:checked').map(x=>entries[Number(x.value)]).filter(Boolean);if(!chosen.length)throw new Error('Pilih minimal satu kebiasaan.');const existing=new Set(cache.habits.map(h=>String(h.name||'').trim().toLocaleLowerCase('id-ID'))),fresh=chosen.filter(([name])=>!existing.has(name.toLocaleLowerCase('id-ID')));if(!fresh.length)throw new Error('Semua pilihan sudah ada.');await api('upgrade_habits',{method:'POST',body:fresh.map(([name,frequency])=>({user_id:user.id,name,category:'Ibadah',frequency,target:null,unit:'kali',archived:false}))});}
 if(kind==='goal'){v.progress=Number(v.progress||0);v.status=v.progress>=100?'completed':'active';if(id)await api('upgrade_goals',{method:'PATCH',query:'?id=eq.'+id,body:v});else await api('upgrade_goals',{method:'POST',body:{...v,user_id:user.id,archived:false}})}
 if(kind==='habit'){v.target=v.target?Number(v.target):null;if(id)await api('upgrade_habits',{method:'PATCH',query:'?id=eq.'+id,body:v});else await api('upgrade_habits',{method:'POST',body:{...v,user_id:user.id,archived:false}})}
 if(kind==='journal'){
  if(id) await api('upgrade_journal_entries',{method:'PATCH',query:'?id=eq.'+id,body:v});
  else {
    const sameDay=cache.journals.find(x=>x.entry_date===v.entry_date);
    if(sameDay) await api('upgrade_journal_entries',{method:'PATCH',query:'?id=eq.'+sameDay.id,body:v});
    else await api('upgrade_journal_entries',{method:'POST',body:{...v,user_id:user.id}});
  }
}
 if(kind==='program'){v.main_goal_id=v.main_goal_id||null;if(id)await api('upgrade_programs',{method:'PATCH',query:'?id=eq.'+id,body:v});else await api('upgrade_programs',{method:'POST',body:{...v,user_id:user.id,archived:false}})}
 if(kind==='programItem'){
  v.item_type=['task','goal'].includes(v.item_type)?v.item_type:'habit';
  v.habit_id=v.item_type==='habit'?(v.habit_id||null):null;
  v.goal_id=v.item_type==='goal'?(v.goal_id||null):null;
  v.phase_title=(v.phase_title||'Tahap 1').trim()||'Tahap 1';
  v.due_date=v.due_date||null;
  v.is_completed=v.item_type==='task'&&v.is_completed==='true';
  if(v.item_type==='habit'&&!v.habit_id)throw new Error('Pilih kebiasaan yang ingin dihubungkan.');
  if(v.item_type==='goal'&&!v.goal_id)throw new Error('Pilih tujuan yang ingin dihubungkan.');
  const duplicate=cache.programItems.some(x=>x.id!==id&&x.program_id===f.dataset.programId&&((v.item_type==='habit'&&x.habit_id===v.habit_id)||(v.item_type==='goal'&&x.goal_id===v.goal_id)));
  if(duplicate)throw new Error('Item tersebut sudah terhubung ke program ini.');
  const linked=v.item_type==='habit'?cache.habits.find(x=>x.id===v.habit_id):v.item_type==='goal'?cache.goals.find(x=>x.id===v.goal_id):null;
  v.title=(v.title||'').trim()||(linked?.name||linked?.title||'');
  if(!v.title)throw new Error('Nama tugas atau item wajib diisi.');
  v.completed_at=v.is_completed?(id?(cache.programItems.find(x=>x.id===id)?.completed_at||new Date().toISOString()):new Date().toISOString()):null;
  if(id)await api('upgrade_program_items',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(id),body:v});
  else await api('upgrade_program_items',{method:'POST',body:{...v,user_id:user.id,program_id:f.dataset.programId,sort_order:cache.programItems.filter(x=>x.program_id===f.dataset.programId).length,archived:false}});
 }
 $('#modal').close();await loadAll();render();showToast('Tersimpan.');}catch(err){showToast(err.message)}}
async function toggleProgramTask(id){
 const item=cache.programItems.find(x=>x.id===id);if(!item||item.item_type!=='task')return;
 const completed=!item.is_completed;
 try{await api('upgrade_program_items',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(id),body:{is_completed:completed,completed_at:completed?new Date().toISOString():null}});await loadAll();render();showToast(completed?'Tugas ditandai selesai.':'Status tugas diperbarui.')}catch(e){showToast(e.message)}
}
async function toggleHabit(id,date){const old=cache.logs.find(x=>x.habit_id===id&&x.activity_date===date);try{if(old)await api('upgrade_habit_logs',{method:'PATCH',query:'?id=eq.'+old.id,body:{completed:!old.completed,completed_at:!old.completed?new Date().toISOString():null}});else await api('upgrade_habit_logs',{method:'POST',body:{user_id:user.id,habit_id:id,activity_date:date,completed:true,completed_at:new Date().toISOString()}});await loadAll();render();}catch(e){showToast(e.message)}}
async function editAction(kind,id){if(['goal','habit','journal','program'].includes(kind)){openModal(kind,id);return}}
async function archiveItem(kind,id){
 const table={goal:'upgrade_goals',habit:'upgrade_habits',program:'upgrade_programs',programItem:'upgrade_program_items'}[kind];
 if(!table)return;
 if(!confirm(kind==='programItem'?'Lepaskan hubungan ini dari program? Kebiasaan atau tujuan aslinya tidak akan dihapus.':'Arsipkan item ini? Riwayat aktivitasnya tetap disimpan.'))return;
 try{await api(table,{method:'PATCH',query:'?id=eq.'+encodeURIComponent(id),body:{archived:true}});await loadAll();$('#modal').close();render();showToast(kind==='programItem'?'Hubungan dilepaskan dari program.':'Dipindahkan ke arsip. Riwayat tetap aman.')}catch(e){showToast(e.message)}
}
async function deleteRecord(kind,id){
 const config={
  goal:{table:'upgrade_goals',label:'tujuan',detail:'Milestone dan hubungan program yang memakai tujuan ini juga akan dihapus.'},
  habit:{table:'upgrade_habits',label:'kebiasaan',detail:'Riwayat check-in dan hubungan program untuk kebiasaan ini juga akan dihapus.'},
  program:{table:'upgrade_programs',label:'program',detail:'Seluruh item dan tahapan di dalam program ini juga akan dihapus.'},
  programItem:{table:'upgrade_program_items',label:'item program',detail:'Hanya item ini yang dihapus; kebiasaan atau tujuan asal tetap ada.'}
 }[kind];
 if(!config)return;
 if(!user?.id){showToast('Sesi akun tidak ditemukan. Masuk kembali lalu coba lagi.');return}
 if(!await confirmDelete('Hapus '+config.label+' secara permanen? '+config.detail+' Tindakan ini tidak dapat dibatalkan.'))return;
 const button=$('#modalForm .modal-danger-zone .btn.danger');
 if(button){button.disabled=true;button.textContent='Menghapus…'}
 try{
  const deleted=await api(config.table,{method:'DELETE',query:'?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(user.id),prefer:'return=representation'});
  if(!Array.isArray(deleted)||!deleted.length)throw new Error('Data tidak terhapus. Pastikan data ini masih tersedia dan milik akun yang sedang masuk.');
  await loadAll();$('#modal').close();render();showToast(config.label.charAt(0).toUpperCase()+config.label.slice(1)+' berhasil dihapus.');
 }catch(e){if(button){button.disabled=false;button.textContent='Hapus '+config.label}showToast(e.message||'Gagal menghapus data.')}
}
async function deleteJournal(id){
 if(!user?.id){showToast('Sesi akun tidak ditemukan. Masuk kembali lalu coba lagi.');return}
 if(!await confirmDelete('Hapus catatan jurnal ini secara permanen? Tindakan ini tidak dapat dibatalkan.'))return;
 const button=$('#modalForm .modal-danger-zone .btn.danger');
 if(button){button.disabled=true;button.textContent='Menghapus…'}
 try{
  const deleted=await api('upgrade_journal_entries',{method:'DELETE',query:'?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(user.id),prefer:'return=representation'});
  if(!Array.isArray(deleted)||!deleted.length)throw new Error('Catatan tidak terhapus. Pastikan catatan ini masih tersedia dan milik akun yang sedang masuk.');
  await loadAll();$('#modal').close();render();showToast('Catatan jurnal berhasil dihapus.');
 }catch(e){if(button){button.disabled=false;button.textContent='Hapus catatan jurnal'}showToast(e.message||'Gagal menghapus catatan.')}
}

function exportCsv(){
 const rows=[['Tanggal','Kebiasaan','Kategori','Status']];
 for(const log of cache.logs){const h=cache.habits.find(x=>x.id===log.habit_id);rows.push([log.activity_date,h?.name||'Kebiasaan diarsipkan',h?.category||'',log.completed?'Selesai':'Belum selesai'])}
 const csv='\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='upgrade-id-riwayat-'+isoToday()+'.csv';a.click();URL.revokeObjectURL(url);showToast('Riwayat kebiasaan berhasil diekspor ke CSV.');
}
function applyTheme(theme){
 document.documentElement.dataset.theme=theme;
 const btn=$('#themeToggle');if(btn)btn.textContent=theme==='dark'?'☼ Terang':'◐ Gelap';
 try{localStorage.setItem('upgrade-id-theme',theme)}catch(e){}
}

function exportBackup(){
 const payload={app:'upgrade.id',version:1,exported_at:new Date().toISOString(),user_id:user.id,goals:cache.goals,habits:cache.habits,logs:cache.logs,journals:cache.journals,programs:cache.programs,programItems:cache.programItems,reminders:cache.reminders};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='upgrade-id-backup-'+isoToday()+'.json';a.click();URL.revokeObjectURL(url);showToast('Cadangan data berhasil dibuat.');
}
view.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-bulk-select-all')){if(!bulkSelection.kind)return;const boxes=$$('[data-bulk-kind="'+bulkSelection.kind+'"]');if(!boxes.length){showToast('Tidak ada data sejenis lain di halaman ini.');return}boxes.forEach(x=>{x.checked=true;bulkSelection.ids.add(String(x.dataset.bulkId))});render();showToast(boxes.length+' data di halaman ini dipilih.');return}if(b.hasAttribute('data-bulk-clear')){bulkSelection={kind:null,ids:new Set()};render();return}if(b.hasAttribute('data-bulk-delete')){await deleteBulkSelection();return}const previewBulk=e.target.closest('[data-preview-bulk-remove]');if(previewBulk){const chosen=$$('[data-preview-select]:checked').map(x=>Number(x.dataset.previewSelect)).sort((a,b)=>b-a);if(!chosen.length){showToast('Pilih minimal satu hasil pratinjau.');return}if(!confirm('Hapus '+chosen.length+' hasil dari pratinjau? Data yang sudah tersimpan tidak terpengaruh.'))return;for(const i of chosen)commandPreview.entries.splice(i,1);renderCommandPreview();return}const captureRemove=e.target.closest('[data-capture-remove]');if(captureRemove){commandPreview.entries.splice(Number(captureRemove.dataset.captureRemove),1);renderCommandPreview();return}
 const commandSave=e.target.closest('[data-command-save]');if(commandSave){saveCommandPreview();return}
 const commandCancel=e.target.closest('[data-command-cancel]');if(commandCancel){commandPreview=null;const box=$('#commandPreview');if(box){box.hidden=true;box.innerHTML=''}return}

 if(b.dataset.go){nav(b.dataset.go);return}
 if(b.dataset.ibadahTemplate){applyIbadahTemplate(b.dataset.ibadahTemplate);return}
 if(b.dataset.reminderPermission){await requestReminderPermission();return}
 if(b.dataset.reminderDelete){if(!await confirmDelete('Hapus pengingat ini secara permanen? Tindakan ini tidak dapat dibatalkan.'))return;try{const deleted=await api('upgrade_reminders',{method:'DELETE',query:'?id=eq.'+encodeURIComponent(b.dataset.reminderDelete)+'&user_id=eq.'+encodeURIComponent(user.id),prefer:'return=representation'});if(!Array.isArray(deleted)||!deleted.length)throw new Error('Pengingat tidak ditemukan atau tidak berhasil dihapus.');await loadAll();render();showToast('Pengingat berhasil dihapus.')}catch(err){showToast(err.message)}return}
 if(b.dataset.sharedTaskDelete){if(!await confirmDelete('Hapus tugas bersama ini secara permanen? Progres kedua anggota untuk tugas ini juga akan ikut terhapus.'))return;try{const r=await Hub.user('/rest/v1/upgrade_shared_program_items?id=eq.'+encodeURIComponent(b.dataset.sharedTaskDelete),{method:'DELETE',prefer:'return=representation'});if(!r.ok)throw new Error(r.json?.message||'Gagal menghapus tugas.');if(!Array.isArray(r.json)||!r.json.length)throw new Error('Tugas tidak ditemukan atau kamu tidak memiliki izin untuk menghapusnya.');await loadPartnerData();render();showToast('Tugas bersama berhasil dihapus.')}catch(err){showToast(err.message||'Gagal menghapus tugas bersama.')}return}
 if(b.dataset.ibadahProgram){openModal('program');const titleField=$('#modalBody [name=title]');const categoryField=$('#modalBody [name=category]');if(titleField)titleField.value=b.dataset.ibadahProgram;if(categoryField)categoryField.value='Ibadah';return}
 if(b.dataset.communityLeave){
  if(!confirm('Keluar dari komunitas ini? Akses dan aktivitas komunitas berikutnya akan berhenti. Postingan dan check-in lama tetap terlihat sebagai riwayat komunitas.'))return;
  try{
   let status='left';
   if(demoMode){
    const communityId=b.dataset.communityLeave;
    const members=await api('upgrade_community_members',{query:'?select=*&community_id=eq.'+encodeURIComponent(communityId)});
    const mine=members.find(m=>m.user_id===user.id);
    if(!mine)throw new Error('Kamu bukan anggota komunitas ini.');
    if(mine.role==='owner'){
     const next=members.filter(m=>m.user_id!==user.id).sort((a,b)=>String(a.joined_at||'').localeCompare(String(b.joined_at||'')))[0];
     if(next){
      await api('upgrade_communities',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(communityId),body:{owner_id:next.user_id}});
      await api('upgrade_community_members',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(next.id),body:{role:'owner'}});
     }else{
      status='deleted';
      for(const table of ['upgrade_community_posts'])await api(table,{method:'DELETE',query:'?community_id=eq.'+encodeURIComponent(communityId)});const challenges=await api('upgrade_community_challenges',{query:'?select=id&community_id=eq.'+encodeURIComponent(communityId)});for(const ch of challenges){await api('upgrade_community_challenge_logs',{method:'DELETE',query:'?challenge_id=eq.'+encodeURIComponent(ch.id)});await api('upgrade_community_challenge_members',{method:'DELETE',query:'?challenge_id=eq.'+encodeURIComponent(ch.id)});}await api('upgrade_community_challenges',{method:'DELETE',query:'?community_id=eq.'+encodeURIComponent(communityId)});await api('upgrade_community_members',{method:'DELETE',query:'?community_id=eq.'+encodeURIComponent(communityId)});
      await api('upgrade_communities',{method:'DELETE',query:'?id=eq.'+encodeURIComponent(communityId)});
     }
    }
    if(status!=='deleted')await api('upgrade_community_members',{method:'DELETE',query:'?id=eq.'+encodeURIComponent(mine.id)});
   }else{
    const r=await Hub.user('/rest/v1/rpc/upgrade_leave_community',{method:'POST',body:{p_community_id:b.dataset.communityLeave}});
    if(!r.ok)throw new Error(r.json?.message||'Gagal keluar dari komunitas.');
    status=r.json?.status||'left';
   }
   selectedCommunityId=null;await loadCommunityData();
   showToast(status==='deleted'?'Komunitas terakhir berhasil dihapus.':'Kamu berhasil keluar dari komunitas.');
  }catch(err){showToast(err.message||'Gagal keluar dari komunitas.')}
  return;
 }
 if(b.dataset.selectCommunity){selectedCommunityId=b.dataset.selectCommunity;await loadCommunityData();return}
 if(b.dataset.challengeJoin){try{if(demoMode)await api('upgrade_community_challenge_members',{method:'POST',body:{challenge_id:b.dataset.challengeJoin,user_id:user.id}});else{const r=await Hub.user('/rest/v1/upgrade_community_challenge_members',{method:'POST',body:{challenge_id:b.dataset.challengeJoin,user_id:user.id}});if(!r.ok)throw new Error(r.json?.message||'Gagal ikut tantangan.')}await loadCommunityData();showToast('Kamu bergabung dalam tantangan.')}catch(err){showToast(err.message)}return}
 if(b.dataset.challengeCheckin){const ch=cache.communityChallenges.find(x=>x.id===b.dataset.challengeCheckin);if(!ch||isoToday()<ch.starts_on||isoToday()>ch.ends_on){showToast('Tantangan belum dimulai atau sudah berakhir.');return}try{const body={challenge_id:ch.id,user_id:user.id,activity_date:isoToday()};if(demoMode)await api('upgrade_community_challenge_logs',{method:'POST',body});else{const r=await Hub.user('/rest/v1/upgrade_community_challenge_logs',{method:'POST',body});if(!r.ok)throw new Error(r.json?.message||'Gagal mencatat progres.')}await loadCommunityData();showToast('Progres hari ini dicatat.')}catch(err){showToast(err.message)}return}
 if(b.dataset.challengeUndo){const row=cache.communityChallengeLogs.find(x=>x.challenge_id===b.dataset.challengeUndo&&x.user_id===user.id&&x.activity_date===isoToday());if(row)try{if(demoMode)await api('upgrade_community_challenge_logs',{method:'DELETE',query:'?id=eq.'+row.id});else{const r=await Hub.user('/rest/v1/upgrade_community_challenge_logs?id=eq.'+row.id,{method:'DELETE'});if(!r.ok)throw new Error(r.json?.message||'Gagal membatalkan catatan.')}await loadCommunityData();showToast('Catatan hari ini dibatalkan.')}catch(err){showToast(err.message)}return}
 if(b.dataset.challengeDelete){if(!confirm('Hapus tantangan ini beserta progres pesertanya?'))return;try{if(demoMode)await api('upgrade_community_challenges',{method:'DELETE',query:'?id=eq.'+b.dataset.challengeDelete});else{const r=await Hub.user('/rest/v1/upgrade_community_challenges?id=eq.'+b.dataset.challengeDelete,{method:'DELETE'});if(!r.ok)throw new Error(r.json?.message||'Gagal menghapus tantangan.')}await loadCommunityData();showToast('Tantangan dihapus.')}catch(err){showToast(err.message)}return}
 if(b.dataset.partnerAccept){await handlePartnerDecision('upgrade_accept_partner_invitation',b.dataset.partnerAccept);return}
 if(b.dataset.partnerDecline){await handlePartnerDecision('upgrade_decline_partner_invitation',b.dataset.partnerDecline);return}
 if(b.dataset.sharedTaskEdit){
  const item=partnerData.sharedProgramItems.find(x=>x.id===b.dataset.sharedTaskEdit);
  if(!item){showToast('Tugas tidak ditemukan. Muat ulang halaman lalu coba lagi.');return}
  const value=window.prompt('Ubah nama tugas bersama:',item.title);
  if(value===null)return;
  const title=value.trim();
  if(!title){showToast('Nama tugas tidak boleh kosong.');return}
  if(title.length>180){showToast('Nama tugas maksimal 180 karakter.');return}
  const dateValue=window.prompt('Ubah batas waktu (YYYY-MM-DD). Kosongkan jika tanpa batas waktu:',item.due_date||'');
  if(dateValue===null)return;
  const due_date=dateValue.trim()||null;
  if(due_date){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(due_date)){showToast('Format tanggal harus YYYY-MM-DD.');return}
   const [year,month,day]=due_date.split('-').map(Number),check=new Date(Date.UTC(year,month-1,day));
   if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day){showToast('Tanggal batas waktu tidak valid.');return}
  }
  try{
   const response=await Hub.user('/rest/v1/upgrade_shared_program_items?id=eq.'+encodeURIComponent(item.id),{method:'PATCH',body:{title,due_date,updated_at:new Date().toISOString()},prefer:'return=representation'});
   if(!response.ok)throw new Error(response.json?.message||'Tugas bersama gagal diperbarui.');
   if(!Array.isArray(response.json)||!response.json.length)throw new Error('Tugas tidak berubah. Periksa koneksi partner dan izin akses.');
   await loadPartnerData();render();showToast('Nama tugas bersama berhasil diperbarui.');
  }catch(err){showToast(err.message||'Gagal mengubah tugas bersama.')}
  return;
 }
 if(b.dataset.partnerResend){openPartnerEmail(b.dataset.partnerEmail,b.dataset.partnerResend);return}
 if(b.dataset.partnerCopy){const url=location.origin+location.pathname+'?partner_invite='+encodeURIComponent(b.dataset.partnerCopy);try{await navigator.clipboard.writeText(url);showToast('Tautan undangan disalin.')}catch{showToast('Salin tautan tidak tersedia di browser ini.')}return}
 if(b.dataset.partnerCancel){const pending=b.dataset.inviteStatus==='pending';if(!confirm(pending?'Hapus undangan yang masih menunggu jawaban?':'Hapus catatan undangan ini dari riwayat? Koneksi partner yang sudah aktif tidak akan diputus.'))return;try{const response=await Hub.user('/rest/v1/upgrade_partner_invitations?id=eq.'+encodeURIComponent(b.dataset.partnerCancel),{method:'DELETE',prefer:'return=representation'});if(!response.ok)throw new Error(response.json?.message||'Undangan gagal dihapus.');if(!Array.isArray(response.json)||!response.json.length)throw new Error('Undangan tidak terhapus. Periksa izin akun.');showToast(pending?'Undangan dihapus.':'Riwayat undangan dihapus.');await loadPartnerData()}catch(e){showToast(e.message||'Gagal menghapus undangan.')}return}
 if(b.dataset.partnerRemove){if(!confirm('Hapus koneksi partner dengan '+(b.dataset.partnerEmail||'akun ini')+'? Semua izin berbagi progres di antara kedua akun juga akan dicabut.'))return;try{const response=await Hub.user('/rest/v1/rpc/upgrade_remove_partner',{method:'POST',body:{p_partner_id:b.dataset.partnerRemove}});if(!response.ok)throw new Error(response.json?.message||'Koneksi partner gagal diputus.');if(!response.json||response.json.status!=='removed')throw new Error('Database belum mengonfirmasi penghapusan koneksi.');showToast('Partner berhasil dihapus dan semua izin berbagi dicabut.');await loadPartnerData()}catch(e){showToast(e.message||'Gagal memutus partner. Tidak ada perubahan parsial yang disimpan.')}return}
 if(b.dataset.copyInvite){const url=location.origin+location.pathname+'?join='+encodeURIComponent(b.dataset.copyInvite);try{await navigator.clipboard.writeText(url);showToast('Tautan undangan disalin.')}catch{showToast('Kode undangan: '+b.dataset.copyInvite)}return}
 if(b.hasAttribute('data-export')){exportBackup();return}
 if(b.hasAttribute('data-export-csv')){exportCsv();return}
 if(b.hasAttribute('data-print-report')){window.print();return}
 if(b.dataset.add){openModal(b.dataset.add);return}
 if(b.dataset.addProgramItem){openProgramItemModal(b.dataset.addProgramItem);return}
 if(b.dataset.addProgramTask){openProgramItemModal(b.dataset.addProgramTask);const s=$('#modalBody [name=item_type]');if(s){s.value='task';s.dispatchEvent(new Event('change'))}return}
 if(b.dataset.completeItem){await toggleProgramTask(b.dataset.completeItem);return}
 if(b.dataset.editProgramItem){const item=cache.programItems.find(x=>x.id===b.dataset.editProgramItem);if(item)openProgramItemModal(item.program_id,item.id);return}
 if(b.dataset.taskCheck){const task=cache.tasks.find(x=>x.id===b.dataset.taskCheck);if(task){const completed=task.status!=='completed';try{const body={status:completed?'completed':'planned',completed_at:completed?new Date().toISOString():null};if(demoMode)await api('upgrade_daily_tasks',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(task.id),body});else{const r=await Hub.user('/rest/v1/upgrade_daily_tasks?id=eq.'+encodeURIComponent(task.id),{method:'PATCH',body,prefer:'return=minimal'});if(!r.ok)throw new Error(r.json?.message||'Status tugas gagal diperbarui.')}await loadAll();render();showToast(completed?'Tugas ditandai selesai.':'Tugas dikembalikan ke daftar.')}catch(err){showToast(err.message||'Tugas gagal diperbarui.')}}return}if(b.dataset.check){await toggleHabit(b.dataset.check,b.dataset.date);return}
 if(b.dataset.date){selectedDate=b.dataset.date;if(page==='kalender'){monthCursor=new Date(selectedDate+'T12:00:00');render()}else if(page==='ibadah'){render()}else{nav('kebiasaan')}return}
 if(b.dataset.month){monthCursor.setMonth(monthCursor.getMonth()+Number(b.dataset.month));render();return}
 for(const [key,kind] of [['editGoal','goal'],['editHabit','habit'],['editJournal','journal'],['editProgram','program']])if(b.dataset[key]){editAction(kind,b.dataset[key]);return}
});
view.addEventListener('submit',async e=>{
 const form=e.target;
 if(form.matches('[data-user-settings]')){e.preventDefault();const fd=new FormData(form),next={user_id:user.id,notifications_enabled:fd.get('notifications_enabled')==='on',ai_enabled:fd.get('ai_enabled')==='on',updated_at:new Date().toISOString()};try{if(demoMode){const old=(await api('upgrade_user_settings',{query:'?select=*&user_id=eq.'+encodeURIComponent(user.id)}))[0];if(old)await api('upgrade_user_settings',{method:'PATCH',query:'?user_id=eq.'+encodeURIComponent(user.id),body:next});else await api('upgrade_user_settings',{method:'POST',body:next})}else{const r=await Hub.user('/rest/v1/upgrade_user_settings?on_conflict=user_id',{method:'POST',body:next,prefer:'resolution=merge-duplicates,return=minimal'});if(!r.ok)throw new Error(r.json?.message||'Preferensi gagal disimpan.')}cache.settings=next;showToast('Preferensi akun berhasil disimpan.');render()}catch(err){showToast(err.message||'Gagal menyimpan preferensi.')}return}
 if(!form.matches('[data-user-settings],[data-community-profile],[data-challenge-create],[data-community-create],[data-community-join],[data-community-post],[data-community-edit],[data-partner-invite],[data-partner-share],[data-reminder-create],[data-shared-program-create],[data-shared-task-create],[data-ai-request],[data-command-center]'))return;e.preventDefault();const fd=new FormData(form);if(form.matches('[data-command-center]')){if(commandParsing||commandSaving)return;if(cache.settings?.ai_enabled===false){showToast('AI Assistant sedang dinonaktifkan di Privasi & Perizinan.');return}if(demoMode){showToast('Smart Capture memerlukan akun Personal Journal yang terhubung.');return}if(fd.get('command_consent')!=='on'){showToast('Persetujuan pengiriman teks ke AI wajib dipilih.');return}const btn=form.querySelector('button[type=submit]'),old=btn.textContent;commandParsing=true;btn.disabled=true;form.setAttribute('aria-busy','true');btn.textContent='AI sedang membaca & mengelompokkan…';try{const textValue=String(fd.get('command_text')||'').trim();const data=await Hub.api('/api/food-log',{method:'POST',body:{action:'upgrade_command_parse',consent:true,text:textValue}});commandPreview={entries:data.entries||[],original_text:textValue};renderCommandPreview();$('#commandPreview')?.scrollIntoView({behavior:'smooth',block:'start'});showToast('Pratinjau siap. Periksa tujuan dan kata kunci setiap catatan.')}catch(err){showToast(err.message||'Aktivitas belum dapat dibaca.')}finally{commandParsing=false;btn.disabled=false;form.removeAttribute('aria-busy');btn.textContent=old}return;}if(form.matches('[data-ai-request]')){if(cache.settings?.ai_enabled===false){showToast('AI Assistant sedang dinonaktifkan di Privasi & Perizinan.');return}if(demoMode){showToast('AI hanya tersedia saat masuk dengan akun Personal Journal.');return}const feature=form.dataset.aiRequest;if(fd.get('ai_consent')!=='on'){showToast('Persetujuan pengiriman data ke AI wajib dipilih.');return}const payload={feature,consent:true};if(feature==='weekly_review'){const dates=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});payload.stats={total_checkin:dates.reduce((n,d)=>n+logsFor(d).filter(x=>x.completed).length,0),hari_aktif:dates.filter(d=>logsFor(d).some(x=>x.completed)).length,checkin_minggu_lalu:cache.logs.filter(x=>x.completed&&x.activity_date>=(()=>{const d=new Date();d.setDate(d.getDate()-13);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')})()&&x.activity_date<dates[0]).length,kebiasaan_aktif:cache.habits.length,tujuan:cache.goals.slice(0,8).map(g=>({nama:g.title,progres:g.progress}))}}else if(feature==='goal_plan'){payload.goal=fd.get('goal');payload.description=fd.get('description');payload.due_date=fd.get('due_date');payload.available_time=fd.get('available_time')}else{payload.message=fd.get('message');payload.context={checkin_7_hari:cache.logs.filter(x=>x.completed&&x.activity_date>=isoToday().slice(0,8)+'01').length,kebiasaan_aktif:cache.habits.length,tujuan_aktif:cache.goals.filter(g=>g.status==='active').length}}const btn=form.querySelector('button[type=submit]'),old=btn.textContent;btn.disabled=true;btn.textContent='Sedang menyusun…';try{const data=await Hub.api('/api/food-log',{method:'POST',body:{...payload,action:'upgrade_ai'}});const out=data.result,box=$('#aiResult');box.hidden=false;box.innerHTML='<p class="eyebrow">HASIL AI · '+esc(out.heading)+'</p><h3>'+esc(out.summary)+'</h3>'+(out.insights.length?'<h4>Insight</h4><ul>'+out.insights.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+(out.next_steps.length?'<h4>Langkah berikutnya</h4><ol>'+out.next_steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>':'')+(out.caution?'<p class="ai-caution">'+esc(out.caution)+'</p>':'')+'<small class="metric-foot">Sisa kuota aplikasi hari ini: '+data.remaining_today+' dari 10 permintaan.</small>';box.scrollIntoView({behavior:'smooth',block:'start'});showToast('Analisis AI selesai.')}catch(err){showToast(err.message||'AI belum dapat digunakan.')}finally{btn.disabled=false;btn.textContent=old}return;}
 if(form.matches('[data-partner-share]')){
  if(demoMode){showToast('Izin berbagi memerlukan akun yang terhubung ke Supabase.');return}
  const partnerId=form.dataset.partnerShare,shareAll=fd.get('share_all_progress')==='on',body={owner_id:user.id,partner_id:partnerId,share_habits:shareAll,share_goals:shareAll,share_programs:shareAll,updated_at:new Date().toISOString()};
  try{
   const existing=partnerData.shares.find(x=>x.owner_id===user.id&&x.partner_id===partnerId);
   const response=existing
    ?await Hub.user('/rest/v1/upgrade_partner_shares?id=eq.'+existing.id,{method:'PATCH',body,prefer:'return=minimal'})
    :await Hub.user('/rest/v1/upgrade_partner_shares',{method:'POST',body});
   if(!response.ok)throw new Error(response.json?.message||'Gagal menyimpan izin berbagi.');
   showToast('Izin berbagi berhasil diperbarui.');await loadPartnerData();
  }catch(err){showToast(err.message||'Gagal memperbarui izin.')}
  return;
 }
 try{
  if(form.matches('[data-community-profile]')){const body={user_id:user.id,display_name:String(fd.get('display_name')||'').trim(),bio:String(fd.get('bio')||'').trim(),visible_to_community:fd.get('visible_to_community')==='on',updated_at:new Date().toISOString()};if(!body.display_name)throw new Error('Nama tampilan wajib diisi.');if(demoMode){const existing=(await api('upgrade_community_profiles',{query:'?select=*&user_id=eq.'+user.id}))[0];if(existing)await api('upgrade_community_profiles',{method:'PATCH',query:'?id=eq.'+existing.id,body});else await api('upgrade_community_profiles',{method:'POST',body});cache.communityProfile=body}else{const existing=cache.communityProfiles.find(p=>p.user_id===user.id)||cache.communityProfile;const r=existing?await Hub.user('/rest/v1/upgrade_community_profiles?user_id=eq.'+user.id,{method:'PATCH',body,prefer:'return=minimal'}):await Hub.user('/rest/v1/upgrade_community_profiles',{method:'POST',body});if(!r.ok)throw new Error(r.json?.message||'Profil gagal disimpan.')}cache.communityProfile=body;await loadCommunityData();showToast('Profil komunitas diperbarui.');return}
  if(form.matches('[data-challenge-create]')){const body={community_id:selectedCommunityId,created_by:user.id,title:String(fd.get('title')||'').trim(),description:String(fd.get('description')||'').trim(),starts_on:String(fd.get('starts_on')||''),ends_on:String(fd.get('ends_on')||'')};if(!selectedCommunityId)throw new Error('Pilih komunitas terlebih dahulu.');if(body.ends_on<body.starts_on)throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');if(demoMode)await api('upgrade_community_challenges',{method:'POST',body});else{const r=await Hub.user('/rest/v1/upgrade_community_challenges',{method:'POST',body});if(!r.ok)throw new Error(r.json?.message||'Tantangan gagal dibuat.')}await loadCommunityData();showToast('Tantangan komunitas dibuat.');return}
  if(form.matches('[data-reminder-create]')){const title=String(fd.get('title')||'').trim(),reminder_time=String(fd.get('reminder_time')||'');if(!title||!(reminder_time.length===5&&reminder_time[2]===':'&&Number(reminder_time.slice(0,2))>=0&&Number(reminder_time.slice(0,2))<=23&&Number(reminder_time.slice(3,5))>=0&&Number(reminder_time.slice(3,5))<=59&&reminder_time.split(':').length===2))throw new Error('Isi nama dan waktu pengingat dengan benar.');await api('upgrade_reminders',{method:'POST',body:{user_id:user.id,title,reminder_time,time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Jakarta',enabled:true}});await loadAll();render();showToast('Pengingat berhasil dibuat.');return}
  if(form.matches('[data-shared-program-create]')){if(demoMode)throw new Error('Program bersama memerlukan dua akun yang benar-benar terhubung.');const partner_id=String(fd.get('partner_id')||''),title=String(fd.get('title')||'').trim(),description=String(fd.get('description')||'').trim(),due_date=String(fd.get('due_date')||'')||null;if(!partnerData.partners.some(p=>p.user_id===partner_id))throw new Error('Pilih partner yang sudah terhubung.');if(!title)throw new Error('Nama program wajib diisi.');if(title.length>120)throw new Error('Nama program maksimal 120 karakter.');if(due_date){if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(due_date))throw new Error('Format tanggal harus YYYY-MM-DD.');const [year,month,day]=due_date.split('-').map(Number),check=new Date(Date.UTC(year,month-1,day));if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)throw new Error('Tanggal batas waktu tidak valid.');}const r=await Hub.user('/rest/v1/upgrade_shared_programs',{method:'POST',body:{created_by:user.id,partner_id,title,description,due_date},prefer:'return=representation'});if(!r.ok)throw new Error(r.json?.message||'Program bersama gagal dibuat.');if(!Array.isArray(r.json)||!r.json.length)throw new Error('Program tidak tersimpan. Muat ulang halaman dan periksa koneksi partner.');await loadPartnerData();render();showToast('Program bersama berhasil dibuat.');return}
  if(form.matches('[data-shared-task-create]')){if(demoMode)throw new Error('Fitur ini membutuhkan akun yang terhubung.');const program_id=form.dataset.sharedTaskCreate,title=String(fd.get('title')||'').trim(),due_date=String(fd.get('due_date')||'')||null;if(!title)throw new Error('Nama tugas wajib diisi.');const count=partnerData.sharedProgramItems.filter(x=>x.program_id===program_id).length;const r=await Hub.user('/rest/v1/upgrade_shared_program_items',{method:'POST',body:{program_id,created_by:user.id,title,due_date,sort_order:count}});if(!r.ok)throw new Error(r.json?.message||'Tugas bersama gagal ditambahkan.');await loadPartnerData();render();showToast('Tugas bersama ditambahkan.');return}
  if(form.matches('[data-partner-invite]')){if(demoMode)throw new Error('Undangan partner memerlukan akun yang terhubung ke Supabase, bukan mode pratinjau.');const email=String(fd.get('email')||'').trim().toLowerCase();const response=await Hub.user('/rest/v1/rpc/upgrade_create_partner_invitation',{method:'POST',body:{p_email:email}});if(!response.ok)throw new Error(response.json?.message||'Gagal membuat undangan.');const invite=response.json;openPartnerEmail(email,invite.token);showToast('Undangan dibuat. Periksa aplikasi email dan tekan Kirim.');form.reset();await loadPartnerData();return}
  if(form.matches('[data-community-create]')){const name=String(fd.get('name')||'').trim(),description=String(fd.get('description')||'').trim();let result;if(demoMode){const code=crypto.randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();const rows=await api('upgrade_communities',{method:'POST',body:{owner_id:user.id,name,description,join_code:code}});await api('upgrade_community_members',{method:'POST',body:{community_id:rows[0].id,user_id:user.id,role:'owner'}});result=rows[0]}else{const response=await Hub.user('/rest/v1/rpc/upgrade_create_community',{method:'POST',body:{p_name:name,p_description:description}});if(!response.ok)throw new Error(response.json?.message||'Gagal membuat komunitas.');result=response.json}selectedCommunityId=result.id;showToast('Komunitas berhasil dibuat.')}
  else if(form.matches('[data-community-join]')){const code=String(fd.get('join_code')||'').trim().toUpperCase();if(demoMode){const found=(await api('upgrade_communities',{query:'?select=*&join_code=eq.'+encodeURIComponent(code)}))[0];if(!found)throw new Error('Kode komunitas tidak ditemukan di pratinjau lokal.');await api('upgrade_community_members',{method:'POST',body:{community_id:found.id,user_id:user.id,role:'member'}});selectedCommunityId=found.id}else{const response=await Hub.user('/rest/v1/rpc/upgrade_join_community',{method:'POST',body:{p_join_code:code}});if(!response.ok)throw new Error(response.json?.message||'Gagal bergabung.');selectedCommunityId=response.json.id}showToast('Berhasil bergabung ke komunitas.')}
  else if(form.matches('[data-community-edit]')){if(!cache.communities.find(c=>c.id===selectedCommunityId&&c.my_role==='owner'))throw new Error('Hanya pemilik yang dapat mengubah komunitas.');const name=String(fd.get('name')||'').trim(),description=String(fd.get('description')||'').trim();await api('upgrade_communities',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(selectedCommunityId),body:{name,description,updated_at:new Date().toISOString()}});showToast('Pengaturan komunitas diperbarui.')}
  else{const content=String(fd.get('content')||'').trim();if(!content)throw new Error('Tulis aktivitas terlebih dahulu.');await api('upgrade_community_posts',{method:'POST',body:{community_id:selectedCommunityId,author_id:user.id,content}});showToast('Aktivitas berhasil dibagikan.')}
  form.reset();await loadCommunityData();
 }catch(err){showToast(err.message||'Terjadi kesalahan.')}
});
view.addEventListener('change',async e=>{const t=e.target;if(t.matches('[data-bulk-kind]')){const kind=t.dataset.bulkKind,id=String(t.dataset.bulkId);if(bulkSelection.kind!==kind)bulkSelection={kind,ids:new Set()};if(t.checked)bulkSelection.ids.add(id);else bulkSelection.ids.delete(id);if(!bulkSelection.ids.size)bulkSelection={kind:null,ids:new Set()};render();return}if(t.matches('[data-reminder-toggle]')){try{await api('upgrade_reminders',{method:'PATCH',query:'?id=eq.'+encodeURIComponent(t.dataset.reminderToggle),body:{enabled:t.checked}});await loadAll();render();showToast(t.checked?'Pengingat diaktifkan.':'Pengingat dinonaktifkan.')}catch(err){t.checked=!t.checked;showToast(err.message)}return}if(t.matches('[data-shared-task-toggle]')){const item=partnerData.sharedProgramItems.find(x=>x.id===t.dataset.sharedTaskToggle);if(!item)return;try{const existing=partnerData.sharedCompletions.find(x=>x.item_id===item.id&&x.user_id===user.id),done=t.checked;let r;if(done){r=await Hub.user('/rest/v1/upgrade_shared_program_item_completions?on_conflict=item_id,user_id',{method:'POST',body:{item_id:item.id,user_id:user.id,completed:true,completed_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'})}else if(existing){r=await Hub.user('/rest/v1/upgrade_shared_program_item_completions?item_id=eq.'+encodeURIComponent(item.id)+'&user_id=eq.'+encodeURIComponent(user.id),{method:'DELETE',prefer:'return=minimal'})}if(r&&!r.ok)throw new Error(r.json?.message||'Status tugas gagal disimpan.');await loadPartnerData();render()}catch(err){t.checked=!t.checked;showToast(err.message)}return}});
view.addEventListener('input',e=>{if(e.target.id==='helpSearch'){const q=e.target.value.trim().toLowerCase();let n=0;$('[data-help-item]').forEach(card=>{const match=!q||card.dataset.search.includes(q);card.hidden=!match;if(match)n++});$('#helpCount').textContent=n+' panduan cocok'}});
view.addEventListener('change',e=>{if(e.target.id==='habitDate'||e.target.id==='ibadahDate'){selectedDate=e.target.value;render()}})
$('#modalForm').addEventListener('submit',saveModal);
$('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)nav(b.dataset.page)});
 const sidebar=$('#sidebar'),menuToggle=$('#mobileMenuToggle'),sidebarBackdrop=$('#sidebarBackdrop');
 function closeMobileNav(){sidebar?.classList.remove('is-open');if(menuToggle)menuToggle.setAttribute('aria-expanded','false');if(sidebarBackdrop)sidebarBackdrop.hidden=true}
 function openMobileNav(){sidebar?.classList.add('is-open');if(menuToggle)menuToggle.setAttribute('aria-expanded','true');if(sidebarBackdrop)sidebarBackdrop.hidden=false}
 menuToggle?.addEventListener('click',()=>sidebar?.classList.contains('is-open')?closeMobileNav():openMobileNav());
 sidebarBackdrop?.addEventListener('click',closeMobileNav);
 $('#nav').addEventListener('click',e=>{if(e.target.closest('[data-page]'))closeMobileNav()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMobileNav()});

$('#logout').onclick=async()=>{try{await Hub.signOut()}catch{};location.href='../index.html'};
$('#mobileProfile').onclick=()=>showToast(user?.email||'Akun');
$('#themeToggle').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
applyTheme((()=>{try{return localStorage.getItem('upgrade-id-theme')||'light'}catch(e){return 'light'}})());
function showApp(connected){
 $('#userEmail').textContent=connected?(user.email||'Akun'):'Mode Pratinjau';
 $('#avatar').textContent=connected?(user.email||'U').slice(0,1).toUpperCase():'P';
 $('#mobileProfile').textContent=$('#avatar').textContent;
 $('#syncState').textContent=connected?'● Terhubung':'● Pratinjau lokal';
 gate.hidden=true;app.hidden=false;
 if(!connected){
  const note=document.createElement('div');note.className='preview-notice';
  note.innerHTML='<b>Mode pratinjau lokal</b><span>Data contoh dan perubahan hanya tersimpan di browser ini. Tidak tersinkron ke akun atau perangkat lain.</span>';
  $('.main').prepend(note);
 }
 render();
 if(connected){checkDueReminders();if(!window.__upgradeReminderTimer)window.__upgradeReminderTimer=setInterval(checkDueReminders,30000)}
}
async function startPreview(){
 demoMode=true;user={id:'preview-user',email:'Mode Pratinjau'};
 const db=readDemo();writeDemo(db);await loadAll();showApp(false);
}
async function boot(){
 if(!base||typeof Hub==='undefined'){
  $('#gateMsg').textContent='Konfigurasi Personal Journal belum tersedia. Periksa config.js dan hub-core.js.';
  $('#previewModeBtn').hidden=true;return;
 }
 try{
  session=await Hub.session();
 }catch(e){
  $('#gateMsg').textContent='Sesi Personal Journal belum dapat diperiksa. Periksa koneksi internet lalu muat ulang halaman.';
  $('#previewModeBtn').hidden=true;return;
 }
 if(!session){
  const inviteToken=new URLSearchParams(location.search).get('partner_invite');
  if(inviteToken){const returnLink=$('#gate .gate-actions a');if(returnLink)returnLink.href='../index.html?next='+encodeURIComponent('/upgrade/?partner_invite='+inviteToken)}
  $('#gateMsg').textContent=inviteToken?'Masuk ke akun yang menerima undangan. Setelah login, kamu akan kembali ke halaman penerimaan undangan partner.':'Belum ada sesi Personal Journal. Masuk melalui aplikasi utama, atau buka pratinjau untuk mencoba tampilan dengan data contoh.';
  $('#previewModeBtn').hidden=false;return;
 }
 user=session.user;
 if(!user?.id){
  $('#gateMsg').textContent='Sesi Personal Journal tidak valid. Silakan masuk kembali melalui aplikasi utama.';
  $('#previewModeBtn').hidden=true;return;
 }
 try{
  await loadAll();
 }catch(e){
  $('#gateMsg').textContent='Akun terdeteksi ('+(user.email||'akun aktif')+'), tetapi data upgrade.id belum berhasil dimuat. '+(e.message||'Periksa koneksi database dan pastikan schema upgrade.id sudah dipasang. Tidak ada mode pratinjau yang dibuka otomatis agar data akun tidak tertukar.');
  $('#previewModeBtn').hidden=true;return;
 }
 showApp(true);
 if(new URLSearchParams(location.search).has('join'))nav('komunitas');
 if(new URLSearchParams(location.search).has('partner_invite'))nav('partner');
}
$('#previewModeBtn').addEventListener('click',startPreview);
boot();
})();