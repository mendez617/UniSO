/* =====================================================================
   UniSO v23 · FASE 2 (esquema 6 intacto, Fase 1 conservada):
   nav inferior móvil + hoja Más, Hoy vertical, rutas hash,
   táctiles/texto móvil y «Recordarme después» en Activar semestre.
   Sin alert/confirm/prompt nuevos: toast con Deshacer donde aplica.
   ===================================================================== */
const V23_ROUTES={home:'#/inicio',subjects:'#/materias',calendar:'#/calendario',inbox:'#/bandeja',search:'#/buscar',study:'#/estudio',projects:'#/proyectos',analytics:'#/analiticas',knowledge:'#/conocimiento'};
const V23_HASH={'inicio':'home','materias':'subjects','calendario':'calendar','bandeja':'inbox','buscar':'search','estudio':'study','proyectos':'projects','analiticas':'analytics','conocimiento':'knowledge'};
const V23_TABS=['resumen','tareas-examenes','apuntes','estudio','calificaciones','recursos','actividad','constancias','avisos','tareas','horario'];
const V23_TAB_REDIRECT={tareas:'tareas-examenes',examenes:'tareas-examenes',temario:'estudio',repaso:'estudio',proyectos:'estudio',horario:'recursos'};
const V23_ACT_TABS=['resumen','actividad','constancias','avisos','tareas','apuntes','recursos','horario'];
const V23_SECONDARY=['inbox','search','projects','analytics','knowledge'];
let _v23IgnoreHash=null,_v23FromHash=false,_v23MoreReturn=null;
function v23RouteForView(){
  if(view.page==='subject'&&view.subjectId){
    const s=subj(view.subjectId);
    let tab=V23_TABS.includes(view.tab)?view.tab:(V23_TAB_REDIRECT[view.tab]||'resumen');
    if(s&&!isActividad(s)&&V23_TAB_REDIRECT[tab])tab=V23_TAB_REDIRECT[tab];
    if(s&&isActividad(s)&&!V23_ACT_TABS.includes(tab))tab='resumen';
    return '#/materia/'+encodeURIComponent(view.subjectId)+'/'+tab;
  }
  return V23_ROUTES[view.page]||'#/inicio';
}
function v23SetHash(route,replace){
  try{
    if(replace)history.replaceState(null,'',route);else history.pushState(null,'',route);
  }catch(e){ /* file:// en algunos navegadores no acepta pushState */
    if(replace){try{location.replace(route);return}catch(_){}}
    _v23IgnoreHash=route;location.hash=route;
  }
}
function v23SyncHash(){
  if(_v23FromHash)return;
  const r=v23RouteForView();
  if((location.hash||'')!==r)v23SetHash(r,false);
}
function v23ParseHash(hash){
  const h=String(hash||'');
  if(h===''||h==='#')return{empty:true,page:'home',subjectId:null,tab:'resumen'};
  if(!h.startsWith('#/'))return null;
  let parts=h.slice(2).split('/');
  if(parts.length>1&&parts[parts.length-1]==='')parts.pop();
  if(parts.some(x=>x===''))return null;
  try{parts=parts.map(x=>decodeURIComponent(x))}catch(e){return null}
  if(parts.length===1&&V23_HASH[parts[0]])
    return{page:V23_HASH[parts[0]],subjectId:null,tab:'resumen'};
  if(parts[0]==='materia'&&(parts.length===2||parts.length===3)){
    const s=subj(parts[1]);if(!s)return null;
    let tab=parts[2]||'resumen';
    if(!V23_TABS.includes(tab)&&!V23_TAB_REDIRECT[tab])return null;
    let normalize=false;
    if(!isActividad(s)&&V23_TAB_REDIRECT[tab]){tab=V23_TAB_REDIRECT[tab];normalize=true}
    if(isActividad(s)&&!V23_ACT_TABS.includes(tab)){tab='resumen';normalize=true}
    return{page:'subject',subjectId:s.id,tab,sem:s.sem,normalize};
  }
  return null;
}
function v23ApplyHash(){
  const p=v23ParseHash(location.hash||'');
  if(!p){view={page:'home',subjectId:null,tab:'resumen'};ui.openNote=null;v23SetHash('#/inicio',true);return false}
  if(p.page==='subject'&&p.sem!=null&&p.sem!==db.sem){db.sem=p.sem;save()}
  view={page:p.page,subjectId:p.subjectId||null,tab:p.tab||'resumen'};
  if(p.page!=='subject')ui.openNote=null;
  if(p.empty||p.normalize)v23SetHash(v23RouteForView(),true);
  return true;
}
function v23SyncChrome(){
  const page=view.page;
  const navKey=page==='subject'?'subjects':V23_SECONDARY.includes(page)?'more':page;
  (document.querySelectorAll?document.querySelectorAll('[data-v23nav]'):[]).forEach(b=>{
    const on=b.dataset&&b.dataset.v23nav===navKey;
    b.classList.toggle('on',!!on);
    if(on)b.setAttribute('aria-current','page');else if(b.removeAttribute)b.removeAttribute('aria-current');
  });
  (document.querySelectorAll?document.querySelectorAll('[data-v23more]'):[]).forEach(b=>{
    b.classList.toggle('on',!!(b.dataset&&b.dataset.v23more===page));
  });
  const desk=$('navMore');
  if(desk)desk.classList.toggle('on',V23_SECONDARY.includes(page));
  const n=inboxSem().length;
  [['v23BadgeMore',true],['v23BadgeDesk',true],['v23BadgeInbox',false]].forEach(([id,hideZero])=>{
    const el=$(id);if(!el)return;
    el.textContent=String(n);
    if(hideZero)el.hidden=n===0;
  });
}
function v23ToggleMore(open,opener){
  const sheet=$('v23MoreSheet'),back=$('v23MoreBackdrop');
  if(sheet&&sheet.classList)sheet.classList.toggle('open',!!open);
  if(back&&back.classList)back.classList.toggle('open',!!open);
  ['v23MoreBtn','navMore'].forEach(id=>{const b=$(id);if(b&&b.setAttribute)b.setAttribute('aria-expanded',open?'true':'false')});
  if(open){
    _v23MoreReturn=opener||null;v23SyncChrome();
    const c=$('v23MoreClose');if(c&&c.focus)setTimeout(()=>c.focus(),30);
  }else if(_v23MoreReturn&&_v23MoreReturn.focus){_v23MoreReturn.focus();_v23MoreReturn=null}
}
function v23MoreGo(dest){
  v23ToggleMore(false);
  if(dest==='inbox')goInbox();
  else if(dest==='search')goSearch();
  else if(dest==='projects')goProjects();
  else if(dest==='analytics')goAnalytics();
  else if(dest==='knowledge')goKnowledge();
  else if(dest==='pomodoro')openFocus();
  else if(dest==='settings')openSettings();
}
function v23ToggleWeek(btn){
  const w=$('v23Week');if(!w)return;
  const open=!w.classList.contains('open');
  w.classList.toggle('open',open);
  if(btn){btn.setAttribute('aria-expanded',open?'true':'false');btn.textContent=open?'Ocultar semana':'Ver semana'}
}
/* Hoy vertical (móvil) + cuadrícula semanal secundaria; escritorio igual */
homeScheduleHtml=function(){
  const todayName=DAY_NAMES[new Date().getDay()];
  const today=db.classes.filter(inSem).filter(c=>norm(c.day)===norm(todayName))
    .slice().sort((a,b)=>String(a.start||'').localeCompare(String(b.start||'')));
  const nowMin=new Date().getHours()*60+new Date().getMinutes();
  let nextMarked=false;
  const rows=today.map(c=>{
    const a=mins(c.start),b=mins(c.end||c.start);
    let state='Terminada';
    if(a<=nowMin&&nowMin<b)state='En curso';
    else if(a>nowMin&&!nextMarked){state='Siguiente';nextMarked=true}
    else if(a>nowMin)state='Hoy';
    return `<button type="button" class="v23-today-row" onclick="openSubjectPage('${c.subjectId}','recursos')" aria-label="Abrir horario de ${esc(subName(c.subjectId))}">
      <span class="v23-today-main"><strong>${esc(subName(c.subjectId))}</strong>
      <span class="meta">${esc(c.start||'')}${c.end?'–'+esc(c.end):''}${c.room?' · Salón '+esc(c.room):' · Salón por confirmar'}</span></span>
      <span class="v23-today-state">${state}</span></button>`;
  }).join('');
  let emptyHtml='';
  if(!today.length){
    const nc=v19NextClass();
    if(nc.next){
      emptyHtml=`<div class="v23-today-empty"><p><strong>Sin clases hoy.</strong></p>
        <p class="meta">Siguiente clase: ${esc(subName(nc.next.subjectId))} · ${esc(capFirst(nc.dayLabel))} · ${esc(nc.next.start||'')}${nc.next.end?'–'+esc(nc.next.end):''}${nc.next.room?' · Salón '+esc(nc.next.room):''}</p>
        <button class="small" onclick="goCalendar()">Ver calendario</button></div>`;
    }else{
      const cause=v22NoClassCause();
      emptyHtml=`<div class="v23-today-empty"><p><strong>Sin clases hoy.</strong></p>
        <p class="meta">${esc(cause.cause)}</p><div class="row">${cause.action}</div></div>`;
    }
  }
  const hoy=today.length
    ?'Horario de hoy: '+today.length+(today.length===1?' clase':' clases')+' · primera '+esc(today[0].start||'')+(today[0].end?'–'+esc(today[0].end):'')
    :'Horario de hoy: sin clases.';
  return `<section class="home-schedule home-level" aria-label="Horario de hoy y semanal">
    <div class="section-head"><div><h2><span class="v23-title-mobile">Hoy · ${esc(todayName)}</span><span class="v23-title-desktop">Horario semanal</span></h2><p class="meta" style="margin:2px 0 0">${hoy}</p></div>
    <div class="row"><button class="small v23-week-toggle" type="button" aria-expanded="false" aria-controls="v23Week" onclick="v23ToggleWeek(this)">Ver semana</button>
    <button class="small" onclick="goCalendar()">Calendario →</button></div></div>
    <div class="v23-today" aria-label="Clases de hoy en lista vertical">
      ${today.length?`<div class="v23-today-list">${rows}</div>`:emptyHtml}
    </div>
    <div class="v23-week" id="v23Week">${scheduleGrid(db.classes.filter(inSem))}</div>
  </section>`;
};
/* Activar semestre: «Recordarme después» oculta hoy/sesión y reaparece */
function v23DismissKey(){return 'uniso-v23-activate-dismissed'}
function v23DismissValue(){return db.sem+':'+isoDay(new Date())}
function v23StoreGet(k){
  try{const v=sessionStorage.getItem(k);if(v)return v}catch(e){}
  try{return localStorage.getItem(k)}catch(e){return null}
}
function v23StoreSet(k,v){
  try{sessionStorage.setItem(k,v)}catch(e){}
  try{localStorage.setItem(k,v)}catch(e){}
}
function v23StoreDel(k){
  try{sessionStorage.removeItem(k)}catch(e){}
  try{localStorage.removeItem(k)}catch(e){}
}
function v23ActivationDismissed(){return v23StoreGet(v23DismissKey())===v23DismissValue()}
function v23DismissActivation(){
  v23StoreSet(v23DismissKey(),v23DismissValue());
  render();
  v22Toast('Te recuerdo activar el semestre mañana si sigue pendiente.',
    {actionLabel:'Deshacer',actionFn:()=>{v23StoreDel(v23DismissKey());render()}});
}
const _v23ActivationHtml=v22ActivationHtml;
v22ActivationHtml=function(){
  const a=v22ActivationState();
  if(!a.needs){v23StoreDel(v23DismissKey());return''}
  if(v23ActivationDismissed())return'';
  const html=_v23ActivationHtml();
  if(!html)return'';
  return html.replace(/<\/section>\s*$/,
    '<div class="row" style="margin-top:12px"><button class="small" type="button" onclick="v23DismissActivation()">Recordarme después</button></div></section>');
};
/* Píldora superior con arrastre suave (solo visual, sin lógica):
   mide el botón .on del menú de arriba y desplaza el fondo blanco. */
