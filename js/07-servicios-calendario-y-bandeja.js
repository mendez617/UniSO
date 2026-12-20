/* Main Render Router */



/* =====================================================================
   UniSO 2.0 · Fases 1 (estabilidad) y 2 (UX) sobre la base v12.
   Identidad intacta: negro / blanco / turquesa, Nova-9, datos y módulos
   existentes. Este bloque corrige y amplía sin reconstruir la app.
   ---------------------------------------------------------------------
   ARQUITECTURA PREPARADA PARA FASES 3-5 (solo preparación, sin simular):
   · Fase 3 (PWA/offline): registrar aquí un service worker y manifest
     cuando existan archivos reales; hoy NO se finge instalación offline.
   · Fase 4 (sync/backend): UniSO.services.sync es el único punto a
     sustituir por un cliente real con autenticación; hoy solo archivo
     vinculado / copia portátil, como en v12.
   · Fase 5 (IA avanzada/agente): UniSO.services.ai concentra consentimiento
     y proveedores; ningún proveedor nuevo se activa sin consentimiento.
   Versionado: db.schemaVersion + migrateDb() con respaldo previo.
   ===================================================================== */
const UNISO_SCHEMA=6;
const BACKUPS_KEY='uniso-backups-v1';
const POMO_KEY='uniso-pomodoro-v1';
ui.calMode=ui.calMode||'semana';ui.calFilters=ui.calFilters||{clase:true,tarea:true,examen:true,estudio:true,institucional:true};ui.calSubject=ui.calSubject||'';ui.calCursor=ui.calCursor||isoDay(new Date());ui.inboxSubject=ui.inboxSubject||'';
function isoDay(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function parseDay(s){const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)}
function addDays(s,n){const d=parseDay(s);d.setDate(d.getDate()+n);return isoDay(d)}
const upcomingList=(list)=>list.filter(x=>UniPure.isUpcoming(x)).sort((a,b)=>a.date.localeCompare(b.date));
const noDateList=(list)=>list.filter(x=>!UniPure.isValidDateStr(x.date));
const overdueList=(list)=>list.filter(x=>UniPure.isOverdue(x)).sort((a,b)=>a.date.localeCompare(b.date));

