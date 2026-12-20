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



/* Idiomas: ES/EN/PT/FR/DE/IT/NL/ZH/JA en TODA la app.
   Diccionarios en js/11-idiomas.js (frase en español -> traducción).
   Solo cambia lo que se ve: los datos guardados no se tocan. */
const LANGS=[['es','Español','es-MX'],['en','English','en-US'],['pt','Português','pt-BR'],
['fr','Français','fr-FR'],['de','Deutsch','de-DE'],['it','Italiano','it-IT'],
['nl','Nederlands','nl-NL'],['zh','中文','zh-CN'],['ja','日本語','ja-JP']];
function appLanguage(){const l=db&&db.settings&&db.settings.language;return LANGS.some(x=>x[0]===l)?l:'es'}
function appLocale(){const f=LANGS.find(x=>x[0]===appLanguage());return f?f[2]:'es-MX'}
function langDict(){return (typeof I18N_PHRASES_ALL!=='undefined'&&I18N_PHRASES_ALL[appLanguage()])||{}}
function trPhrase(es){if(appLanguage()==='es')return es;const d=langDict();return d[es]||es}
/* Claves cortas usadas por la guía (data-i18n ya no hace falta: se traduce el texto) */
const I18N_KEYS={skip:'Saltar',back:'Atrás',next:'Siguiente',start:'Empezar',step:'Paso',of:'de'};
function t(key){return trPhrase(I18N_KEYS[key]||key)}
let _i18nIndex=null,_i18nIndexLang='';
function i18nPhrasesFor(text){
  const lang=appLanguage();
  if(!_i18nIndex||_i18nIndexLang!==lang){
    _i18nIndex={};
    Object.keys(langDict()).filter(k=>k.length>=5&&/[A-Za-zÁÉÍÓÚáéíóúñÑ]{3,}/.test(k))
      .sort((a,b)=>b.length-a.length)
      .forEach(k=>{const w=k.split(' ')[0];(_i18nIndex[w]=_i18nIndex[w]||[]).push(k)});
    _i18nIndexLang=lang;
  }
  const words=[...new Set(text.split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/).filter(Boolean))];
  const out=[];
  words.forEach(w=>{if(_i18nIndex[w])out.push(..._i18nIndex[w])});
  return out.sort((a,b)=>b.length-a.length);
}
const _i18nCache=new Map();
function translateString(core){
  const lang=appLanguage();if(lang==='es'||!core)return core;
  const cacheKey=lang+'|'+core;
  if(_i18nCache.has(cacheKey))return _i18nCache.get(cacheKey);
  const result=_translateStringRaw(core);
  if(_i18nCache.size>4000)_i18nCache.clear();
  _i18nCache.set(cacheKey,result);return result;
}
function _translateStringRaw(core){
  const lang=appLanguage();
  const d=langDict();
  if(d[core])return d[core];
  let out=core;
  /* Patrones de frases compuestas con números/nombres */
  const P=[
   [/^Buenos días,/,'Buenos días'],[/^Buenas tardes,/,'Buenas tardes'],[/^Buenas noches,/,'Buenas noches'],
   [/^Semana del /,'Semana del'],[/^Siguiente clase:/,'Siguiente clase:'],[/^En clase:/,'En clase:'],
   [/^Próximo examen:/,'Próximo examen:'],[/^Tu próxima entrega es/,'Tu próxima entrega es'],
   [/^Horario de hoy:/,'Horario de hoy:'],[/^Último respaldo:/,'Último respaldo:'],
   [/^Promedio de /,'Promedio de'],[/^Progreso del temario de /,'Progreso del temario de'],
   [/^Conceptos de la materia/,'Conceptos de la materia'],[/^Preguntas de la materia/,'Preguntas de la materia']];
  for(const [re,key] of P){if(re.test(out)&&d[key])out=out.replace(re,d[key]+(key.endsWith(':')?'':key.endsWith('del')||key.endsWith('de')?' ':','))}
  out=out
   .replace(/(\d+) tarea\(s\) pendiente\(s\)/g,(m,n)=>n+' '+trPhrase('Tareas pendientes').toLowerCase())
   .replace(/(\d+) examen\(es\) próximo\(s\)/g,(m,n)=>n+' '+trPhrase('Exámenes próximos').toLowerCase())
   .replace(/(\d+) vencida\(s\) por atender/g,(m,n)=>n+' '+trPhrase('Vencidas hoy').toLowerCase())
   .replace(/(\d+) aprobados · (\d+) cursando · (\d+) totales/g,(m,a,b,c)=>a+' '+trPhrase('Terminada').toLowerCase()+' · '+b+' '+trPhrase('Cursando').toLowerCase()+' · '+c+' '+trPhrase('Todos').toLowerCase())
   .replace(/· Salón /g,'· '+trPhrase('Salón')+' ')
   .replace(/· Siguiente:/g,'· '+trPhrase('Siguiente')+':')
   .replace(/(\d+) de (\d+) correctas/g,(m,a,b)=>a+' '+trPhrase('de')+' '+b+' '+trPhrase('correctas'))
   .replace(/(\d+) unidad(es)?\b/g,(m,n)=>n+' '+trPhrase('Unidad del temario').split(' ')[0].toLowerCase());
  if(out!==core&&d[out])return d[out];
  /* Frases conocidas dentro de textos compuestos (la más larga primero) */
  for(const k of i18nPhrasesFor(out)){
    if(out.length<k.length)continue;
    let i=out.indexOf(k);
    while(i>=0){
      const before=i?out[i-1]:' ',after=out[i+k.length]||' ';
      if(!/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(before)&&!/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(after)){
        out=out.slice(0,i)+d[k]+out.slice(i+k.length);
        i=out.indexOf(k,i+d[k].length);
      }else i=out.indexOf(k,i+1);
    }
  }
  return out;
}
const _i18nOrig=new WeakMap();
function i18nSkipNode(n){
  const p=n.parentElement;if(!p)return true;
  if(/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName))return true;
  return !!p.closest('[data-no-i18n],.doc-blocks,#aiMsgs,#welcomeLang,#welcomeProfile,#setLanguage');
}
function translateTree(root){
  if(typeof document==='undefined'||!root||!document.createTreeWalker||typeof NodeFilter==='undefined')return;
  const lang=appLanguage();
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(n=>{
    if(i18nSkipNode(n))return;
    if(!_i18nOrig.has(n))_i18nOrig.set(n,n.nodeValue);
    const orig=_i18nOrig.get(n);
    if(lang==='es'){if(n.nodeValue!==orig)n.nodeValue=orig;return}
    const lead=(orig.match(/^\s*/)||[''])[0],trail=(orig.match(/\s*$/)||[''])[0],core=orig.trim();
    if(!core)return;
    const tr=translateString(core);
    const val=lead+tr+trail;
    if(n.nodeValue!==val)n.nodeValue=val;
  });
  root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el=>{
    if(el.closest&&el.closest('[data-no-i18n],.doc-blocks,#aiMsgs'))return;
    ['placeholder','title','aria-label'].forEach(attr=>{
      const v=el.getAttribute(attr);if(!v)return;
      const key='i18nOrig_'+attr.replace('-','');
      if(!el.dataset[key])el.dataset[key]=v;
      const orig=el.dataset[key];
      el.setAttribute(attr,lang==='es'?orig:translateString(orig));
    });
  });
}
let _i18nObserver=null,_i18nBusy=false;
function applyLanguage(){
  const lang=appLanguage();
  if(typeof document==='undefined')return;
  if(document.documentElement)document.documentElement.lang=lang;
  const sl=$('setLanguage');if(sl&&sl.value!==lang)sl.value=lang;
  const wl=$('welcomeLangSel');if(wl&&wl.value!==lang)wl.value=lang;
  _i18nBusy=true;
  try{translateTree(document.body)}finally{_i18nBusy=false}
  if(!_i18nObserver&&typeof MutationObserver!=='undefined'&&document.body){
    let queued=false;
    _i18nObserver=new MutationObserver(()=>{
      if(_i18nBusy||queued||appLanguage()==='es')return;
      queued=true;
      setTimeout(()=>{queued=false;_i18nBusy=true;
        try{translateTree(document.body)}finally{_i18nBusy=false}},30);
    });
    _i18nObserver.observe(document.body,{childList:true,subtree:true});
  }
}
function setLanguage(lang){
  db.settings.language=LANGS.some(x=>x[0]===lang)?lang:'es';
  save();render();applyLanguage();
  if($('welcomeDlg')&&$('welcomeDlg').open)welcomeRender();
}
function welcomeSetLanguage(lang){setLanguage(lang)}

