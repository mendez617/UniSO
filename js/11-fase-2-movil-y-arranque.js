/* =====================================================================
   UniSO v23 · FASE 2 (esquema 6 intacto, Fase 1 conservada):
   nav inferior móvil con Bandeja directa, Hoy vertical, rutas hash,
   táctiles/texto móvil y «Recordarme después» en Activar semestre.
   Sin alert/confirm/prompt nuevos: toast con Deshacer donde aplica.
   ===================================================================== */
const V23_ROUTES={home:'#/inicio',subjects:'#/materias',calendar:'#/calendario',inbox:'#/bandeja',search:'#/buscar',study:'#/estudio',projects:'#/proyectos',analytics:'#/analiticas',knowledge:'#/conocimiento'};
const V23_HASH={'inicio':'home','materias':'subjects','calendario':'calendar','bandeja':'inbox','buscar':'search','estudio':'study','proyectos':'projects','analiticas':'analytics','conocimiento':'knowledge'};
const V23_TABS=['resumen','tareas-examenes','apuntes','estudio','calificaciones','recursos','actividad','constancias','avisos','tareas','horario'];
const V23_TAB_REDIRECT={tareas:'tareas-examenes',examenes:'tareas-examenes',temario:'estudio',repaso:'estudio',proyectos:'estudio',horario:'recursos'};
const V23_ACT_TABS=['resumen','actividad','constancias','avisos','tareas','apuntes','recursos','horario'];
const V23_SECONDARY=['search','projects','analytics','knowledge']; /* viven en el cajón ☰, sin pestaña Más */
let _v23IgnoreHash=null,_v23FromHash=false;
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
  const navKey=page==='subject'?'subjects':page;
  (document.querySelectorAll?document.querySelectorAll('[data-v23nav]'):[]).forEach(b=>{
    const on=b.dataset&&b.dataset.v23nav===navKey;
    b.classList.toggle('on',!!on);
    if(on)b.setAttribute('aria-current','page');else if(b.removeAttribute)b.removeAttribute('aria-current');
  });
  const n=inboxSem().length;
  [['v23BadgeInbox',true],['dInboxCount',false]].forEach(([id,hideZero])=>{
    const el=$(id);if(!el)return;
    el.textContent=String(n);
    if(hideZero)el.hidden=n===0;
  });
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
render=function(){_v23Render();v23SyncChrome();v23SyncHash();queueNavGlider();if(typeof applyLanguage==='function')applyLanguage()};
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



