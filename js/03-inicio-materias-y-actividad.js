/* ================= HOME VIEW (General overview, no forms) ================= */


/* ================= DEDICATED SUBJECTS LIST VIEW ================= */
function subjectRowHtml(s){
  const act=isActividad(s);
  const meta=act?'Actividad complementaria · no cuenta en el promedio'
    :[s.prof,s.code,s.credits?s.credits+' créditos':''].filter(Boolean).join(' · ');
  return `<button type="button" class="subject-card ${act?'actividad':''}" onclick="openSubjectPage('${s.id}')" aria-label="Abrir ${esc(s.name)}">
    <span class="subject-icon" aria-hidden="true">${esc(s.emoji||'•')}</span>
    <span class="subject-name">${esc(s.name)}</span>
    ${meta?`<span class="subject-meta">${esc(meta)}</span>`:''}
    <span class="card-foot">
      <span class="pill ${s.state==='Cursando'?'curs':s.state==='Pendiente'?'pend':''}">${esc(s.state)}</span>
      ${act?'<span class="pill actividad">Taller / actividad</span>':''}
    </span>
  </button>`;
}


function updateSubjectsOnly(){
  const el=$('subjectsContainer');if(!el)return;
  const q=norm(ui.subSearch);
  const list=subs().filter(s=>{
    if(ui.subState&&s.state!==ui.subState)return false;
    if(q&&!norm(s.name+' '+(s.prof||'')).includes(q))return false;
    return true;
  });
  el.innerHTML=list.map(subjectRowHtml).join('')
    ||emptyState('Sin materias que coincidan','Prueba con otro término o agrega una materia nueva.');
}

