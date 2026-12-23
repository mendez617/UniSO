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
render=function(){_v23Render();if(typeof insertSectionGuide==='function')insertSectionGuide();v23SyncChrome();v23SyncHash();queueNavGlider();if(typeof applyLanguage==='function')applyLanguage()};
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
  render();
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

/* Guía rápida por apartado: aparece ahí mismo (sin ventana), solo la
   primera vez que se entra a cada espacio. La marca vive en localStorage,
   fuera de respaldos/sincronización, igual que la guía de bienvenida. */
const SECTION_GUIDE_KEY='uniso-guias-apartado-v1';
const SECTION_GUIDES={
 home:{icon:'⌂',title:'Inicio',body:'Aquí ves lo importante de hoy y capturas pendientes en segundos.',points:['Captura rápida','Próximo','Horario semanal']},
 subjects:{icon:'▦',title:'Materias',body:'Todas las materias de este semestre, cada una con lo suyo separado.',points:['Nueva materia / actividad','Cursando','Pendiente']},
 calendar:{icon:'▤',title:'Calendario',body:'Clases, tareas y exámenes por color, sin perder fechas.',points:['Clases','Tareas','Exámenes']},
 study:{icon:'✎',title:'Estudio',body:'Flashcards, simulacros y Pomodoro para prepararte mejor.',points:['Flashcards','Simulacros','Pomodoro']},
 inbox:{icon:'✉',title:'Bandeja de entrada',body:'Lo que capturas sin fecha cae aquí para ordenarlo después.',points:['Captura rápida','Tareas','Calendario']},
 projects:{icon:'◇',title:'Proyectos',body:'Objetivos grandes divididos en etapas y entregables.',points:['Proyectos','Tareas','Próximo']},
 analytics:{icon:'↗',title:'Analíticas',body:'Tu avance, promedio y materias en números claros.',points:['Materias','Calificaciones','Estudio']},
 knowledge:{icon:'◎',title:'Base de conocimiento',body:'Conceptos y definiciones para encontrarlos cuando los necesites.',points:['Apuntes','Recursos','Buscar']},
 'subject-resumen':{icon:'◉',title:'Resumen',body:'El estado de esta materia: pendientes, exámenes, apuntes y promedio.',points:['Tareas','Exámenes','Horario semanal']},
 'subject-tareas-examenes':{icon:'✓',title:'Tareas y Exámenes',body:'Entregas y evaluaciones de esta materia, juntas y con fecha.',points:['Tareas','Exámenes','Calendario']},
 'subject-apuntes':{icon:'✎',title:'Apuntes',body:'Tus notas de clase, solo de esta materia.',points:['Apuntes','Estudio','Buscar']},
 'subject-estudio':{icon:'✦',title:'Estudio',body:'Temario, flashcards y práctica enfocada en esta materia.',points:['Flashcards','Simulacros','Proyectos']},
 'subject-calificaciones':{icon:'★',title:'Calificaciones',body:'Calificaciones por unidad, sin pesos que estorben.',points:['Calificaciones','Resumen','Analíticas']},
 'subject-recursos':{icon:'▣',title:'Recursos',body:'Enlaces, archivos y horario de esta materia en un solo lugar.',points:['Recursos','Horario semanal','Buscar']},
 'subject-actividad':{icon:'◉',title:'Resumen',body:'El avance de tu actividad complementaria y sus créditos.',points:['Resumen','Recursos','Apuntes']},
 'subject-constancias':{icon:'▣',title:'Recursos',body:'Guarda aquí las constancias que comprueban tu actividad.',points:['Recursos','Resumen','Ajustes']},
 'subject-avisos':{icon:'◎',title:'Próximo',body:'Convocatorias y avisos importantes de tu actividad.',points:['Calendario','Bandeja de entrada','Próximo']},
 'subject-tareas':{icon:'✓',title:'Tareas',body:'Entregas y evaluaciones de esta materia, juntas y con fecha.',points:['Tareas','Exámenes','Calendario']},
 'subject-horario':{icon:'▤',title:'Horario semanal',body:'Los días y horas de esta actividad, siempre a la vista.',points:['Horario semanal','Calendario','Materias']}
};