/* Idioma ES/EN: guía, ajustes y UI principal. Aditivo en settings.language. */
const I18N={
es:{home:'Inicio',subjects:'Materias',calendar:'Calendario',study:'Estudio',inbox:'Bandeja',searchK:'Buscar ⌘K',search:'Buscar',
semesters:'Semestres',addSemester:'+ Semestre',rename:'Renombrar',deleteSemester:'Eliminar semestre actual',explore:'Explorar',
inboxFull:'Bandeja de entrada',projects:'Proyectos',analytics:'Analíticas',knowledge:'Base de conocimiento',tools:'Herramientas útiles',
pomodoro:'Temporizador Pomodoro',undo:'Deshacer último cambio',share:'Compartir resumen',welcomeGuide:'Guía de bienvenida',
moreSettings:'Más ajustes',settings:'Ajustes',appearance:'Apariencia',nameMax:'Nombre (máx. 10)',mode:'Modo',dark:'Oscuro',light:'Claro',
font:'Letra',system:'Sistema',rounded:'Redonda',condensed:'Condensada',color:'Color',language:'Idioma',school:'Escuela',
passGrade:'Calificación mínima para aprobar',importWarn:'Importar reemplaza tus datos; antes se guarda una copia.',
downloadBackup:'Descargar respaldo (.json)',importBackup:'Importar respaldo',fileSync:'Sincronización por archivo',
fileSyncHint:'Opcional: iCloud Drive o Google Drive.',deviceName:'Nombre de este dispositivo',backupHistory:'Historial de respaldos',
assistant:'Asistente',spaceIntegrity:'Espacio e integridad',readOnly:'Solo lectura.',saveSettings:'Guardar ajustes',close:'Cerrar',
openMenu:'Abrir menú',goHome:'Ir a Inicio',skip:'Saltar',back:'Atrás',next:'Siguiente',start:'Empezar',step:'Paso',of:'de'},
en:{home:'Home',subjects:'Subjects',calendar:'Calendar',study:'Study',inbox:'Inbox',searchK:'Search ⌘K',search:'Search',
semesters:'Semesters',addSemester:'+ Semester',rename:'Rename',deleteSemester:'Delete current semester',explore:'Explore',
inboxFull:'Inbox',projects:'Projects',analytics:'Analytics',knowledge:'Knowledge base',tools:'Useful tools',
pomodoro:'Pomodoro timer',undo:'Undo last change',share:'Share summary',welcomeGuide:'Welcome guide',
moreSettings:'More settings',settings:'Settings',appearance:'Appearance',nameMax:'Name (max. 10)',mode:'Mode',dark:'Dark',light:'Light',
font:'Font',system:'System',rounded:'Rounded',condensed:'Condensed',color:'Color',language:'Language',school:'School',
passGrade:'Minimum passing grade',importWarn:'Importing replaces your data; a copy is saved first.',
downloadBackup:'Download backup (.json)',importBackup:'Import backup',fileSync:'File sync',
fileSyncHint:'Optional: iCloud Drive or Google Drive.',deviceName:'This device name',backupHistory:'Backup history',
assistant:'Assistant',spaceIntegrity:'Space & integrity',readOnly:'Read only.',saveSettings:'Save settings',close:'Close',
openMenu:'Open menu',goHome:'Go to Home',skip:'Skip',back:'Back',next:'Next',start:'Get started',step:'Step',of:'of'}};
/* Frases exactas de la UI principal dinámica (Inicio y secciones). */
const I18N_PHRASES={
'Buenos días':'Good morning','Buenas tardes':'Good afternoon','Buenas noches':'Good evening',
'Guardar':'Save','Ahora':'Now','Sin clases próximas':'No upcoming classes','Enfoque · Pomodoro':'Focus · Pomodoro',
'Materias':'Subjects','Tareas pendientes':'Pending tasks','Exámenes próximos':'Upcoming exams','Promedio':'Average',
'Agenda de hoy':'Today\u2019s agenda','Nada programado hoy.':'Nothing scheduled today.','Ver calendario →':'View calendar →',
'Próximas entregas y exámenes':'Upcoming assignments & exams','Nada programado con fecha.':'Nothing scheduled with a date.',
'Progreso':'Progress','Créditos':'Credits','Tareas completadas':'Completed tasks','Horario semanal':'Weekly schedule',
'Calendario →':'Calendar →','Activar semestre':'Activate semester','Recordarme después':'Remind me later',
'Ir a cargar horario':'Load schedule','Ir a materias':'Go to subjects','Cargar horario':'Load schedule',
'Inicio':'Home','Calendario':'Calendar','Estudio':'Study','Bandeja':'Inbox','Proyectos':'Projects','Analíticas':'Analytics',
'Base de conocimiento':'Knowledge base','Buscar':'Search','Cerrar':'Close','Cancelar':'Cancel','Eliminar':'Delete','Editar':'Edit',
'Sin clases':'No classes','Hoy':'Today','Próximo':'Upcoming','Filtros':'Filters','Clases':'Classes','Tareas':'Tasks',
'Exámenes':'Exams','Institucional':'Institutional','Captura rápida: entregar reporte de POO mañana':'Quick capture: submit OOP report tomorrow'};
function appLanguage(){return db&&db.settings&&db.settings.language==='en'?'en':'es'}
function t(key){const d=I18N[appLanguage()];return (d&&d[key])||I18N.es[key]||key}
function translateViewPhrases(){
  const viewEl=$('view');if(!viewEl||appLanguage()!=='en'||typeof document==='undefined')return;
  const walker=document.createTreeWalker(viewEl,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(n=>{
    let v=n.nodeValue;if(!v||!v.trim())return;
    const lead=(v.match(/^\s*/)||[''])[0],trail=(v.match(/\s*$/)||[''])[0],core=v.trim();
    if(I18N_PHRASES[core]){n.nodeValue=lead+I18N_PHRASES[core]+trail;return}
    /* Saludos con nombre y contadores de Inicio */
    let out=core
      .replace(/^Buenos días,/,'Good morning,').replace(/^Buenas tardes,/,'Good afternoon,')
      .replace(/^Buenas noches,/,'Good evening,')
      .replace(/(\d+) tarea\(s\) pendiente\(s\)/g,'$1 pending task(s)')
      .replace(/(\d+) examen\(es\) próximo\(s\)/g,'$1 upcoming exam(s)')
      .replace(/(\d+) vencida\(s\) por atender/g,'$1 overdue to handle')
      .replace(/Horario de hoy: sin clases\./,'Today\u2019s schedule: no classes.')
      .replace(/Horario de hoy: (\d+) clase(s)?/,'Today\u2019s schedule: $1 class$2')
      .replace(/· primera /,'· first ')
      .replace(/(\d+) aprobados · (\d+) cursando · (\d+) totales/,'$1 earned · $2 in progress · $3 total')
      .replace(/^Siguiente clase:/,'Next class:').replace(/^En clase:/,'In class:')
      .replace(/· Salón /g,'· Room ').replace(/· Siguiente:/g,'· Next:');
    if(out!==core)n.nodeValue=lead+out+trail;
  });
  viewEl.querySelectorAll('[placeholder]').forEach(el=>{
    if(I18N_PHRASES[el.placeholder])el.placeholder=I18N_PHRASES[el.placeholder]});
}
function applyLanguage(){
  const lang=appLanguage();
  if(typeof document!=='undefined'&&document.documentElement)document.documentElement.lang=lang;
  document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n)});
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{el.setAttribute('aria-label',t(el.dataset.i18nAria))});
  const sl=$('setLanguage');if(sl)sl.value=lang;
  translateViewPhrases();
}
function setLanguage(lang){
  db.settings.language=lang==='en'?'en':'es';
  save();applyLanguage();render();
  if($('welcomeDlg')&&$('welcomeDlg').open)welcomeRender();
}
function welcomeSetLanguage(lang){setLanguage(lang)}

