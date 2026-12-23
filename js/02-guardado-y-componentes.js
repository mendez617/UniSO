/* v25: migración Notion retirada tras verificar db.meta.notionMigration en los datos reales de la Mac. La marca se conserva en los datos; el payload queda en el respaldo v24. */

let view={page:'home',subjectId:null,tab:'resumen'};
let ui={urg:'todo',tfState:'pend',tfPri:'',subSearch:'',subState:'',noteQ:'',resQ:'',openNote:null,embed:null,revealed:{}};

/* Persistence & Undo */
let undoStack=[],lastSaved=JSON.stringify(db),saveTimer=null,linkedHandle=null,linkedName='';
/* Fase A.1: nada de sync/guardado vinculado antes de que el arranque
   seguro elija candidato (IndexedDB). Lo pedido antes queda pendiente
   y se ejecuta una sola vez al terminar el boot. */
let _bootReady=false,_bootPendingSync=false;
function scheduleLinkedWrite(){
  if(!_bootReady){_bootPendingSync=true;return}
  clearTimeout(saveTimer);saveTimer=setTimeout(writeLinked,600);
}
function setBootReady(){
  if(_bootReady)return;_bootReady=true;
  if(_bootPendingSync){_bootPendingSync=false;scheduleLinkedWrite()}
  else if(typeof checkLinked==='function')checkLinked();
}
let _idbPromise=null;
function idbOpen(){
  if(_idbPromise)return _idbPromise;
  _idbPromise=new Promise((res,rej)=>{
    try{
      const rq=indexedDB.open('tecnm-luis-db',1);
      rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains('kv'))rq.result.createObjectStore('kv')};
      rq.onsuccess=()=>{const dbx=rq.result;dbx.onversionchange=()=>{dbx.close();_idbPromise=null};res(dbx)};
      rq.onerror=()=>{_idbPromise=null;rej(rq.error||new Error('IndexedDB no disponible'))};
      rq.onblocked=()=>{_idbPromise=null;rej(new Error('IndexedDB bloqueada por otra pestaña'))};
    }catch(e){_idbPromise=null;rej(e)}
  });
  return _idbPromise;
}
function idbState(mode,val,key){
  /* Espera a que la transacción TERMINE (oncomplete), no solo al request:
     un put aceptado pero abortado ya no se reporta como guardado. */
  return idbOpen().then(dbx=>new Promise(res=>{
    let out=mode==='get'?null:false;
    try{
      const tx=dbx.transaction('kv',mode==='get'?'readonly':'readwrite');
      const st=tx.objectStore('kv');
      const r=mode==='get'?st.get(key||'state'):st.put(val,key||'state');
      r.onsuccess=()=>{out=mode==='get'?(r.result||null):true};
      r.onerror=()=>{out=mode==='get'?null:false};
      tx.oncomplete=()=>res(out);
      tx.onabort=()=>res(mode==='get'?null:false);
      tx.onerror=()=>res(mode==='get'?null:false);
    }catch(e){res(mode==='get'?null:false)}
  })).catch(()=>mode==='get'?null:false);
}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
function v25Toast(msg){
  try{const st=$('v25SettingsStatus');if(st)st.textContent=msg}catch(e){}
  try{if(typeof v22Toast==='function')v22Toast(msg)}catch(e){}
}
let _v25QuotaToastAt=0;
function v25QuotaToast(msg){
  const now=Date.now();
  if(now-_v25QuotaToastAt<10*60*1000)return;
  _v25QuotaToastAt=now;v25Toast(msg);
}
function rawSave(force){
  if(!_bootReady&&!force)return; /* A.1: no pisar IndexedDB antes de elegir candidato */
  /* v25: nunca fingir guardado. localStorage e IndexedDB se reportan por separado. */
  let localOk=true,localErr=null;
  const json=JSON.stringify(db);
  try{localStorage.setItem(KEY,json)}
  catch(e){localOk=false;localErr=e}
  const snapshot=JSON.parse(json);
  idbState('put',snapshot).then(ok=>{
    const idbOk=ok!==false;
    if(localOk&&idbOk){setSaveStatus('');return}
    const quota=localErr&&/quota/i.test(String(localErr.name||localErr.message||''));
    if(!localOk&&idbOk){
      setSaveStatus('⚠ Guardado solo en la copia interna (IndexedDB): '+(quota?'localStorage está lleno (cuota).':'localStorage falló.')+' Descarga un respaldo en Ajustes y borra respaldos viejos para liberar espacio.',true);
      v25QuotaToast('Espacio local lleno: tus datos quedaron en la copia interna. Descarga un respaldo en Ajustes.');
    }else if(localOk&&!idbOk){
      setSaveStatus('⚠ Guardado en localStorage, pero la copia interna (IndexedDB) falló. Descarga un respaldo en Ajustes por seguridad.',true);
    }else{
      setSaveStatus('⚠ NO se pudo guardar (sin espacio local). No cierres la app: descarga un respaldo en Ajustes ahora y libera espacio.',true);
      v25Toast('No se pudo guardar por falta de espacio. Descarga un respaldo en Ajustes ahora.');
    }
  });
}
function save(){
  if(!_bootReady){_bootPendingSync=true;return} /* A.1: guardado automático espera al boot */
  db.meta=db.meta||{};db.meta.updatedAt=new Date().toISOString();
  const cur=JSON.stringify(db);
  if(cur!==lastSaved){
    undoStack=UniPure.capUndoStack([...undoStack,lastSaved]);
    lastSaved=cur;
  }
  rawSave();
  scheduleLinkedWrite();
}
function undoLast(){
  if(!undoStack.length){v25Toast('No hay cambios recientes para deshacer.');return}
  lastSaved=undoStack.pop();
  db=validateImport(JSON.parse(lastSaved));
  rawSave();
  scheduleLinkedWrite(); /* Fase A/A.1: deshacer sincroniza, tras el boot */
  render();
  if($('ai').classList.contains('open'))bot('Cambio deshecho.');
  else v25Toast('Cambio deshecho.');
}