/* ================= SUBJECT DETAIL VIEW (Clean hierarchy, no repeated hero) ================= */
function renderSubjectV18(){
  const s=subj(view.subjectId);
  if(!s){goSubjects();return}

  /* When a note document is open, render clean full-focus Notion-style document without repeating subject header */
  if(view.tab==='apuntes'&&ui.openNote){
    const open=db.notes.find(x=>x.id===ui.openNote&&x.subjectId===s.id);
    if(open){$('view').innerHTML=noteDocumentView(open,s);return}
  }

  const T=db.tasks.filter(x=>x.subjectId===s.id),
        E=db.exams.filter(x=>x.subjectId===s.id),
        N=db.notes.filter(x=>x.subjectId===s.id),
        C=db.classes.filter(x=>x.subjectId===s.id),
        G=db.grades.filter(x=>x.subjectId===s.id),
        R=db.resources.filter(x=>x.subjectId===s.id);
  const pend=T.filter(x=>!x.done),avg=avgOf(G);

  const act=isActividad(s);
  if(act&&['calificaciones','temario','estudio','proyectos','repaso'].includes(view.tab))view.tab='resumen';
  const tabs=act?[
    ['resumen','Resumen'],
    ['actividad','Actividad y créditos'],
    ['constancias','Constancias'],
    ['avisos','Avisos y convocatorias'],
    ['tareas','Tareas'+(pend.length?' ('+pend.length+')':'')],
    ['apuntes','Apuntes'+(N.length?' ('+N.length+')':'')],
    ['recursos','Recursos'],
    ['horario','Horario']
  ]:[
    ['resumen','Resumen'],
    ['tareas','Tareas'+(pend.length?' ('+pend.length+')':'')],
    ['examenes','Exámenes'],
    ['apuntes','Apuntes'+(N.length?' ('+N.length+')':'')],
    ['recursos','Recursos'],
    ['horario','Horario'],
    ['calificaciones','Calificaciones'],
    ['temario','Temario'],
    ['estudio','Estudio'],
    ['proyectos','Proyectos'],
    ['repaso','Modo examen']
  ];

  let body='';
  if(act&&view.tab==='resumen')body=compResumenHtml(s);
  else if(act&&view.tab==='actividad')body=compActividadHtml(s);
  else if(act&&view.tab==='constancias')body=compConstanciasHtml(s);
  else if(act&&view.tab==='avisos')body=compAvisosHtml(s);
  else if(view.tab==='resumen'){
    body=`
      <div class="stats">
        <div class="stat"><b>${pend.length}</b><span>Tareas pendientes</span></div>
        <div class="stat"><b>${E.filter(x=>isUpcoming(x)).length}</b><span>Exámenes próximos</span></div>
        <div class="stat"><b>${N.length}</b><span>Apuntes</span></div>
        <div class="stat"><b>${avg===null?'—':avg.toFixed(1)}</b><span>Promedio</span></div>
      </div>
      <div class="section-head"><h2>Pendientes</h2></div>
      <div class="item-list">
        ${pend.length?pend.map(x=>taskCard(x,false)).join(''):emptyState('Sin tareas pendientes','Todo al día en esta materia.')}
      </div>
      <section class="section">
        <div class="section-head"><h2>Horario</h2></div>
        ${v24SchedGrid(s,true)}
      </section>`;
  }

  if(view.tab==='tareas'){
    const shown=urgFilter(T.filter(x=>{
      if(ui.tfState==='pend'&&x.done)return false;
      if(ui.tfState==='done'&&!x.done)return false;
      if(ui.tfPri&&x.pri!==ui.tfPri)return false;
      return true;
    })).sort((a,b)=>(a.done-b.done)||(a.date||'9999').localeCompare(b.date||'9999'));

    body=`
      <div class="form-bar">
        <input id="tName" placeholder="Nueva tarea…" onkeydown="if(event.key==='Enter')addTask('${s.id}')">
        <input id="tDate" type="date">
        <select id="tPri"><option value="Alta">Alta</option><option value="Media" selected>Media</option><option value="Baja">Baja</option></select>
        <button class="primary" onclick="addTask('${s.id}')">Agregar</button>
      </div>
      <div class="filter-bar">
        ${[['pend','Pendientes'],['done','Completadas'],['all','Todas']].map(a=>`<button class="chip ${ui.tfState===a[0]?'on':''}" onclick="ui.tfState='${a[0]}';render()">${a[1]}</button>`).join('')}
        <span style="width:1px;height:18px;background:var(--border);margin:0 4px"></span>
        ${[['','Todas'],['Alta','Alta'],['Media','Media'],['Baja','Baja']].map(p=>`<button class="chip ${ui.tfPri===p[0]?'on':''}" onclick="ui.tfPri='${p[0]}';render()">${p[1]}</button>`).join('')}
      </div>
      ${urgBar()}
      <div class="item-list">
        ${shown.length?shown.map(x=>taskCard(x,false)).join(''):emptyState('Sin tareas en esta vista','Agrega una tarea arriba o ajusta los filtros.')}
      </div>`;
  }

  if(view.tab==='examenes'){
    const shown=urgFilter(E).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
    body=`
      <div class="form-bar">
        <input id="eName" placeholder="Nuevo examen o evaluación…" onkeydown="if(event.key==='Enter')addExam('${s.id}')">
        <input id="eDate" type="date">
        <button class="primary" onclick="addExam('${s.id}')">Agregar</button>
      </div>
      ${urgBar()}
      <div class="item-list">
        ${shown.length?shown.map(x=>examItem(x,false)).join(''):emptyState('Sin exámenes registrados','Agrega fechas de parciales o entregas importantes.')}
      </div>`;
  }

  if(view.tab==='apuntes'){
    body=`
      <div class="form-bar" style="justify-content:space-between">
        <input id="noteSearchInp" placeholder="Buscar en apuntes, etiquetas, carpetas, temas…" aria-label="Buscar en apuntes" value="${esc(ui.noteQ)}" oninput="ui.noteQ=this.value;updateNotesOnly('${s.id}')">
        <input placeholder="Etiqueta" aria-label="Filtrar por etiqueta" value="${esc(ui.noteTag||'')}" style="width:120px" oninput="ui.noteTag=this.value;updateNotesOnly('${s.id}')">
        <input placeholder="Carpeta" aria-label="Filtrar por carpeta" value="${esc(ui.noteFolder||'')}" style="width:120px" oninput="ui.noteFolder=this.value;updateNotesOnly('${s.id}')">
        <div class="row">
          <button class="small" onclick="noteFromTemplate('resumen','${s.id}')">Plantilla resumen</button>
          <button class="small" onclick="noteFromTemplate('formulas','${s.id}')">Plantilla código / fórmulas</button>
          <button class="primary" onclick="createBlankNote('${s.id}')">+ Nuevo apunte</button>
        </div>
      </div>
      <div class="item-list" id="notesContainer">
        ${renderNotesListHtml(N)}
      </div>`;
  }

  if(view.tab==='recursos'){
    const q=norm(ui.resQ);
    const found=R.filter(r=>!q||norm(r.name+' '+r.topic+' '+r.note).includes(q));
    body=`
      <div class="form-bar">
        <input id="rName" placeholder="Título">
        <input id="rUrl" placeholder="Enlace (YouTube, PDF, artículo…)" style="flex:1;min-width:200px">
        <input id="rTopic" placeholder="Tema">
        <input id="rNote" placeholder="Nota">
        <button class="primary" onclick="addResource('${s.id}')">Guardar</button>
      </div>
      ${R.length?`<div class="form-bar"><input placeholder="Filtrar recursos…" value="${esc(ui.resQ)}" oninput="ui.resQ=this.value;render();setTimeout(()=>{const i=document.querySelector('[placeholder=\\'Filtrar recursos…\\']');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},0)"></div>`:''}
      <div class="item-list">
        ${found.length?found.map(r=>resourceItem(r)).join(''):emptyState('Sin recursos guardados','Guarda videos de YouTube o enlaces de referencia para esta materia.')}
      </div>`;
  }

  if(view.tab==='horario'){
    body=`
      <div class="form-bar">
        <select id="hDay-v18">${['Lunes','Martes','Miércoles','Jueves','Viernes'].map(d=>`<option value="${d}">${d}</option>`).join('')}</select>
        <input id="hStart-v18" type="time">
        <input id="hEnd-v18" type="time">
        <input id="hRoom-v18" placeholder="Salón">
        <button class="primary" onclick="addClass('${s.id}')">Agregar clase</button>
      </div>
      ${v24SchedGrid(s,true)}
      `;
  }

  if(view.tab==='calificaciones'&&!isActividad(s)){
    const sorted=[...G].sort((a,b)=>(Number(a.unit)||99)-(Number(b.unit)||99)||String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    const gs=UniPure.gradeStats(sorted);
    const nextUnit=(()=>{const used=new Set(sorted.map(g=>Number(g.unit)));let u=1;while(used.has(u))u++;return u})();
    body=`
      <div class="row" style="margin-bottom:12px"><button class="primary" onclick="openGradeDlg('${s.id}')">+ Nueva unidad</button></div>
      <div class="meta" style="margin-bottom:8px">Evaluación de unidades</div>
      ${sorted.length?`<div class="grade-grid">
        ${sorted.map(g=>`<button type="button" class="grade-card" onclick="editGrade('${g.id}')" aria-label="Editar Unidad ${esc(g.unit)}, calificación ${esc(g.value)}">
          <span class="g-unit">P${esc(g.unit)} · Unidad ${esc(g.unit)}</span>
          <span class="g-val">${esc(g.value)}</span>
          <span class="g-edit">Editar</span>
        </button>`).join('')}
      </div>
      <div class="grade-final">Calificación final: <strong style="font-size:24px">${gs.simpleAvg!==null?gs.simpleAvg.toFixed(1):'—'}</strong>
        <span class="meta">(promedio de ${gs.count} unidad${gs.count===1?'':'es'})</span></div>`
      :emptyState('Sin calificaciones','Registra la calificación de cada unidad y tu final se calcula sola.',`<button class="primary small" onclick="openGradeDlg('${s.id}')">+ Nueva unidad</button>`)}`;
  }

  if(view.tab==='repaso'){
    const near=E.filter(x=>isUpcoming(x)&&daysUntil(x.date)<=14).sort((a,b)=>a.date.localeCompare(b.date));
    const pinned=N.filter(n=>n.pinned);
    body=`
      <div class="status-banner">
        <div><span class="eyebrow">Modo examen</span><strong>Repaso concentrado · ${esc(s.name)}</strong><div class="meta">Exámenes cercanos, pendientes, apuntes fijados y recursos.</div></div>
        <button class="primary" onclick="openFocus()">Iniciar sesión</button>
      </div>
      <div class="section-head"><h2>Exámenes en los próximos 14 días</h2></div>
      <div class="item-list">${near.length?near.map(x=>examItem(x,false)).join(''):emptyState('Sin exámenes cercanos','No hay evaluaciones en los próximos 14 días.')}</div>
      <section class="section"><div class="section-head"><h2>Tareas pendientes</h2></div>
      <div class="item-list">${pend.length?pend.map(x=>taskCard(x,false)).join(''):emptyState('Sin pendientes','Todas las tareas están completadas.')}</div></section>
      <section class="section"><div class="section-head"><h2>Apuntes fijados</h2></div>
      <div class="item-list">${pinned.length?renderNotesListHtml(pinned):emptyState('Sin apuntes fijados','Fija los apuntes clave de esta materia para tenerlos aquí.')}</div></section>`;
  }

  if(['temario','estudio','proyectos'].includes(view.tab))body=f4SubjectTabHtml(s,view.tab);

  $('view').innerHTML=`
    <div class="subject-header">
      <button class="ghost small" style="padding-left:4px" onclick="goSubjects()">← Materias</button>
      <div class="subject-title-row">
        <div>
          <h1>${esc(s.emoji||'')} ${esc(s.name)}</h1>
          <div class="meta" style="margin-top:3px">${act?'Actividad complementaria · no cuenta en el promedio':esc(s.prof||'Profesor por asignar')+(s.credits?' · '+esc(s.credits)+' créditos':'')} · ${esc(s.state)}</div>
        </div>
        <div class="row">
          <button class="small" onclick="openSubjectDlg('${s.id}')">Editar</button>
          <button class="small danger" onclick="deleteSubject('${s.id}')">Eliminar</button>
        </div>
      </div>
    </div>
    <div class="tabs" role="tablist" aria-label="Secciones de la materia">
      ${tabs.map(t=>`<button class="tab ${view.tab===t[0]?'on':''}" role="tab" aria-selected="${view.tab===t[0]}" onclick="view.tab='${t[0]}';ui.openNote=null;render()">${t[1]}</button>`).join('')}
    </div>
    ${body}
  `;
}

/* ===== Actividad Complementaria ITCh (v18): créditos, constancias, avisos ===== */
const COMP_TYPES=['Extraescolar deportiva','Extraescolar cultural','Extraescolar cívica / banda de guerra y escolta','Club de Lectura (Centro de Información)','Tutoría','Académica de carrera / congreso / innovación','Curso MOOC avalado','Otra'];
function compResumenHtml(s){
  const c=compOf(s),pct=c.targetCredits?Math.min(100,Math.round(c.creditsDone/c.targetCredits*100)):0;
  return `
    <div class="stats">
      <div class="stat"><b>${esc(c.creditsDone)} / ${esc(c.targetCredits)}</b><span>Créditos complementarios</span></div>
      <div class="stat"><b>${esc(c.hours||0)}</b><span>Horas registradas</span></div>
      <div class="stat"><b>${c.constancias.length}</b><span>Constancias guardadas</span></div>
      <div class="stat"><b>${c.avisos.length}</b><span>Avisos / convocatorias</span></div>
    </div>
    <div class="card-box" style="margin-bottom:14px">
      <strong>Avance de créditos complementarios: ${pct}%</strong>
      <div class="comp-progress" style="margin:10px 0"><div style="width:${pct}%"></div></div>
      <p class="meta" style="margin:0">En el ITCh son 5 créditos obligatorios. Se acreditan por Extraescolares (deportivas, culturales y cívicas), Club de Lectura del Centro de Información, tutorías y actividades académicas de carrera. Esta actividad <strong>no cuenta en tu promedio</strong>.</p>
      <div class="row" style="margin-top:12px">
        <button class="primary small" onclick="view.tab='actividad';render()">Registrar avance</button>
        <button class="small" onclick="view.tab='constancias';render()">Guardar constancia</button>
        <button class="small" onclick="view.tab='avisos';render()">Ver avisos</button>
      </div>
    </div>
    <div class="card-box">
      <strong>Cómo se libera en el ITCh</strong>
      <ol style="margin:8px 0 0;padding-left:20px;font-size:14px">
        <li>Revisa convocatorias al inicio del semestre (portal y Facebook del TecNM Campus Chilpancingo).</li>
        <li>Inscríbete en Extraescolares, tu Coordinación de Carrera o el Centro de Información, según el tipo.</li>
        <li>Al terminar, guarda tu constancia de liberación con nivel de desempeño.</li>
        <li>Verifica en tu kárdex cuántos créditos ya tienes liberados.</li>
      </ol>
    </div>`;
}
function compActividadHtml(s){
  const c=compOf(s);
  return `
    <div class="card-box">
      <div class="f4-two">
        <div><label class="meta" for="compType">Tipo de actividad</label>
          <select id="compType" style="width:100%"><option value="">Elige el tipo…</option>
          ${COMP_TYPES.map(t=>`<option value="${esc(t)}" ${t===c.type?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
        <div><label class="meta" for="compState">Estado</label>
          <select id="compState" style="width:100%">${['Pendiente','Cursando','Terminada'].map(x=>`<option value="${x}" ${x===s.state?'selected':''}>${x}</option>`).join('')}</select></div>
        <div><label class="meta" for="compHours">Horas acumuladas</label>
          <input id="compHours" type="number" min="0" step="any" value="${esc(c.hours)}" style="width:100%"></div>
        <div><label class="meta" for="compCredits">Créditos liberados</label>
          <input id="compCredits" type="number" min="0" step="any" value="${esc(c.creditsDone)}" style="width:100%"></div>
        <div><label class="meta" for="compTarget">Meta de créditos (ITCh: 5)</label>
          <input id="compTarget" type="number" min="1" step="any" value="${esc(c.targetCredits)}" style="width:100%"></div>
      </div>
      <label class="meta" for="compNotes" style="display:block;margin-top:12px">Notas (departamento, tutor, fechas, dónde inscribirte…)</label>
      <textarea id="compNotes" rows="4" style="width:100%">${esc(c.notes)}</textarea>
      <div class="row" style="margin-top:12px"><button class="primary" onclick="saveComp('${s.id}')">Guardar avance</button></div>
      <p class="meta">Sin calificaciones por unidad y sin promedio: aquí solo llevas créditos, horas y constancias.</p>
    </div>`;
}
function saveComp(sid){
  const s=subj(sid);if(!s)return;const c=compOf(s);
  const hours=Number($('compHours').value),credits=Number($('compCredits').value),target=Number($('compTarget').value);
  if(![hours,credits,target].every(v=>Number.isFinite(v)&&v>=0)||target<1)return alert('Horas y créditos deben ser números válidos y la meta al menos 1.');
  c.type=$('compType').value;c.hours=hours;c.creditsDone=credits;c.targetCredits=target;
  c.notes=$('compNotes').value.trim().slice(0,2000);s.state=$('compState').value;
  save();render();
}
function compConstanciasHtml(s){
  const c=compOf(s);
  return `
    <div class="form-bar">
      <input id="constName" placeholder="Nombre de la constancia / actividad" style="flex:1;min-width:200px">
      <input id="constDate" type="date" aria-label="Fecha de la constancia">
      <input id="constLevel" placeholder="Nivel de desempeño" style="width:170px">
      <button class="primary" onclick="addConstancia('${s.id}')">Guardar constancia</button>
    </div>
    <div class="item-list">
      ${c.constancias.length?c.constancias.map(x=>`<div class="item"><div style="flex:1;min-width:0">
        <strong>${esc(x.name)}</strong>
        <div class="meta">${esc(x.date||'sin fecha')}${x.level?' · Nivel: '+esc(x.level):''}</div></div>
        <button class="small danger" onclick="removeConstancia('${s.id}','${x.id}')">Eliminar</button></div>`).join('')
      :emptyState('Sin constancias todavía','Al terminar cada actividad guarda aquí tu constancia de liberación para que Servicios Escolares la registre.')}
    </div>`;
}
function addConstancia(sid){
  const s=subj(sid);if(!s)return;const c=compOf(s);
  const name=$('constName').value.trim();if(!name)return alert('Escribe el nombre de la constancia.');
  if(dupBlock(dupOf(c.constancias,name,'name'),'una constancia'))return;
  c.constancias.push({id:uid(),name:name.slice(0,200),date:$('constDate').value||'',level:$('constLevel').value.trim().slice(0,80)});
  save();render();
}
function removeConstancia(sid,id){
  const s=subj(sid);if(!s||!confirm('¿Eliminar esta constancia?'))return;
  const c=compOf(s);c.constancias=c.constancias.filter(x=>x.id!==id);save();render();
}
function compAvisosHtml(s){
  const c=compOf(s);
  return `
    <div class="card-box" style="margin-bottom:14px"><strong>Dónde salen las convocatorias</strong>
      <p class="meta" style="margin:6px 0 0">Portal del TecNM Campus Chilpancingo y su Facebook oficial, al inicio de cada semestre. Extraescolares abre deportivas, culturales y cívicas; el Club de Lectura lo gestiona el Centro de Información. Guarda aquí cada aviso que te interese con su fecha.</p></div>
    <div class="form-bar">
      <input id="avisoTitle" placeholder="Convocatoria / aviso" style="flex:1;min-width:200px">
      <input id="avisoDate" type="date" aria-label="Fecha límite">
      <input id="avisoNote" placeholder="Nota (lugar, enlace, requisitos)" style="flex:1;min-width:180px">
      <button class="primary" onclick="addAviso('${s.id}')">Guardar aviso</button>
    </div>
    <div class="item-list">
      ${c.avisos.length?[...c.avisos].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(x=>`<div class="item"><div style="flex:1;min-width:0">
        <strong>${esc(x.title)}</strong>
        <div class="meta">${x.date?esc(x.date)+' · '+esc(when(x.date)):'sin fecha'}${x.note?' · '+esc(x.note):''}</div></div>
        <button class="small danger" onclick="removeAviso('${s.id}','${x.id}')">Eliminar</button></div>`).join('')
      :emptyState('Sin avisos guardados','Cuando salga una convocatoria que te sirva, guárdala aquí con su fecha límite.')}
    </div>`;
}
function addAviso(sid){
  const s=subj(sid);if(!s)return;const c=compOf(s);
  const title=$('avisoTitle').value.trim();if(!title)return alert('Escribe el aviso o convocatoria.');
  if(dupBlock(dupOf(c.avisos,title,'title'),'un aviso'))return;
  c.avisos.push({id:uid(),title:title.slice(0,200),date:$('avisoDate').value||'',note:$('avisoNote').value.trim().slice(0,300)});
  save();render();
}
function removeAviso(sid,id){
  const s=subj(sid);if(!s||!confirm('¿Eliminar este aviso?'))return;
  const c=compOf(s);c.avisos=c.avisos.filter(x=>x.id!==id);save();render();
}

