/* =====================================================================
   UniSO 2.0 · Fase 4 (sistema académico) sobre v13 fases 1-2.
   Temario, centro de estudio (flashcards/preguntas/simulacro/SRS),
   proyectos, analíticas, base de conocimiento, apuntes reforzados y
   estudio inteligente solo con datos reales. Esquema 3: entidades
   nuevas con defaults vacíos; no se pierden datos ni funciones.
   ===================================================================== */
const F4_COLS=['syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'];
function ensureF4(){
  F4_COLS.forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]});
  db.notes.forEach(n=>{
    if(!Array.isArray(n.tags))n.tags=UniPure.parseTags(n.tags);
    if(typeof n.folder!=='string')n.folder=n.folder||'';
    if(!Array.isArray(n.history))n.history=[];
    if(!Array.isArray(n.resourceIds))n.resourceIds=[];
    if(n.topicId===undefined)n.topicId=null;
  });
  return db;
}
ui.f4StudySubject=ui.f4StudySubject||'';ui.f4StudyTopic=ui.f4StudyTopic||'';
ui.f4ProjSubject=ui.f4ProjSubject||'';ui.f4ProjFilter=ui.f4ProjFilter||'';
ui.f4KbQ=ui.f4KbQ||'';ui.f4KbSubject=ui.f4KbSubject||'';ui.f4KbKind=ui.f4KbKind||'';
ui.f4Review=ui.f4Review||null;ui.f4Mock=ui.f4Mock||null;ui.f4Practice=ui.f4Practice||{};
ui.noteTag=ui.noteTag||'';ui.noteFolder=ui.noteFolder||'';
const f4Today=()=>isoDay(new Date());
const f4InSem=x=>inSemLoose(x);
const unitById=id=>db.syllabusUnits.find(x=>x.id===id);
const topicById=id=>db.topics.find(x=>x.id===id);
const conceptById=id=>db.concepts.find(x=>x.id===id);
const f4PctBar=(pct,label)=>`<div class="bar-track" role="progressbar" aria-valuenow="${Math.max(0,Math.min(100,Math.round(pct||0)))}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label||'Progreso')}"><div class="bar-fill f4-fill" style="width:${Math.max(0,Math.min(100,pct||0))}%"></div></div>`;
function f4SubjectOptions(sel,emptyLabel){
  const list=[...subs()].sort((a,b)=>a.name.localeCompare(b.name));
  return (emptyLabel?`<option value="">${esc(emptyLabel)}</option>`:'')
    +list.map(s=>`<option value="${s.id}" ${s.id===sel?'selected':''}>${esc(s.name)}</option>`).join('')
    ||'<option value="">Agrega una materia primero</option>';
}
function f4TopicOptions(subjectId,sel,emptyLabel,excludeId){
  const list=db.topics.filter(t=>inSem(t)&&(!subjectId||t.subjectId===subjectId)&&t.id!==excludeId);
  return (emptyLabel?`<option value="">${esc(emptyLabel)}</option>`:'')
    +list.map(t=>`<option value="${t.id}" ${t.id===sel?'selected':''}>${esc(t.title)}${subjectId?'':' · '+esc(subName(t.subjectId))}</option>`).join('');
}
function f4Suggestions(){
  ensureF4();
  return UniPure.studySuggestions({
    subjects:subs(),topics:db.topics.filter(f4InSem),
    flashcards:db.flashcards.filter(f4InSem),questions:db.questions.filter(f4InSem),
    mockExams:db.mockExams.filter(f4InSem),exams:db.exams.filter(inSem),
    focusLog:(db.meta&&db.meta.focusLog)||[]},f4Today());
}
function f4SuggestionsHtml(limit){
  const list=f4Suggestions().slice(0,limit||8);
  if(!list.length)return emptyState('Sin sugerencias todavía',
    'Cuando registres temas, flashcards, simulacros, exámenes o sesiones Pomodoro, aquí aparecerán sugerencias basadas solo en esos datos reales.');
  return `<div class="item-list">${list.map(s=>`<div class="item"><div style="flex:1;min-width:0">
    <strong>${esc(s.title)}</strong><div class="meta" style="margin-top:3px">${esc(s.detail)}</div>
    <div class="row" style="margin-top:8px">
      ${s.kind==='pomodoro'?`<button class="small primary" onclick="openFocus()">Iniciar Pomodoro</button>`
        :s.subjectId?`<button class="small" onclick="openSubjectPage('${s.subjectId}','${s.kind==='examen'||s.kind==='temas'?'temario':'estudio'}')">Abrir en la materia</button>`:''}
      ${['flashcards','errores','pregunta'].includes(s.kind)?`<button class="small" onclick="goStudy()">Centro de estudio</button>`:''}
    </div></div><span class="pill">${esc(s.kind)}</span></div>`).join('')}</div>`;
}

