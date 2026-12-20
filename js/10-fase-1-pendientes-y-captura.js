/* =====================================================================
   UniSO v22 · FASE 1 (esquema 6 intacto, sin migración de datos):
   activación guiada, pendientes sin fecha visibles, tarjetas de Inicio
   accionables, captura rápida inteligente con confirmación editable,
   Nova-9 según Ajustes y toasts con Deshacer en los flujos tocados.
   ===================================================================== */
let _v22ToastTimer=null,_v22ToastAction=null,_v22CaptureInputId=null,_v22CaptureOriginal='';
function v22Toast(msg,opts){
  opts=opts||{};const box=$('v22Toast');if(!box)return;
  _v22ToastAction=typeof opts.actionFn==='function'?opts.actionFn:null;
  box.innerHTML='<span style="flex:1;min-width:0;overflow-wrap:anywhere">'+esc(msg)+'</span>'
    +(_v22ToastAction?'<button type="button" class="small primary" onclick="v22ToastRun()">'+esc(opts.actionLabel||'Deshacer')+'</button>':'')
    +'<button type="button" class="small" aria-label="Cerrar aviso" onclick="v22ToastHide()">✕</button>';
  box.style.display='flex';box.classList.add('open');
  /* Un toast fuera de un <dialog> abierto queda bajo su capa superior:
     se espeja dentro del diálogo v22 abierto para que Deshacer se toque. */
  [['v22ListDlg','v22ListStatus'],['v22CaptureDlg','v22CaptureStatus']].forEach(([dlgId,stId])=>{
    const dlg=$(dlgId),st=$(stId);
    if(st)st.innerHTML=(dlg&&dlg.open)?'<div class="v22-row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:0">'+esc(msg)+'</span>'
      +(_v22ToastAction?'<button type="button" class="small primary" onclick="v22ToastRun()">'+esc(opts.actionLabel||'Deshacer')+'</button>':'')+'</div>':'';
  });
  clearTimeout(_v22ToastTimer);_v22ToastTimer=setTimeout(v22ToastHide,opts.ms||8000);
}
function v22ToastHide(){const b=$('v22Toast');if(b){b.style.display='none';b.classList.remove('open')}
  ['v22ListStatus','v22CaptureStatus'].forEach(id=>{const st=$(id);if(st)st.innerHTML=''});
  _v22ToastAction=null}
