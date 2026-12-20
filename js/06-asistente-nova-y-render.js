/* Compact Assistant: IA gratuita en línea + motor local */
let lastFreeAIAt=0,freeAIBusy=false,lastAISource='',advancedArmed=false;
function updateAIStatus(){
  const el=$('aiStatus');if(!el)return;
  const external=!!(db.settings&&db.settings.aiExternal);
  el.textContent=!navigator.onLine?'Sin conexión · asistente local (en tu equipo)'
    :!external?'Asistente local (en tu equipo) · IA externa apagada en Ajustes'
    :lastAISource?'Respondió: '+lastAISource
    :'IA externa permitida: Pollinations / Kilo · local para acciones';
}
window.addEventListener('online',updateAIStatus);
window.addEventListener('offline',updateAIStatus);
function toggleAI(){
  updateAIStatus();
  $('ai').classList.toggle('open');
  if($('ai').classList.contains('open')&&!$('aiMsgs').children.length)
    bot('Hola. '+(navigator.onLine&&db.settings.aiExternal?'IA externa permitida: preguntas de estudio con Pollinations/Kilo y «IA avanzada» con Gemini vía Puter (se envía tu mensaje y un contexto escolar breve). Las acciones en la app las hago aquí mismo, en local, con confirmación.':'Estoy en modo local: respondo con tus datos sin enviar nada fuera. Para preguntas abiertas con IA externa, actívala en Ajustes → «Permitir IA externa».'));mascotHide();
}
function addMsg(text,cls,source){const d=document.createElement('div');d.className='msg '+cls;d.textContent=text;if(source){const sp=document.createElement('span');sp.className='msg-src';sp.textContent=source;d.appendChild(sp)}$('aiMsgs').appendChild(d);$('aiMsgs').scrollTop=99999;return d}
function bot(t,source){addMsg(t,'bot',source||'Local · en tu app')}
function findSubjectMention(t){return subs().find(s=>t.includes(norm(s.name)))||subs().find(s=>norm(s.name).split(' ').some(w=>w.length>4&&t.includes(w)))}
function parseDate(t){
  const today=new Date();today.setHours(0,0,0,0);const iso=d=>d.toISOString().slice(0,10);
  if(/pasado manana/.test(t)){const d=new Date(today);d.setDate(d.getDate()+2);return iso(d)}
  if(/manana/.test(t)){const d=new Date(today);d.setDate(d.getDate()+1);return iso(d)}
  if(/\bhoy\b/.test(t))return iso(today);
  const m=t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):'';
}
function schoolContext(){
  const pend=db.tasks.filter(inSem).filter(x=>!x.done).slice(0,20);
  const exams=db.exams.filter(inSem).filter(x=>isUpcoming(x)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,10);
  const a=subjectAvg(db.grades.filter(inSem))??avgOf(db.grades.filter(inSem));
  return 'Semestre: '+curSemObj().name
    +'\nMaterias: '+subs().map(s=>s.name).join(', ')
    +'\nTareas pendientes: '+(pend.length?pend.map(t=>t.name+' ('+subName(t.subjectId)+', '+when(t.date)+')').join('; '):'ninguna')
    +'\nExámenes próximos: '+(exams.length?exams.map(e=>e.name+' ('+subName(e.subjectId)+', '+when(e.date)+')').join('; '):'ninguno')
    +'\nPromedio: '+(a===null?'sin calificaciones':a.toFixed(1));
}
function localAnswer(t,subjM){
  const pend=db.tasks.filter(inSem).filter(x=>!x.done).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
  const exams=db.exams.filter(inSem).filter(x=>isUpcoming(x)).sort((a,b)=>a.date.localeCompare(b.date));
  if(/(tareas pendientes|que tareas|cuales tareas|mis tareas|pendientes)/.test(t)){
    const list=subjM?pend.filter(x=>x.subjectId===subjM.id):pend;
    return list.length?list.map(x=>'• '+x.name+' — '+subName(x.subjectId)+' ('+when(x.date)+')').join('\n'):'Sin tareas pendientes.';
  }
  if(/(proximo examen|cuales examenes|que examenes|mis examenes|examenes proximos)/.test(t)){
    const list=subjM?exams.filter(x=>x.subjectId===subjM.id):exams;
    return list.length?list.map(x=>'• '+x.name+' — '+subName(x.subjectId)+' ('+when(x.date)+')').join('\n'):'Sin exámenes próximos.';
  }
  if(/(mi promedio|cual es mi promedio|promedio general)/.test(t)||(subjM&&/promedio/.test(t))){
    const a=subjectAvg(subjM?db.grades.filter(g=>g.subjectId===subjM.id):db.grades.filter(inSem))??avgOf(subjM?db.grades.filter(g=>g.subjectId===subjM.id):db.grades.filter(inSem));
    return a===null?'Aún no hay calificaciones registradas.':'Promedio: '+a.toFixed(1);
  }
  if(/(clases de hoy|que clases|clases tengo hoy|horario de hoy|clase actual|siguiente clase)/.test(t)){
    const s=classStatus();
    return s.cs.length?'Clases de '+s.today+':\n'+s.cs.map(c=>'• '+c.start+'–'+c.end+' '+subName(c.subjectId)).join('\n'):'Hoy ('+s.today+') no tienes clases.';
  }
  return null;
}
const AI_SYSTEM=()=>'Eres el asistente escolar de un estudiante universitario. Responde en español claro y breve, útil para estudiar. No inventes fechas ni datos; si te falta información, dilo. Contexto de su escuela:\n'+schoolContext();
function aiText(r){
  let c=r&&r.message?r.message.content:(r&&r.text!==undefined?r.text:r);
  if(Array.isArray(c))c=c.map(p=>typeof p==='string'?p:(p&&p.text)||'').join('');
  if(c&&typeof c==='object')c=c.text||'';
  c=String(c||'').trim();
  return c&&c!=='[object Object]'?c:'';
}
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))]);
function loadPuter(){
  return new Promise((res,rej)=>{
    if(window.puter&&puter.ai&&puter.ai.chat)return res();
    const sc=document.createElement('script');
    sc.src='https://js.puter.com/v2/';
    const t=setTimeout(()=>rej(new Error('puter timeout')),15000);
    sc.onload=()=>{clearTimeout(t);(window.puter&&puter.ai&&puter.ai.chat)?res():rej(new Error('puter no cargó'))};
    sc.onerror=()=>{clearTimeout(t);rej(new Error('puter no cargó'))};
    document.head.appendChild(sc);
  });
}
async function puterAI(text){
  await loadPuter();
  const msgs=[{role:'system',content:AI_SYSTEM()},{role:'user',content:text}];
  try{
    const ans=aiText(await withTimeout(puter.ai.chat(msgs,{model:'google/gemini-2.5-flash'}),25000));
    if(!ans)throw new Error('empty');
    return{ans,source:'IA avanzada · Puter · Gemini 2.5 Flash'};
  }catch(e){
    if(!/model|not found|invalid|unsupported/i.test(String(e&&e.message||e)))throw e;
    const ans=aiText(await withTimeout(puter.ai.chat(msgs,{model:'google/gemini-2.5-flash-lite'}),25000));
    if(!ans)throw new Error('empty');
    return{ans,source:'IA avanzada · Puter · Gemini 2.5 Flash-Lite'};
  }
}
async function pollinationsAI(text){
  const wait=45000-(Date.now()-lastFreeAIAt);
  if(wait>0)throw new Error('cooldown:'+Math.ceil(wait/1000));
  lastFreeAIAt=Date.now();
  const prompt=('Eres el asistente escolar de un estudiante universitario. Responde en español claro y breve, útil para estudiar. No inventes fechas ni datos; si te falta información, dilo.\nContexto breve de su escuela:\n'+schoolContext().slice(0,1100)+'\n\nPregunta del estudiante: '+text).slice(0,2600);
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),25000);
  let r,body='';
  try{
    r=await fetch('https://text.pollinations.ai/'+encodeURIComponent(prompt)+'?model=gpt-oss',{signal:ctrl.signal});
    body=await r.text();
  }finally{clearTimeout(timer)}
  if(r.status===402||/free limit reached/i.test(body))throw new Error('limit:45');
  if(!r.ok)throw new Error('http '+r.status);
  let ans=String(body||'').trim();
  if(ans.startsWith('{')){
    try{const j=JSON.parse(ans);
      ans=(j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||j.text||j.response||'';
      if(!ans)throw new Error('empty');
    }catch(e){if(e.message==='empty')throw e;throw new Error('bad response')}
  }
  ans=String(ans).trim();
  if(!ans)throw new Error('empty');
  return{ans,source:'Pollinations · IA gratis sin registro'};
}
async function kiloAI(text){
  /* Respaldo gratis sin registro ni clave (CORS abierto); verificado 2026-12-15 */
  const models=['upstage/solar-mini-4-5-free','meta/muse-ember-1.1:free'];
  let lastErr=null;
  for(const model of models){
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),25000);
    try{
      const r=await fetch('https://api.kilo.ai/api/gateway/chat/completions',{
        method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({model,max_tokens:700,messages:[
          {role:'system',content:AI_SYSTEM()},
          {role:'user',content:text}
        ]})
      });
      const j=await r.json().catch(()=>null);
      const ans=j&&j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content;
      if(r.ok&&ans&&String(ans).trim())return{ans:String(ans).trim(),source:'Kilo · IA gratis sin registro'};
      lastErr=new Error('http '+r.status);
    }catch(e){lastErr=e}finally{clearTimeout(timer)}
  }
  throw lastErr||new Error('kilo');
}
function askAdvanced(){
  if(!db.settings.aiExternal){bot('La IA externa está apagada. Actívala en Ajustes → «Permitir IA externa» si quieres usar Gemini vía Puter; ahí dice exactamente qué se envía. Mientras tanto sigo en local.');return}
  const inp=$('aiInput'),q=(inp.value||'').trim();
  if(q){
    if(!confirm('IA avanzada usa Gemini 2.5 Flash vía Puter y puede pedirte crear o iniciar sesión con una cuenta gratuita (sin clave ni pago). ¿Continuar?'))return;
    inp.value='';ask(q,true);return;
  }
  advancedArmed=true;
  bot('IA avanzada activada para tu siguiente pregunta: usa Gemini 2.5 Flash vía Puter y puede pedirte una cuenta gratuita (sin clave ni pago). Escribe tu pregunta; si no quieres, pregunta normal y uso la IA gratis sin registro.');
  inp.focus();
}
/* Cadena: Pollinations gratis sin registro (principal, 1/45s) -> Kilo gratis sin registro -> local. Puter solo si el usuario toca «IA avanzada». */
async function freeAI(text,advanced){
  if(freeAIBusy){bot('Espera a que termine la respuesta anterior, porfa.');return true}
  freeAIBusy=true;
  const thinking=addMsg(advanced?'Pensando con IA avanzada (Gemini 2.5 Flash)…':'Pensando con IA gratis (Pollinations)…','bot');
  try{
    let out;
    if(advanced)out=await puterAI(text);
    else{
      try{out=await pollinationsAI(text)}
      catch(e1){
        thinking.textContent='Pollinations no respondió; probando Kilo (gratis, sin registro)…';
        out=await kiloAI(text);
      }
    }
    thinking.remove();
    lastAISource=out.source;updateAIStatus();
    bot(out.ans.slice(0,4000),out.source);
    return true;
  }catch(e){
    thinking.remove();
    const m=String(e&&e.message||e);
    if(m.startsWith('limit')||m.startsWith('cooldown'))bot('La IA gratis está en pausa por su límite (1 respuesta cada ~45 s); te sigo ayudando con el asistente local.');
    else if(advanced)bot('La IA avanzada no respondió (puede pedir cuenta gratuita); te sigo ayudando con el asistente local.');
    else bot('La IA gratis no respondió ahora (conexión o servicio); te sigo ayudando con el asistente local.');
    return false;
  }finally{freeAIBusy=false}
}
async function ask(text,advanced){
  text=(text||'').trim();if(!text)return;
  addMsg(text,'me');updateAIStatus();
  const t=norm(text),subjM=findSubjectMention(t),date=parseDate(t);

  /* Acciones sobre la app: siempre motor local, con confirmación y deshacer (Ctrl+Z / menú) */
  if(/(crea|agrega|nueva|nuevo)\s+(una\s+)?(tarea|examen)/.test(t)){
    const kind=/examen/.test(t)?'exams':'tasks';
    const s=subjM||(view.subjectId&&subs().some(x=>x.id===view.subjectId)?subj(view.subjectId):subs()[0]);
    if(!s){bot('Agrega una materia primero.');return}
    const clean=text.replace(/.*?(tarea|examen)/i,'').replace(new RegExp(s.name,'i'),'').replace(/\b(hoy|mañana|manana|para|de|en)\b/gi,'').trim()||(kind==='tasks'?'Nueva tarea':'Nuevo examen');
    const item={id:uid(),name:clean.charAt(0).toUpperCase()+clean.slice(1),subjectId:s.id,date,checklist:[]};
    if(kind==='tasks'){item.pri=/alta|urgente/.test(t)?'Alta':/baja/.test(t)?'Baja':'Media';item.done=false}
    {const dup=dupOf(db[kind],item.name,'name',x=>x.subjectId===s.id);
     if(dup){bot('Ya existe '+(kind==='tasks'?'una tarea':'un examen')+' con ese nombre en '+s.name+': «'+dup.name+'». No se creó otro.');return}}
    if(!confirm('¿Crear '+(kind==='tasks'?'la tarea':'el examen')+' "'+item.name+'" en '+s.name+(date?' para el '+date:'')+'?')){bot('Cancelado, no se creó nada.');return}
    db[kind].push(item);save();render();
    bot('Agregado en '+s.name+': "'+item.name+'"'+(date?' ('+date+')':'')+'. Puedes deshacer con Ctrl+Z.');
    return;
  }
  if(/(completa|termina|marca).*(tarea|pendiente)|(tarea|pendiente).*(completada|terminada|hecha)/.test(t)){
    let list=db.tasks.filter(inSem).filter(x=>!x.done);
    if(subjM)list=list.filter(x=>x.subjectId===subjM.id);
    const words=t.split(/\W+/).filter(w=>w.length>3&&!['completa','termina','marca','tarea','pendiente','como','hecha'].includes(w));
    const hits=list.filter(x=>words.some(w=>norm(x.name).includes(w)));
    const task=hits.length===1?hits[0]:(list.length===1?list[0]:null);
    if(!task){bot(list.length?'Dime cuál tarea completo:\n'+list.slice(0,8).map(x=>'• '+x.name+' — '+subName(x.subjectId)).join('\n'):'No hay tareas pendientes.');return}
    if(!confirm('¿Marcar como completada "'+task.name+'" de '+subName(task.subjectId)+'?')){bot('Cancelado.');return}
    task.done=true;save();render();bot('Completada: "'+task.name+'". Puedes deshacer con Ctrl+Z.');return;
  }
  if(/(registra|agrega|pon|anota).*(calificacion|nota)|\bcalificacion\s+(de\s+)?\d/.test(t)){
    const s=subjM||(view.subjectId&&subs().some(x=>x.id===view.subjectId)?subj(view.subjectId):null);
    const vm=t.match(/\b(\d{1,3}(?:\.\d+)?)\b/);
    if(!s||!vm){bot('Dime la calificación, la unidad y la materia, por ejemplo: "registra 90 en la unidad 2 de Química".');return}
    if(isActividad(s)){bot(s.name+' es actividad complementaria: no lleva calificaciones ni promedio. Registra créditos y constancias dentro de ella.');return}
    const um=t.match(/(?:unidad|parcial|p)\s*(\d{1,2})\b/);
    const usedU=new Set(db.grades.filter(g=>g.subjectId===s.id).map(g=>Number(g.unit)));
    let unit=um?Number(um[1]):1;if(!um){while(usedU.has(unit))unit++}
    const value=Number(vm[1]);
    const gradeErr=UniPure.gradeError({value,unit},db.grades.filter(g=>g.subjectId===s.id));
    if(gradeErr){bot(gradeErr);return}
    if(!confirm('¿Registrar '+value+' en la Unidad '+unit+' de '+s.name+'?')){bot('Cancelado.');return}
    db.grades.push({id:uid(),subjectId:s.id,name:'Unidad '+unit,unit,value,createdAt:new Date().toISOString()});save();render();
    bot('Calificación registrada en '+s.name+', Unidad '+unit+': '+value+'. Puedes deshacer con Ctrl+Z.');return;
  }
  if(/(agrega|crea|nueva).*(clase|horario)/.test(t)){
    const s=subjM||(view.subjectId&&subs().some(x=>x.id===view.subjectId)?subj(view.subjectId):null);
    const days=['Lunes','Martes','Miércoles','Jueves','Viernes'];
    const day=days.find(d=>t.includes(norm(d)));
    const times=[...t.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)].map(m=>m[1].padStart(2,'0')+':'+m[2]);
    const rm=text.match(/sal[oó]n\s+([A-Za-z0-9-]+)/i),room=rm?rm[1]:'';
    if(!s||!day||!times.length){bot('Dime materia, día y hora, por ejemplo: "agrega clase de Química lunes 11:00 a 12:00 salón R101".');return}
    const item={id:uid(),subjectId:s.id,day,start:times[0],end:times[1]||'',room};
    const classRes=UniPure.findClash(item,db.classes,c=>{const cs=subj(c.subjectId);return cs?cs.sem:null});
    if(classRes.error){bot(classRes.error+' Dime hora de inicio y fin, por ejemplo 11:00 a 12:00.');return}
    if(classRes.clash){bot('Esa clase choca con '+subName(classRes.clash.subjectId)+' ('+classRes.clash.start+'–'+classRes.clash.end+'). No la agregué.');return}
    if(!confirm('¿Agregar clase de '+s.name+' el '+day+' '+item.start+'–'+item.end+(room?' en salón '+room:'')+'?')){bot('Cancelado.');return}
    db.classes.push(item);save();render();bot('Clase agregada: '+s.name+', '+day+' '+item.start+'–'+item.end+'. Puedes deshacer con Ctrl+Z.');return;
  }
  if(/tema\s+(claro|oscuro)|modo\s+(claro|oscuro)/.test(t)){
    const theme=/claro/.test(t)?'light':'dark';
    if(!confirm('¿Cambiar al tema '+(theme==='light'?'claro':'oscuro')+'?')){bot('Cancelado.');return}
    db.settings.theme=theme;save();render();bot('Tema '+(theme==='light'?'claro':'oscuro')+' activado. Puedes deshacer con Ctrl+Z.');return;
  }
  if(/(minima|mínima)\s+aprobatoria/.test(t)){
    const vm=t.match(/\b(\d{1,3})\b/);
    if(!vm){bot('Dime el número, por ejemplo: "calificación mínima aprobatoria 70".');return}
    if(!confirm('¿Poner la mínima aprobatoria en '+vm[1]+'?')){bot('Cancelado.');return}
    db.settings.pass=Number(vm[1]);save();render();bot('Mínima aprobatoria: '+vm[1]+'. Puedes deshacer con Ctrl+Z.');return;
  }

  /* Datos de la app: respuesta local inmediata */
  const local=localAnswer(t,subjM);
  if(local){bot(local);return}

  /* Preguntas abiertas: Pollinations gratis sin registro; Puter solo con «IA avanzada»; si falla, asistente local */
  const useAdvanced=!!advanced||advancedArmed;advancedArmed=false;
  if(navigator.onLine&&db.settings.aiExternal){
    if(await freeAI(text,useAdvanced))return;
    lastAISource='Asistente local';updateAIStatus();
  }
  bot((navigator.onLine&&!db.settings.aiExternal?'Eso lo respondería la IA externa, que está apagada (Ajustes → «Permitir IA externa»). En local ':'')+'Puedes pedirme: "tareas pendientes", "próximo examen", "promedio", "clases de hoy", "crea tarea de [tema] en [materia] para mañana", "registra 90 en [materia]"'+(navigator.onLine?' o pregúntame algo de estudio.':' o conéctate a internet para preguntas abiertas con IA gratuita.'));
}
updateAIStatus();