/* Guía de bienvenida: solo la primera vez en este equipo.
   La marca vive en localStorage (no viaja en respaldos/sincronización).
   Quien ya tiene datos guardados nunca la ve: se marca en silencio.
   Se puede reabrir cuando quiera desde el cajón ☰. */
const WELCOME_KEY='uniso-bienvenida-v1';
const WELCOME_STEPS=[
 {icon:'✦',title:'Bienvenido a UniSO',body:'Todo tu semestre en un solo lugar, sin mezclarlo con los demás.',
  points:['Empiezas vacío: sin datos de nadie','Semestres separados, siempre','Funciona en tu equipo, sin cuenta']},
 {icon:'▦',title:'Materias y horario',body:'Agrega tus materias y cada una guarda solo lo suyo.',
  points:['En Inicio: «Activar semestre» → + Agregar materia','Tareas, exámenes y apuntes por materia','Luego carga tu horario semanal']},
 {icon:'✎',title:'Captura rápida y Bandeja',body:'Escribe como hablas y UniSO lo ordena.',
  points:['«Entregar reporte de POO mañana»','Sin fecha va a Bandeja, no se pierde']},
 {icon:'▤',title:'Calendario y Estudio',body:'Lo que viene y cómo prepararte, de un vistazo.',
  points:['Clases, tareas y exámenes por color','Flashcards, simulacros y Pomodoro']},
 {icon:'⌘K',title:'Buscar, Asistente y Ajustes',body:'Encuentra todo en segundos y cuida tus datos.',
  points:['Buscar ⌘K en toda la app','Asistente para preguntar y capturar','Ajustes: idioma, temas, respaldos y sincronización']}];
