/*__PORTABLE_STATE__*//*__PORTABLE_END__*/
const KEY='tecnm-luis-v3';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const $=id=>document.getElementById(id);
/*PURE-START*/
/* UniSO 2.0 · Lógica pura (sin DOM ni almacenamiento): la usan la app y las pruebas
   automatizadas, que extraen este bloque tal cual del HTML. No afirmar cobertura
   de lo que vive fuera de aquí (DOM, IndexedDB, red). */
const UniPure=(()=>{
  const ID_RE=/^[A-Za-z0-9_-]{1,64}$/;
  const DAYS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
  function isValidDateStr(d){
    if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    const[y,m,dd]=d.split('-').map(Number);
    const dt=new Date(Date.UTC(y,m-1,dd));
    return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===dd;
  }
  function daysUntil(d,today){
    if(!isValidDateStr(d))return null; /* sin fecha o fecha inválida: nunca "próximo" */
    const a=today?new Date(today.getFullYear(),today.getMonth(),today.getDate()):(()=>{const t=new Date();t.setHours(0,0,0,0);return t})();
    const[y,m,dd]=d.split('-').map(Number);
    return Math.round((new Date(y,m-1,dd)-a)/86400000);
  }
  const isUpcoming=(x,today)=>{const n=daysUntil(x&&x.date,today);return n!==null&&n>=0};
  const isOverdue=(x,today)=>{const n=daysUntil(x&&x.date,today);return n!==null&&n<0&&!x.done};
  function mins(t){
    const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t||''));
    return m?Number(m[1])*60+Number(m[2]):null;
  }
  const overlaps=(aStart,aEnd,bStart,bEnd)=>aStart<bEnd&&bStart<aEnd; /* intervalos completos [inicio,fin) */
  function classError(c){
    if(!c||typeof c!=='object')return'Clase inválida.';
    if(!DAYS.some(d=>norm(d)===norm(c.day)))return'Elige un día válido (lunes a domingo).';
    const s=mins(c.start),e=mins(c.end);
    if(s===null||e===null)return'Escribe hora de inicio y fin válidas (HH:MM).';
    if(e<=s)return'La hora de fin debe ser mayor que la de inicio.';
    if(c.room!=null&&String(c.room).length>40)return'El salón es demasiado largo (máx. 40 caracteres).';
    return null;
  }
  function findClash(candidate,classes,semOf){
    const err=classError(candidate);if(err)return{error:err};
    const cs=mins(candidate.start),ce=mins(candidate.end);
    for(const o of classes||[]){
      if(o.id&&candidate.id&&o.id===candidate.id)continue;
      if(norm(o.day)!==norm(candidate.day))continue;
      if(semOf&&semOf(o)!==semOf(candidate))continue;
      const os=mins(o.start),oe=mins(o.end);
      if(os===null||oe===null)continue;
      if(overlaps(cs,ce,os,oe))return{clash:o};
    }
    return{};
  }
  function gradeError(g,existing){
    if(!g||typeof g!=='object')return'Calificación inválida.';
    const v=Number(g.value);
    if(g.value===''||g.value==null||!Number.isFinite(v)||v<0||v>100)return'La nota debe estar entre 0 y 100.';
    if(g.unit!=null&&g.unit!==''&&(!Number.isInteger(Number(g.unit))||Number(g.unit)<1||Number(g.unit)>60))return'La unidad debe ser un número entero entre 1 y 60.';
    if(g.unit!=null&&g.unit!==''&&(existing||[]).some(x=>x.id!==g.id&&Number(x.unit)===Number(g.unit)))return'Ya tienes registrada la Unidad '+Number(g.unit)+'. Edítala en la lista.';
    if(g.name!=null&&String(g.name).length>120)return'El nombre es demasiado largo.';
    return null;
  }
  /* Calificaciones por unidad (v17): sin peso. Promedio/final simple
     de las unidades registradas, como MindBox P1..Pn. */
  function gradeStats(list){
    const gs=(list||[]).filter(g=>g&&g.value!==''&&g.value!=null&&Number.isFinite(Number(g.value)));
    const sum=gs.reduce((a,g)=>a+Number(g.value),0);
    const simpleAvg=gs.length?sum/gs.length:null;
    return{count:gs.length,sum,simpleAvg,avg:simpleAvg,finalAvg:simpleAvg,
      min:gs.length?Math.min(...gs.map(g=>Number(g.value))):null,
      max:gs.length?Math.max(...gs.map(g=>Number(g.value))):null};
  }
  function neededGrade(list,target,remainingUnits){
    const st=gradeStats(list),t=Number(target);
    const rem=remainingUnits==null?1:Number(remainingUnits);
    if(!Number.isFinite(t))return{status:'sin-meta',stats:st,needed:null};
    if(!Number.isInteger(rem)||rem<0)return{status:'sin-unidades',stats:st,needed:null};
    if(rem===0)return{status:st.simpleAvg!==null&&st.simpleAvg>=t?'alcanzada':'imposible',stats:st,needed:null};
    const need=(t*(st.count+rem)-st.sum)/rem;
    if(need<=0)return{status:'alcanzada',stats:st,needed:0};
    if(need>100)return{status:'imposible',stats:st,needed:need};
    return{status:'posible',stats:st,needed:need};
  }
  function simulate(list,estimated,remainingUnits){
    const st=gradeStats(list);
    const rem=Math.max(0,Math.floor(Number(remainingUnits)||0));
    const est=Math.min(100,Math.max(0,Number(estimated)||0));
    const total=st.count+rem;
    return{final:total?(st.sum+est*rem)/total:null,remainingUnits:rem,est,stats:st};
  }
  function safeUrl(u){
    if(typeof u!=='string')return null;
    const s=u.trim();
    if(!s||s.length>2048||/[\s\u0000-\u001f]/.test(s))return null;
    try{const url=new URL(s);return(url.protocol==='http:'||url.protocol==='https:')?url.href:null}catch(e){return null}
  }
  const validCredits=v=>{
    if(v===''||v==null)return true;
    const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=30;
  };
  function subjectError(s,subjects){
    if(!s||typeof s!=='object')return'Materia inválida.';
    const name=String(s.name||'').trim();
    if(!name)return'Escribe el nombre de la materia.';
    if(name.length>120)return'El nombre es demasiado largo (máx. 120).';
    if(String(s.prof||'').length>120)return'El profesor es demasiado largo (máx. 120).';
    if(!validCredits(s.credits))return'Los créditos deben ser un número entre 0 y 30.';
    if(s.state&&!['Pendiente','Cursando','Terminada'].includes(s.state))return'Estado de materia inválido.';
    const dup=(subjects||[]).some(x=>x.id!==s.id&&x.sem===s.sem&&norm(x.name)===norm(name));
    if(dup)return'Ya existe una materia con ese nombre en este semestre.';
    return null;
  }
  /* Pomodoro por timestamps: el tiempo restante se deriva de Date.now(), no de contar ticks. */
  function pomoRemaining(state,now){
    if(!state)return 0;
    if(state.status==='running'&&state.endsAt)return Math.max(0,state.endsAt-now);
    return Math.max(0,state.remainingMs||0);
  }
  function pomoElapsed(state,now){
    if(!state)return 0;
    const planned=(state.plannedMin||0)*60000;
    return Math.max(0,planned-pomoRemaining(state,now));
  }
  function pomoFinishDue(state,now){return!!state&&state.status==='running'&&state.endsAt!=null&&now>=state.endsAt}
  /* v25 Fase 3 · topes de espacio (caracteres JSON ≈ bytes en localStorage) */
  const BACKUP_MAX_COUNT=10, BACKUP_MAX_CHARS=12000000;      /* lista completa en IndexedDB */
  const BACKUP_LOCAL_MAX_COUNT=5, BACKUP_LOCAL_MAX_CHARS=2000000; /* espejo en localStorage */
  const UNDO_MAX_COUNT=20, UNDO_MAX_CHARS=6000000;
  const LOCAL_WARN_CHARS=4000000;
  function pruneBackups(list,max,maxChars){
    const arr=Array.isArray(list)?[...list]:[];
    arr.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
    let out=arr.slice(0,max||BACKUP_MAX_COUNT);
    if(maxChars){while(out.length>1&&JSON.stringify(out).length>maxChars)out.pop()}
    return out;
  }
  function capUndoStack(stack,maxCount,maxChars){
    const arr=Array.isArray(stack)?[...stack]:[];
    while(arr.length>(maxCount||UNDO_MAX_COUNT))arr.shift();
    let total=arr.reduce((a,x)=>a+String(x||'').length,0);
    while(arr.length>1&&total>(maxChars||UNDO_MAX_CHARS)){total-=String(arr[0]||'').length;arr.shift()}
    return arr;
  }
  function stripSecrets(db){
    const copy=JSON.parse(JSON.stringify(db||{}));
    const walk=o=>{
      if(!o||typeof o!=='object')return;
      if(Array.isArray(o)){o.forEach(walk);return}
      Object.keys(o).forEach(k=>{
        if(/token|api[-_]?key|secret|password/i.test(k))delete o[k];
        else walk(o[k]);
      });
    };
    walk(copy);
    if(copy.settings){delete copy.settings.endpoint;delete copy.settings.endpointToken;copy.settings.aiExternal=false}
    return copy;
  }
  /* v25 · integridad SOLO LECTURA: cuenta y señala, nunca repara. */
  function integrityReport(d){
    const data=(d&&typeof d==='object')?d:{};
    const cols=['semesters','subjects','tasks','exams','notes','classes','grades','resources','events','inbox','syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'];
    const counts={};let total=0;
    cols.forEach(k=>{counts[k]=Array.isArray(data[k])?data[k].length:0;total+=counts[k]});
    const seen=new Map(),duplicateIds=[];
    cols.forEach(k=>{(Array.isArray(data[k])?data[k]:[]).forEach(x=>{
      if(!x||x.id==null)return;
      if(seen.has(x.id))duplicateIds.push({id:String(x.id),in:k,alsoIn:seen.get(x.id)});
      else seen.set(x.id,k);
    })});
    const subjectIds=new Set((Array.isArray(data.subjects)?data.subjects:[]).map(x=>x&&x.id));
    const orphans=[];
    ['tasks','exams','notes','classes','grades','resources','events','syllabusUnits','topics','flashcards','questions','projects','concepts']
      .forEach(k=>{(Array.isArray(data[k])?data[k]:[]).forEach(x=>{
        if(x&&x.subjectId!=null&&x.subjectId!==''&&!subjectIds.has(x.subjectId))
          orphans.push({in:k,id:String(x.id||''),subjectId:String(x.subjectId)});
      })});
    const validDateValue=v=>isValidDateStr(v)||(/^\d{4}-\d{2}-\d{2}T/.test(String(v))&&isValidDateStr(String(v).slice(0,10))&&!isNaN(Date.parse(v)));
    const invalidDates=[];
    const dateFields={tasks:['date'],exams:['date'],events:['date'],projects:['startDate','dueDate'],mockExams:['date']};
    Object.keys(dateFields).forEach(k=>{(Array.isArray(data[k])?data[k]:[]).forEach(x=>{
      dateFields[k].forEach(f=>{const v=x&&x[f];if(v&&!validDateValue(v))invalidDates.push({in:k,id:String(x.id||''),field:f,value:String(v).slice(0,40)})});
    })});
    const gradesOutOfRange=(Array.isArray(data.grades)?data.grades:[])
      .filter(g=>!g||g.value===''||g.value==null||!Number.isFinite(Number(g.value))||Number(g.value)<0||Number(g.value)>100)
      .map(g=>({id:String((g&&g.id)||''),subjectId:String((g&&g.subjectId)||''),value:g?g.value:null}));
    return{counts,total,duplicateIds,orphans,invalidDates,gradesOutOfRange,
      schemaVersion:data.schemaVersion??null,
      notionMigration:(data.meta&&data.meta.notionMigration)||null,
      ok:duplicateIds.length+orphans.length+invalidDates.length+gradesOutOfRange.length===0};
  }
  /* ===== Fase 4: lógica pura académica (temario, estudio, proyectos,
     analíticas, conocimiento, apuntes). Sin DOM ni almacenamiento. ===== */
  const TOPIC_STATUSES=['sin-estudiar','en-estudio','en-repaso','dominado'];
  const TOPIC_STATUS_LABEL={'sin-estudiar':'Sin estudiar','en-estudio':'En estudio','en-repaso':'En repaso','dominado':'Dominado'};
  const TOPIC_WEIGHT={'sin-estudiar':0,'en-estudio':40,'en-repaso':70,'dominado':100};
  const topicProgressValue=s=>TOPIC_WEIGHT[s]??0;
  function progressOfTopics(topics){
    const list=Array.isArray(topics)?topics:[];
    const percent=list.length?Math.round(list.reduce((a,t)=>a+topicProgressValue(t&&t.status),0)/list.length):0;
    return{total:list.length,dominated:list.filter(t=>t&&t.status==='dominado').length,
      inProgress:list.filter(t=>t&&['en-estudio','en-repaso'].includes(t.status)).length,percent};
  }
  function addDaysIso(iso,n){
    if(!isValidDateStr(iso))return null;
    const[y,m,d]=iso.split('-').map(Number);
    const dt=new Date(Date.UTC(y,m-1,d));dt.setUTCDate(dt.getUTCDate()+(Number(n)||0));
    return dt.toISOString().slice(0,10);
  }
  /* Repetición espaciada simple: acierto alarga (1, 2, 4, 9… ×2.2, máx. 60 días),
     fallo reinicia y vence hoy para repasarlo en la misma sesión o al día siguiente. */
  function srsNext(prev,correct,todayIso){
    const p=(prev&&typeof prev==='object')?prev:{};
    const today=isValidDateStr(todayIso)?todayIso:new Date().toISOString().slice(0,10);
    if(!correct)return{intervalDays:0,reps:0,lapses:(Number(p.lapses)||0)+1,due:today,lastResult:'fallo',lastAt:today};
    const prevInterval=Number(p.intervalDays)||0;
    const intervalDays=prevInterval<=0?1:Math.min(60,Math.max(prevInterval+1,Math.round(prevInterval*2.2)));
    return{intervalDays,reps:(Number(p.reps)||0)+1,lapses:Number(p.lapses)||0,
      due:addDaysIso(today,intervalDays),lastResult:'acierto',lastAt:today};
  }
  const isDue=(srs,todayIso)=>!srs||!isValidDateStr(srs.due)||srs.due<=(isValidDateStr(todayIso)?todayIso:new Date().toISOString().slice(0,10));
  function parseTags(v){
    const raw=Array.isArray(v)?v:String(v||'').split(',');
    const out=[];const seen=new Set();
    for(const t of raw){const s=String(t||'').trim().slice(0,40);const k=norm(s);
      if(s&&!seen.has(k)){seen.add(k);out.push(s)}if(out.length>=12)break}
    return out;
  }
  function unitError(u){
    if(!u||typeof u!=='object')return'Unidad inválida.';
    if(!String(u.title||'').trim())return'Escribe el título de la unidad.';
    if(String(u.title).length>160)return'El título de la unidad es demasiado largo.';
    if(String(u.objective||'').length>600)return'El objetivo es demasiado largo (máx. 600).';
    return null;
  }
  function topicError(t){
    if(!t||typeof t!=='object')return'Tema inválido.';
    if(!String(t.title||'').trim())return'Escribe el título del tema.';
    if(String(t.title).length>200)return'El título del tema es demasiado largo.';
    if(String(t.objective||'').length>600)return'El objetivo es demasiado largo (máx. 600).';
    if(t.status&&!TOPIC_STATUSES.includes(t.status))return'Estado de tema inválido.';
    if(t.parentId&&t.id&&t.parentId===t.id)return'Un tema no puede ser subtema de sí mismo.';
    for(const k of['noteIds','resourceIds'])
      if(t[k]!=null&&(!Array.isArray(t[k])||t[k].length>50||t[k].some(x=>!ID_RE.test(String(x||'')))))return'Relaciones del tema inválidas.';
    return null;
  }
  function flashcardError(c){
    if(!c||typeof c!=='object')return'Flashcard inválida.';
    if(!String(c.front||'').trim())return'Escribe el frente de la flashcard.';
    if(!String(c.back||'').trim())return'Escribe el reverso de la flashcard.';
    if(String(c.front).length>600||String(c.back).length>2000)return'La flashcard es demasiado larga.';
    return null;
  }
  function questionError(q){
    if(!q||typeof q!=='object')return'Pregunta inválida.';
    if(!String(q.prompt||'').trim())return'Escribe la pregunta.';
    if(String(q.prompt).length>1000)return'La pregunta es demasiado larga.';
    if(q.kind==='mc'){
      if(!Array.isArray(q.options)||q.options.length<2||q.options.length>8)return'La opción múltiple necesita entre 2 y 8 opciones.';
      if(q.options.some(o=>!String(o||'').trim()||String(o).length>300))return'Hay una opción vacía o demasiado larga.';
      if(!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>=q.options.length)return'Marca cuál opción es la correcta.';
    }else if(q.kind==='open'){
      if(!String(q.answerText||'').trim())return'Escribe la respuesta esperada de la pregunta abierta.';
      if(String(q.answerText).length>1000)return'La respuesta esperada es demasiado larga.';
    }else return'Tipo de pregunta inválido (opción múltiple o abierta).';
    if(String(q.explanation||'').length>1000)return'La explicación es demasiado larga.';
    return null;
  }
  function scoreMock(questions,answers){
    const list=Array.isArray(questions)?questions:[];
    const get=(q,i)=>Array.isArray(answers)?answers[i]:(answers||{})[q.id];
    let correct=0;const errors=[];
    list.forEach((q,i)=>{
      const a=get(q,i);let ok=false,chosen='',expected='';
      if(q.kind==='mc'){expected=String((q.options||[])[q.answerIndex]||'');
        chosen=a==null||a===''?'':String((q.options||[])[Number(a)]??'');
        ok=a!==null&&a!==''&&a!==undefined&&Number(a)===q.answerIndex;}
      else{expected=String(q.answerText||'');chosen=String(a||'');
        const na=norm(chosen),ne=norm(expected);ok=!!na&&!!ne&&(na===ne||na.includes(ne));}
      if(ok)correct++;
      else errors.push({questionId:q.id||'',prompt:String(q.prompt||''),chosen,expected,
        subjectId:q.subjectId||null,topicId:q.topicId||null});
    });
    return{total:list.length,correct,score:list.length?Math.round(correct/list.length*100):0,errors};
  }
  function projectProgress(p){
    if(!p||typeof p!=='object')return 0;
    if(p.status==='completado')return 100;
    const stages=Array.isArray(p.stages)?p.stages:[];
    const deliverables=Array.isArray(p.deliverables)?p.deliverables:[];
    const pct=list=>list.length?list.filter(x=>x&&x.done).length/list.length*100:null;
    const sp=pct(stages),dp=pct(deliverables);
    if(sp!==null&&dp!==null)return Math.round(sp*.7+dp*.3);
    if(sp!==null)return Math.round(sp);
    if(dp!==null)return Math.round(dp);
    return 0;
  }
  function projectError(p){
    if(!p||typeof p!=='object')return'Proyecto inválido.';
    if(!String(p.title||'').trim())return'Escribe el título del proyecto.';
    if(String(p.title).length>200)return'El título del proyecto es demasiado largo.';
    if(String(p.objective||'').length>1000)return'El objetivo es demasiado largo (máx. 1000).';
    if(p.kind&&!['individual','grupal'].includes(p.kind))return'Tipo de proyecto inválido.';
    if(p.priority&&!['Alta','Media','Baja'].includes(p.priority))return'Prioridad inválida.';
    if(p.status&&!['pendiente','en-curso','completado','pausado'].includes(p.status))return'Estado de proyecto inválido.';
    if(p.startDate&&!isValidDateStr(p.startDate))return'La fecha de inicio no es válida.';
    if(p.dueDate&&!isValidDateStr(p.dueDate))return'La fecha de entrega no es válida.';
    if(p.startDate&&p.dueDate&&p.dueDate<p.startDate)return'La entrega no puede ser antes del inicio.';
    for(const k of['stages','deliverables']){
      if(p[k]!=null&&(!Array.isArray(p[k])||p[k].length>100))return'Lista de '+k+' inválida.';
      for(const x of p[k]||[]){
        if(!x||!String(x.title||'').trim()||String(x.title).length>200)return'Hay una etapa o entregable sin título válido.';
        if(x.dueDate&&!isValidDateStr(x.dueDate))return'Hay una fecha inválida en etapas/entregables.';
      }
    }
    if(p.links!=null&&(!Array.isArray(p.links)||p.links.length>50))return'Enlaces del proyecto inválidos.';
    for(const l of p.links||[]){
      if(!l||!safeUrl(l.url))return'Hay un enlace no permitido (solo http/https).';
      if(String(l.title||'').length>200)return'Un enlace tiene el título demasiado largo.';
    }
    if(String(p.members||'').length>300)return'La lista de integrantes es demasiado larga.';
    return null;
  }
  const CONCEPT_KINDS=['concepto','definicion','formula','ejemplo','recurso'];
  function conceptError(c){
    if(!c||typeof c!=='object')return'Concepto inválido.';
    if(!String(c.title||'').trim())return'Escribe el título del concepto.';
    if(String(c.title).length>200)return'El título del concepto es demasiado largo.';
    if(c.kind&&!CONCEPT_KINDS.includes(c.kind))return'Tipo de concepto inválido.';
    for(const k of['definition','formula','example'])
      if(String(c[k]||'').length>3000)return'El campo '+k+' es demasiado largo.';
    if(c.resourceUrl&&!safeUrl(c.resourceUrl))return'El recurso debe ser un enlace http/https válido.';
    if(c.relatedIds!=null&&(!Array.isArray(c.relatedIds)||c.relatedIds.length>50
      ||c.relatedIds.some(x=>!ID_RE.test(String(x||''))||x===c.id)))return'Relaciones entre conceptos inválidas.';
    return null;
  }
  /* Historial ligero de apuntes: devuelve copia con la versión anterior al frente. */
  function pushNoteHistory(note,at,max){
    if(!note||typeof note!=='object')return[];
    const snap={at:at||new Date().toISOString(),name:String(note.name||''),
      body:String(note.body||''),blocks:JSON.parse(JSON.stringify(note.blocks||[]))};
    const prev=Array.isArray(note.history)?note.history:[];
    if(prev.length&&prev[0].name===snap.name&&prev[0].body===snap.body
      &&JSON.stringify(prev[0].blocks||[])===JSON.stringify(snap.blocks))return prev.slice(0,max||10);
    return[snap,...prev].slice(0,max||10);
  }
  function subjectPerformance(subjects,grades){
    return(subjects||[]).map(s=>{
      const gs=(grades||[]).filter(g=>g.subjectId===s.id);
      const st=gradeStats(gs);
      return{subjectId:s.id,name:s.name,sem:s.sem,state:s.state,credits:Number(s.credits)||0,
        count:st.count,simpleAvg:st.simpleAvg,avg:st.simpleAvg};
    });
  }
  function creditsSummary(subjects){
    const list=subjects||[];
    const sum=f=>list.filter(f).reduce((a,s)=>a+(Number(s.credits)||0),0);
    const total=sum(()=>true),done=sum(s=>s.state==='Terminada'),
      current=sum(s=>s.state==='Cursando'),pending=sum(s=>s.state==='Pendiente');
    return{total,done,current,pending,percent:total?Math.round(done/total*100):0};
  }
  function semesterHistory(semesters,subjects,grades){
    return[...(semesters||[])].sort((a,b)=>a.n-b.n).map(sem=>{
      const subs=(subjects||[]).filter(s=>s.sem===sem.n);
      const perf=subjectPerformance(subs,grades).filter(p=>p.avg!==null);
      return{n:sem.n,name:sem.name,subjects:subs.length,
        credits:creditsSummary(subs),
        grades:(grades||[]).filter(g=>subs.some(s=>s.id===g.subjectId)).length,
        avg:perf.length?perf.reduce((a,p)=>a+p.avg,0)/perf.length:null};
    });
  }
  function gradeEvolution(grades){
    const list=[...(grades||[])].filter(g=>Number.isFinite(Number(g.value)))
      .map((g,i)=>({g,i})).sort((a,b)=>{
        const da=String(a.g.createdAt||a.g.date||''),dbb=String(b.g.createdAt||b.g.date||'');
        return da&&dbb?da.localeCompare(dbb)||a.i-b.i:a.i-b.i;});
    let sum=0;
    return list.map((x,i)=>{sum+=Number(x.g.value);
      return{label:String(x.g.name||('Nota '+(i+1))),subjectId:x.g.subjectId||null,
        value:Number(x.g.value),cumulative:Math.round(sum/(i+1)*10)/10,
        date:String(x.g.createdAt||x.g.date||'').slice(0,10)};});
  }
  function trendOf(values){
    const v=(values||[]).filter(x=>Number.isFinite(Number(x))).map(Number);
    if(v.length<2)return{label:'sin datos suficientes',diff:null};
    const half=Math.floor(v.length/2);
    const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
    const diff=Math.round((avg(v.slice(v.length-half))-avg(v.slice(0,half)))*10)/10;
    return{label:diff>1?'subiendo':diff<-1?'bajando':'estable',diff};
  }
  function masteryByTopic(topics,flashcards,questions){
    return(topics||[]).map(t=>{
      const cards=(flashcards||[]).filter(c=>c.topicId===t.id);
      const qs=(questions||[]).filter(q=>q.topicId===t.id);
      const stat=list=>list.reduce((a,x)=>{const s=x.stats||{};
        return{attempts:a.attempts+(Number(s.attempts)||((Number(x.srs&&x.srs.reps)||0)+(Number(x.srs&&x.srs.lapses)||0))),
          correct:a.correct+(Number(s.correct)||(Number(x.srs&&x.srs.reps)||0))};},{attempts:0,correct:0});
      const a=stat(cards),b=stat(qs);
      const attempts=a.attempts+b.attempts,correct=a.correct+b.correct;
      return{topicId:t.id,title:t.title,subjectId:t.subjectId,status:t.status||'sin-estudiar',
        cards:cards.length,questions:qs.length,attempts,correct,
        accuracy:attempts?Math.round(correct/attempts*100):null,
        progress:topicProgressValue(t.status)};
    });
  }
  /* Estudio inteligente: SOLO datos reales registrados; cada sugerencia cita su motivo. */
  function studySuggestions(data,todayIso){
    const d=data||{},today=isValidDateStr(todayIso)?todayIso:new Date().toISOString().slice(0,10);
    const out=[];const subName=id=>{const s=(d.subjects||[]).find(x=>x.id===id);return s?s.name:'una materia'};
    const due=(d.flashcards||[]).filter(c=>isDue(c.srs,today));
    if(due.length)out.push({kind:'flashcards',priority:90,title:'Repasar '+due.length+' flashcard(s) vencida(s)',
      detail:'Su fecha de repetición espaciada ya llegó (datos de tus repasos anteriores).',subjectId:due[0].subjectId||null});
    const mocks=[...(d.mockExams||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    if(mocks.length&&(mocks[0].errors||[]).length)
      out.push({kind:'errores',priority:85,title:'Corregir '+mocks[0].errors.length+' error(es) del último simulacro',
        detail:'Simulacro del '+String(mocks[0].date||'').slice(0,10)+' con '+mocks[0].score+'/100: '+
          mocks[0].errors.slice(0,3).map(e=>e.prompt).join(' · '),
        subjectId:mocks[0].subjectId||null});
    for(const q of d.questions||[]){
      const at=Number(q.stats&&q.stats.attempts)||0,co=Number(q.stats&&q.stats.correct)||0;
      if(at>=2&&co/at<0.6)out.push({kind:'pregunta',priority:80,
        title:'Practicar: '+String(q.prompt||'').slice(0,80),
        detail:'La has acertado '+co+' de '+at+' veces en '+subName(q.subjectId)+'.',
        subjectId:q.subjectId||null,topicId:q.topicId||null});
    }
    const soon=(d.exams||[]).filter(e=>{const n=daysUntil(e.date,new Date(today+'T12:00:00'));return n!==null&&n>=0&&n<=7})
      .sort((a,b)=>a.date.localeCompare(b.date));
    for(const e of soon.slice(0,2)){
      const weak=(d.topics||[]).filter(t=>t.subjectId===e.subjectId&&t.status!=='dominado');
      out.push({kind:'examen',priority:95,title:'Examen cercano: '+e.name+' ('+e.date+')',
        detail:weak.length?'Temas sin dominar en '+subName(e.subjectId)+': '+weak.slice(0,3).map(t=>t.title).join(', ')+'.'
          :'No hay temas registrados sin dominar en '+subName(e.subjectId)+'; repasa flashcards y simulacro.',
        subjectId:e.subjectId||null});
    }
    const undominated=(d.topics||[]).filter(t=>t.status==='sin-estudiar'||t.status==='en-estudio');
    if(undominated.length&&!soon.length)
      out.push({kind:'temas',priority:60,title:'Avanzar en '+undominated.length+' tema(s) sin dominar',
        detail:'Según tu temario: '+undominated.slice(0,3).map(t=>t.title+' ('+subName(t.subjectId)+')').join(', ')+'.',
        subjectId:undominated[0].subjectId||null,topicId:undominated[0].id||null});
    const weekAgo=addDaysIso(today,-6);
    const focusMin=(d.focusLog||[]).filter(x=>String(x.date||'').slice(0,10)>=weekAgo)
      .reduce((a,x)=>a+(Number(x.minutes)||0),0);
    if(soon.length||undominated.length||due.length)
      out.push({kind:'pomodoro',priority:50,
        title:focusMin?'Sesión Pomodoro (llevas '+focusMin+' min esta semana)':'Sin sesiones Pomodoro esta semana',
        detail:focusMin?'Dato real de tu registro Pomodoro de los últimos 7 días. Enfoca la siguiente sesión en lo de arriba.'
          :'Tu registro Pomodoro no tiene sesiones en los últimos 7 días y hay estudio pendiente arriba.'});
    const seen=new Set();
    return out.sort((a,b)=>b.priority-a.priority)
      .filter(s=>{const k=s.kind+'|'+s.title;if(seen.has(k))return false;seen.add(k);return true}).slice(0,8);
  }
  const LIMITS={bytes:16*1024*1024,semesters:20,subjects:300,tasks:2000,exams:1000,notes:1000,classes:1000,grades:2000,resources:1000,events:1000,inbox:1000,syllabusUnits:1000,topics:3000,flashcards:5000,questions:5000,mockExams:1000,projects:1000,concepts:3000};
  const isStr=(v,max)=>typeof v==='string'&&v.length<=max;
  /* Validación estricta de importación: esquema, tipos, longitudes, duplicados y relaciones.
     Devuelve {ok,errors[]} sin mutar la entrada. */
  function validateImportData(d,byteLength){
    const errors=[];
    const bad=m=>{if(errors.length<12)errors.push(m)};
    if(byteLength!=null&&byteLength>LIMITS.bytes)bad('El archivo supera el tamaño máximo de 16 MB.');
    if(!d||typeof d!=='object'||Array.isArray(d))return{ok:false,errors:['El archivo no contiene un objeto de datos válido.']};
    if(d.schemaVersion!=null&&(!Number.isInteger(d.schemaVersion)||d.schemaVersion<1||d.schemaVersion>6))
      bad('Esquema no compatible: '+String(d.schemaVersion).slice(0,20)+' (esta app usa el esquema 6).');
    const cols=['semesters','subjects','tasks','exams','notes','classes','grades'];
    for(const k of cols){
      if(!Array.isArray(d[k]))bad('Falta la lista «'+k+'» o no es una lista.');
      else if(d[k].length>LIMITS[k])bad('La lista «'+k+'» supera el máximo de '+LIMITS[k]+' elementos.');
    }
    for(const k of['resources','events','inbox','syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts']){
      if(d[k]!=null&&(!Array.isArray(d[k])||d[k].length>LIMITS[k]))bad('La lista «'+k+'» es inválida o demasiado grande.');
    }
    if(errors.length)return{ok:false,errors};
    if(!d.semesters.length)bad('Debe haber al menos un semestre.');
    const semNums=new Set();
    for(const s of d.semesters){
      if(!s||!Number.isInteger(s.n)||s.n<1||s.n>30||!isStr(s.name,80)||!s.name.trim())bad('Hay un semestre con número o nombre inválido.');
      else if(semNums.has(s.n))bad('Semestre duplicado: '+s.n+'.');
      semNums.add(s&&s.n);
    }
    if(d.sem!=null&&!semNums.has(d.sem))bad('El semestre activo no existe en la lista de semestres.');
    const ids=new Set();
    const checkId=(x,kind)=>{
      if(!x||typeof x!=='object'||Array.isArray(x)){bad('Hay un elemento inválido en '+kind+'.');return false}
      if(!ID_RE.test(String(x.id||'')))bad('Hay un identificador inválido en '+kind+'.');
      else if(ids.has(x.id))bad('Identificador duplicado: '+x.id+'.');
      ids.add(x&&x.id);return true;
    };
    const subjectIds=new Set();
    const subjectKeys=new Set();
    for(const s of d.subjects){
      if(!checkId(s,'materias'))continue;
      subjectIds.add(s.id);
      if(!semNums.has(s.sem))bad('La materia «'+String(s.name||'').slice(0,40)+'» apunta a un semestre inexistente.');
      const err=subjectError(s,[]);
      if(err)bad('Materia inválida: '+err);
      const key=s.sem+'|'+norm(s.name);
      if(subjectKeys.has(key))bad('Materia duplicada en el mismo semestre: '+String(s.name||'').slice(0,60)+'.');
      subjectKeys.add(key);
      if(s.emoji!=null&&!isStr(String(s.emoji),8))bad('Ícono de materia demasiado largo.');
    }
    const rel=(x,kind)=>{
      if(x.subjectId!=null&&x.subjectId!==''&&!subjectIds.has(x.subjectId))bad('Un elemento de '+kind+' apunta a una materia inexistente.');
    };
    for(const t of d.tasks){if(!checkId(t,'tareas'))continue;rel(t,'tareas');
      if(!isStr(t.name,200)||!t.name.trim())bad('Hay una tarea sin nombre válido.');
      if(t.date&&!isValidDateStr(t.date))bad('Hay una tarea con fecha inválida.');
      if(t.pri&&!['Alta','Media','Baja'].includes(t.pri))bad('Hay una tarea con prioridad inválida.');
      if(t.done!=null&&typeof t.done!=='boolean')bad('Hay una tarea con estado inválido.');
      if(t.checklist!=null&&(!Array.isArray(t.checklist)||t.checklist.length>100||t.checklist.some(c=>!c||!isStr(String(c.text||''),300))))bad('Hay una subtarea inválida.');
    }
    for(const t of d.exams){if(!checkId(t,'exámenes'))continue;rel(t,'exámenes');
      if(!isStr(t.name,200)||!t.name.trim())bad('Hay un examen sin nombre válido.');
      if(t.date&&!isValidDateStr(t.date))bad('Hay un examen con fecha inválida.');
    }
    for(const n of d.notes){if(!checkId(n,'apuntes'))continue;rel(n,'apuntes');
      if(!isStr(n.name,200))bad('Hay un apunte con título inválido.');
      if(n.body!=null&&!isStr(n.body,200000))bad('Hay un apunte demasiado largo.');
      if(n.blocks!=null&&(!Array.isArray(n.blocks)||n.blocks.length>500||n.blocks.some(b=>!b||!['h2','text','code','callout','reveal','image'].includes(b.type)||(b.text!=null&&!isStr(b.text,50000))||(b.type==='image'&&!(typeof b.src==='string'&&(b.src.startsWith('data:image/')&&b.src.length<1500000||safeUrl(b.src)))))))bad('Hay un bloque de apunte inválido.');
    }
    for(const c of d.classes){if(!checkId(c,'horario'))continue;rel(c,'horario');
      const err=classError(c);if(err)bad('Clase inválida: '+err);
    }
    const gradesBySubject={};
    for(const g of d.grades){if(!checkId(g,'calificaciones'))continue;rel(g,'calificaciones');
      (gradesBySubject[g.subjectId]=gradesBySubject[g.subjectId]||[]).push(g);
    }
    for(const sid of Object.keys(gradesBySubject)){
      const list=gradesBySubject[sid];
      for(const g of list){const err=gradeError(g,list);if(err)bad('Calificación inválida: '+err)}
    }
    for(const r of d.resources||[]){if(!checkId(r,'recursos'))continue;rel(r,'recursos');
      if(!safeUrl(r.url))bad('Hay un recurso con enlace no permitido (solo http/https).');
      if(!isStr(String(r.name||''),200))bad('Hay un recurso con nombre inválido.');
    }
    for(const e of d.events||[]){if(!checkId(e,'eventos'))continue;rel(e,'eventos');
      if(!isStr(e.title,200)||!e.title.trim())bad('Hay un evento sin título válido.');
      if(!isValidDateStr(e.date))bad('Hay un evento con fecha inválida.');
      if(e.time&&mins(e.time)===null)bad('Hay un evento con hora inválida.');
      if(e.kind&&!['evento','recordatorio','estudio'].includes(e.kind))bad('Hay un evento con tipo inválido.');
    }
    for(const i of d.inbox||[]){if(!checkId(i,'bandeja'))continue;
      if(!isStr(i.text,1000)||!i.text.trim())bad('Hay un elemento de bandeja inválido.');
    }
    /* Fase 4: entidades nuevas (ausentes en respaldos viejos = listas vacías) */
    const unitIds=new Set(),topicIds=new Set(),conceptIds=new Set();
    const noteIds=new Set((d.notes||[]).map(n=>n&&n.id));
    const resourceIds=new Set((d.resources||[]).map(r=>r&&r.id));
    for(const n of d.notes){
      if(n.tags!=null&&(!Array.isArray(n.tags)||n.tags.length>12||n.tags.some(t=>!isStr(String(t),40))))bad('Hay un apunte con etiquetas inválidas.');
      if(n.folder!=null&&!isStr(String(n.folder),200))bad('Hay un apunte con carpeta inválida.');
      if(n.history!=null&&(!Array.isArray(n.history)||n.history.length>10
        ||n.history.some(h=>!h||typeof h!=='object'||!isStr(String(h.name||''),200)
          ||(h.body!=null&&!isStr(h.body,200000))||(h.blocks!=null&&!Array.isArray(h.blocks)))))bad('Hay un apunte con historial inválido.');
      if(n.resourceIds!=null&&(!Array.isArray(n.resourceIds)||n.resourceIds.some(x=>!resourceIds.has(x))))bad('Un apunte relaciona un recurso inexistente.');
    }
    for(const u of d.syllabusUnits||[]){if(!checkId(u,'unidades'))continue;unitIds.add(u.id);rel(u,'unidades');
      const err=unitError(u);if(err)bad('Unidad inválida: '+err);}
    for(const t of d.topics||[]){if(!checkId(t,'temas'))continue;topicIds.add(t.id);rel(t,'temas');
      const err=topicError(t);if(err)bad('Tema inválido: '+err);
      if(t.unitId&&!unitIds.has(t.unitId))bad('Un tema apunta a una unidad inexistente.');
      if((t.noteIds||[]).some(x=>!noteIds.has(x)))bad('Un tema relaciona un apunte inexistente.');
      if((t.resourceIds||[]).some(x=>!resourceIds.has(x)))bad('Un tema relaciona un recurso inexistente.');}
    for(const t of d.topics||[])if(t&&t.parentId&&!topicIds.has(t.parentId))bad('Un subtema apunta a un tema padre inexistente.');
    for(const n of d.notes)if(n.topicId&&!topicIds.has(n.topicId))bad('Un apunte apunta a un tema inexistente.');
    const srsOk=x=>x==null||(typeof x==='object'&&!Array.isArray(x)
      &&(x.due==null||x.due===''||isValidDateStr(x.due))
      &&[x.intervalDays,x.reps,x.lapses].every(v=>v==null||(Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=10000)));
    const statsOk=x=>x==null||(typeof x==='object'&&[x.attempts,x.correct].every(v=>v==null||(Number.isFinite(Number(v))&&Number(v)>=0)));
    for(const c of d.flashcards||[]){if(!checkId(c,'flashcards'))continue;rel(c,'flashcards');
      const err=flashcardError(c);if(err)bad('Flashcard inválida: '+err);
      if(c.topicId&&!topicIds.has(c.topicId))bad('Una flashcard apunta a un tema inexistente.');
      if(!srsOk(c.srs)||!statsOk(c.stats))bad('Una flashcard tiene repetición espaciada inválida.');}
    for(const q of d.questions||[]){if(!checkId(q,'preguntas'))continue;rel(q,'preguntas');
      const err=questionError(q);if(err)bad('Pregunta inválida: '+err);
      if(q.topicId&&!topicIds.has(q.topicId))bad('Una pregunta apunta a un tema inexistente.');
      if(!srsOk(q.srs)||!statsOk(q.stats))bad('Una pregunta tiene repetición espaciada inválida.');}
    for(const m of d.mockExams||[]){if(!checkId(m,'simulacros'))continue;rel(m,'simulacros');
      if(!Number.isFinite(Number(m.score))||Number(m.score)<0||Number(m.score)>100
        ||!Number.isInteger(m.total)||m.total<0||!Number.isInteger(m.correct)||m.correct<0||m.correct>m.total
        ||(m.errors!=null&&!Array.isArray(m.errors)))bad('Hay un simulacro inválido.');}
    for(const p of d.projects||[]){if(!checkId(p,'proyectos'))continue;rel(p,'proyectos');
      const err=projectError(p);if(err)bad('Proyecto inválido: '+err);}
    for(const c of d.concepts||[]){if(!checkId(c,'conceptos'))continue;conceptIds.add(c.id);rel(c,'conceptos');
      const err=conceptError(c);if(err)bad('Concepto inválido: '+err);
      if(c.topicId&&!topicIds.has(c.topicId))bad('Un concepto apunta a un tema inexistente.');
      if(c.noteId&&!noteIds.has(c.noteId))bad('Un concepto apunta a un apunte inexistente.');}
    for(const c of d.concepts||[])if(c&&(c.relatedIds||[]).some(x=>!conceptIds.has(x)))bad('Un concepto relaciona un concepto inexistente.');
    if(d.settings!=null){
      if(typeof d.settings!=='object'||Array.isArray(d.settings))bad('Los ajustes son inválidos.');
      else{
        if(d.settings.pass!=null&&(!Number.isFinite(Number(d.settings.pass))||Number(d.settings.pass)<0||Number(d.settings.pass)>100))bad('La calificación mínima es inválida.');
        if(d.settings.theme&&!['dark','light'].includes(d.settings.theme))bad('Tema inválido.');
      }
    }
    if(d.meta!=null&&(typeof d.meta!=='object'||Array.isArray(d.meta)))bad('Los metadatos son inválidos.');
    else if(d.meta&&d.meta.focusLog!=null&&(!Array.isArray(d.meta.focusLog)||d.meta.focusLog.length>2000))bad('El historial Pomodoro es inválido.');
    return{ok:errors.length===0,errors};
  }

  /* v26 Fase 4 · sincronización por archivo: sobre con revisión/hash.
     Lógica pura: sin DOM ni almacenamiento. */
  function syncHash(str){
    let h1=0xdeadbeef,h2=0x41c6ce57;const s=String(str||'');
    for(let i=0;i<s.length;i++){const ch=s.charCodeAt(i);
      h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677);}
    h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
    h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
    return (h2>>>0).toString(16).padStart(8,'0')+(h1>>>0).toString(16).padStart(8,'0');
  }
  const syncDataHash=data=>syncHash(JSON.stringify(stripSecrets(data||{})));
  function makeSyncEnvelope(data,opts){
    const o=opts||{};const clean=stripSecrets(data||{});
    return{unisoSync:1,revision:Math.max(1,Number(o.revision)||1),
      savedAt:o.savedAt||new Date().toISOString(),
      device:String(o.device||'Mi dispositivo').slice(0,40),
      schemaVersion:6,hash:syncHash(JSON.stringify(clean)),data:clean};
  }
  function parseSyncFile(parsed){
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return null;
    if(parsed.unisoSync===1&&parsed.data&&typeof parsed.data==='object'){
      const hash=syncHash(JSON.stringify(stripSecrets(parsed.data)));
      return{kind:'envelope',data:parsed.data,
        revision:Number.isInteger(parsed.revision)?parsed.revision:0,
        savedAt:String(parsed.savedAt||''),device:String(parsed.device||'otro dispositivo'),
        schemaVersion:parsed.schemaVersion??null,hash,
        hashOk:!parsed.hash||parsed.hash===hash};
    }
    return{kind:'plain',data:parsed,revision:0,
      savedAt:String((parsed.meta&&parsed.meta.updatedAt)||''),
      device:'respaldo anterior',schemaVersion:parsed.schemaVersion??null,
      hash:syncHash(JSON.stringify(stripSecrets(parsed))),hashOk:true};
  }
  /* Decide sin tocar nada: write/load/conflict/uptodate/first-link */
  function syncDecision(a){
    const baseHash=a.baseHash||'',localHash=a.localHash||'',fileHash=a.fileHash||'';
    if(fileHash&&fileHash===localHash)return'uptodate';
    if(!baseHash)return'first-link';
    const localDirty=localHash!==baseHash,fileChanged=fileHash!==baseHash;
    if(!fileChanged)return'write';
    if(fileChanged&&!localDirty)return'load';
    return'conflict';
  }
  /* Fase A.1: ¿hay contenido real del usuario? meta.updatedAt NO cuenta:
     un estado vacío recién guardado también lo tiene. */
  function bootHasData(d){
    if(!d||typeof d!=='object')return false;
    return ['subjects','tasks','exams','notes','classes','grades','resources','events','inbox',
      'flashcards','questions','mockExams','projects','concepts','topics','semesters']
      .some(k=>Array.isArray(d[k])&&d[k].some(x=>x&&(k!=='semesters'||x.name&&!/^(Primer|Segundo) Semestre$/.test(x.name)||x.subjects)))
      ||!!(d.meta&&Array.isArray(d.meta.focusLog)&&d.meta.focusLog.length)
      ||!!(d.settings&&(d.settings.userName||d.settings.name));
  }
  /* Fase A.1: si existe candidato válido CON datos, uno vacío nunca gana
     aunque su updatedAt sea más reciente. Entre candidatos con datos:
     updatedAt más reciente; empate: portátil > local > IndexedDB. */
  function chooseBootCandidate(candidates){
    const rank={portable:3,local:2,indexeddb:1};
    const valid=(candidates||[]).filter(c=>c&&c.valid&&c.data);
    if(!valid.length)return null;
    const withData=valid.filter(c=>c.hasData);
    const pool=withData.length?withData:valid;
    return pool.slice().sort((a,b)=>{
      const ta=String(a.updatedAt||''),tb=String(b.updatedAt||'');
      if(ta!==tb)return tb.localeCompare(ta);
      return (rank[b.source]||0)-(rank[a.source]||0);
    })[0];
  }
  return{chooseBootCandidate,bootHasData,syncHash,syncDataHash,makeSyncEnvelope,parseSyncFile,syncDecision,ID_RE,DAYS,esc,norm,isValidDateStr,daysUntil,isUpcoming,isOverdue,mins,overlaps,classError,findClash,gradeError,gradeStats,neededGrade,simulate,safeUrl,validCredits,subjectError,pomoRemaining,pomoElapsed,pomoFinishDue,pruneBackups,capUndoStack,stripSecrets,integrityReport,validateImportData,LIMITS,BACKUP_MAX_COUNT,BACKUP_MAX_CHARS,BACKUP_LOCAL_MAX_COUNT,BACKUP_LOCAL_MAX_CHARS,UNDO_MAX_COUNT,UNDO_MAX_CHARS,LOCAL_WARN_CHARS,TOPIC_STATUSES,TOPIC_STATUS_LABEL,TOPIC_WEIGHT,topicProgressValue,progressOfTopics,addDaysIso,srsNext,isDue,parseTags,unitError,topicError,flashcardError,questionError,scoreMock,projectProgress,projectError,CONCEPT_KINDS,conceptError,pushNoteHistory,subjectPerformance,creditsSummary,semesterHistory,gradeEvolution,trendOf,masteryByTopic,studySuggestions};
})();
/*PURE-END*/