/* Guía de bienvenida: solo la primera vez en este equipo.
   La marca vive en localStorage (no viaja en respaldos/sincronización).
   Quien ya tiene datos guardados nunca la ve: se marca en silencio.
   Se puede reabrir cuando quiera desde el cajón ☰. */
const WELCOME_KEY='uniso-bienvenida-v1';
const WELCOME_STEPS_I18N={
es:[
 {icon:'✦',title:'Bienvenido a UniSO',body:'Todo tu semestre en un solo lugar, sin mezclarlo con los demás.',
  points:['Semestres separados, siempre','Funciona en tu equipo, sin cuenta']},
 {icon:'▦',title:'Materias y horario',body:'Cada materia guarda solo lo suyo.',
  points:['Tareas, exámenes y apuntes','Calificaciones por unidad y recursos','Horario semanal en Inicio']},
 {icon:'✎',title:'Captura rápida y Bandeja',body:'Escribe como hablas y UniSO lo ordena.',
  points:['«Entregar reporte de POO mañana»','Sin fecha va a Bandeja, no se pierde']},
 {icon:'▤',title:'Calendario y Estudio',body:'Lo que viene y cómo prepararte, de un vistazo.',
  points:['Clases, tareas y exámenes por color','Flashcards, simulacros y Pomodoro']},
 {icon:'⌘K',title:'Buscar, Asistente y Ajustes',body:'Encuentra todo en segundos y cuida tus datos.',
  points:['Buscar ⌘K en toda la app','Asistente para preguntar y capturar','Ajustes: idioma, temas, respaldos y sincronización']}],
en:[
 {icon:'✦',title:'Welcome to UniSO',body:'Your whole semester in one place, never mixed with the others.',
  points:['Semesters always separate','Works on your device, no account']},
 {icon:'▦',title:'Subjects & schedule',body:'Each subject keeps only its own things.',
  points:['Tasks, exams and notes','Grades by unit and resources','Weekly schedule on Home']},
 {icon:'✎',title:'Quick capture & Inbox',body:'Write like you speak and UniSO sorts it.',
  points:['“Submit OOP report tomorrow”','No date? It goes to Inbox, never lost']},
 {icon:'▤',title:'Calendar & Study',body:'What is coming and how to prepare, at a glance.',
  points:['Classes, tasks and exams by color','Flashcards, practice exams and Pomodoro']},
 {icon:'⌘K',title:'Search, Assistant & Settings',body:'Find everything in seconds and protect your data.',
  points:['Search ⌘K across the app','Assistant to ask and capture','Settings: language, themes, backups and sync']}]};