/* Helpers */
const subs=()=>db.subjects.filter(x=>x.sem===db.sem);
const subj=id=>db.subjects.find(x=>x.id===id);
const subName=id=>subj(id)?subj(id).name:'(materia eliminada)';
const inSem=x=>subs().some(s=>s.id===x.subjectId);
const inSemLoose=x=>x.subjectId?inSem(x):x.sem===db.sem;
const inboxSem=()=>(db.inbox||[]).filter(x=>x.sem===db.sem);
const curSemObj=()=>db.semesters.find(s=>s.n===db.sem)||db.semesters[0];
function daysUntil(d){return UniPure.daysUntil(d)} /* sin fecha/inválida = null, nunca próximo */
const isUpcoming=x=>UniPure.isUpcoming(x);
function when(d){const n=daysUntil(d);if(n===null)return'sin fecha';if(n===0)return'hoy';if(n===1)return'mañana';if(n>1)return'en '+n+' días';return'hace '+(-n)+' días'}
const avgOf=list=>list.length?(list.reduce((a,g)=>a+Number(g.value),0)/list.length):null;
function subjectAvg(list){const bySubj={};(list||[]).filter(g=>{const s=subj(g.subjectId);return !s||s.kind!=='actividad'}).forEach(g=>{(bySubj[g.subjectId]=bySubj[g.subjectId]||[]).push(g)});const avgs=Object.values(bySubj).map(gs=>UniPure.gradeStats(gs).simpleAvg).filter(v=>v!==null);return avgs.length?avgs.reduce((a,b)=>a+b,0)/avgs.length:null} /* promedio simple por materia, luego entre materias */
const mins=t=>{const[a,b]=String(t||'0:0').split(':').map(Number);return a*60+(b||0)};
function subjectOptions(sel){return subs().map(s=>`<option value="${s.id}" ${s.id===sel?'selected':''}>${esc(s.name)}</option>`).join('')||'<option value="">Agrega una materia primero</option>'}
/* v18: seguridad anti-duplicados. Nombre normalizado (mayúsculas,
   acentos y espacios) dentro de su ámbito; avisa y enfoca el existente. */