/* ---------- Diálogo genérico Fase 4 (CRUD real con labels y foco) ---------- */
let f4Editing=null;
function f4FieldHtml(f,val){
  const id='f4f_'+f.name;const idAttr='id="'+id+'"';
  if(f.type==='textarea')return `<label for="${id}">${esc(f.label)}</label><textarea ${idAttr} rows="${f.rows||3}" placeholder="${esc(f.placeholder||'')}">${esc(val??'')}</textarea>`;
  if(f.type==='select')return `<label for="${id}">${esc(f.label)}</label><select ${idAttr}>${f.options}</select>`;
  if(f.type==='checks')return `<fieldset class="f4-checks"><legend>${esc(f.label)}</legend>${
    f.options.length?f.options.map(o=>`<label class="f4-check"><input type="checkbox" name="${id}" value="${o.value}" ${(val||[]).includes(o.value)?'checked':''}> ${esc(o.label)}</label>`).join('')
    :'<p class="meta">Sin elementos para relacionar todavía.</p>'}</fieldset>`;
  return `<label for="${id}">${esc(f.label)}</label><input ${idAttr} type="${f.type||'text'}" value="${esc(val??'')}" placeholder="${esc(f.placeholder||'')}" ${f.min!=null?`min="${f.min}"`:''} ${f.max!=null?`max="${f.max}"`:''}>`;
}
function f4Open(kind,id,preset){
  ensureF4();preset=preset||{};
  const cols={unit:'syllabusUnits',topic:'topics',flashcard:'flashcards',question:'questions',project:'projects',concept:'concepts'};
  const item=id?(db[cols[kind]]||[]).find(x=>x.id===id):null;
  const v={...preset,...(item||{})};
  let sid=v.subjectId||(subs()[0]&&subs()[0].id)||'';if(sid&&!subs().some(x=>x.id===sid))sid=(subs()[0]&&subs()[0].id)||'';
  const titles={unit:'Unidad del temario',topic:'Tema / subtema',flashcard:'Flashcard',question:'Pregunta de estudio',project:'Proyecto',concept:'Concepto de la base de conocimiento'};
  let fields=[];
  if(kind==='unit')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid)},
    {name:'title',label:'Título de la unidad',placeholder:'Ej. Unidad 1 · Integrales definidas'},
    {name:'objective',label:'Objetivo de la unidad',type:'textarea'}];
  if(kind==='topic')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid)},
    {name:'unitId',label:'Unidad',type:'select',options:'<option value="">Sin unidad</option>'+db.syllabusUnits.filter(u=>u.subjectId===sid).map(u=>`<option value="${u.id}" ${u.id===v.unitId?'selected':''}>${esc(u.title)}</option>`).join('')},
    {name:'parentId',label:'Tema padre (si es subtema)',type:'select',options:f4TopicOptions(sid,v.parentId,'Es tema principal',id)},
    {name:'title',label:'Título del tema'},
    {name:'objective',label:'Objetivo',type:'textarea'},
    {name:'status',label:'Estado de estudio',type:'select',options:UniPure.TOPIC_STATUSES.map(s=>`<option value="${s}" ${s===(v.status||'sin-estudiar')?'selected':''}>${UniPure.TOPIC_STATUS_LABEL[s]}</option>`).join('')},
    {name:'noteIds',label:'Apuntes relacionados',type:'checks',options:db.notes.filter(n=>n.subjectId===sid).map(n=>({value:n.id,label:n.name}))},
    {name:'resourceIds',label:'Recursos relacionados',type:'checks',options:db.resources.filter(r=>r.subjectId===sid).map(r=>({value:r.id,label:r.name}))}];
  if(kind==='flashcard')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid)},
    {name:'topicId',label:'Tema',type:'select',options:f4TopicOptions(sid,v.topicId,'Sin tema')},
    {name:'front',label:'Frente (pregunta o concepto)',type:'textarea',rows:2},
    {name:'back',label:'Reverso (respuesta)',type:'textarea',rows:3},
    {name:'tags',label:'Etiquetas (separadas por coma)',placeholder:'fórmulas, parcial 1'}];
  if(kind==='question')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid)},
    {name:'topicId',label:'Tema',type:'select',options:f4TopicOptions(sid,v.topicId,'Sin tema')},
    {name:'kind',label:'Tipo',type:'select',options:[['mc','Opción múltiple'],['open','Abierta']].map(o=>`<option value="${o[0]}" ${o[0]===(v.kind||'mc')?'selected':''}>${o[1]}</option>`).join('')},
    {name:'prompt',label:'Pregunta',type:'textarea',rows:2},
    {name:'optionsText',label:'Opciones (una por línea, solo opción múltiple)',type:'textarea',rows:4},
    {name:'answerIndex',label:'Número de la opción correcta (1 = primera)',type:'number',min:1,max:8},
    {name:'answerText',label:'Respuesta esperada (solo abierta)',type:'textarea',rows:2},
    {name:'explanation',label:'Explicación (opcional)',type:'textarea',rows:2}];
  if(kind==='project')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid,'Sin materia')},
    {name:'title',label:'Título del proyecto'},
    {name:'objective',label:'Objetivo',type:'textarea'},
    {name:'kind',label:'Tipo',type:'select',options:[['individual','Individual'],['grupal','Grupal']].map(o=>`<option value="${o[0]}" ${o[0]===(v.kind||'individual')?'selected':''}>${o[1]}</option>`).join('')},
    {name:'members',label:'Integrantes (si es grupal)'},
    {name:'priority',label:'Prioridad',type:'select',options:['Alta','Media','Baja'].map(p=>`<option value="${p}" ${p===(v.priority||'Media')?'selected':''}>${p}</option>`).join('')},
    {name:'status',label:'Estado',type:'select',options:[['pendiente','Pendiente'],['en-curso','En curso'],['pausado','Pausado'],['completado','Completado']].map(o=>`<option value="${o[0]}" ${o[0]===(v.status||'pendiente')?'selected':''}>${o[1]}</option>`).join('')},
    {name:'startDate',label:'Fecha de inicio',type:'date'},
    {name:'dueDate',label:'Fecha de entrega',type:'date'}];
  if(kind==='concept')fields=[
    {name:'subjectId',label:'Materia',type:'select',options:f4SubjectOptions(sid,'Sin materia')},
    {name:'topicId',label:'Tema',type:'select',options:f4TopicOptions(sid,v.topicId,'Sin tema')},
    {name:'title',label:'Título'},
    {name:'kind',label:'Tipo',type:'select',options:[['concepto','Concepto'],['definicion','Definición'],['formula','Fórmula'],['ejemplo','Ejemplo'],['recurso','Recurso']].map(o=>`<option value="${o[0]}" ${o[0]===(v.kind||'concepto')?'selected':''}>${o[1]}</option>`).join('')},
    {name:'definition',label:'Definición / explicación',type:'textarea',rows:3},
    {name:'formula',label:'Fórmula (si aplica)',type:'textarea',rows:2},
    {name:'example',label:'Ejemplo',type:'textarea',rows:2},
    {name:'resourceUrl',label:'Recurso http/https (opcional)',placeholder:'https://…'},
    {name:'noteId',label:'Apunte relacionado',type:'select',options:'<option value="">Sin apunte</option>'+db.notes.filter(n=>inSem(n)&&(!sid||n.subjectId===sid)).map(n=>`<option value="${n.id}" ${n.id===v.noteId?'selected':''}>${esc(n.name)}</option>`).join('')},
    {name:'relatedIds',label:'Conceptos relacionados',type:'checks',options:db.concepts.filter(c=>c.id!==id&&f4InSem(c)).map(c=>({value:c.id,label:c.title+(c.subjectId?' · '+subName(c.subjectId):'')}))},
    {name:'tags',label:'Etiquetas (separadas por coma)'}];
  f4Editing={kind,id:id||null,fields:fields.map(f=>({name:f.name,type:f.type||'text'}))};
  $('f4Title').textContent=(id?'Editar ':'Nueva/o ')+titles[kind];
  const vals={...v,tags:Array.isArray(v.tags)?v.tags.join(', '):(v.tags||''),
    optionsText:(v.options||[]).join('\n'),
    answerIndex:v.answerIndex!=null?Number(v.answerIndex)+1:1};
  $('f4Fields').innerHTML=fields.map(f=>f4FieldHtml(f,vals[f.name])).join('');
  const dlg=$('f4Dlg');if(!dlg.open)dlg.showModal();
  setTimeout(()=>{const first=$('f4Fields').querySelector('input,textarea,select');if(first)first.focus()},40);
}
function f4Read(){
  const out={};
  for(const f of f4Editing.fields){
    const name=f.name;
    if(f.type==='checks'){out[name]=[...document.querySelectorAll('input[name="f4f_'+name+'"]:checked')].map(c=>c.value);continue}
    const el=$('f4f_'+name);out[name]=el?el.value.trim():'';
  }
  return out;
}
function f4Save(){
  if(!f4Editing)return;
  const{kind,id}=f4Editing;const d=f4Read();const now=new Date().toISOString();
  const cols={unit:'syllabusUnits',topic:'topics',flashcard:'flashcards',question:'questions',project:'projects',concept:'concepts'};
  let data={...d,updatedAt:now};let err=null;
  if(kind==='unit'){err=UniPure.unitError(data);if(!data.subjectId)err='Elige una materia.'}
  if(kind==='topic'){data.unitId=data.unitId||null;data.parentId=data.parentId||null;
    err=UniPure.topicError({...data,id:id||'nuevo'});if(!data.subjectId)err='Elige una materia.';
    if(data.parentId&&topicById(data.parentId)&&topicById(data.parentId).parentId)err='Solo hay tema y subtema: el padre ya es subtema.';}
  if(kind==='flashcard'){data.topicId=data.topicId||null;data.tags=UniPure.parseTags(data.tags);
    err=UniPure.flashcardError(data);if(!data.subjectId)err='Elige una materia.'}
  if(kind==='question'){data.topicId=data.topicId||null;
    data.options=String(data.optionsText||'').split('\n').map(s=>s.trim()).filter(Boolean);
    data.answerIndex=Number(data.answerIndex)-1;delete data.optionsText;
    if(data.kind==='open'){data.options=[];data.answerIndex=null}else data.answerText='';
    err=UniPure.questionError(data);if(!data.subjectId)err='Elige una materia.'}
  if(kind==='project'){data.subjectId=data.subjectId||null;err=UniPure.projectError(data)}
  if(kind==='concept'){data.subjectId=data.subjectId||null;data.topicId=data.topicId||null;data.noteId=data.noteId||null;
    data.tags=UniPure.parseTags(data.tags);
    if(data.resourceUrl)data.resourceUrl=UniPure.safeUrl(data.resourceUrl)||data.resourceUrl;
    err=UniPure.conceptError({...data,id:id||'nuevo'})}
  if(!err&&kind==='topic'){
    if(data.unitId&&(!unitById(data.unitId)||unitById(data.unitId).subjectId!==data.subjectId))data.unitId=null;
    if(data.parentId&&(!topicById(data.parentId)||topicById(data.parentId).subjectId!==data.subjectId))err='El tema padre debe ser de la misma materia.';
    data.noteIds=(data.noteIds||[]).filter(x=>{const n=db.notes.find(y=>y.id===x);return n&&n.subjectId===data.subjectId});
    data.resourceIds=(data.resourceIds||[]).filter(x=>{const r=db.resources.find(y=>y.id===x);return r&&r.subjectId===data.subjectId});
  }
  if(!err&&['flashcard','question','concept'].includes(kind)&&data.topicId
    &&(!topicById(data.topicId)||(data.subjectId&&topicById(data.topicId).subjectId!==data.subjectId)))data.topicId=null;
  if(!err&&kind==='concept'&&data.noteId){
    const n=db.notes.find(y=>y.id===data.noteId);
    if(!n||(data.subjectId&&n.subjectId!==data.subjectId))data.noteId=null;
  }
  if(!err&&data.subjectId&&!subs().some(x=>x.id===data.subjectId))err='Esa materia no es del semestre activo.';
  if(!err){
    const colName={unit:'syllabusUnits',topic:'topics',flashcard:'flashcards',question:'questions',project:'projects',concept:'concepts'}[kind];
    const field=kind==='flashcard'?'front':kind==='question'?'prompt':'title';
    const label={unit:'una unidad del temario',topic:'un tema',flashcard:'una flashcard',question:'una pregunta',project:'un proyecto',concept:'un concepto'}[kind];
    const dup=dupOf(db[colName],data[field],field,x=>{
      if(kind==='project'||kind==='concept')return (x.subjectId||null)===(data.subjectId||null)&&f4InSem(x);
      return x.subjectId===data.subjectId;
    },id);
    if(dup){alert('Ya existe '+label+' con ese nombre: «'+(dup[field]||'')+'». No se creó otro; edita el que ya tienes.');
      if(kind==='project')goProjects(data.subjectId||'');
      else if(kind==='concept')goKnowledge(data.subjectId||'');
      else if(data.subjectId)openSubjectPage(data.subjectId,kind==='unit'||kind==='topic'?'temario':'estudio');
      return}
  }
  if(err)return alert(err);
  data.sem=data.subjectId?subj(data.subjectId).sem:((id&&(db[cols[kind]].find(x=>x.id===id)||{}).sem)??db.sem);
  const col=db[cols[kind]];
  if(id){const item=col.find(x=>x.id===id);if(item)Object.assign(item,data)}
  else{
    const base={id:uid(),createdAt:now};
    if(kind==='flashcard')Object.assign(base,{srs:{intervalDays:0,reps:0,lapses:0,due:f4Today()},stats:{attempts:0,correct:0}});
    if(kind==='question')Object.assign(base,{srs:{intervalDays:0,reps:0,lapses:0,due:f4Today()},stats:{attempts:0,correct:0}});
    if(kind==='project')Object.assign(base,{stages:[],deliverables:[],links:[]});
    col.push({...base,...data});
  }
  $('f4Dlg').close();f4Editing=null;save();render();
}
function f4Delete(kind,id){
  const cols={unit:'syllabusUnits',topic:'topics',flashcard:'flashcards',question:'questions',project:'projects',concept:'concepts',mock:'mockExams'};
  const labels={unit:'esta unidad (los temas quedan sin unidad)',topic:'este tema (subtemas y estudio quedan sin tema)',
    flashcard:'esta flashcard',question:'esta pregunta',project:'este proyecto',concept:'este concepto',mock:'este simulacro'};
  if(!confirm('¿Eliminar '+labels[kind]+'?'))return;
  db[cols[kind]]=db[cols[kind]].filter(x=>x.id!==id);
  if(kind==='unit')db.topics.forEach(t=>{if(t.unitId===id)t.unitId=null});
  if(kind==='topic'){
    db.topics.forEach(t=>{if(t.parentId===id)t.parentId=null});
    [...db.flashcards,...db.questions,...db.concepts].forEach(x=>{if(x.topicId===id)x.topicId=null});
    db.notes.forEach(n=>{if(n.topicId===id)n.topicId=null});
  }
  if(kind==='concept')db.concepts.forEach(c=>{c.relatedIds=(c.relatedIds||[]).filter(r=>r!==id)});
  save();render();
}
function f4SetTopicStatus(id,status){
  const t=topicById(id);if(!t||!UniPure.TOPIC_STATUSES.includes(status))return;
  t.status=status;t.updatedAt=new Date().toISOString();save();render();
}