/* ---------- Capa de servicios (storage / backup / ai / sync) ---------- */
function setSaveStatus(txt,isErr){
  const s=$('saved');if(!s)return;
  if(!isErr){s.textContent='';s.classList.remove('err');return}
  s.textContent=txt;s.classList.add('err');
}
let _v25BackupsCache=null,_v25BackupsLoaded=false;
function _v25LocalBackups(){
  try{const a=JSON.parse(localStorage.getItem(BACKUPS_KEY));return Array.isArray(a)?a:[]}catch(e){return[]}
}
function listBackups(){
  if(_v25BackupsCache)return _v25BackupsCache;
  return _v25LocalBackups();
}
function _v25WriteLocalMirror(list){
  const mirror=UniPure.pruneBackups(list,UniPure.BACKUP_LOCAL_MAX_COUNT,UniPure.BACKUP_LOCAL_MAX_CHARS);
  try{localStorage.setItem(BACKUPS_KEY,JSON.stringify(mirror));return true}
  catch(e){
    /* Cuota: conservar al menos el respaldo más nuevo en local. */
    try{localStorage.setItem(BACKUPS_KEY,JSON.stringify(mirror.slice(0,1)));return mirror.length<=1}
    catch(_){return false}
  }
}
function _v25MergeBackups(a,b){
  const seen=new Set(),out=[];
  [...(a||[]),...(b||[])].forEach(x=>{
    if(!x||typeof x!=='object'||!x.data)return;
    const key=String(x.at||'')+'|'+String(x.reason||'');
    if(seen.has(key))return;seen.add(key);out.push(x);
  });
  return UniPure.pruneBackups(out,UniPure.BACKUP_MAX_COUNT,UniPure.BACKUP_MAX_CHARS);
}
async function v25LoadIdbBackups(){
  try{
    const fromIdb=await idbState('get',null,'backups-v1');
    const merged=_v25MergeBackups(_v25LocalBackups(),Array.isArray(fromIdb)?fromIdb:[]);
    _v25BackupsCache=merged;_v25BackupsLoaded=true;
    /* Sin perder existentes: lo que solo estaba en local pasa también a IndexedDB. */
    idbState('put',merged,'backups-v1');
    if(merged.length)idbState('put',merged[0],'backup-latest');
    renderBackupHistory();renderStorageInfo();
    return merged;
  }catch(e){_v25BackupsLoaded=true;return listBackups()}
}
const _v25BackupsReady=v25LoadIdbBackups();
function pushBackup(reason,snapshot){
  const entry={at:new Date().toISOString(),reason:reason||'manual',data:UniPure.stripSecrets(snapshot||db)};
  const list=_v25MergeBackups([entry],listBackups());
  _v25BackupsCache=list;
  const localOk=_v25WriteLocalMirror(list);
  if(_v25BackupsLoaded)idbState('put',list,'backups-v1');
  idbState('put',entry,'backup-latest');
  if(!localOk)v25QuotaToast('El respaldo quedó en la copia interna (IndexedDB); localStorage está cerca del límite.');
  renderBackupHistory();renderStorageInfo();
  return localOk;
}
async function pushBackupAsync(reason,snapshot){
  await _v25BackupsReady;
  const entry={at:new Date().toISOString(),reason:reason||'manual',data:UniPure.stripSecrets(snapshot||db)};
  const list=_v25MergeBackups([entry],listBackups());
  _v25BackupsCache=list;
  const localOk=_v25WriteLocalMirror(list);
  const idbOk=await idbState('put',list,'backups-v1');
  idbState('put',entry,'backup-latest');
  renderBackupHistory();renderStorageInfo();
  return localOk||idbOk!==false;
}
function autoDailyBackup(){
  try{
    const last=db.meta&&db.meta.lastAutoBackup;
    if(last&&Date.now()-new Date(last).getTime()<24*3600*1000)return;
    if(pushBackup('automático diario')){
      db.meta=db.meta||{};db.meta.lastAutoBackup=new Date().toISOString();rawSave();
    }
  }catch(e){}
}
let _v25ConfirmResolve=null;
function v25Confirm(title,body,okLabel){
  return new Promise(res=>{
    const dlg=$('v25ConfirmDlg');
    if(!dlg||typeof dlg.showModal!=='function'){res(false);return}
    $('v25ConfirmTitle').textContent=title;
    $('v25ConfirmBody').textContent=body;
    $('v25ConfirmOk').textContent=okLabel||'Continuar';
    _v25ConfirmResolve=res;
    dlg.showModal();
  });
}
function _v25ConfirmDone(v){
  const dlg=$('v25ConfirmDlg');if(dlg&&dlg.open)dlg.close();
  const r=_v25ConfirmResolve;_v25ConfirmResolve=null;if(r)r(v);
}
async function restoreBackup(idx){
  const b=listBackups()[idx];if(!b)return;
  let restored;
  try{restored=validateImport(JSON.parse(JSON.stringify(b.data)))}
  catch(e){v25Toast('Ese respaldo no es válido; tus datos no se modificaron.');return}
  const when=new Date(b.at).toLocaleString(appLocale());
  const ok=await v25Confirm('Restaurar respaldo','Restaurar el respaldo del '+when+' ('+b.reason+') reemplazará tus datos actuales. Antes guardaré una copia de lo actual.','Restaurar');
  if(!ok)return;
  const backed=await pushBackupAsync('antes de restaurar');
  if(!backed){v25Toast('No se restauró: no pude guardar la copia previa de tus datos (sin espacio). Descarga un respaldo y libera espacio.');return}
  db=restored;
  lastSaved=JSON.stringify(db);rawSave();render();
  renderBackupHistory();renderStorageInfo();renderIntegrityInfo();
  v25Toast('Respaldo restaurado ('+when+').');
}
function deleteBackup(idx){
  const list=[...listBackups()];list.splice(idx,1);
  _v25BackupsCache=list;
  _v25WriteLocalMirror(list);
  if(_v25BackupsLoaded)idbState('put',list,'backups-v1');
  renderBackupHistory();renderStorageInfo();
  v25Toast('Respaldo borrado.');
}
function renderBackupHistory(){
  const el=$('backupHistory');if(!el)return;
  const list=listBackups();
  el.innerHTML=list.length?list.map((b,i)=>`<div class="backup-row">
      <span>${esc(new Date(b.at).toLocaleString(appLocale()))} · ${esc(b.reason)} · ${Math.max(1,Math.round(JSON.stringify(b.data||{}).length/1024))} KB</span>
      <span class="row" style="gap:4px"><button class="small" onclick="restoreBackup(${i})">Restaurar</button>
      <button class="small danger" onclick="deleteBackup(${i})">Borrar</button></span>
    </div>`).join('')
    :'<p class="meta">Sin respaldos locales todavía. Se crea uno antes de importar, restaurar o migrar.</p>';
}
function _v25FmtKB(chars){
  if(chars>=1024*1024)return (chars/1024/1024).toFixed(2)+' MB';
  return Math.max(1,Math.round(chars/1024))+' KB';
}
function renderStorageInfo(){
  const el=$('storageInfo');if(!el)return;
  let localTotal=0,localKeys=0;
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(!k)continue;
      localKeys++;localTotal+=k.length+String(localStorage.getItem(k)||'').length;
    }
  }catch(e){}
  const dataChars=JSON.stringify(db).length;
  const backups=listBackups();
  const backupChars=backups.reduce((a,b)=>a+JSON.stringify(b.data||{}).length,0);
  const undoChars=undoStack.reduce((a,x)=>a+String(x||'').length,0);
  const near=localTotal>=UniPure.LOCAL_WARN_CHARS;
  el.innerHTML='Datos actuales: <strong>'+_v25FmtKB(dataChars)+'</strong>'
    +' · Respaldos: <strong>'+backups.length+'</strong> ('+_v25FmtKB(backupChars)+' en IndexedDB; espejo local máx. '+_v25FmtKB(UniPure.BACKUP_LOCAL_MAX_CHARS)+')'
    +' · Deshacer: <strong>'+undoStack.length+'/'+UniPure.UNDO_MAX_COUNT+'</strong> ('+_v25FmtKB(undoChars)+' de '+_v25FmtKB(UniPure.UNDO_MAX_CHARS)+')'
    +'<br>localStorage total estimado: <strong>'+_v25FmtKB(localTotal)+'</strong> en '+localKeys+' clave(s)'
    +(near?' · <strong>cerca del límite</strong>: descarga un respaldo y borra respaldos viejos.':'')
    +'<span id="storageEstimate"></span>';
  if(near)v25QuotaToast('Espacio local cerca del límite ('+_v25FmtKB(localTotal)+'). Descarga un respaldo en Ajustes.');
  try{
    if(navigator.storage&&navigator.storage.estimate){
      navigator.storage.estimate().then(est=>{
        const t=$('storageEstimate');if(!t||!est||!est.quota)return;
        const pct=Math.round((est.usage||0)/est.quota*100);
        t.textContent=' · Navegador: '+_v25FmtKB(est.usage||0)+' de '+_v25FmtKB(est.quota)+' ('+pct+'%).';
        if(pct>=80)v25QuotaToast('Almacenamiento del navegador al '+pct+'%. Descarga un respaldo en Ajustes.');
      }).catch(()=>{});
    }
  }catch(e){}
}
function renderIntegrityInfo(){
  const el=$('integrityInfo');if(!el)return;
  const r=UniPure.integrityReport(db);
  const labels={semesters:'semestres',subjects:'materias',tasks:'tareas',exams:'exámenes',notes:'apuntes',classes:'clases',grades:'calificaciones',resources:'recursos',events:'eventos',inbox:'bandeja',syllabusUnits:'unidades',topics:'temas',flashcards:'flashcards',questions:'preguntas',mockExams:'simulacros',projects:'proyectos',concepts:'conceptos'};
  const counts=Object.keys(labels).map(k=>r.counts[k]+' '+labels[k]).join(' · ');
  const issues=[];
  if(r.duplicateIds.length)issues.push(r.duplicateIds.length+' ID duplicado(s): '+r.duplicateIds.slice(0,5).map(x=>esc(x.id)+' ('+esc(x.alsoIn)+'/'+esc(x.in)+')').join(', '));
  if(r.orphans.length)issues.push(r.orphans.length+' registro(s) sin materia válida: '+r.orphans.slice(0,5).map(x=>esc(x.in)+' '+esc(x.id)).join(', '));
  if(r.invalidDates.length)issues.push(r.invalidDates.length+' fecha(s) inválida(s): '+r.invalidDates.slice(0,5).map(x=>esc(x.in)+' '+esc(x.value)).join(', '));
  if(r.gradesOutOfRange.length)issues.push(r.gradesOutOfRange.length+' calificación(es) fuera de 0–100: '+r.gradesOutOfRange.slice(0,5).map(x=>esc(String(x.value))).join(', '));
  el.innerHTML='Integridad (solo lectura) · Esquema '+esc(String(r.schemaVersion))
    +' · Migración Notion: <strong>'+(r.notionMigration?esc(r.notionMigration):'sin marca')+'</strong>'
    +'<br>'+esc(counts)
    +'<br>'+(r.ok?'<strong>Sin problemas detectados.</strong>':'<strong>Por revisar:</strong> '+issues.join(' · '));
}
const UniSO={
  schemaVersion:UNISO_SCHEMA,
  services:{
    storage:{save:()=>save(),status:setSaveStatus},
    backup:{list:listBackups,create:pushBackup,restore:restoreBackup},
    ai:{consented:()=>!!(db.settings&&db.settings.aiExternal)},
    sync:{linked:()=>!!linkedHandle,write:()=>writeLinked()} /* Fase 4: sustituir por backend real */
  }
};
window.UniSO=UniSO;