/* Mascota Nova-9: robotito orbital, consejos segun tu contexto real */
let mascotIdx=-1,mascotTimer=null;
function mascotTips(){
  const tips=[];
  const pend=db.tasks.filter(inSem).filter(x=>!x.done).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
  const over=pend.filter(x=>(daysUntil(x.date)!==null&&daysUntil(x.date)<0)),dueToday=pend.filter(x=>daysUntil(x.date)===0),dueTomorrow=pend.filter(x=>daysUntil(x.date)===1);
  const exams=db.exams.filter(inSem).filter(x=>isUpcoming(x)).sort((a,b)=>a.date.localeCompare(b.date));
  const st=classStatus();
  const a=subjectAvg(db.grades.filter(inSem))??avgOf(db.grades.filter(inSem));
  const hour=new Date().getHours();
  /* Prioridad: lo urgente primero */
  if(over.length)tips.push('⚠ Tienes '+over.length+' tarea(s) vencida(s). Empieza por «'+over[0].name+'» de '+subName(over[0].subjectId)+' con un bloque de 15 minutos; yo te acompaño desde mi órbita.');
  if(dueToday.length)tips.push('Hoy vence «'+dueToday[0].name+'» ('+subName(dueToday[0].subjectId)+'). Ciérrala primero y el resto del día se siente ligero.');
  if(exams.length&&daysUntil(exams[0].date)!==null&&daysUntil(exams[0].date)<=2)tips.push('Examen de '+subName(exams[0].subjectId)+' '+when(exams[0].date)+': repasa con preguntas y ejemplos, no solo leyendo. Un Pomodoro de 25 min y a dormir bien.');
  if(st.cur)tips.push('Estás en clase de '+subName(st.cur.subjectId)+' ('+st.cur.start+'–'+st.cur.end+'). Anota 3 ideas clave antes de salir y guárdalas en Apuntes.');
  else if(st.next)tips.push('Tu siguiente clase hoy es '+subName(st.next.subjectId)+' a las '+st.next.start+(st.next.room?' en '+st.next.room:'')+'. Repasa el apunte anterior 5 minutos antes.');
  if(dueTomorrow.length)tips.push('Mañana vence «'+dueTomorrow[0].name+'» ('+subName(dueTomorrow[0].subjectId)+'). Déjala casi lista hoy y mañana solo revisas.');
  if(pend.length&&!over.length&&!dueToday.length&&!dueTomorrow.length)tips.push('Tu próxima entrega es «'+pend[0].name+'» de '+subName(pend[0].subjectId)+' ('+when(pend[0].date)+'). Divídela en pasos con su checklist y avanza uno hoy.');
  if(exams.length&&daysUntil(exams[0].date)!==null&&daysUntil(exams[0].date)>2)tips.push('Próximo examen: '+subName(exams[0].subjectId)+' '+when(exams[0].date)+'. Un repaso corto diario gana contra el desvelo de la víspera.');
  if(a!==null)tips.push('Tu promedio va en '+a.toFixed(1)+(a>=(db.settings.pass||70)?': vas bien. Sigue así unidad por unidad.':': revisa tus unidades en Calificaciones para ver qué te falta.'));
  if(hour<6)tips.push('Es de madrugada. Dormir también es estudiar: tu cerebro ordena lo aprendido mientras duermes.');
  else if(hour<12)tips.push('Buenos días. Elige UNA tarea importante para hoy y termínala antes de abrir redes; yo vigilo tu órbita.');
  else if(hour<19)tips.push('Tarde de avance: un bloque de 25 minutos sin celular vale más que una hora a medias.');
  else if(hour<23)tips.push('Cierre del día: deja lista la mochila y revisa tu horario de mañana. Tu yo de mañana te lo agradece.');
  else tips.push('Ya es noche: anota lo pendiente de mañana y a descansar. Mañana seguimos en órbita.');
  if(!pend.length&&!exams.length)tips.push('Sin pendientes ni exámenes cercanos: buen momento para repasar apuntes o adelantar la siguiente unidad.');
  tips.push('Soy Nova-9, tu robotito orbital de estudio 🚀 Yo cuido tu escuela aquí en UniSO; recuerda que tienes a Muse para todo lo demás.');
  tips.push('Truco orbital: estudia 25 minutos, descansa 5, y repite. Constancia > desvelo.');
  tips.push('Si algo se complica fuera de la escuela, pregúntale a Muse; aquí yo te mantengo organizado.');
  return tips;
}
function mascotShow(){
  const tips=mascotTips();if(!tips.length)return;
  mascotIdx=(mascotIdx+1)%tips.length;
  $('mascotTip').textContent=tips[mascotIdx];
  $('mascotBubble').classList.add('open');
  clearTimeout(mascotTimer);
  mascotTimer=setTimeout(mascotHide,18000);
}
function mascotNext(){
  const n=$('nova3d');
  if(n){n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop')}
  mascotShow();
}
function mascotHide(){clearTimeout(mascotTimer);const b=$('mascotBubble');if(b)b.classList.remove('open')}
setInterval(()=>{if($('mascotBubble')&&$('mascotBubble').classList.contains('open')&&!$('ai').classList.contains('open'))mascotShow()},50000);