const esc=UniPure.esc; /* escape anti-XSS incl. comilla simple */
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();

/* Arranque vacío para compañeros nuevos: sin materias, profesores ni datos
   de nadie. Solo se sugiere un icono según el nombre que escriba el usuario. */
const seedSubjects=[];
function subjectEmojiFor(name){
  const n=norm(name);
  if(/program|software|comput|sistema/.test(n))return '💻';
  if(/calculo|algebra|matemat|estadist|probabil/.test(n))return '📐';
  if(/quimic|biolog|fisic|ciencia/.test(n))return '🧪';
  if(/contabil|administr|econom|financ/.test(n))return '🧾';
  if(/actividad|deport|cultur/.test(n))return '🏃';
  if(/etica|filosof|historia|derecho/.test(n))return '⚖️';
  if(/investig|lectura|redacc/.test(n))return '🔎';
  return '📚';
}

function fresh(){
  return{
    sem:1,
    settings:{title:'UniSO',name:'',emoji:'✨',theme:'light',pass:70,font:'sistema',language:'es',aiExternal:false,novaEnabled:true,novaMuted:false},
    semesters:[{n:1,name:'Primer Semestre'}],
    subjects:[],
    schemaVersion:6,
    tasks:[],exams:[],notes:[],classes:[],grades:[],resources:[],events:[],inbox:[],
    syllabusUnits:[],topics:[],flashcards:[],questions:[],mockExams:[],projects:[],concepts:[],
    meta:{focusLog:[]}
  };
}