/* Migración de esquema con respaldo previo (v12 sin schemaVersion -> 2) */
(function migrateDb(){
  const from=db.schemaVersion||1;
  db.events=Array.isArray(db.events)?db.events:[];
  db.inbox=Array.isArray(db.inbox)?db.inbox:[];
  /* Fase 4 (esquema 3): entidades nuevas con defaults vacíos, sin tocar lo existente */
  ['syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts']
    .forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]});
  db.notes.forEach(n=>{
    if(!Array.isArray(n.tags))n.tags=[];
    if(typeof n.folder!=='string')n.folder=n.folder||'';
    if(!Array.isArray(n.history))n.history=[];
    if(!Array.isArray(n.resourceIds))n.resourceIds=[];
    if(n.topicId===undefined)n.topicId=null;
  });
  db.settings=db.settings||{};
  if(db.settings.aiExternal==null)db.settings.aiExternal=false;
  if(db.settings.novaEnabled==null)db.settings.novaEnabled=true;
  if(db.settings.novaMuted==null)db.settings.novaMuted=false;
  if(from<UNISO_SCHEMA){
    pushBackup('antes de migración a esquema '+UNISO_SCHEMA,db);
    db.schemaVersion=UNISO_SCHEMA;
    db.meta=db.meta||{};db.meta.migratedAt=new Date().toISOString();
    lastSaved=JSON.stringify(db);
  }
})();