/* ---------- Temario por materia ---------- */
function f4TopicHtml(t,depth){
  const notes=(t.noteIds||[]).map(id=>db.notes.find(n=>n.id===id)).filter(n=>n&&n.subjectId===t.subjectId);
  const resources=(t.resourceIds||[]).map(id=>db.resources.find(r=>r.id===id)).filter(r=>r&&r.subjectId===t.subjectId);
  const cards=db.flashcards.filter(c=>c.topicId===t.id),qs=db.questions.filter(q=>q.topicId===t.id);
  return `<div class="item f4-topic" style="margin-left:${depth?22:0}px">
    <div style="flex:1;min-width:0">
      <div class="row" style="gap:6px"><strong>${depth?'↳ ':''}${esc(t.title)}</strong>
      <span class="pill">${UniPure.TOPIC_STATUS_LABEL[t.status]||'Sin estudiar'} · ${UniPure.topicProgressValue(t.status)}%</span>
      ${cards.length?`<span class="pill">${cards.length} flashcard(s)</span>`:''}
      ${qs.length?`<span class="pill">${qs.length} pregunta(s)</span>`:''}</div>
      ${t.objective?`<div class="meta" style="margin-top:3px">Objetivo: ${esc(t.objective)}</div>`:''}
      ${notes.length||resources.length?`<div class="row" style="margin-top:7px">
        ${notes.map(n=>`<button class="small" onclick="openNoteFromSearch('${n.id}')">📝 ${esc(n.name)}</button>`).join('')}
        ${resources.map(r=>`<button class="small" onclick="openResource('${r.id}')">▶ ${esc(r.name)}</button>`).join('')}
      </div>`:''}
      <div class="row" style="margin-top:8px">
        <label class="meta" for="ts-${t.id}">Estado</label>
        <select id="ts-${t.id}" onchange="f4SetTopicStatus('${t.id}',this.value)" aria-label="Estado de ${esc(t.title)}">
          ${UniPure.TOPIC_STATUSES.map(s=>`<option value="${s}" ${s===t.status?'selected':''}>${UniPure.TOPIC_STATUS_LABEL[s]}</option>`).join('')}
        </select>
        <button class="small" onclick="f4Open('flashcard',null,{subjectId:'${t.subjectId}',topicId:'${t.id}'})">+ Flashcard</button>
        <button class="small" onclick="f4Open('question',null,{subjectId:'${t.subjectId}',topicId:'${t.id}'})">+ Pregunta</button>
        <button class="small" onclick="f4Open('concept',null,{subjectId:'${t.subjectId}',topicId:'${t.id}'})">+ Concepto</button>
      </div>
    </div>
    <div class="row" style="gap:4px">
      <button class="icon-btn ghost" aria-label="Editar tema ${esc(t.title)}" onclick="f4Open('topic','${t.id}')">✎</button>
      <button class="icon-btn ghost danger" aria-label="Eliminar tema ${esc(t.title)}" onclick="f4Delete('topic','${t.id}')">✕</button>
    </div></div>`;
}
function f4SyllabusHtml(s){
  ensureF4();
  const units=db.syllabusUnits.filter(u=>u.subjectId===s.id);
  const topics=db.topics.filter(t=>t.subjectId===s.id);
  const prog=UniPure.progressOfTopics(topics);
  const topicBlock=(unitId)=>{
    const roots=topics.filter(t=>(t.unitId||null)===unitId&&!t.parentId);
    if(!roots.length)return'<p class="meta">Sin temas aquí todavía.</p>';
    return roots.map(t=>f4TopicHtml(t,0)+topics.filter(x=>x.parentId===t.id).map(x=>f4TopicHtml(x,1)).join('')).join('');
  };
  return `<div class="status-banner"><div><span class="eyebrow">Temario · ${esc(s.name)}</span>
      <strong>Progreso real: ${prog.percent}%</strong>
      <div class="meta">${prog.dominated}/${prog.total} tema(s) dominado(s) · ${prog.inProgress} en estudio/repaso. Se calcula del estado de cada tema, sin inventar avance.</div>
      ${f4PctBar(prog.percent,'Progreso del temario de '+s.name)}</div>
    <div class="row"><button class="primary" onclick="f4Open('unit',null,{subjectId:'${s.id}'})">+ Unidad</button>
    <button onclick="f4Open('topic',null,{subjectId:'${s.id}'})">+ Tema</button></div></div>
    ${units.length||topics.length?'':emptyState('Temario vacío','Agrega la primera unidad y sus temas/subtemas con objetivos. El progreso saldrá del estado real de cada tema.',
      `<button class="primary small" onclick="f4Open('unit',null,{subjectId:'${s.id}'})">+ Primera unidad</button>`)}
    ${units.map(u=>{const ut=topics.filter(t=>t.unitId===u.id);const up=UniPure.progressOfTopics(ut);
      return `<section class="section"><div class="section-head"><div><h2>${esc(u.title)}</h2>
        ${u.objective?`<p class="meta" style="margin:2px 0 0">Objetivo: ${esc(u.objective)}</p>`:''}
        <p class="meta" style="margin:2px 0 0">Unidad: ${up.percent}% · ${up.dominated}/${up.total} dominado(s)</p>${f4PctBar(up.percent,'Progreso de '+u.title)}</div>
        <div class="row"><button class="small" onclick="f4Open('topic',null,{subjectId:'${s.id}',unitId:'${u.id}'})">+ Tema</button>
        <button class="small" onclick="f4Open('unit','${u.id}')">Editar unidad</button>
        <button class="small danger" onclick="f4Delete('unit','${u.id}')">Eliminar</button></div></div>
        <div class="item-list">${topicBlock(u.id)}</div></section>`}).join('')}
    ${topics.some(t=>!t.unitId)?`<section class="section"><div class="section-head"><h2>Temas sin unidad</h2></div>
      <div class="item-list">${topicBlock(null)}</div></section>`:''}`;
}