let _welcomeStep=0; /* 0 = idioma · 1 = nombre y escuela · 2..6 = pasos */
function welcomeSteps(){return WELCOME_STEPS.map(st=>({icon:st.icon,title:trPhrase(st.title),body:trPhrase(st.body),points:st.points.map(p=>trPhrase(p))}))}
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
function welcomeSaveProfile(){
  const nameEl=$('welcomeName'),schoolEl=$('welcomeSchool');
  if(!nameEl&&!schoolEl)return;
  if(nameEl)db.settings.name=nameEl.value.trim().replace(/\s+/g,' ').slice(0,30);
  if(schoolEl)db.settings.title=schoolEl.value.trim().replace(/\s+/g,' ').slice(0,10).trim()||'UniSO';
  save();
}
function welcomeRender(){
  const steps=welcomeSteps(),total=steps.length+2;
  const langStep=_welcomeStep===0,profileStep=_welcomeStep===1;
  const step=(langStep||profileStep)?null:steps[_welcomeStep-2];
  const orb=$('welcomeOrb'),title=$('welcomeTitle'),body=$('welcomeBody'),
        points=$('welcomePoints'),dots=$('welcomeDots'),
        back=$('welcomeBackBtn'),next=$('welcomeNextBtn'),skip=$('welcomeSkipBtn'),
        copy=$('welcomeCopy'),langBox=$('welcomeLang'),profileBox=$('welcomeProfile');
  if(!title)return;
  if(orb)orb.textContent=langStep?'🌐':profileStep?'👋':step.icon;
  title.textContent=langStep?trPhrase('Elige tu idioma'):profileStep?trPhrase('¿Cómo te llamas?'):step.title;
  if(body)body.textContent=langStep?trPhrase('Puedes cambiarlo después en Ajustes.'):profileStep?trPhrase('Tu nombre saluda en Inicio y el nombre de tu escuela va arriba. Puedes cambiarlos después en Ajustes.'):step.body;
  if(points){points.hidden=langStep||profileStep;points.innerHTML=step?step.points.map(x=>'<li>'+esc(x)+'</li>').join(''):''}
  if(langBox){langBox.hidden=!langStep;const sel=$('welcomeLangSel');if(sel)sel.value=appLanguage()}
  if(profileBox){
    profileBox.hidden=!profileStep;
    const nameEl=$('welcomeName'),schoolEl=$('welcomeSchool');
    const nameLabel=$('welcomeNameLabel'),schoolLabel=$('welcomeSchoolLabel');
    if(nameLabel)nameLabel.textContent=trPhrase('Tu nombre');
    if(schoolLabel)schoolLabel.textContent=trPhrase('Nombre de tu sistema o universidad/escuela (máx. 10)');
    if(nameEl){nameEl.placeholder=trPhrase('Tu nombre');if(document.activeElement!==nameEl)nameEl.value=db.settings.name||''}
    if(schoolEl){schoolEl.placeholder='UniSO';if(document.activeElement!==schoolEl)schoolEl.value=(db.settings.title&&db.settings.title!=='UniSO')?db.settings.title:''}
  }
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
  _welcomeStep=Math.max(0,Math.min(welcomeSteps().length+1,Number(i)||0));
  welcomeRender();
}
function welcomeNext(){
  if(_welcomeStep===1){welcomeSaveProfile();render()}
  if(_welcomeStep>=welcomeSteps().length+1){welcomeMarkSeen();welcomeClose();return}
  welcomeGo(_welcomeStep+1);
}
function welcomeBack(){welcomeGo(_welcomeStep-1)}
function welcomeSkip(){if(_welcomeStep===1){welcomeSaveProfile();render()}welcomeMarkSeen();welcomeClose()}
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
    const tag=e.target&&e.target.tagName;
    if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'){
      if(e.key==='Enter'){e.preventDefault();welcomeNext()}
      else if(e.key==='Escape'){welcomeMarkSeen()}
      return;
    }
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

/* =====================================================================
   PWA instalable: manifest + service worker (sin botón en el menú).
   Solo en HTTPS público: en localhost, Live Server (red local) y file://
   no se registra nada, para no cambiar el flujo de pruebas en VS Code.
   ===================================================================== */
if(typeof window!=='undefined'&&window.addEventListener){
  if(pwaInstallable()){
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('sw.js').catch(()=>{});
    });
  }
}