/* ---------- Navegación nueva ---------- */
function goCalendar(){view={page:'calendar',subjectId:null,tab:'resumen'};render();window.scrollTo(0,0)}
function goInbox(){view={page:'inbox',subjectId:null,tab:'resumen'};render();window.scrollTo(0,0)}
function goSearch(){view={page:'search',subjectId:null,tab:'resumen'};render();window.scrollTo(0,0);quickFocus('globalSearchInp')}
function openSearchDlg(){$('searchDlg').showModal();$('gSearchInp').value='';gSearchRender('');setTimeout(()=>$('gSearchInp').focus(),40)}

/* ---------- Dashboard accionable (sustituye renderHome de v12) ---------- */
function priorityScore(x){
  const n=UniPure.daysUntil(x.date);let s=0;
  if(n!==null&&n<0)s+=100+Math.min(30,-n);
  else if(n===0)s+=90;else if(n===1)s+=70;else if(n!==null&&n<=7)s+=50-n;
  if(x.pri==='Alta')s+=25;else if(x.pri==='Media')s+=10;
  return s;
}
function dashLine(title,meta,onclick){
  return `<button class="dash-line" style="width:100%;background:transparent;border-left:0;border-right:0;border-bottom:0;border-radius:0;min-height:0;text-align:left" onclick="${onclick}">
    <span style="min-width:0;overflow-wrap:anywhere">${title}</span><span class="meta" style="white-space:nowrap">${meta}</span></button>`;
}