let _welcomeStep=0; /* 0 = idioma · 1..5 = pasos */
function welcomeSteps(){return WELCOME_STEPS_I18N[appLanguage()]}
function welcomeHasUserData(d){
  if(!d||typeof d!=='object')return false;
  if(d.meta&&d.meta.updatedAt)return true;
  return ['tasks','exams','notes','classes','grades','resources','events','inbox',
    'flashcards','questions','mockExams','projects','concepts','topics']
    .some(k=>Array.isArray(d[k])&&d[k].length>0);
}
/* 'show' = persona nueva · 'mark' = ya usaba la app, marcar sin mostrar · 'none' = ya vista */
function welcomeDecision(flag,d,portable){
  if(flag)return'none';
  if(portable||welcomeHasUserData(d))return'mark';
  return'show';
}
function welcomeMarkSeen(){
  try{localStorage.setItem(WELCOME_KEY,'vista')}catch(e){}
}
function welcomeRender(){
  const steps=welcomeSteps(),total=steps.length+1;
  const langStep=_welcomeStep===0;
  const step=langStep?null:steps[_welcomeStep-1];
  const orb=$('welcomeOrb'),title=$('welcomeTitle'),body=$('welcomeBody'),
        points=$('welcomePoints'),dots=$('welcomeDots'),
        back=$('welcomeBackBtn'),next=$('welcomeNextBtn'),skip=$('welcomeSkipBtn'),
        copy=$('welcomeCopy'),langBox=$('welcomeLang');
  if(!title)return;
  if(orb)orb.textContent=langStep?'🌐':step.icon;
  title.textContent=langStep?'Elige tu idioma · Choose your language':step.title;
  if(body)body.textContent=langStep?'Puedes cambiarlo después en Ajustes. · You can change it later in Settings.':step.body;
  if(points){points.hidden=langStep;points.innerHTML=langStep?'':step.points.map(x=>'<li>'+esc(x)+'</li>').join('')}
  if(langBox){langBox.hidden=!langStep;
    langBox.querySelectorAll('[data-lang]').forEach(b=>{
      const on=b.dataset.lang===appLanguage();
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});}
  if(dots)dots.innerHTML=Array.from({length:total},(_,i)=>
    '<button type="button" class="welcome-dot'+(i===_welcomeStep?' on':'')+'" aria-label="'+t('step')+' '+(i+1)+' '+t('of')+' '+total+'" onclick="welcomeGo('+i+')"></button>').join('');
  const last=_welcomeStep===total-1;
  if(back){back.hidden=_welcomeStep===0;back.textContent=t('back')}
  if(skip){skip.hidden=last;skip.textContent=t('skip')}
  if(next)next.textContent=last?t('start'):t('next');
  applyLanguage();
  if(copy){copy.classList.remove('welcome-in');void copy.offsetWidth;copy.classList.add('welcome-in')}
  if(orb){orb.classList.remove('welcome-pop');void orb.offsetWidth;orb.classList.add('welcome-pop')}
}
function openWelcome(manual){
  const dlg=$('welcomeDlg');if(!dlg)return false;
  _welcomeStep=0;welcomeRender();
  if(!manual)welcomeMarkSeen(); /* se marca al abrir: cerrar a la mitad no la repite */
  try{if(!dlg.open)dlg.showModal()}catch(e){dlg.setAttribute('open','')}
  const next=$('welcomeNextBtn');if(next&&next.focus)next.focus();
  return true;
}
function welcomeClose(){
  const dlg=$('welcomeDlg');if(!dlg)return;
  try{if(dlg.open)dlg.close()}catch(e){dlg.removeAttribute('open')}
}
function welcomeGo(i){
  _welcomeStep=Math.max(0,Math.min(welcomeSteps().length,Number(i)||0));
  welcomeRender();
}
function welcomeNext(){
  if(_welcomeStep>=welcomeSteps().length){welcomeMarkSeen();welcomeClose();return}
  welcomeGo(_welcomeStep+1);
}
function welcomeBack(){welcomeGo(_welcomeStep-1)}
function welcomeSkip(){welcomeMarkSeen();welcomeClose()}
function maybeWelcome(){
  let flag=null;
  try{flag=localStorage.getItem(WELCOME_KEY)}catch(e){}
  const decide=(d,portable)=>{
    const r=welcomeDecision(flag,d,portable);
    if(r==='mark')welcomeMarkSeen();
    else if(r==='show')openWelcome(false);
    return r;
  };
  if(flag)return decide(db,false);
  /* La copia interna (IndexedDB) puede traer datos de un usuario existente
     aunque localStorage esté vacío: se revisa antes de mostrar nada. */
  if(typeof idbState==='function'){
    return idbState('get').then(st=>{
      if(st&&welcomeHasUserData(st)){welcomeMarkSeen();return'mark'}
      return decide(db,!!(typeof window!=='undefined'&&window.__PORTABLE_STATE__));
    }).catch(()=>decide(db,false));
  }
  return decide(db,false);
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('keydown',e=>{
    const dlg=$('welcomeDlg');
    if(!dlg||!dlg.open)return;
    if(e.key==='ArrowRight'){e.preventDefault();welcomeNext()}
    else if(e.key==='ArrowLeft'){e.preventDefault();welcomeBack()}
    else if(e.key==='Escape'){welcomeMarkSeen()}
  });
}

render();
maybeWelcome();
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