function v22ToastRun(){const fn=_v22ToastAction;v22ToastHide();if(fn)fn()}
function v22UndoSnapshot(){
  const before=JSON.stringify(db);
  return function(){
    db=validateImport(JSON.parse(before));save();render();v22RefreshList();
    v22Toast('Cambio deshecho.');
  };
}
function v22RefreshList(){
  const d=$('v22ListDlg');
  if(d&&d.open&&ui.v22ListKind)v22RenderList(ui.v22ListKind);
}
/* ---------- 1 · Activación guiada del semestre ---------- */
function v22ActivationState(){
  const list=subs();
  const pending=list.filter(s=>s.state==='Pendiente');
  const classes=db.classes.filter(inSem);
  return{list,pending,classes,needs:list.length===0||pending.length>0||classes.length===0,
    semLabel:'semestre '+db.sem,semName:curSemObj().name};
}
function v22ActivationHtml(){
  const a=v22ActivationState();if(!a.needs)return'';
  const cursando=a.list.filter(s=>s.state==='Cursando').length;
  return `<section class="dash-card v22-activate home-level" aria-label="Activar semestre">
    <h2>Activar semestre</h2>
    <p class="meta" style="margin:0 0 10px">${esc(a.semName)} · Paso 1: marca tus materias como Cursando. Paso 2: carga el horario. No se borra ningún semestre anterior.</p>
    <div class="v22-step"><span aria-hidden="true">${a.pending.length?'○':'✓'}</span>
      <div style="flex:1;min-width:0"><strong>1 · Materias Cursando</strong>
      <div class="meta">${cursando} cursando · ${a.pending.length} pendiente(s) de ${a.list.length}</div>
      ${a.pending.length?`<div class="row" style="margin-top:8px">
        <button class="small primary" onclick="v22MarkCursando('__all__')">Marcar todas Cursando</button>
        ${a.pending.map(s=>`<button class="small" onclick="v22MarkCursando('${s.id}')">${esc(s.name)} → Cursando</button>`).join('')}
      </div>`:a.list.length?'<div class="meta">Listo.</div>':`<div class="row" style="margin-top:8px"><button class="small primary" onclick="openSubjectDlg()">+ Agregar materia</button></div>`}
      </div></div>
    <div class="v22-step"><span aria-hidden="true">${a.classes.length?'✓':'○'}</span>
      <div style="flex:1;min-width:0"><strong>2 · Horario</strong>
      <div class="meta">${a.classes.length?a.classes.length+' clase(s) cargada(s) en este semestre.':'Aún no cargas el horario del '+a.semLabel+'.'}</div>
      <div class="row" style="margin-top:8px">
        <button class="small primary" onclick="v22GoSchedule()">Ir a cargar horario</button>
        <button class="small" onclick="goSubjects()">Ir a materias</button>
      </div></div></div>
  </section>`;
}
function v22MarkCursando(id){
  const targets=id==='__all__'?subs().filter(s=>s.state==='Pendiente')
    :subs().filter(s=>s.id===id&&s.state==='Pendiente');
  if(!targets.length){v22Toast('No hay materias Pendiente por marcar en este semestre.');return}
  const undo=v22UndoSnapshot();
  targets.forEach(s=>{s.state='Cursando'});
  save();render();
  v22Toast(targets.length===1?'«'+targets[0].name+'» ahora está Cursando.'
    :targets.length+' materias marcadas como Cursando.',{actionLabel:'Deshacer',actionFn:undo});
}
function v22GoSchedule(){
  const s=subs().find(x=>x.state==='Pendiente')||subs()[0];
  if(!s){goSubjects();v22Toast('Agrega una materia primero y luego carga su horario.');return}
  openSubjectPage(s.id,'recursos');quickFocus('hDay');
}
function v22NoClassCause(){
  const a=v22ActivationState();
  if(!a.list.length)return{cause:'Aún no hay materias en el '+a.semLabel+'.',action:'<button class="small primary" onclick="openSubjectDlg()">+ Agregar materia</button>'};
  if(!a.classes.length)return{cause:'Aún no cargas el horario del '+a.semLabel+'.',
    action:'<button class="small primary" onclick="v22GoSchedule()">Cargar horario</button>'};
  return{cause:'Hay horario cargado, pero no hay clase en los próximos 7 días.',
    action:'<button class="small" onclick="goCalendar()">Ver calendario</button>'};
}
/* ---------- 2 y 3 · Pendientes sin fecha y listas accionables ---------- */
function v22NoDateTasks(){return db.tasks.filter(x=>inSem(x)&&!x.done&&!UniPure.isValidDateStr(x.date))}
function v22PostponeLabel(x){return UniPure.isValidDateStr(x.date)?'Posponer +1 día':'Posponer a mañana'}
function v22DateField(inputId,value,label){
  return `<label class="meta" for="${inputId}">Fecha</label>
      <input id="${inputId}" type="date" value="${value}" aria-label="${esc(label)}">`;
}
function v22TaskRow(t,prefix){
  const inputId=prefix+t.id;
  return `<div class="v22-row">
    <div style="flex:1;min-width:0"><strong style="overflow-wrap:anywhere">${esc(t.name)}</strong>
    <div class="meta">${esc(subName(t.subjectId))} · ${UniPure.isValidDateStr(t.date)?esc(when(t.date))+' · '+esc(t.date):'sin fecha'}${t.pri?' · prioridad '+esc(t.pri):''}</div>
    <div class="row v22-actions">
      <button class="small primary" onclick="v22CompleteTask('${t.id}')">Completar</button>
      ${v22DateField(inputId,UniPure.isValidDateStr(t.date)?esc(t.date):'','Fecha de '+t.name)}
      <button class="small" onclick="v22SetDate('tasks','${t.id}','${inputId}')">Poner fecha</button>
      <button class="small" onclick="v22Postpone('tasks','${t.id}')">${v22PostponeLabel(t)}</button>
    </div></div></div>`;
}
function v22ExamRow(e,prefix){
  const inputId=prefix+e.id;
  return `<div class="v22-row">
    <div style="flex:1;min-width:0"><strong style="overflow-wrap:anywhere">${esc(e.name)}</strong>
    <div class="meta">${esc(subName(e.subjectId))} · ${UniPure.isValidDateStr(e.date)?esc(when(e.date))+' · '+esc(e.date):'sin fecha'}</div>
    <div class="row v22-actions">
      <button class="small primary" onclick="v22ViewExam('${e.id}')">Ver / editar</button>
      ${v22DateField(inputId,UniPure.isValidDateStr(e.date)?esc(e.date):'','Fecha de '+e.name)}
      <button class="small" onclick="v22SetDate('exams','${e.id}','${inputId}')">Poner fecha</button>
      <button class="small" onclick="v22Postpone('exams','${e.id}')">${v22PostponeLabel(e)}</button>
    </div></div></div>`;
}
function v22NoDateHtml(){
  const list=v22NoDateTasks();if(!list.length)return'';
  return `<section class="dash-card" aria-label="Pendientes sin fecha">
    <h2>Pendientes sin fecha (${list.length})</h2>
    <p class="meta" style="margin:0 0 8px">No aparecen como próximos hasta que les pongas fecha. Posponer sin fecha = mañana.</p>
    ${list.map(t=>v22TaskRow(t,'v22nd-')).join('')}
  </section>`;
}
function v22CompleteTask(id){
  const t=db.tasks.find(x=>x.id===id&&inSem(x));if(!t)return;
  const undo=v22UndoSnapshot();t.done=true;save();render();v22RefreshList();
  v22Toast('Tarea completada: «'+t.name+'».',{actionLabel:'Deshacer',actionFn:undo});
}
function v22Postpone(kind,id){
  const x=(db[kind]||[]).find(y=>y.id===id&&inSem(y));if(!x)return;
  const undo=v22UndoSnapshot();
  const hadDate=UniPure.isValidDateStr(x.date);
  x.date=hadDate?addDays(x.date,1):addDays(isoDay(new Date()),1);
  save();render();v22RefreshList();
  v22Toast('«'+x.name+'» pospuesta '+(hadDate?'+1 día':'a mañana')+': '+x.date+' ('+when(x.date)+').',
    {actionLabel:'Deshacer',actionFn:undo});
}
function v22SetDate(kind,id,inputId){
  const x=(db[kind]||[]).find(y=>y.id===id&&inSem(y));if(!x)return;
  const val=($(inputId)&&$(inputId).value)||'';
  if(!UniPure.isValidDateStr(val)){v22Toast('Elige una fecha válida primero.');return}
  const undo=v22UndoSnapshot();x.date=val;save();render();v22RefreshList();
  v22Toast('Fecha de «'+x.name+'»: '+val+' ('+when(val)+').',{actionLabel:'Deshacer',actionFn:undo});
}
function v22ViewExam(id){
  const d=$('v22ListDlg');if(d&&d.open)d.close();
  openEdit('exams',id);
}
function v22RenderList(kind){
  ui.v22ListKind=kind;
  const title=$('v22ListTitle'),body=$('v22ListBody');
  if(kind==='tasks'){
    const list=db.tasks.filter(x=>inSem(x)&&!x.done).slice().sort((a,b)=>{
      const da=UniPure.isValidDateStr(a.date)?a.date:'9999-12-31';
      const dbb=UniPure.isValidDateStr(b.date)?b.date:'9999-12-31';
      return da.localeCompare(dbb)||priorityScore(b)-priorityScore(a);
    });
    title.textContent='Tareas pendientes ('+list.length+')';
    body.innerHTML='<p class="meta" style="margin:0 0 8px">Completa, pon fecha o pospone sin entrar materia por materia. Posponer sin fecha = mañana; con fecha suma 1 día.</p>'
      +(list.length?list.map(t=>v22TaskRow(t,'v22ld-')).join(''):'<p class="meta">Sin tareas pendientes en este semestre.</p>');
  }else{
    const up=upcomingList(db.exams.filter(inSem));
    const noDate=db.exams.filter(x=>inSem(x)&&!UniPure.isValidDateStr(x.date));
    title.textContent='Exámenes próximos ('+up.length+')';
    body.innerHTML='<p class="meta" style="margin:0 0 8px">Ver/editar, poner fecha o posponer sin entrar materia por materia. Posponer sin fecha = mañana; con fecha suma 1 día.</p>'
      +(up.length?up.map(e=>v22ExamRow(e,'v22ld-')).join(''):'<p class="meta">Sin exámenes próximos con fecha.</p>')
      +(noDate.length?'<h3 style="margin:14px 0 4px">Exámenes sin fecha ('+noDate.length+')</h3>'+noDate.map(e=>v22ExamRow(e,'v22ld-')).join(''):'');
  }
}
function v22OpenList(kind){
  v22RenderList(kind);
  const d=$('v22ListDlg');if(d&&!d.open)d.showModal();
}
/* ---------- 4 · Captura rápida inteligente ---------- */
function v22SubjectAliases(s){
  const name=norm(s.name),out=[name];
  const acronym=name.split(' ').filter(w=>!['de','la','el','y','en','los','las'].includes(w)).map(w=>w[0]).join('');
  if(acronym.length>=2)out.push(acronym);
  if(/programacion orientada/.test(name))out.push('poo','programacion');
  if(/calculo integral/.test(name))out.push('integral','calculo');
  if(/calculo diferencial/.test(name))out.push('diferencial','calculo');
  if(/contabilidad/.test(name))out.push('contabilidad');
  if(/quimica/.test(name))out.push('quimica');
  if(/algebra/.test(name))out.push('algebra');
  if(/probabilidad/.test(name))out.push('probabilidad','estadistica','proba');
  if(/actividad complementaria/.test(name))out.push('actividad complementaria','actividad');
  if(/fundamentos de programacion/.test(name))out.push('fundamentos de programacion','programacion');
  if(/matematicas discretas/.test(name))out.push('discretas','matematicas');
  if(/taller de administracion/.test(name))out.push('administracion');
  if(/taller de etica/.test(name))out.push('etica');
  if(/fundamentos de investigacion/.test(name))out.push('investigacion');
  if(s.emoji&&/^[A-Za-z]{2,6}$/.test(String(s.emoji).trim()))out.push(norm(s.emoji));
  return [...new Set(out.filter(Boolean))];
}
function v22FindSubject(textNorm){
  /* Si menciona el nombre completo de una materia de OTRO semestre, se
     aparta ese tramo: nunca se asigna a una materia del semestre activo
     por una palabra genérica dentro de ese nombre (sin mezclar semestres). */
  db.subjects.filter(s=>s.sem!==db.sem).forEach(s=>{
    const other=norm(s.name);
    if(other&&textNorm.includes(other))textNorm=textNorm.split(other).join(' ');
  });
  const hits=[];
  subs().forEach(s=>{ /* solo semestre activo: nunca se mezcla con otro */
    v22SubjectAliases(s).forEach(alias=>{
      const re=new RegExp('(^|[^a-z0-9])'+alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)');
      if(re.test(textNorm))hits.push({s,alias,len:alias.length});
    });
  });
  hits.sort((a,b)=>b.len-a.len);
  return hits.length?hits[0]:null;
}
function v22ParseDate(textNorm){
  const today=new Date();today.setHours(0,0,0,0);
  const iso=d=>isoDay(d);
  const plus=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return iso(d)};
  let m;
  if(/\bpasado manana\b/.test(textNorm))return plus(2);
  if(/\bmanana\b/.test(textNorm))return plus(1);
  if(/\bhoy\b/.test(textNorm))return plus(0);
  m=textNorm.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if(m){const d=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');return UniPure.isValidDateStr(d)?d:''}
  m=textNorm.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if(m){
    let y=m[3]?Number(m[3]):today.getFullYear();if(y<100)y+=2000;
    let d=y+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
    if(!UniPure.isValidDateStr(d))return'';
    if(!m[3]&&d<iso(today))d=(y+1)+d.slice(4);
    return d;
  }
  const months={enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
  m=textNorm.match(/\b(\d{1,2})(?:\s+de)?\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(\d{4}))?\b/);
  if(m){
    let y=m[3]?Number(m[3]):today.getFullYear();
    let d=y+'-'+String(months[m[2]]).padStart(2,'0')+'-'+m[1].padStart(2,'0');
    if(!UniPure.isValidDateStr(d))return'';
    if(!m[3]&&d<iso(today))d=(y+1)+d.slice(4);
    return d;
  }
  const weekdays={domingo:0,lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6};
  m=textNorm.match(/\b(este|esta|el|la)?\s*(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/);
  if(m){
    let diff=(weekdays[m[2]]-today.getDay()+7)%7;
    if(diff===0&&!(m[1]==='este'||m[1]==='esta'))diff=7;
    return plus(diff);
  }
  return'';
}
function v22CleanTitle(original,subjectHit){
  let t=' '+String(original||'').trim()+' ';
  t=t.replace(/\bpasado\s+mañana\b/gi,' ').replace(/\bmañana\b/gi,' ').replace(/\bhoy\b/gi,' ');
  t=t.replace(/\b(este|esta|el|la)?\s*(domingo|lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado)\b/gi,' ');
  t=t.replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g,' ').replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g,' ');
  t=t.replace(/\b\d{1,2}(?:\s+de)?\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+\d{4})?\b/gi,' ');
  if(subjectHit){
    const escRe=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    t=t.replace(new RegExp('\\s+de\\s+'+escRe(subjectHit.s.name)+'\\b','i'),' ');
    if(subjectHit.alias.length<=12)
      t=t.replace(new RegExp('\\s+de\\s+'+escRe(subjectHit.alias)+'\\b','i'),' ')
         .replace(new RegExp('\\b'+escRe(subjectHit.alias)+'\\b','i'),' ');
  }
  t=t.replace(/\s+(para|de|el|la|en)\s*$/i,' ').replace(/\s+/g,' ').replace(/^[\s,;:.-]+|[\s,;:.-]+$/g,'').trim();
  return t;
}
function v22ParseCapture(text){
  const original=String(text||'').trim(),n=norm(original);
  let type='tarea';
  if(/\b(examen|parcial|quiz|prueba)\b/.test(n))type='examen';
  else if(/\b(apunte|apuntes|nota de clase)\b/.test(n))type='apunte';
  else if(/\b(evento|recordatorio|cita|reunion|feria|conferencia|platica)\b/.test(n))type='evento';
  const hit=v22FindSubject(n);
  const date=v22ParseDate(n);
  let title=v22CleanTitle(original,hit);
  if(!title)title={tarea:'Nueva tarea',examen:'Nuevo examen',apunte:'Nuevo apunte',evento:'Nuevo evento'}[type];
  if(hit&&['examen','tarea','apunte','evento','parcial'].includes(norm(title)))title=capFirst(title)+' de '+hit.s.name;
  title=capFirst(title).slice(0,200);
  return{type,title,subjectId:hit?hit.s.id:'',subjectName:hit?hit.s.name:'',date,original};
}
function v22CaptureSubjectOptions(type,sel){
  const empty=type==='evento'?'<option value="">Sin materia</option>':'<option value="">Elige materia</option>';
  return empty+subs().map(s=>`<option value="${s.id}" ${s.id===sel?'selected':''}>${esc(s.name)}</option>`).join('');
}
function v22CaptureTypeChange(){
  const type=$('capType').value,sel=$('capSubject').value;
  $('capSubject').innerHTML=v22CaptureSubjectOptions(type,sel||(type==='evento'?'':(subs()[0]&&subs()[0].id)));
  if(sel)$('capSubject').value=sel;
}
function v22OpenCaptureConfirm(parsed,inputId){
  _v22CaptureInputId=inputId;_v22CaptureOriginal=parsed.original;
  $('capType').value=parsed.type;
  $('capTitle').value=parsed.title;
  $('capDate').value=parsed.date;
  const sel=parsed.subjectId||(parsed.type==='evento'?'':(subs()[0]&&subs()[0].id)||'');
  $('capSubject').innerHTML=v22CaptureSubjectOptions(parsed.type,sel);
  $('capSubject').value=sel;
  $('capHint').textContent=(parsed.subjectId?'Materia detectada: '+parsed.subjectName+'. '
      :parsed.type==='evento'?'Sin materia detectada (opcional en eventos). '
      :'No detecté materia: revisa la elegida. ')
    +'Fecha detectada: '+parsed.date+' ('+when(parsed.date)+'). Edita lo que quieras antes de guardar.';
  const d=$('v22CaptureDlg');if(d&&!d.open)d.showModal();
  setTimeout(()=>{const el=$('capTitle');if(el&&el.focus)el.focus()},40);
}
function v22CancelCapture(){
  const d=$('v22CaptureDlg');if(d&&d.open)d.close();
  v22Toast('Captura cancelada: no se guardó nada. Tu texto sigue en la captura rápida.');
}
function v22SaveCapture(){
  const type=$('capType').value,title=$('capTitle').value.trim().slice(0,200);
  const date=$('capDate').value,subjectId=$('capSubject').value;
  if(!title){v22Toast('Escribe un título.');return}
  if(!UniPure.isValidDateStr(date)){v22Toast('Elige una fecha válida.');return}
  if(type!=='evento'&&!subs().some(s=>s.id===subjectId)){v22Toast('Elige una materia del semestre activo.');return}
  if(subjectId&&!subs().some(s=>s.id===subjectId)){v22Toast('Esa materia no es del semestre activo.');return}
  const now=new Date().toISOString();
  let dup=null,label='';
  if(type==='tarea'){label='una tarea';dup=dupOf(db.tasks,title,'name',x=>x.subjectId===subjectId)}
  if(type==='examen'){label='un examen';dup=dupOf(db.exams,title,'name',x=>x.subjectId===subjectId)}
  if(type==='apunte'){label='un apunte';dup=dupOf(db.notes,title.slice(0,120),'name',x=>x.subjectId===subjectId)}
  if(type==='evento'){label='un evento ese día';dup=dupOf(db.events||[],title,'title',x=>x.date===date)}
  if(dup){v22Toast('Ya existe '+label+' con ese nombre: «'+(dup.name||dup.title)+'». No se creó otro.');return}
  const undo=v22UndoSnapshot();
  if(type==='tarea')db.tasks.push({id:uid(),name:title,subjectId,date,pri:'Media',done:false,checklist:[],createdAt:now});
  else if(type==='examen')db.exams.push({id:uid(),name:title,subjectId,date,checklist:[],createdAt:now});
  else if(type==='apunte')db.notes.push({id:uid(),name:title.slice(0,120),subjectId,body:'Fecha mencionada: '+date, pinned:false,blocks:[],tags:[],folder:'',topicId:null,resourceIds:[],history:[],createdAt:now,updatedAt:now});
  else{db.events=db.events||[];db.events.push({id:uid(),title,date,time:'',endTime:'',kind:'evento',subjectId:subjectId||null,sem:db.sem,done:false,createdAt:now})}
  const d=$('v22CaptureDlg');if(d&&d.open)d.close();
  if(_v22CaptureInputId&&$(_v22CaptureInputId))$(_v22CaptureInputId).value='';
  save();render();
  const where=subjectId?' en '+subName(subjectId):'';
  v22Toast('Guardado: '+type+' «'+title+'»'+where+' · '+date+' ('+when(date)+').',
    {actionLabel:'Deshacer',actionFn:undo});
}
captureInbox=function(inputId){
  const el=$(inputId),text=el?el.value.trim():'';if(!text)return;
  if(text.length>1000){v22Toast('Texto demasiado largo para la captura (máx. 1000).');return}
  const parsed=v22ParseCapture(text);
  if(!parsed.date){
    const undo=v22UndoSnapshot();
    db.inbox=db.inbox||[];
    db.inbox.unshift({id:uid(),text,sem:db.sem,createdAt:new Date().toISOString(),
      parsedType:parsed.type,subjectId:parsed.subjectId||null});
    if(el)el.value='';
    save();render();
    v22Toast('Sin fecha: quedó visible en Bandeja para ordenarlo después.',
      {actionLabel:'Ver Bandeja',actionFn:()=>goInbox()});
    return;
  }
  if(parsed.type!=='evento'&&!subs().length){
    const undo=v22UndoSnapshot();
    db.inbox=db.inbox||[];db.inbox.unshift({id:uid(),text,sem:db.sem,createdAt:new Date().toISOString(),parsedType:parsed.type,subjectId:null});
    if(el)el.value='';save();render();
    v22Toast('Agrega una materia primero; tu captura quedó en Bandeja.',{actionLabel:'Ver Bandeja',actionFn:()=>goInbox()});
    return;
  }
  v22OpenCaptureConfirm(parsed,inputId);
};
convertInbox=function(id,kind){
  const item=(db.inbox||[]).find(x=>x.id===id);if(!item)return;
  const parsed=v22ParseCapture(item.text);
  const sid=parsed.subjectId||($('inboxSubjectSel')&&$('inboxSubjectSel').value)||ui.inboxSubject||(subs()[0]&&subs()[0].id);
  if(kind!=='events'&&!subs().some(s=>s.id===sid)){v22Toast('Agrega o elige una materia del semestre activo primero.');return}
  const now=new Date().toISOString(),title=parsed.title||item.text;
  const col={tasks:db.tasks,exams:db.exams,notes:db.notes,events:db.events||[]}[kind];
  const field=kind==='events'?'title':'name';
  const dup=dupOf(col,title.slice(0,kind==='notes'?120:200),field,
    x=>kind==='events'?x.date===(parsed.date||isoDay(new Date())):x.subjectId===sid);
  if(dup){v22Toast('Ya existe ese elemento: «'+(dup.name||dup.title)+'». No se creó otro y sigue en Bandeja.');return}
  const undo=v22UndoSnapshot();
  if(kind==='tasks')db.tasks.push({id:uid(),name:title.slice(0,200),subjectId:sid,date:parsed.date||'',pri:'Media',done:false,checklist:[],createdAt:now});
  else if(kind==='exams')db.exams.push({id:uid(),name:title.slice(0,200),subjectId:sid,date:parsed.date||'',checklist:[],createdAt:now});
  else if(kind==='notes')db.notes.push({id:uid(),name:title.slice(0,120),subjectId:sid,body:parsed.date?'Fecha mencionada: '+parsed.date:'',pinned:false,blocks:[],tags:[],folder:'',topicId:null,resourceIds:[],history:[],createdAt:now,updatedAt:now});
  else{db.events=db.events||[];db.events.push({id:uid(),title:title.slice(0,200),date:parsed.date||isoDay(new Date()),time:'',endTime:'',kind:'recordatorio',subjectId:sid||null,sem:db.sem,done:false,createdAt:now})}
  db.inbox=db.inbox.filter(x=>x.id!==id);
  save();render();
  v22Toast('Convertido a '+(kind==='tasks'?'tarea':kind==='exams'?'examen':kind==='notes'?'apunte':'recordatorio')
    +(parsed.date?' · '+parsed.date+' ('+when(parsed.date)+')':' sin fecha')+'.',
    {actionLabel:'Deshacer',actionFn:undo});
};
const _v22RemoveItem=removeItem;
removeItem=function(kind,id){
  if(kind!=='inbox')return _v22RemoveItem(kind,id);
  const item=(db.inbox||[]).find(x=>x.id===id);if(!item)return;
  const undo=v22UndoSnapshot();
  db.inbox=db.inbox.filter(x=>x.id!==id);save();render();
  v22Toast('Descartado de Bandeja: «'+item.text.slice(0,80)+'».',{actionLabel:'Deshacer',actionFn:undo});
};
/* ---------- 5 · Nova-9 según Ajustes, solo info útil ---------- */
function v22NovaStreak(){
  const days=new Set(((db.meta&&db.meta.focusLog)||[]).map(x=>String(x.date||'').slice(0,10)).filter(Boolean));
  let cursor=isoDay(new Date());
  if(!days.has(cursor))cursor=addDays(cursor,-1);
  let streak=0;
  while(days.has(cursor)){streak++;cursor=addDays(cursor,-1)}
  return streak;
}
function v22NovaTips(){
  const tips=[];
  const pend=db.tasks.filter(x=>inSem(x)&&!x.done);
  const over=pend.filter(x=>daysUntil(x.date)!==null&&daysUntil(x.date)<0)
    .sort((a,b)=>a.date.localeCompare(b.date));
  const dueToday=pend.filter(x=>daysUntil(x.date)===0);
  const dueTomorrow=pend.filter(x=>daysUntil(x.date)===1);
  const noDate=pend.filter(x=>!UniPure.isValidDateStr(x.date));
  const exams=upcomingList(db.exams.filter(inSem));
  const nc=v19NextClass();
  if(over.length)tips.push({urgent:true,text:'⚠ '+over.length+' tarea(s) vencida(s). Empieza por «'+over[0].name+'» de '+subName(over[0].subjectId)+'.'});
  if(dueToday.length)tips.push({urgent:true,text:'Hoy vence «'+dueToday[0].name+'» ('+subName(dueToday[0].subjectId)+').'});
  if(exams.length&&daysUntil(exams[0].date)<=1)tips.push({urgent:true,text:'Examen de '+subName(exams[0].subjectId)+' '+when(exams[0].date)+': «'+exams[0].name+'».'});
  if(nc.cur)tips.push({urgent:true,text:'En clase de '+subName(nc.cur.subjectId)+' ('+nc.cur.start+'–'+nc.cur.end+(nc.cur.room?', salón '+nc.cur.room:'')+').'});
  else if(nc.next)tips.push({urgent:nc.dayLabel==='hoy',text:'Siguiente clase: '+subName(nc.next.subjectId)+' '+nc.dayLabel+' '+nc.next.start+(nc.next.room?' · salón '+nc.next.room:'')+'.'});
  if(dueTomorrow.length)tips.push({urgent:false,text:'Mañana vence «'+dueTomorrow[0].name+'» ('+subName(dueTomorrow[0].subjectId)+').'});
  if(exams.length&&daysUntil(exams[0].date)>1&&daysUntil(exams[0].date)<=7)
    tips.push({urgent:false,text:'Próximo examen: '+subName(exams[0].subjectId)+' '+when(exams[0].date)+' («'+exams[0].name+'»).'});
  if(noDate.length)tips.push({urgent:false,text:noDate.length+' tarea(s) sin fecha, ej. «'+noDate[0].name+'». Ponles fecha en Inicio para que no se pierdan.'});
  const streak=v22NovaStreak();
  if(streak>=2)tips.push({urgent:false,text:'Racha de estudio: '+streak+' días seguidos con Pomodoro. Sigue así.'});
  return tips.slice(0,4);
}
mascotTips=function(){return v22NovaTips().map(t=>t.text)};
function v22NovaSyncSettings(){
  const e=$('setNovaEnabled'),m=$('setNovaMuted');
  if(e)e.checked=db.settings.novaEnabled!==false;
  if(m)m.checked=!!db.settings.novaMuted;
}
applyNovaVisibility=function(){
  const el=$('mascot');if(!el)return;
  const enabled=db.settings&&db.settings.novaEnabled!==false;
  el.style.display=enabled?'flex':'none';
  if(!enabled||(db.settings&&db.settings.novaMuted))mascotHide();
  v22NovaSyncSettings();
};
setNovaEnabled=function(v){
  db.settings.novaEnabled=!!v;save();applyNovaVisibility();
  if(v)v22Toast('Nova-9 activada.');
};
setNovaMuted=function(v){
  db.settings.novaMuted=!!v;save();applyNovaVisibility();
};
novaMute=function(){
  const undo=()=>{setNovaMuted(false);v22Toast('Nova-9 reactivada.')};
  setNovaMuted(true);mascotHide();
  v22Toast('Nova-9 silenciada. Tócala para verla o reactívala en Ajustes.',
    {actionLabel:'Deshacer',actionFn:undo});
};
novaDisable=function(){setNovaEnabled(false);v22Toast('Nova-9 desactivada. Actívala en Ajustes.')};
mascotHide=function(){
  clearTimeout(mascotTimer);
  const b=$('mascotBubble');if(b)b.classList.remove('open');
};
mascotShow=function(){
  if(db.settings&&db.settings.novaEnabled===false)return;
  if(db.settings&&db.settings.novaMuted)return; /* silenciada: no aparece sola */
  const tip=v22NovaTips().find(t=>t.urgent);
  if(!tip)return; /* sin urgencia no tapa la pantalla al abrir */
  const el=$('mascotTip'),bubble=$('mascotBubble');
  if(!el||!bubble)return;
  el.textContent=tip.text;bubble.classList.add('open');
  clearTimeout(mascotTimer);mascotTimer=setTimeout(mascotHide,12000);
};
mascotNext=function(){
  if(db.settings&&db.settings.novaEnabled===false)return;
  const n=$('nova3d');
  if(n&&n.classList){n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop')}
  const tips=mascotTips();
  const el=$('mascotTip'),bubble=$('mascotBubble');
  if(!el||!bubble)return;
  mascotIdx=tips.length?(mascotIdx+1)%tips.length:-1;
  el.textContent=tips.length?tips[mascotIdx]
    :'Sin clase próxima, vencimientos ni racha que reportar en este semestre.';
  bubble.classList.add('open');
  clearTimeout(mascotTimer);mascotTimer=setTimeout(mascotHide,15000);
};
const _v22OpenSettings=openSettings;
openSettings=function(){_v22OpenSettings();v22NovaSyncSettings()};
const _v22SaveSettings=saveSettings;
saveSettings=function(){
  const e=$('setNovaEnabled'),m=$('setNovaMuted');
  const enabled=e?e.checked:db.settings.novaEnabled!==false;
  const muted=m?m.checked:!!db.settings.novaMuted;
  _v22SaveSettings();
  db.settings.novaEnabled=enabled;db.settings.novaMuted=muted;
  save();applyNovaVisibility();
};
applyNovaVisibility();