/* ---------- Calendario: clases/tareas/exámenes/eventos sin duplicar datos ---------- */
const DAY_NAMES=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
/* ===== Calendario v18: semana/mes/día, 5 colores pastel por categoría ===== */
const CAL_CATS=[
  ['clase','Clases','#3b82c4'],['tarea','Tareas y entregas','#10a37a'],
  ['examen','Exámenes','#e05a4e'],['estudio','Estudio / enfoque','#8b6fd8'],
  ['institucional','Institucional / día completo','#d99a16']];
function calVisible(cat,subjectId){
  if(ui.calFilters&&ui.calFilters[cat]===false)return false;
  if(ui.calSubject&&subjectId&&subjectId!==ui.calSubject)return false;
  if(ui.calSubject&&!subjectId)return false;
  return true;
}


function calMove(dir){
  if(ui.calMode==='mes'){const d=parseDay(ui.calCursor);d.setMonth(d.getMonth()+dir);ui.calCursor=isoDay(d)}
  else ui.calCursor=addDays(ui.calCursor,dir*(ui.calMode==='semana'?7:1));
  render();
}
function calGoMonthYear(){
  const m=Number($('calMonthSel').value),y=Number($('calYearSel').value);
  const cur=parseDay(ui.calCursor);
  const day=Math.min(cur.getDate(),new Date(y,m+1,0).getDate());
  ui.calCursor=isoDay(new Date(y,m,day));render();
}
function calPill(i){
  return `<button type="button" class="cal-pill ev ev-${i.cat} ${i.done?'done':''}" onclick="${i.onclick}" title="${esc(i.title+' · '+i.meta)}"><span class="ev-title">${i.start?esc(i.start)+' ':''}${esc(i.title)}</span></button>`;
}
function calCell(dateIso,other){
  /* Mes limpio: sin clases fijas repetidas, solo fechas clave. */
  const items=calendarItemsFor(dateIso,{includeClasses:false});
  const today=isoDay(new Date());
  const shown=items.slice(0,3),extra=items.length-shown.length;
  return `<div class="cal-cell ${other?'other':''} ${dateIso===today?'today':''}">
    <div class="cal-num"><button type="button" class="ghost small" style="padding:0 4px;min-height:0" onclick="ui.calCursor='${dateIso}';ui.calMode='dia';render()" aria-label="Ver día ${dateIso}">${parseDay(dateIso).getDate()}${dateIso===today?' · hoy':''}</button></div>
    ${shown.map(calPill).join('')}${extra>0?`<div class="cal-more">+${extra} más</div>`:''}
  </div>`;
}








/* ---------- Eventos / recordatorios (entidad nueva) ---------- */
let editingEvent=null;


function deleteEvent(){
  if(!editingEvent||!confirm('¿Eliminar este evento?'))return;
  db.events=db.events.filter(x=>x.id!==editingEvent);$('eventDlg').close();save();render();
}