/* Traducciones de la guía por apartado (9 idiomas con el español). */
const SECTION_GUIDE_I18N={"en":{"Guía rápida":"Quick guide","Entendido":"Got it","Cerrar guía":"Close guide","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"See today's priorities and capture tasks in seconds.","Todas las materias de este semestre, cada una con lo suyo separado.":"All subjects this semester, each kept separate.","Clases, tareas y exámenes por color, sin perder fechas.":"Classes, tasks and exams by color, never miss a date.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Flashcards, mock exams and Pomodoro to study better.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"Anything captured without a date lands here to sort later.","Objetivos grandes divididos en etapas y entregables.":"Big goals split into stages and deliverables.","Tu avance, promedio y materias en números claros.":"Your progress, average and subjects in clear numbers.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Concepts and definitions, ready when you need them.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"This subject at a glance: tasks, exams, notes and average.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Assignments and exams for this subject, together with dates.","Tus notas de clase, solo de esta materia.":"Your class notes, only for this subject.","Temario, flashcards y práctica enfocada en esta materia.":"Syllabus, flashcards and focused practice for this subject.","Calificaciones por unidad, sin pesos que estorben.":"Grades by unit, no weights in the way.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Links, files and schedule for this subject in one place.","El avance de tu actividad complementaria y sus créditos.":"Your complementary activity progress and credits.","Guarda aquí las constancias que comprueban tu actividad.":"Store the certificates that prove your activity here.","Convocatorias y avisos importantes de tu actividad.":"Calls and important notices for your activity.","Los días y horas de esta actividad, siempre a la vista.":"Days and times for this activity, always in view.","Clases":"Classes","Flashcards":"Flashcards","Pomodoro":"Pomodoro","Captura rápida":"Quick capture","Próximo":"Up next","Recursos":"Resources","Buscar":"Search","Calendario":"Calendar"},"pt":{"Guía rápida":"Guia rápido","Entendido":"Entendido","Cerrar guía":"Fechar guia","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"Veja o importante de hoje e capture pendências em segundos.","Todas las materias de este semestre, cada una con lo suyo separado.":"Todas as matérias deste semestre, cada uma separada.","Clases, tareas y exámenes por color, sin perder fechas.":"Aulas, tarefas e provas por cor, sem perder datas.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Flashcards, simulados e Pomodoro para se preparar melhor.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"O que você captura sem data cai aqui para organizar depois.","Objetivos grandes divididos en etapas y entregables.":"Grandes objetivos divididos em etapas e entregas.","Tu avance, promedio y materias en números claros.":"Seu progresso, média e matérias em números claros.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Conceitos e definições para encontrar quando precisar.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"O estado desta matéria: pendências, provas, anotações e média.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Entregas e avaliações desta matéria, juntas e com data.","Tus notas de clase, solo de esta materia.":"Suas anotações de aula, só desta matéria.","Temario, flashcards y práctica enfocada en esta materia.":"Conteúdo, flashcards e prática focada nesta matéria.","Calificaciones por unidad, sin pesos que estorben.":"Notas por unidade, sem pesos atrapalhando.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Links, arquivos e horário desta matéria em um só lugar.","El avance de tu actividad complementaria y sus créditos.":"O progresso da sua atividade complementar e seus créditos.","Guarda aquí las constancias que comprueban tu actividad.":"Guarde aqui os comprovantes da sua atividade.","Convocatorias y avisos importantes de tu actividad.":"Editais e avisos importantes da sua atividade.","Los días y horas de esta actividad, siempre a la vista.":"Dias e horários desta atividade, sempre à vista.","Clases":"Aulas","Flashcards":"Flashcards","Pomodoro":"Pomodoro","Captura rápida":"Captura rápida","Próximo":"Próximo","Recursos":"Recursos","Buscar":"Buscar","Calendario":"Calendário"},"fr":{"Guía rápida":"Guide rapide","Entendido":"Compris","Cerrar guía":"Fermer le guide","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"Ici, tu vois ce qui compte aujourd'hui et tu captures tes tâches en quelques secondes.","Todas las materias de este semestre, cada una con lo suyo separado.":"Toutes les matières de ce semestre, chacune bien séparée.","Clases, tareas y exámenes por color, sin perder fechas.":"Cours, devoirs et examens en couleur, sans manquer de dates.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Flashcards, examens blancs et Pomodoro pour mieux te préparer.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"Ce que tu captures sans date arrive ici pour être trié plus tard.","Objetivos grandes divididos en etapas y entregables.":"De grands objectifs découpés en étapes et livrables.","Tu avance, promedio y materias en números claros.":"Ta progression, ta moyenne et tes matières en chiffres clairs.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Concepts et définitions à retrouver quand tu en as besoin.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"L'état de cette matière : tâches, examens, notes et moyenne.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Devoirs et évaluations de cette matière, réunis avec leurs dates.","Tus notas de clase, solo de esta materia.":"Tes notes de cours, uniquement pour cette matière.","Temario, flashcards y práctica enfocada en esta materia.":"Programme, flashcards et entraînement ciblé sur cette matière.","Calificaciones por unidad, sin pesos que estorben.":"Notes par unité, sans pondérations inutiles.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Liens, fichiers et horaire de cette matière au même endroit.","El avance de tu actividad complementaria y sus créditos.":"La progression de ton activité complémentaire et ses crédits.","Guarda aquí las constancias que comprueban tu actividad.":"Garde ici les justificatifs de ton activité.","Convocatorias y avisos importantes de tu actividad.":"Appels et avis importants de ton activité.","Los días y horas de esta actividad, siempre a la vista.":"Les jours et horaires de cette activité, toujours visibles.","Clases":"Cours","Flashcards":"Flashcards","Pomodoro":"Pomodoro","Captura rápida":"Capture rapide","Próximo":"À venir","Recursos":"Ressources","Buscar":"Rechercher","Calendario":"Calendrier"},"de":{"Guía rápida":"Kurzanleitung","Entendido":"Verstanden","Cerrar guía":"Anleitung schließen","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"Hier siehst du das Wichtigste von heute und erfasst Aufgaben in Sekunden.","Todas las materias de este semestre, cada una con lo suyo separado.":"Alle Fächer dieses Semesters, jedes für sich getrennt.","Clases, tareas y exámenes por color, sin perder fechas.":"Kurse, Aufgaben und Prüfungen farblich markiert, ohne Termine zu verpassen.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Karteikarten, Probeprüfungen und Pomodoro zur besseren Vorbereitung.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"Was du ohne Datum erfasst, landet hier zum späteren Sortieren.","Objetivos grandes divididos en etapas y entregables.":"Große Ziele in Etappen und Ergebnisse aufgeteilt.","Tu avance, promedio y materias en números claros.":"Dein Fortschritt, dein Durchschnitt und deine Fächer in klaren Zahlen.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Begriffe und Definitionen, die du bei Bedarf wiederfindest.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"Der Stand dieses Fachs: Aufgaben, Prüfungen, Notizen und Durchschnitt.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Abgaben und Prüfungen dieses Fachs, zusammen mit Datum.","Tus notas de clase, solo de esta materia.":"Deine Kursnotizen, nur für dieses Fach.","Temario, flashcards y práctica enfocada en esta materia.":"Lehrplan, Karteikarten und gezieltes Üben für dieses Fach.","Calificaciones por unidad, sin pesos que estorben.":"Noten pro Einheit, ohne störende Gewichtungen.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Links, Dateien und Stundenplan dieses Fachs an einem Ort.","El avance de tu actividad complementaria y sus créditos.":"Der Fortschritt deiner Zusatzaktivität und ihre Credits.","Guarda aquí las constancias que comprueban tu actividad.":"Bewahre hier die Nachweise deiner Aktivität auf.","Convocatorias y avisos importantes de tu actividad.":"Ausschreibungen und wichtige Hinweise zu deiner Aktivität.","Los días y horas de esta actividad, siempre a la vista.":"Tage und Zeiten dieser Aktivität, immer im Blick.","Clases":"Kurse","Flashcards":"Karteikarten","Pomodoro":"Pomodoro","Captura rápida":"Schnellerfassung","Próximo":"Anstehend","Recursos":"Ressourcen","Buscar":"Suchen","Calendario":"Kalender"},"it":{"Guía rápida":"Guida rapida","Entendido":"Capito","Cerrar guía":"Chiudi guida","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"Qui vedi le cose importanti di oggi e aggiungi le attività in pochi secondi.","Todas las materias de este semestre, cada una con lo suyo separado.":"Tutte le materie di questo semestre, ciascuna separata.","Clases, tareas y exámenes por color, sin perder fechas.":"Lezioni, compiti ed esami per colore, senza perdere le date.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Flashcard, simulazioni e Pomodoro per prepararti meglio.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"Ciò che aggiungi senza data finisce qui, da sistemare dopo.","Objetivos grandes divididos en etapas y entregables.":"Grandi obiettivi divisi in tappe e consegne.","Tu avance, promedio y materias en números claros.":"I tuoi progressi, la media e le materie in numeri chiari.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Concetti e definizioni da ritrovare quando ti servono.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"Lo stato di questa materia: attività, esami, appunti e media.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Consegne e valutazioni di questa materia, insieme e con le date.","Tus notas de clase, solo de esta materia.":"I tuoi appunti, solo di questa materia.","Temario, flashcards y práctica enfocada en esta materia.":"Programma, flashcard e pratica mirata su questa materia.","Calificaciones por unidad, sin pesos que estorben.":"Voti per unità, senza pesi che complicano.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Link, file e orario di questa materia in un unico posto.","El avance de tu actividad complementaria y sus créditos.":"I progressi della tua attività complementare e i suoi crediti.","Guarda aquí las constancias que comprueban tu actividad.":"Salva qui gli attestati della tua attività.","Convocatorias y avisos importantes de tu actividad.":"Bandi e avvisi importanti della tua attività.","Los días y horas de esta actividad, siempre a la vista.":"Giorni e orari di questa attività, sempre in vista.","Clases":"Lezioni","Flashcards":"Flashcard","Pomodoro":"Pomodoro","Captura rápida":"Aggiunta rapida","Próximo":"Prossimo","Recursos":"Risorse","Buscar":"Cerca","Calendario":"Calendario"},"nl":{"Guía rápida":"Snelle gids","Entendido":"Begrepen","Cerrar guía":"Gids sluiten","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"Hier zie je wat vandaag belangrijk is en leg je taken in seconden vast.","Todas las materias de este semestre, cada una con lo suyo separado.":"Alle vakken van dit semester, elk apart.","Clases, tareas y exámenes por color, sin perder fechas.":"Lessen, opdrachten en tentamens op kleur, zonder datums te missen.","Flashcards, simulacros y Pomodoro para prepararte mejor.":"Flashcards, proeftentamens en Pomodoro om je beter voor te bereiden.","Lo que capturas sin fecha cae aquí para ordenarlo después.":"Wat je zonder datum vastlegt, komt hier om later te ordenen.","Objetivos grandes divididos en etapas y entregables.":"Grote doelen verdeeld in fasen en opleveringen.","Tu avance, promedio y materias en números claros.":"Je voortgang, gemiddelde en vakken in duidelijke cijfers.","Conceptos y definiciones para encontrarlos cuando los necesites.":"Begrippen en definities om terug te vinden wanneer je ze nodig hebt.","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"De status van dit vak: taken, tentamens, aantekeningen en gemiddelde.","Entregas y evaluaciones de esta materia, juntas y con fecha.":"Inleveringen en beoordelingen van dit vak, samen en met datum.","Tus notas de clase, solo de esta materia.":"Je aantekeningen, alleen van dit vak.","Temario, flashcards y práctica enfocada en esta materia.":"Lesstof, flashcards en gerichte oefening voor dit vak.","Calificaciones por unidad, sin pesos que estorben.":"Cijfers per eenheid, zonder storende wegingen.","Enlaces, archivos y horario de esta materia en un solo lugar.":"Links, bestanden en rooster van dit vak op één plek.","El avance de tu actividad complementaria y sus créditos.":"De voortgang van je aanvullende activiteit en de studiepunten.","Guarda aquí las constancias que comprueban tu actividad.":"Bewaar hier de bewijzen van je activiteit.","Convocatorias y avisos importantes de tu actividad.":"Oproepen en belangrijke meldingen over je activiteit.","Los días y horas de esta actividad, siempre a la vista.":"De dagen en tijden van deze activiteit, altijd in beeld.","Clases":"Lessen","Flashcards":"Flashcards","Pomodoro":"Pomodoro","Captura rápida":"Snel vastleggen","Próximo":"Komende","Recursos":"Bronnen","Buscar":"Zoeken","Calendario":"Kalender"},"zh":{"Guía rápida":"快速指南","Entendido":"知道了","Cerrar guía":"关闭指南","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"在这里查看今天的重点，几秒内记录待办事项。","Todas las materias de este semestre, cada una con lo suyo separado.":"本学期所有科目，每门都独立整理。","Clases, tareas y exámenes por color, sin perder fechas.":"课程、作业和考试按颜色区分，不错过任何日期。","Flashcards, simulacros y Pomodoro para prepararte mejor.":"用闪卡、模拟考和番茄钟更好地备考。","Lo que capturas sin fecha cae aquí para ordenarlo después.":"无日期的记录会先放在这里，之后再整理。","Objetivos grandes divididos en etapas y entregables.":"将大目标拆分为阶段和交付成果。","Tu avance, promedio y materias en números claros.":"用清晰的数据查看进度、平均分和科目。","Conceptos y definiciones para encontrarlos cuando los necesites.":"概念和定义，需要时随时查找。","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"这门课的状态：待办、考试、笔记和平均分。","Entregas y evaluaciones de esta materia, juntas y con fecha.":"这门课的作业和测评，集中显示并标注日期。","Tus notas de clase, solo de esta materia.":"你的课堂笔记，只属于这门课。","Temario, flashcards y práctica enfocada en esta materia.":"这门课的教学大纲、闪卡和专项练习。","Calificaciones por unidad, sin pesos que estorben.":"按单元显示成绩，没有繁琐的权重。","Enlaces, archivos y horario de esta materia en un solo lugar.":"这门课的链接、文件和课表都在一处。","El avance de tu actividad complementaria y sus créditos.":"你的课外活动进度和学分。","Guarda aquí las constancias que comprueban tu actividad.":"在这里保存证明你活动的证书。","Convocatorias y avisos importantes de tu actividad.":"你活动的重要通知和公告。","Los días y horas de esta actividad, siempre a la vista.":"这项活动的日期和时间，一目了然。","Clases":"课程","Flashcards":"闪卡","Pomodoro":"番茄钟","Captura rápida":"快速记录","Próximo":"即将到来","Recursos":"资源","Buscar":"搜索","Calendario":"日历"},"ja":{"Guía rápida":"クイックガイド","Entendido":"わかりました","Cerrar guía":"ガイドを閉じる","Aquí ves lo importante de hoy y capturas pendientes en segundos.":"今日の大事なことを確認し、数秒でやることを記録できます。","Todas las materias de este semestre, cada una con lo suyo separado.":"今学期の全科目を、科目ごとに分けて管理できます。","Clases, tareas y exámenes por color, sin perder fechas.":"授業・課題・試験を色分けして、日程を見逃しません。","Flashcards, simulacros y Pomodoro para prepararte mejor.":"フラッシュカード、模擬試験、ポモドーロでしっかり対策できます。","Lo que capturas sin fecha cae aquí para ordenarlo después.":"日付なしで記録したものはここに入り、後で整理できます。","Objetivos grandes divididos en etapas y entregables.":"大きな目標を段階と成果物に分けます。","Tu avance, promedio y materias en números claros.":"進捗、平均、科目をわかりやすい数字で確認できます。","Conceptos y definiciones para encontrarlos cuando los necesites.":"概念と定義を、必要なときにすぐ見つけられます。","El estado de esta materia: pendientes, exámenes, apuntes y promedio.":"この科目の状況：やること、試験、ノート、平均。","Entregas y evaluaciones de esta materia, juntas y con fecha.":"この科目の提出物と評価を、日付付きでまとめて表示します。","Tus notas de clase, solo de esta materia.":"この科目だけの授業ノートです。","Temario, flashcards y práctica enfocada en esta materia.":"この科目のシラバス、フラッシュカード、集中練習です。","Calificaciones por unidad, sin pesos que estorben.":"単元ごとの成績。面倒な重み付けはありません。","Enlaces, archivos y horario de esta materia en un solo lugar.":"この科目のリンク、ファイル、時間割を一か所にまとめます。","El avance de tu actividad complementaria y sus créditos.":"課外活動の進捗と単位です。","Guarda aquí las constancias que comprueban tu actividad.":"活動を証明する証明書をここに保存します。","Convocatorias y avisos importantes de tu actividad.":"活動の募集と重要なお知らせです。","Los días y horas de esta actividad, siempre a la vista.":"この活動の曜日と時間をいつでも確認できます。","Clases":"授業","Flashcards":"フラッシュカード","Pomodoro":"ポモドーロ","Captura rápida":"クイック記録","Próximo":"次の予定","Recursos":"リソース","Buscar":"検索","Calendario":"カレンダー"}};
if(typeof I18N_PHRASES_ALL!=='undefined')for(const _l in SECTION_GUIDE_I18N)Object.assign(I18N_PHRASES_ALL[_l]||(I18N_PHRASES_ALL[_l]={}),SECTION_GUIDE_I18N[_l]);
const NOTE_EDITOR_I18N={"en": {"Guardado automático": "Autosaved", "Vista": "Preview", "Editar": "Edit", "Más opciones": "More options", "Formato del apunte": "Note formatting", "Título": "Title", "Párrafo": "Paragraph", "Negrita": "Bold", "Cursiva": "Italic", "Lista con viñetas": "Bulleted list", "Lista numerada": "Numbered list", "Resaltado": "Highlight", "Nota destacada": "Highlighted note", "Repaso oculto": "Hidden review", "Papel": "Paper", "Blanco": "Blank", "Líneas": "Lines", "Cuadrícula": "Grid", "Puntos": "Dots", "Ancho": "Width", "Zoom": "Zoom", "Alejar": "Zoom out", "Acercar": "Zoom in", "Letra": "Font", "Letra más chica": "Smaller font", "Letra más grande": "Larger font", "Empieza a escribir tu apunte…": "Start writing your note…", "Color rojo": "Red color", "Color azul": "Blue color", "Color verde": "Green color", "Color morado": "Purple color", "Color naranja": "Orange color", "Color rosa": "Pink color"}, "pt": {"Guardado automático": "Salvo automaticamente", "Vista": "Visualizar", "Editar": "Editar", "Más opciones": "Mais opções", "Formato del apunte": "Formatação da anotação", "Título": "Título", "Párrafo": "Parágrafo", "Negrita": "Negrito", "Cursiva": "Itálico", "Lista con viñetas": "Lista com marcadores", "Lista numerada": "Lista numerada", "Resaltado": "Destaque", "Nota destacada": "Nota destacada", "Repaso oculto": "Revisão oculta", "Papel": "Papel", "Blanco": "Em branco", "Líneas": "Linhas", "Cuadrícula": "Grade", "Puntos": "Pontos", "Ancho": "Largura", "Zoom": "Zoom", "Alejar": "Afastar", "Acercar": "Aproximar", "Letra": "Fonte", "Letra más chica": "Fonte menor", "Letra más grande": "Fonte maior", "Empieza a escribir tu apunte…": "Comece a escrever sua anotação…", "Color rojo": "Cor vermelha", "Color azul": "Cor azul", "Color verde": "Cor verde", "Color morado": "Cor roxa", "Color naranja": "Cor laranja", "Color rosa": "Cor rosa"}, "fr": {"Guardado automático": "Enregistrement auto", "Vista": "Aperçu", "Editar": "Modifier", "Más opciones": "Plus d'options", "Formato del apunte": "Mise en forme", "Título": "Titre", "Párrafo": "Paragraphe", "Negrita": "Gras", "Cursiva": "Italique", "Lista con viñetas": "Liste à puces", "Lista numerada": "Liste numérotée", "Resaltado": "Surlignage", "Nota destacada": "Note mise en avant", "Repaso oculto": "Révision cachée", "Papel": "Papier", "Blanco": "Blanc", "Líneas": "Lignes", "Cuadrícula": "Quadrillage", "Puntos": "Points", "Ancho": "Largeur", "Zoom": "Zoom", "Alejar": "Zoom arrière", "Acercar": "Zoom avant", "Letra": "Police", "Letra más chica": "Police plus petite", "Letra más grande": "Police plus grande", "Empieza a escribir tu apunte…": "Commence à écrire ta note…", "Color rojo": "Couleur rouge", "Color azul": "Couleur bleue", "Color verde": "Couleur verte", "Color morado": "Couleur violette", "Color naranja": "Couleur orange", "Color rosa": "Couleur rose"}, "de": {"Guardado automático": "Automatisch gespeichert", "Vista": "Vorschau", "Editar": "Bearbeiten", "Más opciones": "Weitere Optionen", "Formato del apunte": "Notizformat", "Título": "Titel", "Párrafo": "Absatz", "Negrita": "Fett", "Cursiva": "Kursiv", "Lista con viñetas": "Aufzählung", "Lista numerada": "Nummerierte Liste", "Resaltado": "Markierung", "Nota destacada": "Hervorgehobene Notiz", "Repaso oculto": "Versteckte Wiederholung", "Papel": "Papier", "Blanco": "Leer", "Líneas": "Linien", "Cuadrícula": "Raster", "Puntos": "Punkte", "Ancho": "Breite", "Zoom": "Zoom", "Alejar": "Verkleinern", "Acercar": "Vergrößern", "Letra": "Schrift", "Letra más chica": "Kleinere Schrift", "Letra más grande": "Größere Schrift", "Empieza a escribir tu apunte…": "Beginne deine Notiz…", "Color rojo": "Farbe Rot", "Color azul": "Farbe Blau", "Color verde": "Farbe Grün", "Color morado": "Farbe Lila", "Color naranja": "Farbe Orange", "Color rosa": "Farbe Rosa"}, "it": {"Guardado automático": "Salvataggio automatico", "Vista": "Anteprima", "Editar": "Modifica", "Más opciones": "Altre opzioni", "Formato del apunte": "Formato appunto", "Título": "Titolo", "Párrafo": "Paragrafo", "Negrita": "Grassetto", "Cursiva": "Corsivo", "Lista con viñetas": "Elenco puntato", "Lista numerada": "Elenco numerato", "Resaltado": "Evidenziato", "Nota destacada": "Nota in evidenza", "Repaso oculto": "Ripasso nascosto", "Papel": "Carta", "Blanco": "Bianco", "Líneas": "Righe", "Cuadrícula": "Griglia", "Puntos": "Punti", "Ancho": "Larghezza", "Zoom": "Zoom", "Alejar": "Riduci", "Acercar": "Ingrandisci", "Letra": "Carattere", "Letra más chica": "Carattere più piccolo", "Letra más grande": "Carattere più grande", "Empieza a escribir tu apunte…": "Inizia a scrivere l'appunto…", "Color rojo": "Colore rosso", "Color azul": "Colore blu", "Color verde": "Colore verde", "Color morado": "Colore viola", "Color naranja": "Colore arancione", "Color rosa": "Colore rosa"}, "nl": {"Guardado automático": "Automatisch opgeslagen", "Vista": "Voorbeeld", "Editar": "Bewerken", "Más opciones": "Meer opties", "Formato del apunte": "Notitieopmaak", "Título": "Titel", "Párrafo": "Alinea", "Negrita": "Vet", "Cursiva": "Cursief", "Lista con viñetas": "Opsomming", "Lista numerada": "Genummerde lijst", "Resaltado": "Markering", "Nota destacada": "Uitgelichte notitie", "Repaso oculto": "Verborgen herhaling", "Papel": "Papier", "Blanco": "Blanco", "Líneas": "Lijnen", "Cuadrícula": "Raster", "Puntos": "Stippen", "Ancho": "Breedte", "Zoom": "Zoom", "Alejar": "Uitzoomen", "Acercar": "Inzoomen", "Letra": "Lettertype", "Letra más chica": "Kleiner lettertype", "Letra más grande": "Groter lettertype", "Empieza a escribir tu apunte…": "Begin je notitie…", "Color rojo": "Kleur rood", "Color azul": "Kleur blauw", "Color verde": "Kleur groen", "Color morado": "Kleur paars", "Color naranja": "Kleur oranje", "Color rosa": "Kleur roze"}, "zh": {"Guardado automático": "自动保存", "Vista": "预览", "Editar": "编辑", "Más opciones": "更多选项", "Formato del apunte": "笔记格式", "Título": "标题", "Párrafo": "段落", "Negrita": "粗体", "Cursiva": "斜体", "Lista con viñetas": "项目符号列表", "Lista numerada": "编号列表", "Resaltado": "高亮", "Nota destacada": "重点笔记", "Repaso oculto": "隐藏复习", "Papel": "纸张", "Blanco": "空白", "Líneas": "横线", "Cuadrícula": "网格", "Puntos": "点阵", "Ancho": "宽度", "Zoom": "缩放", "Alejar": "缩小", "Acercar": "放大", "Letra": "字体", "Letra más chica": "减小字体", "Letra más grande": "增大字体", "Empieza a escribir tu apunte…": "开始写笔记…", "Color rojo": "红色", "Color azul": "蓝色", "Color verde": "绿色", "Color morado": "紫色", "Color naranja": "橙色", "Color rosa": "粉色"}, "ja": {"Guardado automático": "自動保存", "Vista": "プレビュー", "Editar": "編集", "Más opciones": "その他のオプション", "Formato del apunte": "ノートの書式", "Título": "タイトル", "Párrafo": "段落", "Negrita": "太字", "Cursiva": "斜体", "Lista con viñetas": "箇条書き", "Lista numerada": "番号付きリスト", "Resaltado": "ハイライト", "Nota destacada": "強調メモ", "Repaso oculto": "隠れた復習", "Papel": "用紙", "Blanco": "白紙", "Líneas": "罫線", "Cuadrícula": "方眼", "Puntos": "ドット", "Ancho": "幅", "Zoom": "ズーム", "Alejar": "縮小", "Acercar": "拡大", "Letra": "文字", "Letra más chica": "文字を小さく", "Letra más grande": "文字を大きく", "Empieza a escribir tu apunte…": "ノートを書き始めよう…", "Color rojo": "赤色", "Color azul": "青色", "Color verde": "緑色", "Color morado": "紫色", "Color naranja": "オレンジ色", "Color rosa": "ピンク色"}};
if(typeof I18N_PHRASES_ALL!=='undefined')for(const _l in NOTE_EDITOR_I18N)Object.assign(I18N_PHRASES_ALL[_l]||(I18N_PHRASES_ALL[_l]={}),NOTE_EDITOR_I18N[_l]);
function sectionGuideKey(){
  if(view.page==='subject'){
    const tab=(typeof V23_TAB_REDIRECT!=='undefined'&&V23_TAB_REDIRECT[view.tab]&&view.tab!=='horario')?V23_TAB_REDIRECT[view.tab]:view.tab;
    return SECTION_GUIDES['subject-'+tab]?'subject-'+tab:'subject-resumen';
  }
  return SECTION_GUIDES[view.page]?view.page:null;
}
function sectionGuidesSeen(){
  try{const v=JSON.parse(localStorage.getItem(SECTION_GUIDE_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch(e){return{}}
}
function insertSectionGuide(){
  const host=$('view');if(!host||!host.querySelector)return;
  /* No competir con la bienvenida: hasta que se vea/cierre, nada. */
  let welcomed=null;try{welcomed=localStorage.getItem(WELCOME_KEY)}catch(e){}
  const welcome=$('welcomeDlg');
  if(!welcomed||(welcome&&welcome.open))return;
  const key=sectionGuideKey();if(!key||sectionGuidesSeen()[key])return;
  if(host.querySelector('.section-guide[data-guide="'+key+'"]'))return;
  const g=SECTION_GUIDES[key];
  const el=document.createElement('section');
  el.className='section-guide';el.dataset.guide=key;
  el.setAttribute('aria-label','Guía rápida');
  el.innerHTML='<div class="section-guide-ico" aria-hidden="true">'+esc(g.icon)+'</div>'+
    '<div class="section-guide-copy"><span class="section-guide-kicker">Guía rápida</span>'+
    '<h2>'+esc(g.title)+'</h2><p>'+esc(g.body)+'</p>'+
    '<div class="section-guide-points">'+g.points.map(x=>'<span>✓ '+esc(x)+'</span>').join('')+'</div></div>'+
    '<div class="section-guide-actions"><button type="button" class="primary small" onclick="dismissSectionGuide(\''+key+'\')">Entendido</button>'+
    '<button type="button" class="icon-btn ghost section-guide-x" aria-label="Cerrar guía" onclick="dismissSectionGuide(\''+key+'\')">✕</button></div>';
  const anchor=host.querySelector('.tabs')||host.querySelector('.page-head')||host.querySelector('.subject-header');
  if(anchor&&anchor.parentNode===host)anchor.after(el);else host.prepend(el);
}
function dismissSectionGuide(key){
  const seen=sectionGuidesSeen();seen[key]=1;
  try{localStorage.setItem(SECTION_GUIDE_KEY,JSON.stringify(seen))}catch(e){}
  const el=document.querySelector('.section-guide[data-guide="'+key+'"]');
  if(!el)return;
  el.classList.add('section-guide-out');
  setTimeout(()=>{if(el.parentNode)el.remove()},240);
}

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

/* Fase A/A.1 · Arranque seguro.
   Comparación determinista: si algún candidato válido tiene datos, un
   vacío nunca gana aunque su updatedAt sea más reciente. Entre candidatos
   con datos gana updatedAt más reciente; empate: portátil > local >
   IndexedDB. Sync/guardado vinculado esperan a setBootReady(). Si local
   está corrupto y no hay candidato válido, recuperación sin guardar encima. */
function bootCandidate(source,raw){
  if(!raw||typeof raw!=='object')return{source,valid:false,data:null,updatedAt:'',hasData:false};
  try{
    const data=validateImport(JSON.parse(JSON.stringify(raw)));
    return{source,valid:true,data,updatedAt:String((data.meta&&data.meta.updatedAt)||''),hasData:UniPure.bootHasData(data)}; /* A.1: updatedAt no cuenta como datos */
  }catch(e){return{source,valid:false,data:null,updatedAt:'',hasData:false}}
}
function bootShowRecovery(){
  document.body.classList.add('booting');
  const t=$('bootRecoveryText'),label=$('bootImportLabel');
  if(t)t.textContent='No pude recuperar una copia válida de tus datos. No borré nada. Importa un respaldo JSON para continuar.';
  if(label)label.hidden=false;
}
let _bootFinished=false;
function finishBoot(){
  /* A.1: inicialización única, igual en arranque normal e importación
     en recuperación. Listeners de confirmación una sola vez. */
  if(_bootFinished)return;_bootFinished=true;
  document.body.classList.remove('booting');
  render();maybeWelcome();mascotShow();updateAIStatus();
  if($('v25ConfirmOk'))$('v25ConfirmOk').onclick=()=>_v25ConfirmDone(true);
  if($('v25ConfirmCancel'))$('v25ConfirmCancel').onclick=()=>_v25ConfirmDone(false);
  const dlg=$('v25ConfirmDlg');
  if(dlg&&typeof dlg.addEventListener==='function'&&!dlg.dataset.bootWired){
    dlg.dataset.bootWired='1';
    dlg.addEventListener('cancel',()=>_v25ConfirmDone(false));
  }
  if(typeof renderSyncState==='function')renderSyncState();
  _v25BackupsReady.then(()=>autoDailyBackup());
  setBootReady(); /* recién ahora sync/guardado vinculado */
}
async function bootImportBackup(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  try{
    const parsed=JSON.parse(await f.text());
    let raw=parsed;
    if(parsed&&parsed.unisoSync===1){
      const env=UniPure.parseSyncFile(parsed);
      if(!env||!env.hashOk)throw new Error('huella de sincronización no coincide');
      raw=env.data;
    }
    db=validateImport(raw,true,f.size);
    lastSaved=JSON.stringify(db);rawSave(true);
    finishBoot();
  }catch(e){
    const t=$('bootRecoveryText');if(t)t.textContent='Ese respaldo no es válido o su huella no coincide; tus copias dañadas siguen intactas. Prueba con otro JSON.';
  }
}
async function bootUniSO(){
  let idbRaw=null;
  try{idbRaw=await idbState('get')}catch(e){idbRaw=null}
  const localInfo=window.__UNISO_BOOT_LOCAL__||{exists:false,corrupt:false};
  const candidates=[
    bootCandidate('local',localInfo.corrupt?null:(window.__UNISO_BOOT_LOCAL_DATA__||db)),
    bootCandidate('portable',window.__PORTABLE_STATE__||null),
    bootCandidate('indexeddb',idbRaw)
  ];
  const chosen=UniPure.chooseBootCandidate(candidates);
  if(localInfo.corrupt&&!chosen){bootShowRecovery();return}
  if(chosen){
    db=chosen.data;
    db.settings=db.settings||fresh().settings;
    if(!['dark','light'].includes(db.settings.theme))db.settings.theme='light';
    lastSaved=JSON.stringify(db);
    rawSave(true); /* repara con el ganador; vacío nunca pisa datos (A.1) */
  }
  finishBoot();
}
bootUniSO();

/* =====================================================================
   PWA instalable: manifest + service worker (sin botón en el menú).
   Solo en HTTPS público: en localhost, Live Server (red local) y file://
   no se registra nada, para no cambiar el flujo de pruebas en VS Code.
   ===================================================================== */
function pwaInstallable(){
  return typeof window!=='undefined'&&!window.__PORTABLE_STATE__&&window.location&&window.location.protocol==='https:'&&'serviceWorker' in navigator;
}
if(typeof window!=='undefined'&&window.addEventListener){
  if(pwaInstallable()){
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('sw.js').catch(()=>{});
    });
  }
}