function dupOf(list,name,field,scopeFn,excludeId){
  const key=norm(name);if(!key)return null;
  return (list||[]).find(x=>x&&x.id!==excludeId&&norm(x[field||'name'])===key&&(!scopeFn||scopeFn(x)))||null;
}
function dupBlock(existing,label,focusFn){
  if(!existing)return false;
  alert('Ya existe '+label+' con ese nombre: «'+(existing.name||existing.title||existing.front||'')+'». No se creó otro; te llevo al que ya tienes.');
  if(focusFn)setTimeout(focusFn,60);
  return true;
}
function focusExistingSubject(id){openSubjectPage(id)}
function focusExistingItem(kind,id){
  const x=(db[kind]||[]).find(y=>y.id===id);if(!x)return;
  if(x.subjectId)openSubjectPage(x.subjectId,kind==='tasks'?'tareas':kind==='exams'?'examenes':kind==='notes'?'apuntes':'recursos');
  if(kind==='notes')ui.openNote=id;
  render();
  setTimeout(()=>{const els=[...document.querySelectorAll('.item,.subject-card,.grade-card')];
    const el=els.find(e=>norm(e.textContent).includes(norm(x.name||x.title||'')));
    if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.classList.add('dup-flash');
      setTimeout(()=>el.classList.remove('dup-flash'),2200)}},80);
}
const isActividad=s=>!!s&&s.kind==='actividad';
function compOf(s){
  if(!s.comp||typeof s.comp!=='object')s.comp={};
  const c=s.comp;
  if(c.type==null)c.type='';c.hours=Number(c.hours)||0;c.creditsDone=Number(c.creditsDone)||0;
  c.targetCredits=Number(c.targetCredits)||5;
  if(!Array.isArray(c.constancias))c.constancias=[];
  if(!Array.isArray(c.avisos))c.avisos=[];
  if(c.notes==null)c.notes='';
  return c;
}
function quickFocus(id){setTimeout(()=>{const el=$(id);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.focus()}},50)}
function sanitizeSemesterUi(){
  const ids=new Set(subs().map(x=>x.id));
  if(ui.f4StudySubject&&!ids.has(ui.f4StudySubject)){ui.f4StudySubject='';ui.f4StudyTopic=''}
  if(ui.f4ProjSubject&&!ids.has(ui.f4ProjSubject))ui.f4ProjSubject='';
  if(ui.f4KbSubject&&!ids.has(ui.f4KbSubject))ui.f4KbSubject='';
  if(ui.inboxSubject&&!ids.has(ui.inboxSubject))ui.inboxSubject='';
  if(ui.f4StudyTopic){const t=(db.topics||[]).find(x=>x.id===ui.f4StudyTopic);
    if(!t||!inSem(t)||(ui.f4StudySubject&&t.subjectId!==ui.f4StudySubject))ui.f4StudyTopic=''}
  if(view.page==='subject'&&view.subjectId&&!ids.has(view.subjectId)){
    view={page:'subjects',subjectId:null,tab:'resumen'};ui.openNote=null}
}