/* ---------- Bandeja de entrada ---------- */
function captureInbox(inputId){
  const el=$(inputId),text=el.value.trim();if(!text)return;
  if(text.length>1000)return alert('Texto demasiado largo para la bandeja (máx. 1000).');
  db.inbox=db.inbox||[];db.inbox.unshift({id:uid(),text,sem:db.sem,createdAt:new Date().toISOString()});
  el.value='';save();render();
}
function renderInbox(){
  const list=inboxSem();
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">Captura rápida</span><h1>Bandeja de entrada</h1>
    <p class="page-sub">Con fecha (ej. «entregar reporte de POO mañana») te pide confirmación editable. Sin fecha queda aquí, visible, para ordenarlo después.</p></div></div>
    <form class="capture-bar" onsubmit="event.preventDefault();captureInbox('inboxCapture')">
      <input id="inboxCapture" placeholder="Ej. entregar reporte de POO mañana" aria-label="Captura rápida">
      <button class="primary" type="submit">Capturar</button>
    </form>
    <div class="form-bar"><label class="meta" for="inboxSubjectSel">Materia al convertir:</label>
      <select id="inboxSubjectSel" onchange="ui.inboxSubject=this.value">${subjectOptions(ui.inboxSubject||(subs()[0]&&subs()[0].id))}</select></div>
    <div class="item-list">
      ${list.length?list.map(i=>`<div class="item"><div style="flex:1;min-width:0">
        <strong style="overflow-wrap:anywhere">${esc(i.text)}</strong>
        <div class="meta">${esc(new Date(i.createdAt).toLocaleString(appLocale()))}${i.parsedType?' · tipo detectado: '+esc(i.parsedType):''}</div>
        <div class="row" style="margin-top:8px">
          <button class="small" onclick="convertInbox('${i.id}','tasks')">→ Tarea</button>
          <button class="small" onclick="convertInbox('${i.id}','exams')">→ Examen</button>
          <button class="small" onclick="convertInbox('${i.id}','notes')">→ Apunte</button>
          <button class="small" onclick="convertInbox('${i.id}','events')">→ Evento</button>
          <button class="small danger" onclick="removeItem('inbox','${i.id}')">Descartar</button>
        </div></div></div>`).join('')
      :emptyState('Bandeja vacía','Captura ideas, pendientes o recordatorios y ordénalos después.')}
    </div>`;
}
function convertInbox(id,kind){
  const item=(db.inbox||[]).find(x=>x.id===id);if(!item)return;
  const sid=($('inboxSubjectSel')&&$('inboxSubjectSel').value)||ui.inboxSubject||(subs()[0]&&subs()[0].id);
  if(kind!=='events'&&!sid)return alert('Agrega una materia primero.');
  const now=new Date().toISOString();
  {const col={tasks:db.tasks,exams:db.exams,notes:db.notes,events:db.events||[]}[kind];
   const field=kind==='events'?'title':'name';
   const dup=dupOf(col,item.text.slice(0,kind==='notes'?120:200),field,
     x=>kind==='events'?x.date===isoDay(new Date()):x.subjectId===sid);
   if(dupBlock(dup,'ese elemento',()=>kind!=='events'&&focusExistingItem(kind,dup.id)))return}
  if(kind==='tasks')db.tasks.push({id:uid(),name:item.text.slice(0,200),subjectId:sid,date:'',pri:'Media',done:false,checklist:[],createdAt:now});
  else if(kind==='exams')db.exams.push({id:uid(),name:item.text.slice(0,200),subjectId:sid,date:'',checklist:[],createdAt:now});
  else if(kind==='notes')db.notes.push({id:uid(),name:item.text.slice(0,120),subjectId:sid,body:'',pinned:false,blocks:[],createdAt:now,updatedAt:now});
  else{db.events=db.events||[];db.events.push({id:uid(),title:item.text.slice(0,200),date:isoDay(new Date()),time:'',kind:'recordatorio',subjectId:sid||null,sem:db.sem,done:false,createdAt:now})}
  db.inbox=db.inbox.filter(x=>x.id!==id);
  save();render();
  alert('Convertido a '+(kind==='tasks'?'tarea':kind==='exams'?'examen':kind==='notes'?'apunte':'recordatorio de hoy')+'. Puedes ponerle fecha desde el calendario o la materia.');
}

/* ---------- Búsqueda global agrupada ---------- */
function openNoteFromSearch(id){
  const n=db.notes.find(x=>x.id===id);if(!n||!inSem(n))return;
  view={page:'subject',subjectId:n.subjectId,tab:'apuntes'};ui.openNote=id;render();window.scrollTo(0,0);
}
function searchGroups(q){
  const needle=norm(q);if(!needle)return[];
  const hit=s=>norm(s).includes(needle);
  const groups=[];
  const add=(label,items)=>{if(items.length)groups.push({label,items:items.slice(0,8)})};
  add('Materias',subs().filter(s=>hit(s.name+' '+(s.prof||''))).map(s=>({title:s.name,meta:s.prof||'',onclick:`closeSearch();openSubjectPage('${s.id}')`})));
  add('Tareas',db.tasks.filter(x=>inSem(x)&&hit(x.name)).map(x=>({title:x.name,meta:subName(x.subjectId)+' · '+when(x.date),onclick:`closeSearch();openEdit('tasks','${x.id}')`})));
  add('Exámenes',db.exams.filter(x=>inSem(x)&&hit(x.name)).map(x=>({title:x.name,meta:subName(x.subjectId)+' · '+when(x.date),onclick:`closeSearch();openEdit('exams','${x.id}')`})));
  add('Apuntes',db.notes.filter(n=>inSem(n)&&hit(n.name+' '+(n.body||'')+' '+(n.blocks||[]).map(b=>b.text||'').join(' ')+' '+(n.tags||[]).join(' ')+' '+(n.folder||''))).map(n=>({title:n.name,meta:subName(n.subjectId)+((n.tags||[]).length?' · #'+n.tags.join(' #'):''),onclick:`closeSearch();openNoteFromSearch('${n.id}')`})));
  add('Recursos',db.resources.filter(r=>inSem(r)&&hit(r.name+' '+(r.topic||''))).map(r=>({title:r.name,meta:subName(r.subjectId),onclick:`closeSearch();openSubjectPage('${r.subjectId}','recursos')`})));
  add('Eventos y recordatorios',(db.events||[]).filter(e=>inSemLoose(e)&&hit(e.title)).map(e=>({title:e.title,meta:e.date+(e.time?' '+e.time:''),onclick:`closeSearch();openEventDlg('${e.id}')`})));
  add('Bandeja',inboxSem().filter(i=>hit(i.text)).map(i=>({title:i.text,meta:'Bandeja de entrada',onclick:'closeSearch();goInbox()'})));
  f4SearchGroups(add,hit);
  return groups;
}
function searchGroupsHtml(q){
  if(!norm(q))return'<p class="meta">Escribe para buscar en materias, tareas, exámenes, apuntes (con etiquetas), recursos, eventos, bandeja, temas, flashcards, preguntas, proyectos y conceptos.</p>';
  const groups=searchGroups(q);
  if(!groups.length)return'<p class="meta">Sin resultados para «'+esc(q)+'».</p>';
  return groups.map(g=>`<div class="search-group"><h2>${esc(g.label)}</h2>
    <div class="item-list">${g.items.map(i=>`<button class="item" style="width:100%;text-align:left" onclick="${i.onclick}">
      <span style="flex:1;min-width:0;overflow-wrap:anywhere"><strong>${esc(i.title)}</strong>
      <span class="meta" style="display:block">${esc(i.meta)}</span></span><span aria-hidden="true">→</span></button>`).join('')}</div></div>`).join('');
}
function closeSearch(){const d=$('searchDlg');if(d&&d.open)d.close()}
function gSearchRender(q){$('gSearchResults').innerHTML=searchGroupsHtml(q)}
function renderSearch(){
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">Ctrl+K / ⌘K</span><h1>Búsqueda global</h1></div></div>
    <div class="form-bar"><input id="globalSearchInp" placeholder="Buscar en todo UniSO…" aria-label="Búsqueda global"
      oninput="document.getElementById('globalSearchResults').innerHTML=searchGroupsHtml(this.value)"></div>
    <div id="globalSearchResults">${searchGroupsHtml('')}</div>`;
}