/* ---------- Centro de estudio ---------- */
function goStudy(subjectId){if(subjectId)ui.f4StudySubject=subjectId;view={page:'study',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function goProjects(subjectId){if(subjectId)ui.f4ProjSubject=subjectId;view={page:'projects',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function goAnalytics(){view={page:'analytics',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function goKnowledge(subjectId){if(subjectId)ui.f4KbSubject=subjectId;view={page:'knowledge',subjectId:null,tab:'resumen'};ui.openNote=null;render();window.scrollTo(0,0)}
function f4StudyFilter(list){
  return list.filter(x=>(ui.f4StudySubject?x.subjectId===ui.f4StudySubject:f4InSem(x))
    &&(!ui.f4StudyTopic||x.topicId===ui.f4StudyTopic));
}
function f4RecordAnswer(item,correct){
  item.stats=item.stats||{attempts:0,correct:0};
  item.stats.attempts++;if(correct)item.stats.correct++;
  item.srs=UniPure.srsNext(item.srs,correct,f4Today());
  item.updatedAt=new Date().toISOString();
}
function f4StartReview(){
  const due=f4StudyFilter(db.flashcards).filter(c=>UniPure.isDue(c.srs,f4Today()));
  const queue=(due.length?due:f4StudyFilter(db.flashcards)).map(c=>c.id);
  if(!queue.length)return alert('No hay flashcards con este filtro. Crea la primera.');
  ui.f4Review={queue,idx:0,flipped:false,known:0,unknown:0,onlyDue:!!due.length};
  render();
}
function f4ReviewAnswer(known){
  const r=ui.f4Review;if(!r)return;
  const card=db.flashcards.find(c=>c.id===r.queue[r.idx]);if(!card)return;
  f4RecordAnswer(card,known);
  if(known)r.known++;else r.unknown++;
  r.idx++;r.flipped=false;save();render();
}
function f4PracticeMc(qid,idx){
  if(ui.f4Practice[qid]&&ui.f4Practice[qid].chosen!==undefined)return;
  const q=db.questions.find(x=>x.id===qid);if(!q)return;
  const correct=Number(idx)===q.answerIndex;
  ui.f4Practice[qid]={chosen:Number(idx),correct};
  f4RecordAnswer(q,correct);save();render();
}
function f4PracticeOpen(qid,correct){
  if(ui.f4Practice[qid]&&ui.f4Practice[qid].marked)return;
  const q=db.questions.find(x=>x.id===qid);if(!q)return;
  ui.f4Practice[qid]={revealed:true,correct:!!correct,marked:true};
  f4RecordAnswer(q,!!correct);save();render();
}
function f4StartMock(){
  const pool=f4StudyFilter(db.questions);
  if(!pool.length)return alert('No hay preguntas con este filtro. Crea preguntas primero.');
  const shuffled=[...pool].sort(()=>Math.random()-.5).slice(0,20);
  ui.f4Mock={ids:shuffled.map(q=>q.id),answers:{},result:null,subjectId:ui.f4StudySubject||null};
  render();window.scrollTo(0,0);
}
function f4MockAnswer(qid,val){if(ui.f4Mock)ui.f4Mock.answers[qid]=val}
function f4SubmitMock(){
  const m=ui.f4Mock;if(!m)return;
  const qs=m.ids.map(id=>db.questions.find(q=>q.id===id)).filter(Boolean);
  const result=UniPure.scoreMock(qs,m.answers);
  qs.forEach(q=>{
    const err=result.errors.some(e=>e.questionId===q.id);
    f4RecordAnswer(q,!err);
  });
  const record={id:uid(),date:new Date().toISOString(),subjectId:m.subjectId,sem:db.sem,
    total:result.total,correct:result.correct,score:result.score,errors:result.errors};
  db.mockExams.push(record);m.result=record;save();render();window.scrollTo(0,0);
}
function f4QuestionHtml(q){
  const p=ui.f4Practice[q.id];
  const st=q.stats||{attempts:0,correct:0};
  let answer='';
  if(q.kind==='mc')answer=`<div class="f4-options" role="group" aria-label="Opciones de respuesta">
    ${(q.options||[]).map((o,i)=>`<button class="f4-option ${p&&p.chosen===i?(p.correct?'ok':'bad'):''} ${p&&i===q.answerIndex?'correct':''}"
      onclick="f4PracticeMc('${q.id}',${i})" aria-pressed="${!!(p&&p.chosen===i)}">${String.fromCharCode(65+i)}. ${esc(o)}</button>`).join('')}</div>
    ${p?`<p class="meta" role="status">${p.correct?'✅ Correcta.':'❌ Incorrecta; la correcta está marcada.'}${q.explanation?' '+esc(q.explanation):''} Próximo repaso: ${esc(q.srs&&q.srs.due||'hoy')}.</p>`:''}`;
  else answer=p&&p.revealed
    ?`<div class="card-box"><span class="eyebrow">Respuesta esperada</span><p style="margin:0">${esc(q.answerText)}</p>
      ${q.explanation?`<p class="meta">${esc(q.explanation)}</p>`:''}
      ${p.marked?`<p class="meta" role="status">${p.correct?'✅ Marcada como sabida.':'❌ Marcada para repasar.'} Próximo repaso: ${esc(q.srs&&q.srs.due||'hoy')}.</p>`
        :`<div class="row" style="margin-top:8px"><button class="small primary" onclick="f4PracticeOpen('${q.id}',true)">La sabía</button>
          <button class="small" onclick="f4PracticeOpen('${q.id}',false)">No la sabía</button></div>`}</div>`
    :`<button class="small" onclick="ui.f4Practice['${q.id}']={revealed:true};render()">Revelar respuesta</button>`;
  return `<div class="item"><div style="flex:1;min-width:0">
    <div class="row" style="gap:6px"><span class="u-title">${esc(q.prompt)}</span>
      <span class="pill">${q.kind==='mc'?'Opción múltiple':'Abierta'}</span>
      <span class="pill">${esc(subName(q.subjectId))}${q.topicId&&topicById(q.topicId)?' · '+esc(topicById(q.topicId).title):''}</span>
      ${st.attempts?`<span class="pill">${st.correct}/${st.attempts} aciertos</span>`:''}</div>
    <div style="margin-top:9px">${answer}</div></div>
    <div class="row" style="gap:4px"><button class="icon-btn ghost" aria-label="Editar pregunta" onclick="f4Open('question','${q.id}')">✎</button>
    <button class="icon-btn ghost danger" aria-label="Eliminar pregunta" onclick="f4Delete('question','${q.id}')">✕</button></div></div>`;
}
function f4CardHtml(c){
  const due=UniPure.isDue(c.srs,f4Today());
  return `<div class="item"><div style="flex:1;min-width:0">
    <div class="u-title">${esc(c.front)}</div>
    <div class="meta" style="margin-top:3px">${esc(subName(c.subjectId))}${c.topicId&&topicById(c.topicId)?' · '+esc(topicById(c.topicId).title):''}
    · ${due?'vencida para repasar':'próximo repaso '+esc(c.srs&&c.srs.due||'')} · intervalo ${esc(c.srs&&c.srs.intervalDays||0)} día(s)
    ${(c.tags||[]).map(t=>' · #'+esc(t)).join('')}</div>
    <details style="margin-top:6px"><summary class="meta">Ver reverso</summary><p style="margin:6px 0 0">${esc(c.back)}</p></details></div>
    <div class="row" style="gap:4px"><button class="icon-btn ghost" aria-label="Editar flashcard" onclick="f4Open('flashcard','${c.id}')">✎</button>
    <button class="icon-btn ghost danger" aria-label="Eliminar flashcard" onclick="f4Delete('flashcard','${c.id}')">✕</button></div></div>`;
}
function renderStudy(){
  ensureF4();
  const cards=f4StudyFilter(db.flashcards),qs=f4StudyFilter(db.questions);
  const due=cards.filter(c=>UniPure.isDue(c.srs,f4Today()));
  const mastery=UniPure.masteryByTopic(db.topics.filter(t=>f4InSem(t)
    &&(!ui.f4StudySubject||t.subjectId===ui.f4StudySubject)),db.flashcards.filter(inSem),db.questions.filter(inSem));
  const mocks=[...db.mockExams.filter(f4InSem)].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  let review='';
  if(ui.f4Review){
    const r=ui.f4Review;
    if(r.idx>=r.queue.length)review=`<section class="section"><div class="card-box" role="status">
      <span class="eyebrow">Repaso terminado</span><strong>${r.known} sabida(s) · ${r.unknown} por repasar</strong>
      <p class="meta">La repetición espaciada ya movió cada fecha: acierto alarga el intervalo, fallo vence hoy.</p>
      <button class="small" onclick="ui.f4Review=null;render()">Cerrar repaso</button></div></section>`;
    else{
      const c=db.flashcards.find(x=>x.id===r.queue[r.idx]);
      if(c)review=`<section class="section" aria-label="Repaso de flashcards">
        <div class="section-head"><h2>Repaso ${r.idx+1}/${r.queue.length}${r.onlyDue?' · vencidas':''}</h2>
        <button class="small" onclick="ui.f4Review=null;render()">Salir (Escape también cierra menús)</button></div>
        <button class="f4-flashcard ${r.flipped?'flipped':''}" onclick="ui.f4Review.flipped=!ui.f4Review.flipped;render()"
          aria-label="Flashcard: ${esc(r.flipped?c.back:c.front)}. Toca para voltear">
          <span class="eyebrow">${r.flipped?'Reverso':'Frente'} · ${esc(subName(c.subjectId))}${c.topicId&&topicById(c.topicId)?' · '+esc(topicById(c.topicId).title):''}</span>
          <span class="f4-flash-text">${esc(r.flipped?c.back:c.front)}</span>
          <span class="meta">${r.flipped?'¿La sabías?':'Toca o pulsa Enter para voltear'}</span></button>
        ${r.flipped?`<div class="row" style="justify-content:center;margin-top:10px">
          <button class="primary" onclick="f4ReviewAnswer(true)">✓ Sé</button>
          <button onclick="f4ReviewAnswer(false)">✕ No sé</button></div>`:''}
      </section>`;
    }
  }
  let mock='';
  if(ui.f4Mock){
    const m=ui.f4Mock,qsMock=m.ids.map(id=>db.questions.find(q=>q.id===id)).filter(Boolean);
    mock=`<section class="section" aria-label="Simulacro"><div class="section-head">
      <h2>Simulacro (${qsMock.length} pregunta(s))</h2>
      <button class="small" onclick="ui.f4Mock=null;render()">Cerrar</button></div>
      ${m.result?`<div class="card-box" role="status"><span class="eyebrow">Resultado guardado</span>
        <strong style="font-size:22px">${m.result.score}/100</strong>
        <p class="meta">${m.result.correct} de ${m.result.total} correctas · ${esc(new Date(m.result.date).toLocaleString(appLocale()))}</p>
        ${m.result.errors.length?`<h3>Errores para corregir</h3><div class="item-list">${m.result.errors.map(e=>`<div class="item"><div>
          <strong>${esc(e.prompt)}</strong><div class="meta">Tu respuesta: ${esc(e.chosen||'(sin responder)')} · Correcta: ${esc(e.expected)}</div></div></div>`).join('')}</div>`
          :'<p>Sin errores. 🎉</p>'}</div>`
      :`<div class="item-list">${qsMock.map((q,i)=>`<div class="item"><div style="flex:1;min-width:0">
          <strong>${i+1}. ${esc(q.prompt)}</strong><div class="meta">${esc(subName(q.subjectId))}</div>
          ${q.kind==='mc'?`<div class="f4-options">${(q.options||[]).map((o,j)=>`<label class="f4-option-label">
            <input type="radio" name="mock-${q.id}" value="${j}" onchange="f4MockAnswer('${q.id}',this.value)"> ${String.fromCharCode(65+j)}. ${esc(o)}</label>`).join('')}</div>`
          :`<label class="meta" for="mock-${q.id}">Tu respuesta</label>
            <textarea id="mock-${q.id}" rows="2" oninput="f4MockAnswer('${q.id}',this.value)" placeholder="Respuesta breve: se compara con la respuesta esperada…"></textarea>`}
        </div></div>`).join('')}</div>
        <button class="primary" style="margin-top:12px" onclick="f4SubmitMock()">Calificar simulacro</button>`}
    </section>`;
  }
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">${esc(curSemObj().name)} · Nova-9 aprueba</span>
      <h1>Centro de estudio</h1>
      <p class="page-sub">Flashcards con repetición espaciada, preguntas, simulacros y dominio por tema. Todo conectado a tus materias y temas.</p></div>
      <div class="row"><button class="primary" onclick="f4Open('flashcard',null,{subjectId:ui.f4StudySubject||undefined})">+ Flashcard</button>
      <button onclick="f4Open('question',null,{subjectId:ui.f4StudySubject||undefined})">+ Pregunta</button></div></div>
    <div class="form-bar">
      <label class="meta" for="f4StudySubject">Materia</label>
      <select id="f4StudySubject" onchange="ui.f4StudySubject=this.value;ui.f4StudyTopic='';render()">${f4SubjectOptions(ui.f4StudySubject,'Todas las del semestre')}</select>
      <label class="meta" for="f4StudyTopic">Tema</label>
      <select id="f4StudyTopic" onchange="ui.f4StudyTopic=this.value;render()"><option value="">Todos los temas</option>${db.topics.filter(t=>ui.f4StudySubject?t.subjectId===ui.f4StudySubject:f4InSem(t)).map(t=>`<option value="${t.id}" ${t.id===ui.f4StudyTopic?'selected':''}>${esc(t.title)} · ${esc(subName(t.subjectId))}</option>`).join('')}</select>
      <button class="primary" onclick="f4StartReview()">Repasar flashcards (${due.length} vencida(s))</button>
      <button onclick="f4StartMock()">Simulacro (${qs.length} pregunta(s))</button>
      <button onclick="openFocus()">Pomodoro</button>
      <button onclick="ui.f4Practice={};render()">Reiniciar práctica</button>
    </div>
    <div class="stats">
      <div class="stat"><b>${cards.length}</b><span>Flashcards</span></div>
      <div class="stat"><b>${due.length}</b><span>Vencidas hoy</span></div>
      <div class="stat"><b>${qs.length}</b><span>Preguntas</span></div>
      <div class="stat"><b>${mocks.length?mocks[0].score+'/100':'—'}</b><span>Último simulacro</span></div>
    </div>
    ${review}${mock}
    <section class="section"><div class="section-head"><h2>Estudio inteligente</h2>
      <span class="meta">Solo datos reales: errores, temas sin dominar, Pomodoro y exámenes cercanos</span></div>
      ${f4SuggestionsHtml(6)}</section>
    <section class="section"><div class="section-head"><h2>Dominio por tema</h2></div>
      ${mastery.length?`<div class="item-list">${mastery.map(m=>`<div class="item"><div style="flex:1;min-width:0">
        <div class="row" style="gap:6px"><strong>${esc(m.title)}</strong><span class="pill">${esc(subName(m.subjectId))}</span>
        <span class="pill">${UniPure.TOPIC_STATUS_LABEL[m.status]||m.status} · ${m.progress}%</span>
        ${m.accuracy!==null?`<span class="pill">${m.correct}/${m.attempts} aciertos (${m.accuracy}%)</span>`:'<span class="pill">sin intentos</span>'}</div>
        ${f4PctBar(m.accuracy!==null?m.accuracy:m.progress,'Dominio de '+m.title)}
        <div class="meta">${m.cards} flashcard(s) · ${m.questions} pregunta(s)</div></div></div>`).join('')}</div>`
      :emptyState('Sin temas todavía','Crea el temario dentro de cada materia para medir dominio por tema.',
        `<button class="primary small" onclick="goSubjects()">Ir a materias</button>`)}</section>
    <section class="section"><div class="section-head"><h2>Flashcards</h2>
      <button class="small primary" onclick="f4Open('flashcard',null,{subjectId:ui.f4StudySubject||undefined,topicId:ui.f4StudyTopic||undefined})">+ Nueva</button></div>
      <div class="item-list">${cards.length?cards.map(f4CardHtml).join('')
        :emptyState('Sin flashcards','Crea tarjetas por materia/tema y repásalas volteando: sé / no sé mueve su próxima fecha.')}</div></section>
    <section class="section"><div class="section-head"><h2>Preguntas de práctica</h2>
      <button class="small primary" onclick="f4Open('question',null,{subjectId:ui.f4StudySubject||undefined,topicId:ui.f4StudyTopic||undefined})">+ Nueva</button></div>
      <div class="item-list">${qs.length?qs.map(f4QuestionHtml).join('')
        :emptyState('Sin preguntas','Agrega opción múltiple o abiertas para practicar y armar simulacros con calificación.')}</div></section>
    <section class="section"><div class="section-head"><h2>Historial de simulacros</h2></div>
      <div class="item-list">${mocks.length?mocks.slice(0,10).map(m=>`<div class="item"><div style="flex:1">
        <strong>${m.score}/100</strong> <span class="meta">${m.correct}/${m.total} · ${esc(new Date(m.date).toLocaleString(appLocale()))}${m.subjectId?' · '+esc(subName(m.subjectId)):''}</span>
        ${(m.errors||[]).length?`<div class="meta">Errores: ${m.errors.map(e=>esc(e.prompt)).join(' · ')}</div>`:''}</div>
        <button class="icon-btn ghost danger" aria-label="Eliminar simulacro" onclick="f4Delete('mock','${m.id}')">✕</button></div>`).join('')
        :emptyState('Sin simulacros','Inicia uno con tus preguntas: se califica, guarda errores y ajusta la repetición espaciada.')}</div></section>`;
}

/* ---------- Proyectos ---------- */
function f4ProjectHtml(p){
  const prog=UniPure.projectProgress(p);
  const stages=p.stages||[],deliverables=p.deliverables||[],links=p.links||[];
  const checkList=(kind,list)=>list.length?list.map(x=>`<div class="check-row">
      <label><input type="checkbox" ${x.done?'checked':''} onchange="f4ToggleProjectItem('${p.id}','${kind}','${x.id}')">
      <span class="${x.done?'done':''}">${esc(x.title)}${x.dueDate?' · '+esc(x.dueDate)+' ('+when(x.dueDate)+')':''}</span></label>
      <button type="button" class="ghost small danger" aria-label="Eliminar ${esc(x.title)}" onclick="f4DeleteProjectItem('${p.id}','${kind}','${x.id}')">✕</button></div>`).join('')
    :'<p class="meta">Sin elementos todavía.</p>';
  return `<div class="item" style="display:block">
    <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div style="flex:1;min-width:220px">
        <div class="row" style="gap:6px"><strong>${esc(p.title)}</strong>
          <span class="pill ${p.priority==='Alta'?'alta':p.priority==='Media'?'pend':''}">${esc(p.priority||'Media')}</span>
          <span class="pill">${p.kind==='grupal'?'Grupal':'Individual'}</span>
          <span class="pill">${esc(p.status||'pendiente')}</span>
          ${p.subjectId?`<span class="pill">${esc(subName(p.subjectId))}</span>`:''}</div>
        ${p.objective?`<div class="meta" style="margin-top:4px">Objetivo: ${esc(p.objective)}</div>`:''}
        <div class="meta" style="margin-top:3px">${p.startDate?'Inicio '+esc(p.startDate)+' · ':''}${p.dueDate?'Entrega '+esc(p.dueDate)+' ('+when(p.dueDate)+')':'Sin fecha de entrega'}${p.members?' · Integrantes: '+esc(p.members):''}</div>
        <div class="meta" style="margin-top:6px">Progreso calculado: <strong>${prog}%</strong> (etapas 70% + entregables 30% cuando hay ambos)</div>
        ${f4PctBar(prog,'Progreso de '+p.title)}
      </div>
      <div class="row" style="gap:4px;align-items:flex-start">
        <button class="small" onclick="f4Open('project','${p.id}')">Editar</button>
        <button class="small danger" onclick="f4Delete('project','${p.id}')">Eliminar</button>
      </div>
    </div>
    <div class="f4-two">
      <div><h3 class="f4-h3">Etapas (${stages.filter(x=>x.done).length}/${stages.length})</h3>${checkList('stages',stages)}
        <div class="row" style="margin-top:8px"><input id="st-${p.id}" placeholder="Nueva etapa…" aria-label="Nueva etapa de ${esc(p.title)}"
          onkeydown="if(event.key==='Enter')f4AddProjectItem('${p.id}','stages')">
        <button class="small" onclick="f4AddProjectItem('${p.id}','stages')">+ Etapa</button></div></div>
      <div><h3 class="f4-h3">Entregables (${deliverables.filter(x=>x.done).length}/${deliverables.length})</h3>${checkList('deliverables',deliverables)}
        <div class="row" style="margin-top:8px"><input id="de-${p.id}" placeholder="Nuevo entregable…" aria-label="Nuevo entregable de ${esc(p.title)}"
          onkeydown="if(event.key==='Enter')f4AddProjectItem('${p.id}','deliverables')">
        <input id="ded-${p.id}" type="date" aria-label="Fecha del entregable">
        <button class="small" onclick="f4AddProjectItem('${p.id}','deliverables')">+ Entregable</button></div></div>
    </div>
    <div style="margin-top:12px"><h3 class="f4-h3">Recursos / enlaces</h3>
      ${links.length?`<div class="row">${links.map(l=>`<span class="row" style="gap:2px">
        <button class="small" onclick="f4OpenProjectLink('${p.id}','${l.id}')">▶ ${esc(l.title||l.url)}</button>
        <button class="ghost small danger" aria-label="Quitar enlace ${esc(l.title||l.url)}" onclick="f4DeleteProjectItem('${p.id}','links','${l.id}')">✕</button></span>`).join('')}</div>`
        :'<p class="meta">Sin enlaces.</p>'}
      <div class="row" style="margin-top:8px">
        <input id="lt-${p.id}" placeholder="Título del enlace" aria-label="Título del enlace">
        <input id="lu-${p.id}" placeholder="https://…" aria-label="URL del enlace (solo http/https)" style="flex:1;min-width:180px">
        <button class="small" onclick="f4AddProjectLink('${p.id}')">+ Enlace</button>
      </div></div>
  </div>`;
}
function f4OpenProjectLink(pid,linkId){
  const pr=db.projects.find(x=>x.id===pid);if(!pr)return;
  const l=(pr.links||[]).find(x=>x.id===linkId);if(l)openResourceViewer(l.title||'Enlace',l.url);
}
function f4OpenConceptResource(id){
  const c=db.concepts.find(x=>x.id===id);if(c&&c.resourceUrl)openResourceViewer(c.title,c.resourceUrl);
}
function f4AddProjectItem(pid,kind){
  const p=db.projects.find(x=>x.id===pid);if(!p)return;
  const inp=$(kind==='stages'?'st-'+pid:'de-'+pid);
  const title=inp.value.trim();if(!title)return alert('Escribe el título.');
  if(title.length>200)return alert('Título demasiado largo.');
  const due=kind==='deliverables'?$('ded-'+pid).value:'';
  if(due&&!UniPure.isValidDateStr(due))return alert('Fecha inválida.');
  p[kind]=p[kind]||[];
  if(dupBlock(dupOf(p[kind],title,'title'),kind==='stages'?'una etapa':'un entregable'))return;
  p[kind].push({id:uid(),title,done:false,dueDate:due||''});
  if(p.status==='pendiente')p.status='en-curso';
  save();render();
}
function f4ToggleProjectItem(pid,kind,itemId){
  const p=db.projects.find(x=>x.id===pid);if(!p)return;
  const item=(p[kind]||[]).find(x=>x.id===itemId);if(!item)return;
  item.done=!item.done;
  if(UniPure.projectProgress(p)>=100)p.status='completado';
  else if(p.status==='completado')p.status='en-curso';
  save();render();
}
function f4DeleteProjectItem(pid,kind,itemId){
  const p=db.projects.find(x=>x.id===pid);if(!p)return;
  p[kind]=(p[kind]||[]).filter(x=>x.id!==itemId);save();render();
}
function f4AddProjectLink(pid){
  const p=db.projects.find(x=>x.id===pid);if(!p)return;
  const url=UniPure.safeUrl($('lu-'+pid).value.trim());
  if(!url)return alert('Pega un enlace válido http:// o https:// (no se aceptan otros esquemas).');
  p.links=p.links||[];
  const linkTitle=$('lt-'+pid).value.trim().slice(0,200)||url;
  if(dupBlock(dupOf(p.links,linkTitle,'title'),'un enlace'))return;
  if(p.links.some(l=>l.url===url))return alert('Ese enlace ya está en el proyecto. No se duplicó.');
  p.links.push({id:uid(),title:linkTitle,url});
  save();render();
}
function f4ProjectsList(subjectId){
  ensureF4();
  return db.projects.filter(p=>(subjectId?p.subjectId===subjectId
      :(ui.f4ProjSubject?p.subjectId===ui.f4ProjSubject:f4InSem(p)))
    &&(!ui.f4ProjFilter||p.status===ui.f4ProjFilter||(ui.f4ProjFilter==='activos'&&p.status!=='completado')))
    .sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
}
function renderProjects(){
  const list=f4ProjectsList(null);
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">${esc(curSemObj().name)}</span><h1>Proyectos</h1>
      <p class="page-sub">Etapas, entregables, fechas, recursos validados y progreso calculado. Individuales o grupales.</p></div>
      <button class="primary" onclick="f4Open('project',null,{subjectId:ui.f4ProjSubject||undefined})">+ Nuevo proyecto</button></div>
    <div class="form-bar">
      <label class="meta" for="f4ProjSubject">Materia</label>
      <select id="f4ProjSubject" onchange="ui.f4ProjSubject=this.value;render()">${f4SubjectOptions(ui.f4ProjSubject,'Todas')}</select>
      <div class="filter-bar" style="margin:0" role="group" aria-label="Filtro de proyectos">
        ${[['','Todos'],['activos','Activos'],['completado','Completados'],['pausado','Pausados']]
          .map(a=>`<button class="chip ${ui.f4ProjFilter===a[0]?'on':''}" aria-pressed="${ui.f4ProjFilter===a[0]}" onclick="ui.f4ProjFilter='${a[0]}';render()">${a[1]}</button>`).join('')}
      </div>
    </div>
    <div class="item-list">${list.length?list.map(f4ProjectHtml).join('')
      :emptyState('Sin proyectos en esta vista','Crea un proyecto con objetivo, etapas y entregables; el progreso se calcula solo.',
        `<button class="primary small" onclick="f4Open('project')">+ Nuevo proyecto</button>`)}</div>`;
}

/* ---------- Analíticas (solo datos reales, SVG/CSS sin librerías) ---------- */
function f4LineChart(points,label){
  if(points.length<2)return'<p class="meta">Se necesitan al menos 2 calificaciones para dibujar la evolución.</p>';
  const w=640,h=190,pad=34;
  const xs=i=>pad+i*(w-pad*2)/(points.length-1);
  const ys=v=>h-pad-(Math.max(0,Math.min(100,v))/100)*(h-pad*2);
  const line=points.map((p,i)=>xs(i).toFixed(1)+','+ys(p.cumulative).toFixed(1)).join(' ');
  return `<svg class="f4-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
    ${[0,50,100].map(v=>`<line x1="${pad}" y1="${ys(v)}" x2="${w-pad}" y2="${ys(v)}" class="f4-grid"/>
      <text x="4" y="${ys(v)+4}" class="f4-axis">${v}</text>`).join('')}
    <line x1="${pad}" y1="${ys(db.settings.pass||70)}" x2="${w-pad}" y2="${ys(db.settings.pass||70)}" class="f4-pass"/>
    <text x="${w-pad-92}" y="${ys(db.settings.pass||70)-5}" class="f4-axis">mínima ${esc(db.settings.pass||70)}</text>
    <polyline points="${line}" class="f4-line"/>
    ${points.map((p,i)=>`<circle cx="${xs(i)}" cy="${ys(p.cumulative)}" r="4" class="f4-dot">
      <title>${esc(p.label)}: ${p.value} · acumulado ${p.cumulative}${p.date?' · '+esc(p.date):''}</title></circle>`).join('')}
  </svg>`;
}
function renderAnalytics(){
  ensureF4();
  const semSubs=subs();
  const perf=UniPure.subjectPerformance(semSubs,db.grades);
  const withAvg=perf.filter(p=>p.avg!==null);
  const general=withAvg.length?withAvg.reduce((a,p)=>a+p.avg,0)/withAvg.length:null;
  const credits=UniPure.creditsSummary(semSubs);
  const evolution=UniPure.gradeEvolution(db.grades.filter(inSem));
  const trend=UniPure.trendOf(evolution.map(p=>p.value));
  const focus=((db.meta&&db.meta.focusLog)||[]).filter(x=>x.sem===db.sem);
  const focusMin=focus.reduce((a,x)=>a+(Number(x.minutes)||0),0);
  const topicsProg=UniPure.progressOfTopics(db.topics.filter(f4InSem));
  const mocks=db.mockExams.filter(f4InSem);
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">${esc(curSemObj().name)}</span><h1>Analíticas</h1>
      <p class="page-sub">Solo datos reales registrados: calificaciones, créditos, temario, simulacros y Pomodoro. Sin datos, se dice «sin datos».</p></div>
      <button onclick="goStudy()">Centro de estudio</button></div>
    <div class="stats">
      <div class="stat"><b>${general===null?'—':general.toFixed(1)}</b><span>Promedio del semestre (por materia)</span></div>
      <div class="stat"><b>${credits.done}/${credits.total}</b><span>Créditos aprobados del semestre (${credits.percent}%)</span></div>
      <div class="stat"><b>${trend.diff===null?'—':(trend.diff>0?'+':'')+trend.diff}</b><span>Tendencia de notas: ${esc(trend.label)}</span></div>
      <div class="stat"><b>${topicsProg.percent}%</b><span>Temario dominado (${topicsProg.dominated}/${topicsProg.total})</span></div>
      <div class="stat"><b>${focusMin} min</b><span>Pomodoro total (${focus.length} sesión/es)</span></div>
    </div>
    <section class="section"><div class="section-head"><h2>Evolución de calificaciones</h2>
      <span class="meta">Promedio acumulado nota a nota, en orden de registro/fecha</span></div>
      <div class="card-box">${f4LineChart(evolution,'Evolución del promedio acumulado')}
      ${evolution.length?`<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Evaluación</th><th>Materia</th><th>Nota</th><th>Acumulado</th><th>Fecha</th></tr></thead>
        <tbody>${evolution.map(p=>`<tr><td>${esc(p.label)}</td><td>${esc(subName(p.subjectId))}</td><td>${p.value}</td><td>${p.cumulative}</td><td>${esc(p.date||'sin fecha (orden de registro)')}</td></tr>`).join('')}</tbody></table></div>`
        :'<p class="meta">Aún no hay calificaciones en este semestre.</p>'}</div></section>
    <section class="section"><div class="section-head"><h2>Rendimiento por materia</h2></div>
      <div class="item-list">${perf.length?perf.map(p=>`<div class="item"><div style="flex:1;min-width:0">
        <div class="row" style="gap:6px"><strong>${esc(p.name)}</strong><span class="pill">${esc(p.state)}</span>
        <span class="pill">${p.credits} créditos</span>
        ${p.avg!==null?`<span class="pill">Final ${p.avg.toFixed(1)}</span>`:'<span class="pill">sin calificaciones</span>'}
        ${p.count?`<span class="pill">${p.count} unidad${p.count===1?'':'es'}</span>`:''}</div>
        ${p.avg!==null?f4PctBar(p.avg,'Promedio de '+p.name):''}
        <div class="meta">${p.count} unidad(es) registrada(s)</div></div>
        <button class="small" onclick="openSubjectPage('${p.subjectId}','calificaciones')">Ver</button></div>`).join('')
        :emptyState('Sin materias','Agrega materias para ver su rendimiento.')}</div></section>
    <section class="section"><div class="section-head"><h2>Créditos</h2></div>
      <div class="card-box"><strong>${credits.done} aprobados · ${credits.current} cursando · ${credits.pending} pendientes · ${credits.total} totales</strong>
      ${f4PctBar(credits.percent,'Avance de créditos del semestre')}</div></section>
    <section class="section"><div class="section-head"><h2>Estudio</h2></div>
      <div class="dash-grid">
        <section class="dash-card"><h2>Temario</h2><p class="meta">${topicsProg.dominated}/${topicsProg.total} tema(s) dominado(s) · ${topicsProg.percent}% de progreso real.</p>${f4PctBar(topicsProg.percent,'Progreso del temario')}</section>
        <section class="dash-card"><h2>Simulacros</h2><p class="meta">${mocks.length?mocks.length+' realizado(s) · último '+[...mocks].sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0].score+'/100':'Sin simulacros todavía.'}</p>
          <button class="small" onclick="goStudy()">Ir a estudiar</button></section>
        <section class="dash-card"><h2>Pomodoro</h2><p class="meta">${focus.length} sesión(es) · ${focusMin} min en total.</p>
          <button class="small" onclick="openFocus()">Nueva sesión</button></section>
      </div></section>`;
}

/* ---------- Base de conocimiento ---------- */
function f4ConceptHtml(c){
  const related=(c.relatedIds||[]).map(conceptById).filter(r=>r&&f4InSem(r));
  const note=c.noteId?db.notes.find(n=>n.id===c.noteId&&inSem(n)):null;
  const kindLabel={concepto:'Concepto',definicion:'Definición',formula:'Fórmula',ejemplo:'Ejemplo',recurso:'Recurso'}[c.kind]||'Concepto';
  return `<div class="item" id="concept-${c.id}"><div style="flex:1;min-width:0">
    <div class="row" style="gap:6px"><strong>${esc(c.title)}</strong><span class="pill">${kindLabel}</span>
      ${c.subjectId?`<span class="pill">${esc(subName(c.subjectId))}</span>`:''}
      ${c.topicId&&topicById(c.topicId)?`<span class="pill">${esc(topicById(c.topicId).title)}</span>`:''}
      ${(c.tags||[]).map(t=>`<span class="pill">#${esc(t)}</span>`).join('')}</div>
    ${c.definition?`<p style="margin:7px 0 0">${esc(c.definition)}</p>`:''}
    ${c.formula?`<pre class="f4-formula">${esc(c.formula)}</pre>`:''}
    ${c.example?`<p class="meta" style="margin-top:6px">Ejemplo: ${esc(c.example)}</p>`:''}
    <div class="row" style="margin-top:8px">
      ${note?`<button class="small" onclick="openNoteFromSearch('${note.id}')">📝 ${esc(note.name)}</button>`:''}
      ${c.resourceUrl&&UniPure.safeUrl(c.resourceUrl)?`<button class="small" onclick="f4OpenConceptResource('${c.id}')">▶ Recurso</button>`:''}
      ${related.map(r=>`<button class="small" onclick="f4KbSearchTitle('${r.id}')">↔ ${esc(r.title)}</button>`).join('')}
      <button class="small" onclick="f4CardFromConcept('${c.id}')">+ Flashcard</button>
    </div></div>
    <div class="row" style="gap:4px"><button class="icon-btn ghost" aria-label="Editar concepto ${esc(c.title)}" onclick="f4Open('concept','${c.id}')">✎</button>
    <button class="icon-btn ghost danger" aria-label="Eliminar concepto ${esc(c.title)}" onclick="f4Delete('concept','${c.id}')">✕</button></div></div>`;
}
function renderKnowledge(){
  ensureF4();
  const q=norm(ui.f4KbQ);
  const list=db.concepts.filter(c=>f4InSem(c)&&(!ui.f4KbSubject||c.subjectId===ui.f4KbSubject)
    &&(!ui.f4KbKind||c.kind===ui.f4KbKind)
    &&(!q||norm([c.title,c.definition,c.formula,c.example,(c.tags||[]).join(' '),
      c.subjectId?subName(c.subjectId):'',c.topicId&&topicById(c.topicId)?topicById(c.topicId).title:''].join(' ')).includes(q)))
    .sort((a,b)=>a.title.localeCompare(b.title));
  $('view').innerHTML=`
    <div class="page-head"><div><span class="eyebrow">${esc(curSemObj().name)}</span>
      <h1>Base de conocimiento</h1>
      <p class="page-sub">Conectada a materias, temas y apuntes, con relaciones entre conceptos y búsqueda.</p></div>
      <button class="primary" onclick="f4Open('concept',null,{subjectId:ui.f4KbSubject||undefined})">+ Nuevo concepto</button></div>
    <div class="form-bar">
      <input id="f4KbQ" placeholder="Buscar concepto, fórmula, etiqueta…" value="${esc(ui.f4KbQ)}" aria-label="Buscar en la base de conocimiento"
        oninput="ui.f4KbQ=this.value;const v=this.value;render();const i=document.getElementById('f4KbQ');i.focus();i.setSelectionRange(v.length,v.length)">
      <label class="meta" for="f4KbSubject">Materia</label>
      <select id="f4KbSubject" onchange="ui.f4KbSubject=this.value;render()">${f4SubjectOptions(ui.f4KbSubject,'Todas')}</select>
      <label class="meta" for="f4KbKind">Tipo</label>
      <select id="f4KbKind" onchange="ui.f4KbKind=this.value;render()">
        <option value="">Todos</option>
        ${[['concepto','Concepto'],['definicion','Definición'],['formula','Fórmula'],['ejemplo','Ejemplo'],['recurso','Recurso']]
          .map(o=>`<option value="${o[0]}" ${ui.f4KbKind===o[0]?'selected':''}>${o[1]}</option>`).join('')}
      </select>
    </div>
    <div class="item-list">${list.length?list.map(f4ConceptHtml).join('')
      :emptyState('Sin conceptos que coincidan','Crea conceptos con definición, fórmula, ejemplo, recurso y relaciones; o limpia la búsqueda.',
        `<button class="primary small" onclick="f4Open('concept')">+ Nuevo concepto</button>`)}</div>`;
}

/* ---------- Apuntes reforzados: etiquetas, carpeta/tema, recursos, historial ---------- */
function f4CardFromConcept(id){
  const c=conceptById(id);if(!c)return;
  f4Open('flashcard',null,{subjectId:c.subjectId||undefined,topicId:c.topicId||undefined,
    front:c.title,back:[c.definition,c.formula].filter(Boolean).join('\n')});
}
function f4KbSearchTitle(id){
  const c=conceptById(id);if(!c)return;ui.f4KbQ=c.title;goKnowledge();
}
function f4MaybeSnapshot(n){
  ensureF4();
  const last=(n.history||[])[0];
  const hasContent=String(n.body||'').trim()||(n.blocks||[]).length||String(n.name||'').trim();
  if(!hasContent)return;
  if(last&&Date.now()-new Date(last.at).getTime()<5*60*1000)return;
  n.history=UniPure.pushNoteHistory(n,new Date().toISOString(),10);
}
function f4SnapshotNote(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const before=(n.history||[]).length;
  n.history=UniPure.pushNoteHistory(n,new Date().toISOString(),10);
  save();render();
  alert(n.history.length>before?'Versión guardada en el historial del apunte.':'Esa versión ya estaba guardada (sin cambios).');
}
function f4RestoreNoteVersion(id,idx){
  const n=db.notes.find(x=>x.id===id);if(!n||!(n.history||[])[idx])return;
  if(!confirm('¿Restaurar la versión del '+new Date(n.history[idx].at).toLocaleString(appLocale())+'? Antes guardaré la versión actual en el historial.'))return;
  const target=JSON.parse(JSON.stringify(n.history[idx]));
  n.history=UniPure.pushNoteHistory(n,new Date().toISOString(),10);
  n.name=target.name;n.body=target.body;n.blocks=target.blocks;
  n.updatedAt=new Date().toISOString();save();render();
}
function f4SaveNoteMeta(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  n.tags=UniPure.parseTags($('noteTags-'+id).value);
  n.folder=$('noteFolder-'+id).value.trim().slice(0,80);
  n.topicId=$('noteTopic-'+id).value||null;
  n.resourceIds=[...document.querySelectorAll('input[name="noteRes-'+id+'"]:checked')].map(c=>c.value);
  n.updatedAt=new Date().toISOString();save();render();
}
function f4NoteMetaHtml(n,s){
  ensureF4();
  const resources=db.resources.filter(r=>r.subjectId===s.id);
  const related=(n.resourceIds||[]).map(id=>db.resources.find(r=>r.id===id)).filter(r=>r&&r.subjectId===s.id);
  const concepts=db.concepts.filter(c=>c.noteId===n.id&&f4InSem(c));
  return `<section class="card-box" style="margin-bottom:14px" aria-label="Organización del apunte">
    <div class="f4-two">
      <div><label class="meta" for="noteTags-${n.id}">Etiquetas (separadas por coma)</label>
        <input id="noteTags-${n.id}" value="${esc((n.tags||[]).join(', '))}" placeholder="parcial 1, fórmulas" style="width:100%"></div>
      <div><label class="meta" for="noteFolder-${n.id}">Carpeta</label>
        <input id="noteFolder-${n.id}" value="${esc(n.folder||'')}" placeholder="Ej. Unidad 1" style="width:100%"></div>
      <div><label class="meta" for="noteTopic-${n.id}">Tema del temario</label>
        <select id="noteTopic-${n.id}" style="width:100%">${f4TopicOptions(s.id,n.topicId,'Sin tema')}</select></div>
      <div><span class="meta">Recursos relacionados</span>
        ${resources.length?resources.map(r=>`<label class="f4-check"><input type="checkbox" name="noteRes-${n.id}" value="${r.id}" ${(n.resourceIds||[]).includes(r.id)?'checked':''}> ${esc(r.name)}</label>`).join('')
          :'<p class="meta">Sin recursos en esta materia todavía.</p>'}</div>
    </div>
    <div class="row" style="margin-top:10px">
      <button class="small primary" onclick="f4SaveNoteMeta('${n.id}')">Guardar organización</button>
      <button class="small" onclick="f4SnapshotNote('${n.id}')">Guardar versión</button>
      <button class="small" onclick="f4CardFromNote('${n.id}')">+ Flashcard del apunte</button>
      <button class="small" onclick="f4Open('concept',null,{subjectId:'${s.id}',topicId:'${n.topicId||''}',noteId:'${n.id}'})">+ Concepto enlazado</button>
      ${related.map(r=>`<button class="small" onclick="openResource('${r.id}')">▶ ${esc(r.name)}</button>`).join('')}
      ${concepts.map(c=>`<button class="small" onclick="f4KbSearchTitle('${c.id}')">↔ ${esc(c.title)}</button>`).join('')}
    </div>
    ${(n.history||[]).length?`<details style="margin-top:10px"><summary class="meta">Historial de cambios (${n.history.length} versión/es, máx. 10)</summary>
      ${(n.history||[]).map((h,i)=>`<div class="backup-row"><span>${esc(new Date(h.at).toLocaleString(appLocale()))} · ${esc(h.name||'Sin título')}</span>
        <button class="small" onclick="f4RestoreNoteVersion('${n.id}',${i})">Restaurar</button></div>`).join('')}
    </details>`:'<p class="meta" style="margin-top:8px">Sin versiones guardadas. Se guarda una automática al editar (máx. cada 5 min) o con «Guardar versión».</p>'}
  </section>`;
}
function f4NoteBadges(n){
  ensureF4();
  const topic=n.topicId?topicById(n.topicId):null;
  return `${(n.tags||[]).map(t=>`<span class="pill">#${esc(t)}</span>`).join('')}
    ${n.folder?`<span class="pill">📁 ${esc(n.folder)}</span>`:''}
    ${topic?`<span class="pill">${esc(topic.title)}</span>`:''}
    ${(n.history||[]).length?`<span class="meta">${n.history.length} versión(es)</span>`:''}`;
}

/* ---------- Pestañas nuevas dentro de la materia ---------- */
function f4SubjectTabHtml(s,tab){
  ensureF4();
  if(tab==='temario')return f4SyllabusHtml(s);
  if(tab==='proyectos'){
    const list=f4ProjectsList(s.id);
    return `<div class="status-banner"><div><span class="eyebrow">Proyectos · ${esc(s.name)}</span>
      <strong>${list.length} proyecto(s) en esta materia</strong>
      <div class="meta">Etapas, entregables y progreso calculado.</div></div>
      <div class="row"><button class="primary" onclick="f4Open('project',null,{subjectId:'${s.id}'})">+ Proyecto</button>
      <button onclick="goProjects('${s.id}')">Ver todos</button></div></div>
      <div class="item-list">${list.length?list.map(f4ProjectHtml).join('')
        :emptyState('Sin proyectos en esta materia','Crea el primero con objetivo, etapas y entregables.')}</div>`;
  }
  /* estudio dentro de la materia */
  const cards=db.flashcards.filter(c=>c.subjectId===s.id);
  const qs=db.questions.filter(q=>q.subjectId===s.id);
  const concepts=db.concepts.filter(c=>c.subjectId===s.id);
  const prog=UniPure.progressOfTopics(db.topics.filter(t=>t.subjectId===s.id));
  const due=cards.filter(c=>UniPure.isDue(c.srs,f4Today()));
  return `<div class="status-banner"><div><span class="eyebrow">Estudio · ${esc(s.name)}</span>
      <strong>Temario ${prog.percent}% · ${due.length} flashcard(s) vencida(s)</strong>
      <div class="meta">${cards.length} flashcard(s) · ${qs.length} pregunta(s) · ${concepts.length} concepto(s) en esta materia.</div>
      ${f4PctBar(prog.percent,'Progreso del temario')}</div>
    <div class="row"><button class="primary" onclick="goStudy('${s.id}')">Centro de estudio</button>
      <button onclick="openSubjectPage('${s.id}','temario')">Temario</button>
      <button onclick="goKnowledge('${s.id}')">Conocimiento</button>
      <button onclick="openFocus()">Pomodoro</button></div></div>
    <div class="row" style="margin-bottom:14px">
      <button class="small primary" onclick="f4Open('flashcard',null,{subjectId:'${s.id}'})">+ Flashcard</button>
      <button class="small" onclick="f4Open('question',null,{subjectId:'${s.id}'})">+ Pregunta</button>
      <button class="small" onclick="f4Open('concept',null,{subjectId:'${s.id}'})">+ Concepto</button>
      <button class="small" onclick="ui.f4StudySubject='${s.id}';goStudy('${s.id}');f4StartReview()">Repasar vencidas</button>
      <button class="small" onclick="ui.f4StudySubject='${s.id}';goStudy('${s.id}');f4StartMock()">Simulacro</button>
    </div>
    <section><div class="section-head"><h2>Sugerencias para esta materia</h2></div>
      ${(()=>{const list=f4Suggestions().filter(x=>!x.subjectId||x.subjectId===s.id).slice(0,4);
        return list.length?`<div class="item-list">${list.map(x=>`<div class="item"><div><strong>${esc(x.title)}</strong>
          <div class="meta">${esc(x.detail)}</div></div></div>`).join('')}</div>`
          :'<p class="meta">Sin sugerencias con datos reales todavía para esta materia.</p>'})()}</section>
    <section class="section"><div class="section-head"><h2>Flashcards de la materia</h2></div>
      <div class="item-list">${cards.length?cards.map(f4CardHtml).join(''):emptyState('Sin flashcards','Crea la primera desde un tema del temario o un apunte.')}</div></section>
    <section class="section"><div class="section-head"><h2>Preguntas de la materia</h2></div>
      <div class="item-list">${qs.length?qs.map(f4QuestionHtml).join(''):emptyState('Sin preguntas','Agrega opción múltiple o abiertas para practicar y simular.')}</div></section>
    <section class="section"><div class="section-head"><h2>Conceptos de la materia</h2></div>
      <div class="item-list">${concepts.length?concepts.map(f4ConceptHtml).join(''):emptyState('Sin conceptos','Guarda definiciones y fórmulas enlazadas a temas y apuntes.')}</div></section>`;
}

/* ---------- Búsqueda global ampliada ---------- */
function f4SearchGroups(add,hit){
  ensureF4();
  add('Temas del temario',db.topics.filter(t=>inSem(t)&&hit(t.title+' '+(t.objective||'')))
    .map(t=>({title:t.title,meta:subName(t.subjectId)+' · '+(UniPure.TOPIC_STATUS_LABEL[t.status]||''),
      onclick:`closeSearch();openSubjectPage('${t.subjectId}','temario')`})));
  add('Flashcards',db.flashcards.filter(c=>inSem(c)&&hit(c.front+' '+c.back+' '+(c.tags||[]).join(' ')))
    .map(c=>({title:c.front,meta:subName(c.subjectId),onclick:`closeSearch();goStudy('${c.subjectId}')`})));
  add('Preguntas',db.questions.filter(q=>inSem(q)&&hit(q.prompt+' '+(q.answerText||'')))
    .map(q=>({title:q.prompt,meta:subName(q.subjectId),onclick:`closeSearch();goStudy('${q.subjectId}')`})));
  add('Proyectos',db.projects.filter(p=>f4InSem(p)&&hit(p.title+' '+(p.objective||'')))
    .map(p=>({title:p.title,meta:(p.subjectId?subName(p.subjectId)+' · ':'')+UniPure.projectProgress(p)+'%'+(p.dueDate?' · entrega '+p.dueDate:''),
      onclick:`closeSearch();goProjects('${p.subjectId||''}')`})));
  add('Conceptos',db.concepts.filter(c=>f4InSem(c)&&hit([c.title,c.definition,c.formula,c.example,(c.tags||[]).join(' ')].join(' ')))
    .map(c=>({title:c.title,meta:subName(c.subjectId),onclick:`closeSearch();f4KbSearchTitle('${c.id}')`})));
}

/* ---------- Router Fase 4 (sustituye render de fases 1-2) ---------- */
function renderV18(){
  ensureF4();
  sanitizeSemesterUi();
  applyChrome();
  if(view.page==='subject'&&subj(view.subjectId))renderSubject();
  else if(view.page==='subjects')renderSubjectsList();
  else if(view.page==='calendar')renderCalendar();
  else if(view.page==='inbox')renderInbox();
  else if(view.page==='search')renderSearch();
  else if(view.page==='study')renderStudy();
  else if(view.page==='projects')renderProjects();
  else if(view.page==='analytics')renderAnalytics();
  else if(view.page==='knowledge')renderKnowledge();
  else renderHome();
  applyNovaVisibility();
}

function f4CardFromNote(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  f4Open('flashcard',null,{subjectId:n.subjectId,topicId:n.topicId||undefined,front:n.name,back:(n.body||'').slice(0,500)});
}