function validateImport(d,strict,byteLength){
  if(strict){
    const v=UniPure.validateImportData(d,byteLength);
    if(!v.ok)throw new Error(v.errors.join(' '));
  }
  if(!d||typeof d!=='object'||Array.isArray(d))throw new Error('Datos inválidos.');
  ['semesters','subjects','tasks','exams','notes','classes','grades'].forEach(k=>{if(!Array.isArray(d[k]))throw new Error('Falta la lista '+k+'.')});
  if(!d.semesters.length)throw new Error('Sin semestres.');
  if(!Array.isArray(d.resources))d.resources=[];
  if(!Array.isArray(d.events))d.events=[];
  if(!Array.isArray(d.inbox))d.inbox=[];
  /* Fase 4: respaldos anteriores no traen estas listas: defaults vacíos, sin perder nada */
  ['syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts']
    .forEach(k=>{if(!Array.isArray(d[k]))d[k]=[]});
  if(!d.meta||typeof d.meta!=='object')d.meta={};
  if(!Array.isArray(d.meta.focusLog))d.meta.focusLog=[];
  if(!d.settings||typeof d.settings!=='object')d.settings=fresh().settings;
  if(!d.settings.pass)d.settings.pass=70;
  d.settings=Object.assign({title:'UniSO',name:'',emoji:'✨',theme:'light',font:'sistema',language:'es',aiExternal:false,novaEnabled:true,novaMuted:false},d.settings);
  if(!['sistema','redonda','serif','mono','condensada'].includes(d.settings.font))d.settings.font='sistema';
  if(!['es','en','pt','fr','de','it','nl','zh','ja'].includes(d.settings.language))d.settings.language='es';
  delete d.settings.endpoint;delete d.settings.endpointToken;
  /* Seguridad: la IA externa nunca llega encendida en datos importados/restaurados. */
  d.settings.aiExternal=false;
  if(d.settings.emoji==='🐆')d.settings.emoji='✨';
  d.subjects.forEach(s=>{if(!s.emoji)s.emoji=subjectEmojiFor(s.name)});
  /* IDs seguros para onclick: cualquier ID raro (p. ej. de un archivo viejo) se regenera
     y las relaciones se remapean, para que ningún dato no confiable entre a un handler. */
  const remap={},seen=new Set();
  ['subjects','tasks','exams','notes','classes','grades','resources','events','inbox',
   'syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'].forEach(k=>
    d[k].forEach(x=>{
      if(!x||typeof x!=='object')return;
      if(!UniPure.ID_RE.test(String(x.id||''))||seen.has(x.id)){const old=x.id;x.id=uid();if(old)remap[old]=x.id}
      seen.add(x.id);
    })
  );
  ['tasks','exams','notes','classes','grades','resources','events',
   'syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'].forEach(k=>
    d[k].forEach(x=>{if(x&&remap[x.subjectId])x.subjectId=remap[x.subjectId]})
  );
  /* Remapeo de relaciones Fase 4 si algún ID inseguro se regeneró */
  const remapList=a=>Array.isArray(a)?a.map(x=>remap[x]||x):[];
  d.topics.forEach(t=>{if(!t||typeof t!=='object')return;
    if(remap[t.unitId])t.unitId=remap[t.unitId];
    if(remap[t.parentId])t.parentId=remap[t.parentId];
    t.noteIds=remapList(t.noteIds);t.resourceIds=remapList(t.resourceIds);
    if(!UniPure.TOPIC_STATUSES.includes(t.status))t.status='sin-estudiar';
    if(typeof t.objective!=='string')t.objective=t.objective||'';});
  [...d.flashcards,...d.questions,...d.concepts].forEach(x=>{
    if(x&&remap[x.topicId])x.topicId=remap[x.topicId]});
  d.concepts.forEach(c=>{if(!c||typeof c!=='object')return;
    if(remap[c.noteId])c.noteId=remap[c.noteId];
    c.relatedIds=remapList(c.relatedIds).filter(x=>x!==c.id);
    c.tags=UniPure.parseTags(c.tags);
    if(c.resourceUrl&&!UniPure.safeUrl(c.resourceUrl))c.resourceUrl='';});
  [...d.flashcards,...d.questions].forEach(x=>{if(!x||typeof x!=='object')return;
    if(!x.srs||typeof x.srs!=='object')x.srs={intervalDays:0,reps:0,lapses:0,due:''};
    if(!x.stats||typeof x.stats!=='object')x.stats={attempts:0,correct:0};});
  d.flashcards.forEach(c=>{if(c)c.tags=UniPure.parseTags(c.tags)});
  d.projects.forEach(p=>{if(!p||typeof p!=='object')return;
    ['stages','deliverables','links'].forEach(k=>{if(!Array.isArray(p[k]))p[k]=[]});
    p.links=p.links.filter(l=>l&&UniPure.safeUrl(l.url));
    [...p.stages,...p.deliverables,...p.links].forEach(x=>{
      if(x&&(!UniPure.ID_RE.test(String(x.id||''))||seen.has(x.id)))x.id=uid();
      if(x)seen.add(x.id);});});
  d.mockExams.forEach(m=>{if(m&&!Array.isArray(m.errors))m.errors=[]});
  [...d.tasks,...d.exams].forEach(x=>{if(!Array.isArray(x.checklist))x.checklist=[]});
  /* Apuntes Pro (biblioteca/editor/estudio): campos opcionales schema 6,
     saneados a valores seguros; lo desconocido se descarta. */
  const clampN=(v,a,b)=>{v=+v;return Number.isFinite(v)?Math.min(b,Math.max(a,v)):a};
  const hexC=(c,d)=>/^#[0-9a-f]{6}$/i.test(c||'')?c:(d||'#111111');
  const cleanStroke=s=>({c:hexC(s.c),w:clampN(s.w,1,40),hl:!!s.hl,
    tool:['pen','ball','fountain','inkpen','pencil','graphite','colorpencil','marker','highlighter','brush'].includes(s.tool)?s.tool:'pen',
    op:clampN(s.op==null?1:s.op,.05,1),style:s.style==='dashed'?'dashed':'solid',
    pts:s.pts.slice(0,2000).filter(pt=>Array.isArray(pt)&&pt.length>=2)
      .map(pt=>[clampN(pt[0],0,1),clampN(pt[1],0,20000),clampN(pt[2]==null?.5:pt[2],0,1)])});
  const cleanBlocks=blocks=>(Array.isArray(blocks)?blocks:[])
    .filter(b=>b&&['h2','text','code','callout','reveal','image'].includes(b.type)
      &&(b.type!=='image'||(typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))))
    .slice(0,600).map(b=>{
      const out={type:b.type,text:String(b.text||'').slice(0,50000)};
      if(b.type==='image')out.src=b.src;
      if(b.layout&&typeof b.layout==='object')out.layout={x:clampN(b.layout.x,0,.97),y:clampN(b.layout.y,0,20000),
        w:clampN(b.layout.w,.04,1),rot:clampN(b.layout.rot||0,-360,360),op:clampN(b.layout.op==null?1:b.layout.op,.1,1),
        group:UniPure.ID_RE.test(String(b.layout.group||''))?b.layout.group:'',
        crop:b.layout.crop&&typeof b.layout.crop==='object'?{t:clampN(b.layout.crop.t,0,90),r:clampN(b.layout.crop.r,0,90),
          b:clampN(b.layout.crop.b,0,90),l:clampN(b.layout.crop.l,0,90)}:null};
      const o=b.obj;
      if(o&&typeof o==='object'){
        if(o.kind==='sticker')out.obj={kind:'sticker',emoji:String(o.emoji||'⭐').slice(0,8)};
        else if(o.kind==='shape'&&['rect','square','circle','ellipse','line','arrow','star','check','triangle','polygon'].includes(o.shape))
          out.obj={kind:'shape',shape:o.shape,color:hexC(o.color),fill:!!o.fill,dashed:!!o.dashed};
        else if(o.kind==='textbox'||o.kind==='sticky')
          out.obj={kind:o.kind,text:String(o.text||'').slice(0,4000),color:hexC(o.color,'#fff3a3'),font:clampN(o.font||16,10,48)};
        else if(o.kind==='link'&&UniPure.safeUrl(o.url))
          out.obj={kind:'link',url:o.url,text:String(o.text||o.url).slice(0,200)};
        else if(o.kind==='media'&&(UniPure.safeUrl(o.url)||/^data:(video|audio)\//.test(String(o.url||''))))
          out.obj={kind:'media',url:String(o.url).slice(0,4000000),media:o.media==='audio'?'audio':'video',text:String(o.text||'').slice(0,200)};
      }
      if(b.ink&&typeof b.ink==='object'&&Array.isArray(b.ink.strokes)){
        const strokes=b.ink.strokes.slice(-600).filter(x=>x&&Array.isArray(x.pts)).map(cleanStroke).filter(x=>x.pts.length);
        if(strokes.length)out.ink={strokes};
      }
      return out;
    });
  if(d.settings&&Array.isArray(d.settings.noteFolders))
    d.settings.noteFolders=d.settings.noteFolders.slice(0,200)
      .filter(f=>f&&typeof f.path==='string'&&f.path.trim())
      .map(f=>({path:f.path.slice(0,200),color:hexC(f.color,'#64748b')}));
  d.notes.forEach(n=>{n.pinned=!!n.pinned;n.locked=!!n.locked;n.fav=!!n.fav;
    n.deletedAt=typeof n.deletedAt==='string'?n.deletedAt:'';
    n.kind=['cuaderno','documento','pdf','planificador'].includes(n.kind)?n.kind:'documento';
    n.tags=UniPure.parseTags(n.tags);if(typeof n.folder!=='string')n.folder=n.folder||'';
    n.folder=String(n.folder).slice(0,200);
    if(remap[n.topicId])n.topicId=remap[n.topicId];if(n.topicId===undefined)n.topicId=null;
    n.resourceIds=Array.isArray(n.resourceIds)?n.resourceIds.map(x=>remap[x]||x):[];
    if(!Array.isArray(n.history))n.history=[];n.history=n.history.slice(0,10);
    n.body=String(n.body||'').slice(0,200000);
    n.blocks=cleanBlocks(n.blocks);
    if(n.cover&&typeof n.cover==='object')n.cover={color:hexC(n.cover.color,'#1f2937'),
      pattern:['plain','dots','lines','grid','waves','stars'].includes(n.cover.pattern)?n.cover.pattern:'plain',
      font:['sans','serif','mono','manuscrita'].includes(n.cover.font)?n.cover.font:'sans',
      image:(typeof n.cover.image==='string'&&(n.cover.image.startsWith('data:image/')||UniPure.safeUrl(n.cover.image)))?n.cover.image.slice(0,2000000):''};
    else delete n.cover;
    if(n.pageCfg&&typeof n.pageCfg==='object')n.pageCfg={
      size:['a4','carta','a5','legal'].includes(n.pageCfg.size)?n.pageCfg.size:'a4',
      orient:n.pageCfg.orient==='horizontal'?'horizontal':'vertical',
      margin:clampN(n.pageCfg.margin==null?48:n.pageCfg.margin,0,160),
      spacing:clampN(n.pageCfg.spacing==null?28:n.pageCfg.spacing,12,80),
      grid:clampN(n.pageCfg.grid==null?28:n.pageCfg.grid,10,80)};
    else delete n.pageCfg;
    if(Array.isArray(n.pages)&&n.pages.length){
      n.pages=n.pages.slice(0,200).map(pg=>({id:UniPure.ID_RE.test(String(pg&&pg.id||''))?pg.id:uid(),
        name:String((pg&&pg.name)||'Página').slice(0,80),
        paper:String((pg&&pg.paper)||'lineas').slice(0,30),tint:String((pg&&pg.tint)||'blanco').slice(0,30),
        body:String((pg&&pg.body)||'').slice(0,200000),blocks:cleanBlocks(pg&&pg.blocks)}));
      n.pageIdx=Math.min(Math.max(0,Number(n.pageIdx)||0),n.pages.length-1);
    }else{delete n.pages;delete n.pageIdx}
    if(n.pdf&&typeof n.pdf==='object'&&typeof n.pdf.data==='string'&&n.pdf.data.startsWith('data:application/pdf')){
      const annots={};
      if(n.pdf.annots&&typeof n.pdf.annots==='object')Object.keys(n.pdf.annots).slice(0,500).forEach(k=>{
        const pg=String(Number(k)||1);
        annots[pg]=(Array.isArray(n.pdf.annots[k])?n.pdf.annots[k]:[]).slice(-300)
          .filter(x=>x&&Array.isArray(x.pts)).map(cleanStroke).filter(x=>x.pts.length);});
      n.pdf={name:String(n.pdf.name||'documento.pdf').slice(0,160),data:n.pdf.data.slice(0,12000000),
        page:Math.max(1,Number(n.pdf.page)||1),annots,
        comments:(Array.isArray(n.pdf.comments)?n.pdf.comments:[]).slice(0,300)
          .map(c=>({page:Math.max(1,Number(c&&c.page)||1),text:String((c&&c.text)||'').slice(0,2000),
            at:String((c&&c.at)||'').slice(0,40)})).filter(c=>c.text)};
    }else delete n.pdf;
  });
  /* IDs anidados seguros para handlers (enlaces/etapas de proyectos, constancias). */
  const safeNested=(arr)=>{(arr||[]).forEach(x=>{if(x&&typeof x==='object'&&!UniPure.ID_RE.test(String(x.id||'')))x.id=uid()})};
  d.projects.forEach(pr=>{if(!pr||typeof pr!=='object')return;safeNested(pr.stages);safeNested(pr.deliverables);safeNested(pr.links)});
  d.subjects.forEach(s=>{if(s&&s.comp){safeNested(s.comp.constancias);safeNested(s.comp.avisos)}});
  d.resources=d.resources.filter(r=>r&&UniPure.safeUrl(r.url));
  /* v17: calificaciones por unidad sin peso. Se conserva el valor;
     el peso viejo se descarta y la unidad sale del nombre (Unidad N / PN)
     o se asigna la siguiente libre de esa materia. Idempotente. */
  (()=>{const usedBy={};
    const unitOf=g=>{const m=String(g.name||'').match(/(?:unidad|parcial|p)\s*(\d{1,2})\b/i);return m?Number(m[1]):null};
    d.grades.forEach(g=>{if(!g||typeof g!=='object')return;
      if(g.value!==''&&g.value!=null&&Number.isFinite(Number(g.value)))g.value=Number(g.value);
      delete g.weight;
      let u=Number.isInteger(Number(g.unit))&&Number(g.unit)>=1?Number(g.unit):unitOf(g);
      const used=usedBy[g.subjectId]=usedBy[g.subjectId]||new Set();
      if(!u||used.has(u)){u=1;while(used.has(u))u++}
      used.add(u);g.unit=u;
      if(!g.name||/^(evaluaci[oó]n|unidad\s*\d+|p\s*\d+)$/i.test(String(g.name).trim()))g.name='Unidad '+u;
    });})();
  if(!d.semesters.some(s=>s.n===d.sem))d.sem=d.semesters[0].n;
  /* v16: deduplicación segura de clases. Se quita el duplicado exacto y la
     clase inválida (fin<=inicio) SOLO si existe su gemela válida mismo
     día/materia/inicio (ej. Fundamentos 11:00-09:00 junto a 11:00-12:00).
     Ninguna clase válida se pierde; una inválida sin gemela se conserva. */
  const validClassKeys=new Set();
  d.classes.forEach(c=>{const a=UniPure.mins(c.start),b=UniPure.mins(c.end);
    if(a!==null&&b!==null&&b>a)validClassKeys.add(c.subjectId+'|'+norm(c.day)+'|'+c.start)});
  const seenClassKeys=new Set();
  d.classes=d.classes.filter(c=>{
    const key=[c.subjectId,norm(c.day),c.start,c.end].join('|');
    if(seenClassKeys.has(key))return false;
    seenClassKeys.add(key);
    const a=UniPure.mins(c.start),b=UniPure.mins(c.end);
    if(a!==null&&b!==null&&b<=a&&validClassKeys.has(c.subjectId+'|'+norm(c.day)+'|'+c.start))return false;
    return true;
  });
  /* v16: todo registro sin materia queda atado a UN semestre (el activo al
     migrar/importar), para que nunca aparezca en los demás. */
  const semOfSubjectId=id=>{const x=d.subjects.find(y=>y.id===id);return x?x.sem:null};
  ['events','projects','concepts','mockExams'].forEach(k=>d[k].forEach(x=>{
    if(x&&typeof x==='object'&&x.sem==null)x.sem=semOfSubjectId(x.subjectId)??d.sem}));
  d.inbox.forEach(x=>{if(x&&typeof x==='object'&&x.sem==null)x.sem=d.sem});
  if(Array.isArray(d.meta.focusLog))d.meta.focusLog.forEach(x=>{
    if(x&&typeof x==='object'&&x.sem==null)x.sem=d.sem});
  /* v18: Actividad Complementaria como tipo propio (sin promedio) y
     eventos de estudio/institucionales. Idempotente, sin perder datos. */
  d.subjects.forEach(s=>{
    if(!s||typeof s!=='object')return;
    if(s.kind!=='actividad'&&s.kind!=='materia')
      s.kind=/actividad complementaria/i.test(String(s.name||''))?'actividad':'materia';
    if(s.kind==='actividad'){
      const c=(s.comp&&typeof s.comp==='object')?s.comp:{};
      s.comp={type:c.type||'',hours:Number(c.hours)||0,creditsDone:Number(c.creditsDone)||0,
        targetCredits:Number(c.targetCredits)||5,
        constancias:Array.isArray(c.constancias)?c.constancias:[],
        avisos:Array.isArray(c.avisos)?c.avisos:[],notes:String(c.notes||'')};
    }
  });
  d.schemaVersion=6;
  return d;
}

function load(){
  window.__UNISO_BOOT_LOCAL__={exists:false,corrupt:false};
  try{
    const raw=localStorage.getItem(KEY);
    window.__UNISO_BOOT_LOCAL__.exists=raw!=null&&raw!=='';
    let d=JSON.parse(raw);
    if(d){if(!d.schemaVersion||d.schemaVersion<6){try{localStorage.setItem(KEY+'-backup-antes-v18',JSON.stringify(d))}catch(e){}}return validateImport(d)}
    d=JSON.parse(localStorage.getItem('tecnm-luis-v2'));
    if(d){d.settings=fresh().settings;return validateImport(d)}
    const old=JSON.parse(localStorage.getItem('tecnm-luis-v1'));
    if(old&&old.subjects){
      const base=fresh();base.sem=old.sem||2;
      base.subjects=old.subjects.map(x=>({id:uid(),name:x.n,sem:x.s,state:x.st,prof:x.p,credits:'',emoji:'📚'}));
      const by=n=>{const s=base.subjects.find(x=>x.name===n);return s?s.id:null};
      const conv=a=>(a||[]).map(x=>({id:uid(),name:x.name,subjectId:by(x.subject),date:x.date||'',done:!!x.done,pri:'Media',body:x.body||'',checklist:[]})).filter(x=>x.subjectId);
      base.tasks=conv(old.tasks);base.exams=conv(old.exams);base.notes=conv(old.notes);
      return base;
    }
  }catch(e){window.__UNISO_BOOT_LOCAL__.corrupt=!!window.__UNISO_BOOT_LOCAL__.exists}
  return fresh();
}

let db=load();
window.__UNISO_BOOT_LOCAL_DATA__=db;
if(window.__PORTABLE_STATE__){
  try{
    if(!window.__PORTABLE_STATE__.schemaVersion||window.__PORTABLE_STATE__.schemaVersion<6){try{localStorage.setItem(KEY+'-backup-antes-v18',JSON.stringify(window.__PORTABLE_STATE__))}catch(e){}}
    const p=validateImport(JSON.parse(JSON.stringify(window.__PORTABLE_STATE__)));
    const localT=(db.meta&&db.meta.updatedAt)||'',portT=(p.meta&&p.meta.updatedAt)||'9999';
    if(portT>=localT&&(UniPure.bootHasData(p)||!UniPure.bootHasData(db)))db=p; /* A.1: portátil vacío no pisa local con datos */
  }catch(e){}
}
/* Primera vez: tema claro (fresh). Si el usuario elige oscuro o un tema
   de color, su elección se guarda y se respeta en cada arranque. */
db.settings=db.settings||fresh().settings;
if(!['dark','light'].includes(db.settings.theme))db.settings.theme='light';