/* Drawer & Chrome */
function toggleDrawer(open){
  $('drawer').classList.toggle('open',open);
  $('drawerBackdrop').classList.toggle('open',open);
}
function toggleThemeQuick(){
  db.settings.theme=db.settings.theme==='light'?'dark':'light';
  save();render();
}
function setFont(v){
  if(!['sistema','redonda','serif','mono','condensada'].includes(v))v='sistema';
  db.settings.font=v;save();render();
}
function applyChromeV18(){
  document.body.classList.toggle('light',db.settings.theme==='light');
  document.body.dataset.font=db.settings.font||'sistema';
  const title=(db.settings.title||'UniSO').slice(0,10);
  $('appTitle').textContent=title;
  $('drawerTitle').textContent=title;
  document.title='UniSO · '+title;
  $('semBadge').textContent=curSemObj().name;
  const _tl=$('themeLabel');if(_tl)_tl.textContent=db.settings.theme==='light'?'Claro':'Oscuro';
  [['navCalendar','calendar'],['navInbox','inbox'],['navStudy','study'],['dNavProjects','projects'],
   ['dNavAnalytics','analytics'],['dNavKnowledge','knowledge'],['dNavInbox','inbox']]
    .forEach(([id,p])=>{const el=$(id);if(el)el.classList.toggle('on',view.page===p)});
  const projEl=$('dProjCount');
  if(projEl)projEl.textContent=(db.projects||[]).filter(p=>f4InSem(p)&&p.status!=='completado').length;
  const kbEl=$('dKbCount');if(kbEl)kbEl.textContent=(db.concepts||[]).filter(inSemLoose).length;

  $('navHome').classList.toggle('on',view.page==='home');
  $('navSubjects').classList.toggle('on',view.page==='subjects'||view.page==='subject');

  $('drawerSemesters').innerHTML=db.semesters.map(s=>`
    <button class="drawer-item ${db.sem===s.n?'on':''}" onclick="db.sem=${s.n};save();toggleDrawer(false);goHome()">
      <span>${esc(s.name)}</span>
      <span>${db.subjects.filter(x=>x.sem===s.n).length}</span>
    </button>`).join('');
}