let _navGliderPlaced=false;
function syncNavGlider(){
  try{
    if(typeof document==='undefined'||!document.querySelector)return;
    const wrap=document.querySelector('.nav-pills');
    const glider=$('navPillGlider');
    if(!wrap||!glider||!wrap.querySelector)return;
    const active=wrap.querySelector('.nav-pill.on');
    if(!active||!active.offsetWidth){
      wrap.classList.remove('nav-glider-ready');
      return;
    }
    if(!_navGliderPlaced)wrap.classList.add('nav-glider-instant');
    glider.style.width=active.offsetWidth+'px';
    glider.style.height=active.offsetHeight+'px';
    glider.style.transform='translate3d('+active.offsetLeft+'px,'+active.offsetTop+'px,0)';
    wrap.classList.add('nav-glider-ready');
    if(!_navGliderPlaced){
      void glider.offsetWidth;
      wrap.classList.remove('nav-glider-instant');
      _navGliderPlaced=true;
    }
  }catch(e){/* la píldora es decorativa: nunca rompe la app */}
}
function queueNavGlider(){
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(syncNavGlider);
  else syncNavGlider();
}
if(typeof window!=='undefined'&&window.addEventListener){
  window.addEventListener('resize',queueNavGlider);
  window.addEventListener('orientationchange',queueNavGlider);
}
/* Render: sincroniza nav/contador y ruta sin romper foco ni renders */
const _v23Render=render;
render=function(){_v23Render();v23SyncChrome();v23SyncHash();queueNavGlider()};
if(typeof window!=='undefined'&&window.addEventListener){
  window.addEventListener('hashchange',()=>{
    if(_v23IgnoreHash&&(location.hash||'')===_v23IgnoreHash){_v23IgnoreHash=null;return}
    _v23IgnoreHash=null;
    _v23FromHash=true;
    try{v23ApplyHash();render()}finally{_v23FromHash=false}
    v23SyncHash();
    window.scrollTo(0,0);
    const main=$('view');if(main&&main.focus)main.focus({preventScroll:true});
  });
}
v23ApplyHash();