/* ---------- Router ampliado (sustituye render de v12) ---------- */


/* ---------- Nova-9 silenciable / desactivable ---------- */



function novaMute(){setNovaMuted(true);const c=$('setNovaMuted');if(c)c.checked=true}
function novaDisable(){setNovaEnabled(false);const c=$('setNovaEnabled');if(c)c.checked=false}
const _mascotShowOrig=mascotShow;
mascotShow=function(){
  if(db.settings&&db.settings.novaEnabled===false)return;
  if(db.settings&&db.settings.novaMuted)return; /* silenciada: no aparece sola */
  _mascotShowOrig();
};
mascotNext=function(){
  if(db.settings&&db.settings.novaEnabled===false)return;
  const n=$('nova3d');
  if(n){n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop')}
  const tips=mascotTips();if(!tips.length)return;
  mascotIdx=(mascotIdx+1)%tips.length;
  $('mascotTip').textContent=tips[mascotIdx];
  $('mascotBubble').classList.add('open');
  clearTimeout(mascotTimer);mascotTimer=setTimeout(mascotHide,18000);
};

/* ---------- Accesibilidad: Escape, foco, atajo de búsqueda ---------- */
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopImmediatePropagation();openSearchDlg();return}
  if(e.key==='Escape'){
    toggleDrawer(false);
    const f4d=document.getElementById('f4Dlg');if(f4d&&f4d.open)f4d.close();
    const ai=$('ai');if(ai&&ai.classList.contains('open'))ai.classList.remove('open');
    mascotHide();
  }
},true);