function goHome(){view={page:'home',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function goSubjects(){view={page:'subjects',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function openSubjectPage(id,tab){view={page:'subject',subjectId:id,tab:tab||'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}

/* Components */
function emptyState(title,desc,actionHtml){
  return `<div class="empty"><h3>${title}</h3><p>${desc}</p>${actionHtml?`<div class="row" style="justify-content:center">${actionHtml}</div>`:''}</div>`;
}

function classStatus(){
  const days=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  const today=days[new Date().getDay()],now=new Date().getHours()*60+new Date().getMinutes();
  const cs=db.classes.filter(x=>inSem(x)&&norm(x.day)===norm(today)).sort((a,b)=>a.start.localeCompare(b.start));
  const cur=cs.find(c=>mins(c.start)<=now&&now<mins(c.end||c.start));
  const next=cs.find(c=>mins(c.start)>now);
  return{today,cs,cur,next};
}

function classBanner(){
  const s=classStatus();
  let title,sub;
  if(s.cur){
    title='En clase: '+esc(subName(s.cur.subjectId));
    sub=esc(s.cur.start)+'–'+esc(s.cur.end)+(s.cur.room?' · Salón '+esc(s.cur.room):'')+(s.next?' · Siguiente: '+esc(subName(s.next.subjectId))+' ('+esc(s.next.start)+')':'');
  }else if(s.next){
    title='Siguiente clase: '+esc(subName(s.next.subjectId));
    sub=s.today+' · '+esc(s.next.start)+(s.next.room?' · Salón '+esc(s.next.room):'');
  }else{
    title=s.cs.length?'Clases de hoy finalizadas':'Sin clases programadas hoy';
    sub=s.today+' · '+curSemObj().name;
  }
  return `<div class="status-banner">
    <div><span class="eyebrow">Ahora</span><strong>${title}</strong><div class="meta">${sub}</div></div>
    <button onclick="openFocus()">Enfoque 25:00</button>
  </div>`;
}

function creditsBar(){
  const total=subs().reduce((a,s)=>a+Number(s.credits||0),0);
  const done=subs().filter(s=>s.state==='Terminada').reduce((a,s)=>a+Number(s.credits||0),0);
  const curs=subs().filter(s=>s.state==='Cursando').reduce((a,s)=>a+Number(s.credits||0),0);
  const pct=total?Math.round(done/total*100):0;
  return `<div class="card-box">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <strong style="font-size:14px">Avance de créditos</strong>
      <span class="meta">${done} aprobados · ${curs} cursando · ${total} totales (${pct}%)</span>
    </div>
    <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
  </div>`;
}

function scheduleGrid(list){
  const days=['Lunes','Martes','Miércoles','Jueves','Viernes'];
  const week=list.filter(c=>days.some(d=>norm(d)===norm(c.day)));
  if(!week.length)return emptyState('Sin clases','Agrega el horario dentro de cada materia.',`<button class="primary small" onclick="goSubjects()">Ir a materias</button>`);
  const sorted=[...week].filter(c=>UniPure.mins(c.start)!==null&&UniPure.mins(c.end)!==null&&UniPure.mins(c.end)>UniPure.mins(c.start))
    .sort((a,b)=>String(a.start).localeCompare(String(b.start)));
  if(!sorted.length)return emptyState('Sin clases','Agrega el horario dentro de cada materia.');
  let lo=Math.min(...sorted.map(c=>Math.floor(UniPure.mins(c.start)/60))),hi=Math.max(...sorted.map(c=>Math.ceil(UniPure.mins(c.end)/60)));
  lo=Math.max(0,lo);hi=Math.min(24,Math.max(hi,lo+1));
  /* Solo lectura, L-V, un solo color; editar/borrar desde Materias. */
  const todayName=DAY_NAMES[new Date().getDay()];
  let h='<div class="table-wrap sched-wrap"><table class="sched"><colgroup><col class="sched-col-hour">'
    +days.map(()=>'<col>').join('')
    +'</colgroup><thead><tr><th class="sched-hour">Hora</th>'
    +days.map(d=>'<th'+(norm(d)===norm(todayName)?' class="today-col"':'')+'>'+d+(norm(d)===norm(todayName)?'<span class="today-mark">Hoy</span>':'')+'</th>').join('')
    +'</tr></thead><tbody>';
  for(let hr=lo;hr<hi;hr++){
    h+='<tr><td class="sched-hour"><strong>'+String(hr).padStart(2,'0')+':00</strong></td>'+days.map(d=>{
      const dayClasses=sorted.filter(c=>norm(c.day)===norm(d));
      const starting=dayClasses.filter(c=>Math.floor(UniPure.mins(c.start)/60)===hr);
      /* clase multi-hora: un solo bloque alto (rowspan) hasta su hora de fin, sin "continúa" */
      const continuing=dayClasses.filter(c=>UniPure.mins(c.start)<hr*60&&UniPure.mins(c.end)>hr*60);
      if(continuing.length&&!starting.length)return '';
      const clashHere=dayClasses.some(c=>UniPure.mins(c.start)<(hr+1)*60&&UniPure.mins(c.end)>hr*60
        &&dayClasses.some(o=>o!==c&&UniPure.overlaps(UniPure.mins(c.start),UniPure.mins(c.end),UniPure.mins(o.start),UniPure.mins(o.end))));
      const span=starting.length?Math.max(...starting.map(c=>Math.max(1,Math.ceil(UniPure.mins(c.end)/60)-hr))):1;
      const cls=[norm(d)===norm(todayName)?'today-col':'',starting.length?'sched-block':''].filter(Boolean).join(' ');
      return '<td'+(cls?' class="'+cls+'"':'')+(span>1?' rowspan="'+span+'"':'')+'>'
        +starting.map(c=>`<div class="sched-class"><strong>${esc(subName(c.subjectId))}</strong><div class="meta sched-time">${esc(c.start)}–<wbr>${esc(c.end)}${c.room?' · Salón '+esc(c.room):''}</div></div>`).join('')
        +(clashHere?'<span class="pill alta">Choque de horario</span>':'')+'</td>';
    }).join('')+'</tr>';
  }
  return h+'</tbody></table></div>';
}

function urgency(x){
  const n=daysUntil(x.date);
  if(x.done)return['done','Completada'];
  if(n===null)return['',''];
  if(n<0)return['alta','Vencido'];
  if(n===0)return['alta','Hoy'];
  if(n===1)return['pend','Mañana'];
  if(n<=7)return['','En '+n+' d'];
  return['',''];
}
function urgBadge(x){const u=urgency(x);return u[1]?`<span class="u-badge ${u[0]}">${u[1]}</span>`:''}
function urgFilter(list){
  if(ui.urg==='todo')return list;
  return list.filter(x=>{
    const n=daysUntil(x.date);
    if(ui.urg==='vencido')return n!==null&&n<0&&!x.done;
    if(ui.urg==='hoy')return n===0;
    if(ui.urg==='7')return n!==null&&n>=0&&n<=7;
    return true;
  });
}
function urgBar(){
  return `<div class="filter-bar">${[['todo','Todo'],['vencido','Vencido'],['hoy','Hoy'],['7','Próximos 7 días']]
    .map(a=>`<button class="chip ${ui.urg===a[0]?'on':''}" onclick="ui.urg='${a[0]}';render()">${a[1]}</button>`).join('')}</div>`;
}

function checklistHtml(kind,x){
  const c=x.checklist||[],done=c.filter(i=>i.done).length;
  return `<details class="checklist"><summary>Subtareas ${c.length?'('+done+'/'+c.length+')':'· añadir'}</summary>
    ${c.map((i,j)=>`<div class="check-row">
      <label><input type="checkbox" ${i.done?'checked':''} onchange="toggleCheck('${kind}','${x.id}',${j})"><span class="${i.done?'done':''}">${esc(i.text)}</span></label>
      <button type="button" class="ghost small danger" onclick="event.preventDefault();delCheck('${kind}','${x.id}',${j})">✕</button>
    </div>`).join('')}
    <div class="row" style="margin-top:8px">
      <input id="ck-${x.id}" placeholder="Nuevo paso…" style="flex:1;min-width:130px;min-height:32px;padding:5px 10px" onkeydown="if(event.key==='Enter')addCheck('${kind}','${x.id}')">
      <button class="small" onclick="addCheck('${kind}','${x.id}')">+</button>
    </div>
  </details>`;
}
function addCheck(kind,id){const v=$('ck-'+id).value.trim();if(!v)return;const x=db[kind].find(y=>y.id===id);x.checklist=x.checklist||[];x.checklist.push({text:v,done:false});save();render()}
function toggleCheck(kind,id,j){const x=db[kind].find(y=>y.id===id);x.checklist[j].done=!x.checklist[j].done;save();render()}
function delCheck(kind,id,j){const x=db[kind].find(y=>y.id===id);x.checklist.splice(j,1);save();render()}

function taskCard(x,showSubject){
  return `<div class="item">
    <button class="check ${x.done?'on':''}" aria-label="${x.done?'Marcar como pendiente':'Marcar como completada'}" aria-pressed="${!!x.done}" onclick="toggleTask('${x.id}')">${x.done?'✓':''}</button>
    <div style="flex:1;min-width:0">
      <div class="u-title ${x.done?'done':''}">${esc(x.name)}</div>
      <div class="u-badges"><span class="u-badge ${x.pri==='Alta'?'alta':x.pri==='Media'?'pend':''}">${esc(x.pri||'Media')}</span>${urgBadge(x)}<span class="u-badge">${x.date?esc(x.date)+' · '+esc(when(x.date)):'Sin fecha'}</span>${x.done?'<span class="u-badge done">Completada</span>':''}</div>
      ${showSubject?`<div class="u-meta">${esc(subName(x.subjectId))}</div>`:''}
      ${checklistHtml('tasks',x)}
    </div>
    <div class="row" style="gap:4px">
      <button class="icon-btn ghost" title="Editar" aria-label="Editar" onclick="openEdit('tasks','${x.id}')">✎</button>
      <button class="icon-btn ghost danger" title="Eliminar" aria-label="Eliminar" onclick="removeItem('tasks','${x.id}')">✕</button>
    </div>
  </div>`;
}

function examItem(x,showSubject){
  return `<div class="item">
    <div style="flex:1;min-width:0">
      <div class="u-title">${esc(x.name)}</div>
      <div class="u-badges">${urgBadge(x)}<span class="u-badge">${x.date?esc(x.date)+' · '+esc(when(x.date)):'Sin fecha'}</span></div>
      ${showSubject?`<div class="u-meta">${esc(subName(x.subjectId))}</div>`:''}
      ${checklistHtml('exams',x)}
    </div>
    <div class="row" style="gap:4px">
      <button class="icon-btn ghost" title="Editar" aria-label="Editar" onclick="openEdit('exams','${x.id}')">✎</button>
      <button class="icon-btn ghost danger" title="Eliminar" aria-label="Eliminar" onclick="removeItem('exams','${x.id}')">✕</button>
    </div>
  </div>`;
}