render();
mascotShow();
updateAIStatus();
if($('v25ConfirmOk'))$('v25ConfirmOk').onclick=()=>_v25ConfirmDone(true);
if($('v25ConfirmCancel'))$('v25ConfirmCancel').onclick=()=>_v25ConfirmDone(false);
if($('v25ConfirmDlg')&&typeof $('v25ConfirmDlg').addEventListener==='function')$('v25ConfirmDlg').addEventListener('cancel',()=>_v25ConfirmDone(false));
_v25BackupsReady.then(()=>autoDailyBackup());
idbState('get').then(st=>{
  if(!st)return;
  try{
    if(!st.schemaVersion||st.schemaVersion<6)pushBackup('antes de migración v18 actividad/calendario (IndexedDB)',st);
    const p=validateImport(JSON.parse(JSON.stringify(st)));
    const curT=(db.meta&&db.meta.updatedAt)||'',idbT=(p.meta&&p.meta.updatedAt)||'';
    if(idbT>curT){db=p;if(!db.schemaVersion||db.schemaVersion<6){db.schemaVersion=6;db.events=db.events||[];db.inbox=db.inbox||[];['syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'].forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]})}lastSaved=JSON.stringify(db);rawSave();render()}
    else rawSave();
  }catch(e){rawSave()}
});
