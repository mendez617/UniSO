/* =====================================================================
   UniSO v19 (sobre v18, esquema 6 intacto): calendario fiel, temas,
   inicio en 4 niveles, materia en 6 pestañas, sin mascota flotante.
   Datos intactos: solo se agrega settings.colorTheme (aditivo).
   ===================================================================== */
const V19_THEMES=[
  ['original','Original','',['#111113','#f4f4f5','#8e8e98']],
  ['grafito-azul','Grafito azul','',['#2b3442','#1c6fc4','#dbeafe']],
  ['oceano','Océano','',['#0b2e35','#0e7c86','#d3f0f2']],
  ['salvia','Salvia','',['#3f4f3f','#5d8a5a','#e3efe0']],
  ['menta','Menta','',['#173a2e','#1f9d74','#d9f4e7']],
  ['ambar','Ámbar','',['#54422a','#b97d26','#f7e8c8']],
  ['coral','Coral','',['#4a241c','#d95d43','#ffe3d9']],
  ['rosa','Rosa','',['#472233','#c2517d','#fbe0ea']],
  ['lavanda','Lavanda','',['#48406a','#7c63c4','#e9e2fb']],
  ['ciruela','Ciruela','',['#3a1f3d','#8e44ad','#f0ddf7']]];
function v19ColorTheme(){const v=db.settings&&db.settings.colorTheme;return V19_THEMES.some(t=>t[0]===v)?v:'original'}
function setColorTheme(name){
  if(!V19_THEMES.some(t=>t[0]===name))name='original';
  db.settings.colorTheme=name;save();applyChrome();v19PaintThemePicker();
}
function v19PaintThemePicker(){
  const box=$('themePicker');if(!box||!box.querySelectorAll)return;
  box.querySelectorAll('[data-theme-opt]').forEach(b=>{
    const on=b.dataset.themeOpt===v19ColorTheme();
    b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');
  });
}
const capFirst=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
function v19DateNatural(d){
  return capFirst(d.toLocaleDateString(appLocale(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
}
/* Fuente única de números: Inicio, Materias, Calendario y materia. */
function v19Metrics(){
  const pend=db.tasks.filter(x=>inSem(x)&&!x.done);
  const examsUp=upcomingList(db.exams.filter(inSem));
  const avg=subjectAvg(db.grades.filter(inSem));
  return{subjects:subs().length,pending:pend.length,overdue:overdueList(pend).length,
    exams:examsUp.length,avg,avgTxt:avg===null?'—':avg.toFixed(1)};
}
function v19SubjectMetrics(s){
  const pend=db.tasks.filter(x=>x.subjectId===s.id&&!x.done);
  const examsUp=upcomingList(db.exams.filter(x=>x.subjectId===s.id));
  const avg=avgOf(db.grades.filter(g=>g.subjectId===s.id));
  return{pending:pend.length,exams:examsUp.length,
    notes:db.notes.filter(n=>n.subjectId===s.id).length,
    avg,avgTxt:avg===null?'—':avg.toFixed(1)};
}
/* Sin mascota flotante: solo el botón Asistente. */
mascotShow=function(){};mascotNext=function(){};mascotHide=function(){};
function applyNovaVisibility(){const m=$('mascot');if(m)m.style.display='none'}
function setNovaEnabled(v){db.settings.novaEnabled=!!v;save();applyNovaVisibility()}
function setNovaMuted(v){db.settings.novaMuted=!!v;save()}
/* Chrome con tema de color */
function applyChrome(){
  applyChromeV18();
  document.body.dataset.colorTheme=v19ColorTheme();
}
/* Ajustes: selector de temas + volver al original en un clic */
function openSettings(){
  $('setTitle').value=db.settings.title;const _sn=$('setName');if(_sn)_sn.value=db.settings.name||'';$('setPass').value=db.settings.pass||70;
  $('setTheme').value=db.settings.theme||'light';
  $('setFontSel').value=db.settings.font||'sistema';
  const _sl=$('setLanguage');if(_sl)_sl.value=db.settings.language||'es';
  if(typeof applyLanguage==='function')applyLanguage();
  $('setAiExternal').checked=!!db.settings.aiExternal;
  renderBackupHistory();renderStorageInfo();renderIntegrityInfo();renderSyncState();
  $('backupInfo').textContent=db.meta&&db.meta.lastBackup?'Último respaldo: '+new Date(db.meta.lastBackup).toLocaleString(appLocale()):'Aún no has descargado un respaldo.';
  $('netInfo').textContent=navigator.onLine?'Estado: en línea.':'Estado: sin conexión (funcionamiento local activo).';
  v19PaintThemePicker();
  document.querySelectorAll('#settingsDlg .settings-advanced').forEach(d=>{d.open=false});
  $('settingsDlg').showModal();
  $('settingsDlg').scrollTop=0;
}
function saveSettings(){
  const pass=Number($('setPass').value);
  if(!Number.isFinite(pass)||pass<0||pass>100)return alert('La calificación mínima debe estar entre 0 y 100.');
  db.settings.title=$('setTitle').value.trim().replace(/\s+/g,' ').slice(0,10).trim()||'UniSO';
  const _sn2=$('setName');if(_sn2)db.settings.name=_sn2.value.trim().replace(/\s+/g,' ').slice(0,30);
  db.settings.pass=pass;
  db.settings.theme=$('setTheme').value;
  db.settings.font=$('setFontSel').value;
  const _sl2=$('setLanguage');if(_sl2&&_sl2.value)db.settings.language=_sl2.value;
  delete db.settings.endpoint;delete db.settings.endpointToken;
  db.settings.aiExternal=$('setAiExternal').checked;
  if(!V19_THEMES.some(t=>t[0]===db.settings.colorTheme))db.settings.colorTheme='original';
  $('settingsDlg').close();save();render();updateAIStatus();
}
/* Más ajustes: un solo acceso; abre Ajustes normal, desde arriba. */
function openMoreSettings(){openSettings()}
/* ---------- Inicio en 4 niveles, sin accesos rápidos duplicados ---------- */
function v19NextClass(){
  const st=classStatus();
  if(st.cur||st.next)return{cur:st.cur,next:st.next,dayLabel:'hoy'};
  const days=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  for(let i=1;i<=7;i++){
    const d=new Date();d.setDate(d.getDate()+i);
    const cs=db.classes.filter(x=>inSem(x)&&norm(x.day)===norm(days[d.getDay()]))
      .sort((a,b)=>String(a.start).localeCompare(String(b.start)));
    if(cs.length)return{cur:null,next:cs[0],dayLabel:i===1?'mañana':days[d.getDay()].toLowerCase()};
  }
  return{cur:null,next:null,dayLabel:''};
}
function homeScheduleHtml(){
  const todayName=DAY_NAMES[new Date().getDay()];
  const today=db.classes.filter(inSem).filter(c=>norm(c.day)===norm(todayName))
    .slice().sort((a,b)=>String(a.start||'').localeCompare(String(b.start||'')));
  const hoy=today.length
    ?'Horario de hoy: '+today.length+(today.length===1?' clase':' clases')+' · primera '+esc(today[0].start||'')+(today[0].end?'–'+esc(today[0].end):'')
    :'Horario de hoy: sin clases.';
  return `<section class="home-schedule home-level" aria-label="Horario semanal">
    <div class="section-head"><div><h2>Horario semanal</h2><p class="meta" style="margin:2px 0 0">${hoy}</p></div>
    <button class="small" onclick="goCalendar()">Calendario →</button></div>
    ${scheduleGrid(db.classes.filter(inSem))}
  </section>`;
}

function renderHome(){
  const now=new Date(),hour=now.getHours();
  const greet=hour<12?'Buenos días':hour<19?'Buenas tardes':'Buenas noches';
  const m=v19Metrics();
  const todayIso=isoDay(now);
  const todayItems=calendarItemsFor(todayIso,{ignoreFilters:true});
  const upTasks=upcomingList(db.tasks.filter(x=>inSem(x)&&!x.done));
  const upExams=upcomingList(db.exams.filter(inSem));
  const upcoming=[...upTasks.map(x=>({x,k:'Entrega'})),...upExams.map(x=>({x,k:'Examen'}))]
    .sort((a,b)=>a.x.date.localeCompare(b.x.date)).slice(0,3);
  const nc=v19NextClass();
  const nowTitle=nc.cur?'En clase: '+esc(subName(nc.cur.subjectId))
    :nc.next?'Siguiente clase: '+esc(subName(nc.next.subjectId)):'Sin clases próximas';
  const nowSub=nc.cur?esc(nc.cur.start)+'–'+esc(nc.cur.end)+(nc.cur.room?' · Salón '+esc(nc.cur.room):'')
    :nc.next?capFirst(nc.dayLabel)+' · '+esc(nc.next.start)+(nc.next.end?'–'+esc(nc.next.end):'')+(nc.next.room?' · Salón '+esc(nc.next.room):'')
    :esc(v22NoClassCause().cause);
  const totalCr=subs().reduce((a,s)=>a+Number(s.credits||0),0);
  const doneCr=subs().filter(s=>s.state==='Terminada').reduce((a,s)=>a+Number(s.credits||0),0);
  const cursCr=subs().filter(s=>s.state==='Cursando').reduce((a,s)=>a+Number(s.credits||0),0);
  const crPct=totalCr?Math.round(doneCr/totalCr*100):0;
  const allTasks=db.tasks.filter(inSem),doneTasks=allTasks.filter(x=>x.done).length;
  const taskPct=allTasks.length?Math.round(doneTasks/allTasks.length*100):0;
  $('view').innerHTML=`
    <div class="page-head home-level">
      <div><span class="eyebrow">${esc(v19DateNatural(now))}</span>
      <h1>${greet}${db.settings.name?', '+esc(db.settings.name):''}</h1>
      <p class="page-sub">${m.overdue?m.overdue+' vencida(s) por atender · ':''}${m.pending} tarea(s) pendiente(s) · ${m.exams} examen(es) próximo(s)</p></div>
    </div>
    <form class="capture-bar home-level" onsubmit="event.preventDefault();captureInbox('dashCapture')">
      <input id="dashCapture" placeholder="Captura rápida: entregar reporte de POO mañana" aria-label="Captura rápida">
      <button class="primary" type="submit">Guardar</button>
    </form>
    ${v22ActivationHtml()}
    <section class="home-now home-level" aria-label="Ahora">
      <div><span class="eyebrow">Ahora</span><strong>${nowTitle}</strong><div class="meta">${nowSub}</div></div>
      <div class="row">${nc.cur||nc.next?'':v22NoClassCause().action}<button class="primary" onclick="openFocus()">Enfoque · Pomodoro</button></div>
    </section>
    <div class="home-metrics home-level" aria-label="Resumen en números">
      <button class="stat" style="text-align:left" onclick="goSubjects()"><b>${m.subjects}</b><span>Materias</span></button>
      <button class="stat" style="text-align:left" onclick="v22OpenList('tasks')" aria-label="Abrir lista de tareas pendientes"><b>${m.pending}</b><span>Tareas pendientes${m.overdue?' · '+m.overdue+' vencidas':''}</span></button>
      <button class="stat" style="text-align:left" onclick="v22OpenList('exams')" aria-label="Abrir lista de exámenes próximos"><b>${m.exams}</b><span>Exámenes próximos</span></button>
      <button class="stat" style="text-align:left" onclick="goSubjects()"><b>${m.avgTxt}</b><span>Promedio</span></button>
    </div>
    <div class="home-grid home-level">
      <section class="dash-card" aria-label="Agenda de hoy">
        <h2>Agenda de hoy</h2>
        ${todayItems.length?todayItems.slice(0,5).map(i=>dashLine(esc(i.title),esc((i.allDay?'Todo el día':i.start+(i.end?'–'+i.end:''))+' · '+i.meta),i.onclick)).join('')
          :'<p class="meta">Nada programado hoy.</p>'}
        <button class="small" style="margin-top:10px" onclick="goCalendar()">Ver calendario →</button>
      </section>
      <section class="dash-card" aria-label="Próximas entregas y exámenes">
        <h2>Próximas entregas y exámenes</h2>
        ${upcoming.length?upcoming.map(o=>dashLine(esc(o.k+': '+o.x.name),esc(subName(o.x.subjectId))+' · '+when(o.x.date),
            o.k==='Examen'?`calDetailOpen('examen','exams','${o.x.id}')`:`calDetailOpen('tarea','tasks','${o.x.id}')`)).join('')
          :'<p class="meta">Nada programado con fecha.</p>'}
      </section>
      <section class="dash-card" aria-label="Progreso y créditos">
        <h2>Progreso</h2>
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="meta">Créditos</span>
        <span class="meta">${doneCr} aprobados · ${cursCr} cursando · ${totalCr} totales (${crPct}%)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${crPct}%"></div></div>
        <div style="display:flex;justify-content:space-between;gap:10px;margin-top:10px"><span class="meta">Tareas completadas</span>
        <span class="meta">${doneTasks}/${allTasks.length} (${taskPct}%)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${taskPct}%"></div></div>
      </section>
      ${v22NoDateHtml()}
    </div>
    ${homeScheduleHtml()}`;
}
/* ---------- Calendario v19 ---------- */
CAL_CATS[0][1]='Clases';CAL_CATS[1][1]='Tareas';CAL_CATS[2][1]='Exámenes';
CAL_CATS[3][1]='Estudio';CAL_CATS[4][1]='Institucional';
function calendarItemsFor(dateIso,opts){
  opts=opts||{};
  const vis=(cat,subjectId)=>opts.ignoreFilters?true:calVisible(cat,subjectId);
  const items=[],dow=DAY_NAMES[parseDay(dateIso).getDay()];
  if(opts.includeClasses!==false)
    db.classes.filter(inSem).filter(c=>norm(c.day)===norm(dow)&&vis('clase',c.subjectId)).forEach(c=>items.push({
      cat:'clase',kind:'classes',id:c.id,subjectId:c.subjectId,title:subName(c.subjectId),
      start:c.start||'',end:c.end||'',allDay:!c.start,
      meta:'Clase'+(c.room?' · Salón '+c.room:''),
      onclick:`calDetailOpen('clase','classes','${c.id}')`}));
  db.tasks.filter(inSem).filter(x=>x.date===dateIso&&vis('tarea',x.subjectId)).forEach(x=>items.push({
    cat:'tarea',kind:'tasks',id:x.id,subjectId:x.subjectId,title:x.name,start:x.time||'',end:x.endTime||'',
    allDay:!x.time,done:!!x.done,meta:'Entrega · '+subName(x.subjectId)+(x.done?' · completada':''),
    onclick:`calDetailOpen('tarea','tasks','${x.id}')`}));
  (db.projects||[]).filter(pr=>f4InSem(pr)&&pr.dueDate===dateIso&&pr.status!=='completado'&&vis('tarea',pr.subjectId)).forEach(pr=>items.push({
    cat:'tarea',kind:'proyecto',id:pr.id,subjectId:pr.subjectId,title:pr.title,start:'',end:'',allDay:true,
    meta:'Entrega de proyecto'+(pr.subjectId?' · '+subName(pr.subjectId):'')+' · '+UniPure.projectProgress(pr)+'%',
    onclick:`calDetailOpen('tarea','projects','${pr.id}')`}));
  (db.projects||[]).filter(pr=>f4InSem(pr)).forEach(pr=>(pr.deliverables||[])
    .filter(d=>d.dueDate===dateIso&&vis('tarea',pr.subjectId)).forEach(d=>items.push({
      cat:'tarea',kind:'entregable',id:pr.id,subjectId:pr.subjectId,title:d.title,start:'',end:'',allDay:true,done:!!d.done,
      meta:'Entregable de '+pr.title,onclick:`calDetailOpen('tarea','projects','${pr.id}')`})));
  db.exams.filter(inSem).filter(x=>x.date===dateIso&&vis('examen',x.subjectId)).forEach(x=>{
    const n=daysUntil(x.date);
    items.push({cat:'examen',kind:'exams',id:x.id,subjectId:x.subjectId,title:x.name,start:x.time||'',end:x.endTime||'',
      allDay:!x.time,meta:'Examen · '+subName(x.subjectId)+(n===0?' · ¡hoy!':n===1?' · mañana':n>1?' · en '+n+' días':''),
      onclick:`calDetailOpen('examen','exams','${x.id}')`})});
  (db.events||[]).filter(e=>e.date===dateIso&&inSemLoose(e)).forEach(e=>{
    /* Coherencia: estudio y recordatorio nunca son institucionales. */
    const cat=e.kind==='evento'?'institucional':'estudio';
    if(!vis(cat,e.subjectId))return;
    items.push({cat,kind:'events',id:e.id,subjectId:e.subjectId||null,title:e.title,start:e.time||'',end:e.endTime||'',
      allDay:!e.time,done:!!e.done,
      meta:(e.kind==='estudio'?'Bloque de estudio':e.kind==='recordatorio'?'Recordatorio':'Evento institucional')
        +(e.subjectId?' · '+subName(e.subjectId):''),
      onclick:`calDetailOpen('${cat}','events','${e.id}')`})});
  return items.sort((x,y)=>((x.allDay?0:1)-(y.allDay?0:1))||String(x.start||'99').localeCompare(String(y.start||'99'))||x.title.localeCompare(y.title));
}
function calMiniHtml(){
  const cur=parseDay(ui.calCursor),today=isoDay(new Date());
  const first=new Date(cur.getFullYear(),cur.getMonth(),1);
  const start=addDays(isoDay(first),-((first.getDay()+6)%7));
  const cells=Array.from({length:42},(_,i)=>{
    const d=addDays(start,i),dt=parseDay(d);
    const has=calendarItemsFor(d).length>0;
    return `<button type="button" class="${dt.getMonth()!==cur.getMonth()?'other':''} ${d===today?'today':''} ${d===ui.calCursor?'sel':''}"
      onclick="ui.calCursor='${d}';render()" aria-label="${d}">${dt.getDate()}${has?'<span class="mc-dot"></span>':''}</button>`;
  }).join('');
  return `<div class="card-box"><strong>${esc(capFirst(cur.toLocaleDateString(appLocale(),{month:'long',year:'numeric'})))}</strong>
    <div class="mini-cal" style="margin-top:8px">${['L','M','X','J','V','S','D'].map(d=>`<span class="mc-dow">${d}</span>`).join('')}${cells}</div></div>`;
}
function calUpcomingHtml(){
  const today=isoDay(new Date());
  const rows=[];
  for(let i=0;i<7;i++){
    const d=addDays(today,i);
    calendarItemsFor(d).forEach(x=>rows.push({d,x}));
  }
  const rank={examen:0,tarea:1,clase:2,estudio:3,institucional:4};
  const list=rows.filter(r=>!r.x.done)
    .sort((a,b)=>a.d.localeCompare(b.d)||((rank[a.x.cat]??5)-(rank[b.x.cat]??5))
      ||String(a.x.start||'99').localeCompare(String(b.x.start||'99')))
    .slice(0,3);
  return `<div class="card-box"><strong>Próximo</strong>
    <div class="cal-upcoming" style="margin-top:10px">
    ${list.length?list.map(({d,x})=>`<button type="button" class="up-item ev ev-${x.cat} ${x.done?'done':''}" onclick="${x.onclick}">
      <span class="ev-title" style="font-weight:700">${esc(x.title)}</span>
      <span style="display:block;font-size:12px;opacity:.88">${d===today?'Hoy':esc(capFirst(parseDay(d).toLocaleDateString(appLocale(),{weekday:'short',day:'numeric',month:'short'})))}${x.allDay?' · Todo el día':' · '+esc(x.start)+(x.end?'–'+esc(x.end):'')} · ${esc(x.meta)}</span>
    </button>`).join(''):'<p class="meta" style="margin:0">Nada próximo esta semana con estos filtros.</p>'}
    </div></div>`;
}
function calSideHtml(){
  return `<aside class="cal-side" aria-label="Calendario lateral y filtros">
    ${calMiniHtml()}
    <div class="card-box cal-filters"><strong>Filtros</strong>
      <div style="margin-top:8px">${CAL_CATS.map(([cat,label])=>`
        <label><input type="checkbox" ${ui.calFilters[cat]!==false?'checked':''}
          onchange="ui.calFilters['${cat}']=this.checked;render()">
          <span class="cal-swatch ev ev-${cat}" aria-hidden="true"></span>${label}</label>`).join('')}
      </div>
      <label class="meta" for="calSubjectSel" style="display:block;margin-top:10px">Materia</label>
      <select id="calSubjectSel" style="width:100%" onchange="ui.calSubject=this.value;render()">
        <option value="">Todas las materias</option>
        ${subs().map(s=>`<option value="${s.id}" ${ui.calSubject===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}
      </select>
    </div>
    ${calUpcomingHtml()}
  </aside>`;
}
function calWeekHtml(){
  const cur=parseDay(ui.calCursor);
  const start=addDays(ui.calCursor,-((cur.getDay()+6)%7));
  const days=Array.from({length:7},(_,i)=>addDays(start,i));
  const today=isoDay(new Date());
  const perDay=days.map(d=>calendarItemsFor(d));
  const timed=perDay.flat().filter(x=>!x.allDay);
  let h0=7,h1=21;
  timed.forEach(x=>{const a=UniPure.mins(x.start),b=UniPure.mins(x.end||x.start);
    if(a!==null)h0=Math.min(h0,Math.floor(a/60));
    if(b!==null)h1=Math.max(h1,Math.ceil((b||a+60)/60))});
  const now=new Date(),nowMin=now.getHours()*60+now.getMinutes();
  if(days.includes(today)){h0=Math.min(h0,Math.floor(nowMin/60));h1=Math.max(h1,Math.ceil((nowMin+1)/60))}
  h0=Math.max(0,h0);h1=Math.min(24,Math.max(h1,h0+4));
  const H=52,totalH=(h1-h0)*H;
  const head=`<div class="week-head"></div>`+days.map(d=>{
    const dt=parseDay(d);
    return `<div class="week-head ${d===today?'today':''}">${esc(capFirst(dt.toLocaleDateString(appLocale(),{weekday:'short'})))}
      <span class="wd-num">${dt.getDate()}</span>${d===today?'<span>hoy</span>':''}</div>`}).join('');
  const allday=`<div class="week-allday-label">Todo el día</div>`+perDay.map(items=>
    `<div class="week-allday">${items.filter(x=>x.allDay).map(calPill).join('')}</div>`).join('');
  const hours=`<div class="week-hours" style="height:${totalH}px">${Array.from({length:h1-h0},(_,i)=>
    `<div class="week-hour-label">${String(h0+i).padStart(2,'0')}:00</div>`).join('')}</div>`;
  const cols=days.map((d,di)=>{
    const blocks=perDay[di].filter(x=>!x.allDay).map(x=>{
      const a=UniPure.mins(x.start);if(a===null)return'';
      let b=UniPure.mins(x.end);if(b===null||b<=a)b=a+60;
      const top=Math.max(0,(a-h0*60)/60*H),height=Math.max(30,(b-a)/60*H-3);
      const short=(b-a)<=45||height<48;
      return `<button type="button" class="week-ev ev ev-${x.cat} ${x.done?'done':''} ${short?'ev-short':'ev-long'}"
        style="top:${top}px;height:${height}px" onclick="${x.onclick}" title="${esc(x.title+' · '+x.start+(x.end?'–'+x.end:'')+' · '+x.meta)}">
        <span class="ev-title">${esc(x.title)}</span>
        ${short?'':`<span class="ev-meta">${esc(x.start)}${x.end?'–'+esc(x.end):''} · ${esc(x.meta)}</span>`}
      </button>`}).join('');
    const nowLine=d===today&&nowMin>=h0*60&&nowMin<=h1*60
      ?`<div class="now-line" style="top:${(nowMin-h0*60)/60*H}px" aria-label="Hora actual"><span class="now-tag">${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}</span></div>`:'';
    return `<div class="week-day ${d===today?'today':''}" style="height:${totalH}px">${nowLine}${blocks}</div>`;
  }).join('');
  return `<div class="week-wrap" role="region" aria-label="Semana con cuadrícula de horas"><div class="week-grid">${head}${allday}${hours}${cols}</div></div>`;
}
function calDayHtml(){
  const items=calendarItemsFor(ui.calCursor);
  if(!items.length)return emptyState('Día libre','Sin clases, entregas, exámenes ni eventos este día con estos filtros.',
    `<button class="primary small" onclick="openEventDlg()">+ Evento / recordatorio</button>`);
  const today=isoDay(new Date()),now=new Date();
  const nowMin=now.getHours()*60+now.getMinutes();
  let nowInserted=false;
  const rows=items.map(x=>{
    let divider='';
    if(ui.calCursor===today&&!nowInserted&&!x.allDay&&UniPure.mins(x.start)!==null&&UniPure.mins(x.start)>nowMin){
      divider=`<div class="day-now" aria-label="Hora actual">Ahora · ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}</div>`;
      nowInserted=true;
    }
    return divider+`<button type="button" class="day-ev ev ev-${x.cat} ${x.done?'done':''}" onclick="${x.onclick}">
      <span class="ev-time">${x.allDay?'Todo el día':esc(x.start)+(x.end?'–'+esc(x.end):'')}</span>
      <span class="ev-body"><span class="ev-title">${esc(x.title)}</span>
      <span class="ev-meta" style="display:block">${esc(x.meta)}</span></span>
    </button>`;
  }).join('');
  const tail=ui.calCursor===today&&!nowInserted
    ?`<div class="day-now" aria-label="Hora actual">Ahora · ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}</div>`:'';
  return `<div class="day-list">${rows}${tail}</div>`;
}
function v19CalTitle(){
  const cur=parseDay(ui.calCursor);
  if(ui.calMode==='dia')return v19DateNatural(cur);
  if(ui.calMode==='semana'){
    const start=parseDay(addDays(ui.calCursor,-((cur.getDay()+6)%7)));
    return 'Semana del '+start.toLocaleDateString(appLocale(),{day:'numeric',month:'long',year:'numeric'});
  }
  return capFirst(cur.toLocaleDateString(appLocale(),{month:'long',year:'numeric'}));
}
function renderCalendar(){
  if(!ui.calFilters)ui.calFilters={clase:true,tarea:true,examen:true,estudio:true,institucional:true};
  const cur=parseDay(ui.calCursor);
  let body='';
  if(ui.calMode==='mes'){
    const first=new Date(cur.getFullYear(),cur.getMonth(),1);
    const start=addDays(isoDay(first),-((first.getDay()+6)%7));
    body='<div class="cal-grid">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=>`<div class="cal-dow">${d}</div>`).join('')
      +Array.from({length:42},(_,i)=>{const d=addDays(start,i);return calCell(d,parseDay(d).getMonth()!==cur.getMonth())}).join('')+'</div>'
      +'<p class="meta">El mes muestra entregas, exámenes, estudio y eventos; tus clases fijas se ven en Semana y Día.</p>';
  }else if(ui.calMode==='semana')body=calWeekHtml();
  else body=calDayHtml();
  const noDate=[...noDateList(db.tasks.filter(inSem).filter(x=>!x.done)).map(x=>({x,k:'Tarea sin fecha'})),
                ...noDateList(db.exams.filter(inSem)).map(x=>({x,k:'Examen sin fecha'}))];
  const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  $('view').innerHTML=`
    <div class="page-head"><div><h1>Calendario</h1>
    <p class="page-sub">${esc(v19CalTitle())}</p></div>
    <div class="row">
      <button onclick="openStudyBlockDlg()">+ Bloque de estudio</button>
      <button class="primary" onclick="openEventDlg()">+ Evento / recordatorio</button>
    </div></div>
    <div class="cal-layout">
      ${calSideHtml()}
      <div class="cal-main">
        <div class="cal-toolbar">
          <div class="row">
            <button onclick="calMove(-1)" aria-label="Anterior">←</button>
            <button onclick="ui.calCursor=isoDay(new Date());render()">Hoy</button>
            <button onclick="calMove(1)" aria-label="Siguiente">→</button>
            <select id="calMonthSel" aria-label="Mes" onchange="calGoMonthYear()">${months.map((m,i)=>`<option value="${i}" ${i===cur.getMonth()?'selected':''}>${m}</option>`).join('')}</select>
            <select id="calYearSel" aria-label="Año" onchange="calGoMonthYear()">${Array.from({length:9},(_,i)=>cur.getFullYear()-3+i).map(y=>`<option ${y===cur.getFullYear()?'selected':''}>${y}</option>`).join('')}</select>
          </div>
          <div class="filter-bar" style="margin:0" role="tablist" aria-label="Vista del calendario">
            ${[['semana','Semana'],['mes','Mes'],['dia','Día']].map(m=>`<button class="chip ${ui.calMode===m[0]?'on':''}" role="tab" aria-selected="${ui.calMode===m[0]}" onclick="ui.calMode='${m[0]}';render()">${m[1]}</button>`).join('')}
          </div>
        </div>
        ${body}
        ${noDate.length?`<section class="section"><div class="section-head"><h2>Sin fecha (no aparecen como próximos)</h2></div>
          <div class="item-list">${noDate.map(o=>dashLine(esc(o.k+': '+o.x.name),esc(subName(o.x.subjectId)),o.k.startsWith('Examen')?`calDetailOpen('examen','exams','${o.x.id}')`:`calDetailOpen('tarea','tasks','${o.x.id}')`)).join('')}</div></section>`:''}
      </div>
    </div>`;
}
/* Detalle al tocar un bloque: editar / completar / ir a la materia */
function calDetailOpen(cat,kind,id){
  const x=(db[kind]||[]).find(y=>y.id===id);if(!x)return;
  ui.calDetail={cat,kind,id};
  const s=x.subjectId?subj(x.subjectId):null;
  const title=kind==='classes'?subName(x.subjectId):(x.title||x.name||'');
  const catLabel={clase:'Clase',tarea:'Tarea / entrega',examen:'Examen',estudio:'Estudio / recordatorio',institucional:'Institucional'}[cat]||cat;
  const whenTxt=kind==='classes'?esc(x.day)+' · '+esc(x.start||'')+(x.end?'–'+esc(x.end):'')+(x.room?' · Salón '+esc(x.room):'')
    :esc(x.date||x.dueDate||'Sin fecha')+((x.time)?' · '+esc(x.time)+(x.endTime?'–'+esc(x.endTime):''):' · Todo el día');
  $('calDetailTitle').textContent=title;
  $('calDetailMeta').innerHTML=`<span class="cal-swatch ev ev-${cat}" aria-hidden="true" style="display:inline-block;vertical-align:-2px;margin-right:6px"></span>${esc(catLabel)}${s?' · '+esc(s.name):''}<br>${whenTxt}${kind==='tasks'?'<br>Estado: '+(x.done?'completada':'pendiente'):''}`;
  $('calDetailDone').style.display=kind==='tasks'&&!x.done?'':'none';
  $('calDetailSubject').style.display=s?'':'none';
  $('calDetailEdit').textContent=kind==='classes'?'Editar horario':kind==='projects'?'Abrir proyecto':'Editar';
  $('calDetailDlg').showModal();
}
function calDetailAction(action){
  const d=ui.calDetail;if(!d)return;
  const x=(db[d.kind]||[]).find(y=>y.id===d.id);
  $('calDetailDlg').close();
  if(!x)return;
  if(action==='done'&&d.kind==='tasks'){toggleTask(d.id);return}
  if(action==='subject'&&x.subjectId){
    const tab=d.kind==='tasks'||d.kind==='exams'?'tareas-examenes':d.kind==='classes'?'recursos':'resumen';
    openSubjectPage(x.subjectId,tab);return;
  }
  if(action==='edit'){
    if(d.kind==='tasks'||d.kind==='exams')openEdit(d.kind,d.id);
    else if(d.kind==='events')openEventDlg(d.id);
    else if(d.kind==='classes')openSubjectPage(x.subjectId,'recursos');
    else if(d.kind==='projects')goProjects(x.subjectId||'');
  }
}
function calItemDetail(kind,id){calDetailOpen(kind==='tasks'?'tarea':'examen',kind,id)}
/* Crear evento con coherencia categoría/materia/hora */
function v19EventHint(){
  const k=$('evKind')?$('evKind').value:'evento';
  const hint=$('evHint');if(!hint)return;
  hint.textContent=k==='estudio'?'Bloque de estudio: lleva hora de inicio y fin. La materia es opcional; si no eliges ninguna, queda sin materia.'
    :k==='recordatorio'?'Recordatorio: lleva hora. Nunca se marca como institucional y la materia solo se guarda si la eliges.'
    :'Evento institucional: puede ser todo el día o con hora. La materia solo se guarda si la eliges.';
  const timeLabel=$('evTimeLabel'),endLabel=$('evEndLabel');
  if(timeLabel)timeLabel.textContent=k==='evento'?'Hora de inicio (opcional)':'Hora de inicio';
  if(endLabel)endLabel.textContent=k==='estudio'?'Hora de fin':'Hora de fin (opcional)';
}
function openEventDlg(id){
  editingEvent=id||null;
  const e=id?(db.events||[]).find(x=>x.id===id):null;
  $('evTitle').textContent=e?'Editar evento':'Nuevo evento / recordatorio';
  $('evName').value=e?e.title:'';$('evDate').value=e?e.date:ui.calCursor||isoDay(new Date());
  $('evTime').value=e?e.time||'':'';$('evEnd').value=e?e.endTime||'':'';
  $('evKind').value=e?e.kind||'evento':'evento';
  let opts='<option value="">Sin materia</option>'+subjectOptions(e?e.subjectId:'');
  if(e&&e.subjectId&&!subs().some(s=>s.id===e.subjectId)&&subj(e.subjectId))
    opts+=`<option value="${e.subjectId}" selected>${esc(subj(e.subjectId).name)} (otro semestre)</option>`;
  $('evSubject').innerHTML=opts;
  $('evSubject').value=e&&e.subjectId?e.subjectId:'';
  $('evDelete').style.display=e?'':'none';
  v19EventHint();
  $('eventDlg').showModal();setTimeout(()=>$('evName').focus(),40);
}
function openStudyBlockDlg(){
  openEventDlg();
  $('evKind').value='estudio';
  $('evSubject').value='';
  $('evTitle').textContent='Nuevo bloque de estudio';
  if(!$('evName').value)$('evName').value='Estudio';
  if(!$('evTime').value){$('evTime').value='16:00';$('evEnd').value='17:00'}
  v19EventHint();
}
function saveEvent(){
  const title=$('evName').value.trim(),date=$('evDate').value,time=$('evTime').value,endTime=$('evEnd').value;
  const kind=$('evKind').value;
  if(!title)return alert('Escribe un título.');
  if(title.length>200)return alert('El título es demasiado largo.');
  if(!UniPure.isValidDateStr(date))return alert('Elige una fecha válida.');
  if(kind==='estudio'&&(!time||!endTime))return alert('Un bloque de estudio lleva hora de inicio y de fin.');
  if(kind==='recordatorio'&&!time)return alert('Un recordatorio lleva hora. Si es todo el día, elige evento institucional.');
  if(time&&UniPure.mins(time)===null)return alert('La hora no es válida.');
  if(endTime&&UniPure.mins(endTime)===null)return alert('La hora de fin no es válida.');
  if(endTime&&!time)return alert('Pon también la hora de inicio.');
  if(time&&endTime&&UniPure.mins(endTime)<=UniPure.mins(time))return alert('La hora de fin debe ser mayor que la de inicio.');
  const subjectId=$('evSubject').value||null;
  if(subjectId&&!subj(subjectId))return alert('Esa materia ya no existe; elige otra o déjala sin materia.');
  {const dup=dupOf(db.events||[],title,'title',x=>x.date===date&&x.kind===kind,editingEvent);
   if(dupBlock(dup,'un evento ese día'))return}
  const data={title,date,time,endTime,kind,subjectId,
    sem:subjectId?subj(subjectId).sem:db.sem};
  if(editingEvent)Object.assign(db.events.find(x=>x.id===editingEvent),data);
  else{db.events=db.events||[];db.events.push({id:uid(),...data,done:false,createdAt:new Date().toISOString()})}
  $('eventDlg').close();save();render();
}
/* ---------- Materias: sin repetir el semestre arriba ---------- */
function renderSubjectsList(){
  const q=norm(ui.subSearch);
  const list=subs().filter(s=>{
    if(ui.subState&&s.state!==ui.subState)return false;
    if(q&&!norm(s.name+' '+(s.prof||'')).includes(q))return false;
    return true;
  });
  const rows=list.map(subjectRowHtml).join('');
  $('view').innerHTML=`
    <div class="page-head">
      <div><h1>Materias</h1><p class="page-sub">${v19Metrics().subjects} en este semestre</p></div>
      <button class="primary" onclick="openSubjectDlg()">+ Nueva materia / actividad</button>
    </div>
    <div class="form-bar">
      <input id="subSearchInp" placeholder="Buscar materia o profesor…" value="${esc(ui.subSearch)}" oninput="ui.subSearch=this.value;updateSubjectsOnly()">
      <div class="filter-bar" style="margin:0">
        ${[['','Todas'],['Cursando','Cursando'],['Pendiente','Pendiente'],['Terminada','Terminadas']]
          .map(a=>`<button class="chip ${ui.subState===a[0]?'on':''}" onclick="ui.subState='${a[0]}';renderSubjectsList()">${a[1]}</button>`).join('')}
      </div>
    </div>
    <div class="subject-grid" id="subjectsContainer">
      ${rows||emptyState('Sin materias que coincidan','Agrega una materia o limpia los filtros de búsqueda.',`<button class="primary small" onclick="openSubjectDlg()">+ Nueva materia / actividad</button>`)}
    </div>`;
}
/* ---------- Materia en 6 pestañas; rutas viejas redirigen ---------- */
const V19_TAB_REDIRECT={tareas:'tareas-examenes',examenes:'tareas-examenes',
  temario:'estudio',repaso:'estudio',proyectos:'estudio',horario:'recursos'};
function v19SubjectBody(tab){
  const prev=view.tab;view.tab=tab;renderSubjectV18();
  const h=$('view').innerHTML;view.tab=prev;
  const idx=h.indexOf('<div class="tabs"');
  if(idx<0)return h;
  const end=h.indexOf('</div>',idx);
  return h.slice(end+6);
}
function v19EmptyAction(html,title,btnHtml){
  const marker='<h3>'+title+'</h3>';
  const i=html.indexOf(marker);
  if(i<0)return html;
  const close=html.indexOf('</div>',i);
  if(close<0||html.slice(i,close).includes('<button'))return html;
  return html.slice(0,close)+`<div class="row" style="justify-content:center">${btnHtml}</div>`+html.slice(close);
}
function v24SchedGrid(s,big){
  const daysAll=['Lunes','Martes','Miércoles','Jueves','Viernes'];
  const C=db.classes.filter(c=>c.subjectId===s.id&&daysAll.some(d=>norm(d)===norm(c.day)))
    .sort((a,b)=>String(a.start).localeCompare(String(b.start)));
  if(!C.length)return emptyState('Sin horario todavía','Agrega los días y horas de clase de esta materia.',
    `<button class="primary small" onclick="view.tab='recursos';render();quickFocus('hDay')">+ Agregar horario</button>`);
  const days=daysAll.filter(d=>C.some(c=>norm(c.day)===norm(d)));
  const short={'Lunes':'Lun','Martes':'Mar','Miércoles':'Mié','Jueves':'Jue','Viernes':'Vie'};
  return `<div class="mini-sched-wrap"><div class="mini-sched${big?' big':''}" style="grid-template-columns:repeat(${days.length},minmax(0,1fr))" role="table" aria-label="Horario de ${esc(s.name)}">
    ${days.map(d=>`<div class="ms-day" role="columnheader">${big?esc(d):short[d]}</div>`).join('')}
    ${days.map(d=>`<div class="ms-cell" role="cell">${C.filter(c=>norm(c.day)===norm(d)).map(c=>`<div class="ms-block"><b>${esc(c.start)}–${esc(c.end)}</b>${c.room?`<span class="ms-room">Salón ${esc(c.room)}</span>`:''}${big?`<div class="ms-actions"><button class="small" onclick="v24EditClass('${c.id}')">Editar</button><button class="small danger" onclick="v24RemoveClass('${c.id}')">Quitar</button></div>`:''}</div>`).join('')||'<span class="u-meta">—</span>'}</div>`).join('')}
  </div></div>`;
}
function v19SchedCompact(s){return v24SchedGrid(s,false)}
function v24EditClass(id){
  const c=db.classes.find(x=>x.id===id);if(!c)return;
  ui.editClassId=id;
  if($('hDay')){$('hDay').value=['Lunes','Martes','Miércoles','Jueves','Viernes'].find(d=>norm(d)===norm(c.day))||c.day;
    $('hStart').value=c.start;$('hEnd').value=c.end;$('hRoom').value=c.room||'';$('hStart').focus();}
  if(typeof v22Toast==='function')v22Toast('Editando clase del '+c.day+': ajusta y toca Agregar clase para guardar.');
}
function v24RemoveClass(id){
  const c=db.classes.find(x=>x.id===id);if(!c)return;
  const undo=typeof v22UndoSnapshot==='function'?v22UndoSnapshot():null;
  db.classes=db.classes.filter(x=>x.id!==id);save();render();
  if(typeof v22Toast==='function')v22Toast('Clase eliminada.',undo?{actionLabel:'Deshacer',actionFn:undo}:{});
}
function v19SubjectHeader(s,tab){
  const m=v19SubjectMetrics(s);
  const tabs=[['resumen','Resumen'],
    ['tareas-examenes','Tareas y Exámenes'+(m.pending?' ('+m.pending+')':'')],
    ['apuntes','Apuntes'+(m.notes?' ('+m.notes+')':'')],
    ['estudio','Estudio'],['calificaciones','Calificaciones'],['recursos','Recursos']];
  return `<div class="subject-header">
      <button class="ghost small" style="padding-left:4px" onclick="goSubjects()">← Materias</button>
      <div class="subject-title-row">
        <div><h1>${esc(s.emoji||'')} ${esc(s.name)}</h1>
        <div class="meta" style="margin-top:3px">${esc(s.prof||'Profesor por asignar')}${s.credits?' · '+esc(s.credits)+' créditos':''} · ${esc(s.state)}</div></div>
        <div class="row">
          <button class="small" onclick="openSubjectDlg('${s.id}')">Editar</button>
          <button class="small danger" onclick="deleteSubject('${s.id}')">Eliminar</button>
        </div>
      </div>
    </div>
    <div class="tabs" role="tablist" aria-label="Secciones de la materia">
      ${tabs.map(t=>`<button class="tab ${tab===t[0]?'on':''}" role="tab" aria-selected="${tab===t[0]}" onclick="view.tab='${t[0]}';ui.openNote=null;render()">${t[1]}</button>`).join('')}
    </div>`;
}
function renderSubject(){
  const s=subj(view.subjectId);
  if(!s||isActividad(s)){renderSubjectV18();return}
  if(view.tab==='apuntes'&&ui.openNote){renderSubjectV18();return}
  if(V19_TAB_REDIRECT[view.tab])view.tab=V19_TAB_REDIRECT[view.tab];
  if(!['resumen','tareas-examenes','apuntes','estudio','calificaciones','recursos'].includes(view.tab))view.tab='resumen';
  const tab=view.tab,m=v19SubjectMetrics(s);
  let body='';
  if(tab==='resumen'){
    const pend=db.tasks.filter(x=>x.subjectId===s.id&&!x.done)
      .sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
    body=`<div class="stats">
        <div class="stat"><b>${m.pending}</b><span>Tareas pendientes</span></div>
        <div class="stat"><b>${m.exams}</b><span>Exámenes próximos</span></div>
        <div class="stat"><b>${m.notes}</b><span>Apuntes</span></div>
        <div class="stat"><b>${m.avgTxt}</b><span>Promedio</span></div>
      </div>
      <div class="section-head"><h2>Pendientes</h2>
        <button class="small primary" onclick="view.tab='tareas-examenes';render();quickFocus('tName')">+ Nueva tarea</button></div>
      <div class="item-list">${pend.length?pend.map(x=>taskCard(x,false)).join('')
        :emptyState('Sin tareas pendientes','Todo al día en esta materia.',
          `<button class="primary small" onclick="view.tab='tareas-examenes';render();quickFocus('tName')">+ Nueva tarea</button>`)}</div>
      <section class="section"><div class="section-head"><h2>Horario</h2></div>${v19SchedCompact(s)}</section>`;
  }else if(tab==='tareas-examenes'){
    let tareas=v19SubjectBody('tareas'),examenes=v19SubjectBody('examenes');
    tareas=v19EmptyAction(tareas,'Sin tareas en esta vista',
      `<button class="primary small" onclick="quickFocus('tName')">+ Nueva tarea</button>`);
    examenes=v19EmptyAction(examenes,'Sin exámenes registrados',
      `<button class="primary small" onclick="quickFocus('eName')">+ Nuevo examen</button>`);
    body=`<section><div class="section-head"><h2>Tareas</h2></div>${tareas}</section>
      <section class="section"><div class="section-head"><h2>Exámenes</h2></div>${examenes}</section>`;
  }else if(tab==='apuntes'){
    body=v19SubjectBody('apuntes');
  }else if(tab==='estudio'){
    const near=db.exams.filter(x=>x.subjectId===s.id&&isUpcoming(x)&&daysUntil(x.date)<=14)
      .sort((a,b)=>a.date.localeCompare(b.date));
    const pend=db.tasks.filter(x=>x.subjectId===s.id&&!x.done);
    const pinned=db.notes.filter(n=>n.subjectId===s.id&&n.pinned);
    let estudio=f4SubjectTabHtml(s,'estudio');
    estudio=v19EmptyAction(estudio,'Sin flashcards',
      `<button class="primary small" onclick="f4Open('flashcard',null,{subjectId:'${s.id}'})">+ Nueva flashcard</button>`);
    estudio=v19EmptyAction(estudio,'Sin preguntas',
      `<button class="primary small" onclick="f4Open('question',null,{subjectId:'${s.id}'})">+ Nueva pregunta</button>`);
    let proyectos=f4SubjectTabHtml(s,'proyectos');
    proyectos=v19EmptyAction(proyectos,'Sin proyectos en esta materia',
      `<button class="primary small" onclick="f4Open('project',null,{subjectId:'${s.id}'})">+ Nuevo proyecto</button>`);
    body=`<section><div class="section-head"><h2>Temario</h2></div>${f4SubjectTabHtml(s,'temario')}</section>
      <section class="section"><div class="section-head"><h2>Flashcards y práctica</h2></div>${estudio}</section>
      <section class="section"><div class="section-head"><h2>Modo examen</h2>
        <button class="small primary" onclick="openFocus()">Iniciar sesión</button></div>
        <div class="item-list">${near.length?near.map(x=>examItem(x,false)).join('')
          :emptyState('Sin exámenes cercanos','No hay evaluaciones en los próximos 14 días.',
            `<button class="primary small" onclick="view.tab='tareas-examenes';render();quickFocus('eName')">+ Nuevo examen</button>`)}</div>
        <div class="section-head" style="margin-top:16px"><h2>Tareas pendientes</h2></div>
        <div class="item-list">${pend.length?pend.map(x=>taskCard(x,false)).join('')
          :emptyState('Sin pendientes','Todas las tareas están completadas.',
            `<button class="primary small" onclick="view.tab='tareas-examenes';render();quickFocus('tName')">+ Nueva tarea</button>`)}</div>
        <div class="section-head" style="margin-top:16px"><h2>Apuntes fijados</h2></div>
        <div class="item-list">${pinned.length?renderNotesListHtml(pinned)
          :emptyState('Sin apuntes fijados','Fija los apuntes clave de esta materia para tenerlos aquí.',
            `<button class="primary small" onclick="view.tab='apuntes';render()">Ir a apuntes</button>`)}</div>
      </section>
      <section class="section"><div class="section-head"><h2>Proyectos</h2></div>${proyectos}</section>`;
  }else if(tab==='calificaciones'){
    body=v19EmptyAction(v19SubjectBody('calificaciones'),'Sin calificaciones',
      `<button class="primary small" onclick="openGradeDlg('${s.id}')">+ Nueva unidad</button>`);
  }else if(tab==='recursos'){
    const C=db.classes.filter(c=>c.subjectId===s.id);
    let recursos=v19EmptyAction(v19SubjectBody('recursos'),'Sin recursos guardados',
      `<button class="primary small" onclick="quickFocus('rName')">+ Nuevo recurso</button>`);
    body=`${recursos}
      <section class="section"><div class="section-head"><h2>Horario y detalles</h2></div>
        <div class="card-box" style="margin-bottom:12px">
          <div class="meta">Profesor: <strong style="color:var(--txt)">${esc(s.prof||'Por asignar')}</strong>
          ${s.credits?' · Créditos: <strong style="color:var(--txt)">'+esc(s.credits)+'</strong>':''}
          · Estado: <strong style="color:var(--txt)">${esc(s.state)}</strong></div>
        </div>
        <div class="form-bar">
          <select id="hDay" aria-label="Día">${['Lunes','Martes','Miércoles','Jueves','Viernes'].map(d=>`<option value="${d}">${d}</option>`).join('')}</select>
          <input id="hStart" type="time" aria-label="Hora de inicio">
          <input id="hEnd" type="time" aria-label="Hora de fin">
          <input id="hRoom" placeholder="Salón">
          <button class="primary" onclick="addClass('${s.id}')">Agregar clase</button>
        </div>
        ${v24SchedGrid(s,true)}
      </section>`;
  }
  $('view').innerHTML=v19SubjectHeader(s,tab)+body;
}
/* Quita el semestre repetido arriba en los apartados que aún lo traen;
   el contexto queda una sola vez en la barra superior (selector). */
function render(){
  renderV18();
  const v=$('view');
  if(v&&typeof v.innerHTML==='string'){
    const sem=esc(curSemObj().name);
    if(v.innerHTML.includes('<span class="eyebrow">'+sem)){
      v.innerHTML=v.innerHTML.replace(new RegExp('<span class="eyebrow">'+sem.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[^<]*</span>'),'');
    }
  }
  applyChrome();
}
if(db.settings&&!V19_THEMES.some(t=>t[0]===db.settings.colorTheme))db.settings.colorTheme='original';


