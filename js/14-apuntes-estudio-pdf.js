/* ===== Apuntes: Estudio + PDF + IA + Planificadores (componente 14) =====
   Carga DESPUÉS del editor (13): envuelve noteDocumentView añadiendo una
   barra de paneles sobre la hoja sin tocar el HTML previo.
   Datos: reutiliza db.notes (body+blocks schema 6) y db.flashcards
   {id,subjectId,topicId,front,back,tags,srs,stats}. Campos nuevos y
   opcionales en el apunte: kind:'pdf'|'planificador', fav, pdf{...}.
   IA: local real siempre; Pollinations solo si db.settings.aiExternal y
   hay conexión. OCR: Tesseract.js desde CDN con consentimiento (la imagen
   se procesa en el navegador, no se sube). Nada simulado: lo que no se
   puede hacer se dice claro. Todo texto de usuario pasa por esc(). */
(function(){
'use strict';
const npState={tab:null,noteId:null,out:'',outTitle:'',busy:false,
  pdfTool:'select',pdfColor:'#dc2626',pdfWidth:3,
  pendingQA:null,pendingCards:null,ocrText:'',summaryText:''};
let npLastSel='';

/* ---------- utilidades ---------- */
const npNote=id=>(db.notes||[]).find(x=>x.id===id);
const npToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const npNorm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
function npStrip(t){
  if(typeof noteStripMarks==='function')return noteStripMarks(t||'');
  return String(t||'').replace(/\[color=\w+\]|\[\/color\]|\[align=\w+\]|\[\/align\]/g,'')
    .replace(/\*\*|__|~~|==/g,'').replace(/^#{1,3}\s+/gm,'');
}
function npUniqueName(subjectId,base){
  let name=base,i=2;
  while((db.notes||[]).some(x=>x.subjectId===subjectId&&npNorm(x.name)===npNorm(name)))name=base+' '+(i++);
  return name;
}
function npLocked(n){
  if(n&&n.locked){alert('Este apunte está bloqueado. Desbloquéalo desde el menú ··· para editarlo.');return true}
  return false;
}
function npEstTouch(n){n.updatedAt=new Date().toISOString()}
function npOut(title,html){
  npState.outTitle=title||'';npState.out=html||'';
  const el=document.getElementById('npOut');
  if(el)el.innerHTML=npOutHtml();
}
function npOutHtml(){
  if(!npState.out)return '';
  return '<div class="np-out" aria-live="polite">'
    +(npState.outTitle?'<div class="np-out-title">'+esc(npState.outTitle)+'</div>':'')
    +npState.out+'</div>';
}
function npMsg(t){return '<p class="np-msg">'+esc(t)+'</p>'}
/* Texto plano del apunte (sin tinta ni objetos flotantes). */
function npNoteText(n){
  const parts=[npStrip(n.body||'')];
  (n.blocks||[]).forEach(b=>{
    if(!b||b.type==='image')return;
    if(b.ink||b.obj)return;
    if(b.text)parts.push(npStrip(b.text));
  });
  return parts.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
/* Secciones por título: líneas # del cuerpo y bloques h2, con su texto. */
function npSections(n){
  const secs=[];let cur={title:'',lines:[]};
  const push=()=>{const text=cur.lines.join('\n').trim();if(cur.title||text)secs.push({title:cur.title,text})};
  String(n.body||'').split('\n').forEach(line=>{
    const h=line.match(/^\s*#{1,3}\s+(.*)$/);
    if(h){push();cur={title:npStrip(h[1]).trim(),lines:[]}}
    else cur.lines.push(npStrip(line));
  });
  (n.blocks||[]).forEach(b=>{
    if(!b||b.type==='image'||b.ink||b.obj)return;
    if(b.type==='h2'){push();cur={title:npStrip(b.text||'').trim(),lines:[]}}
    else if(b.text)cur.lines.push(npStrip(b.text));
  });
  push();
  return secs.filter(s=>s.title||s.text);
}
function npAddBlock(n,block){
  n.blocks=n.blocks||[];n.blocks.push(block);npEstTouch(n);save();render();
}
/* Selección de texto dentro de la hoja: se recuerda para usarla en paneles
   (al tocar un botón la selección visual puede perderse). */
document.addEventListener('selectionchange',()=>{
  try{
    const sel=window.getSelection();
    if(!sel||sel.isCollapsed||!sel.rangeCount)return;
    const node=sel.anchorNode;
    const el=node&&node.nodeType===1?node:(node&&node.parentElement);
    if(el&&el.closest&&el.closest('.doc-page,.sheet-page')){
      const t=String(sel.toString()||'').trim();
      if(t)npLastSel=t.slice(0,2000);
    }
  }catch(e){}
});

/* ---------- barra + panel (envoltura de noteDocumentView) ---------- */
const NP_TABS=[['estudio','🎓 Estudio'],['plan','🗓 Planificador'],['pdf','📄 PDF'],['ia','🤖 IA']];
function npEstBarHtml(n){
  return '<div class="np-estbar" role="toolbar" aria-label="Paneles del apunte">'
    +NP_TABS.map(([k,l])=>'<button type="button" class="np-tab'+(npState.tab===k?' active':'')
      +'" aria-pressed="'+(npState.tab===k)+'" onclick="npTab(\''+k+'\')">'+l+'</button>').join('')
    +(n.kind==='pdf'?'<span class="np-badge">PDF</span>':'')
    +(n.fav?'<span class="np-badge" title="Favorito">★ Favorito</span>':'')
    +'</div>';
}
function npPanelHtml(n,s){
  if(!npState.tab)return '';
  const titles={estudio:'Estudio',plan:'Planificadores',pdf:'PDF',ia:'IA y herramientas'};
  const body=npState.tab==='estudio'?npEstudioHtml(n,s)
    :npState.tab==='plan'?npPlanHtml(n,s)
    :npState.tab==='pdf'?npPdfHtml(n,s)
    :npIaHtml(n,s);
  return '<aside class="np-panel'+(npState.tab==='pdf'?' np-panel-wide':'')+'" aria-label="Panel '+esc(titles[npState.tab])+'">'
    +'<div class="np-panel-head"><strong>'+esc(titles[npState.tab])+'</strong>'
    +'<button type="button" class="np-close" aria-label="Cerrar panel" onclick="npTab(\''+npState.tab+'\')">✕</button></div>'
    +'<div class="np-panel-body">'+body+'<div id="npOut">'+npOutHtml()+'</div></div></aside>';
}
window.npTab=function(tab){
  npState.tab=(npState.tab===tab)?null:tab;
  render();
};
if(typeof noteDocumentView==='function'){
  const npPrevView=noteDocumentView;
  noteDocumentView=function(n,s){
    if(npState.noteId!==n.id){npState.noteId=n.id;npState.out='';npState.outTitle='';
      npState.pendingQA=null;npState.pendingCards=null;npState.ocrText='';npState.summaryText=''}
    const html=npEstBarHtml(n)+npPrevView(n,s)+npPanelHtml(n,s);
    if(npState.tab==='pdf'&&n.kind==='pdf'&&n.pdf)setTimeout(()=>npPdfInitCanvas(n.id),60);
    return html;
  };
}

/* ================= ESTUDIO ================= */
function npMakeCard(n,front,back,tags){
  front=String(front||'').trim().slice(0,600);
  back=String(back||'').trim().slice(0,2000);
  if(!front||!back)return 'empty';
  const dup=(db.flashcards||[]).some(c=>c.subjectId===n.subjectId&&npNorm(c.front)===npNorm(front));
  if(dup)return 'dup';
  db.flashcards=db.flashcards||[];
  const now=new Date().toISOString();
  db.flashcards.push({id:uid(),subjectId:n.subjectId,topicId:n.topicId||null,
    front,back,tags:tags&&tags.length?tags:['apunte'],
    srs:{intervalDays:0,reps:0,lapses:0,due:npToday()},
    stats:{attempts:0,correct:0},
    sem:(typeof subj==='function'&&subj(n.subjectId))?subj(n.subjectId).sem:db.sem,
    createdAt:now,updatedAt:now});
  return 'ok';
}
function npEstudioHtml(n,s){
  const secs=npSections(n).filter(x=>x.title&&x.text);
  const cards=(db.flashcards||[]).filter(c=>c.subjectId===n.subjectId).length;
  const subsList=(typeof subs==='function'?subs():db.subjects||[]);
  return ''
  +'<section class="np-sec"><h3>Flashcards</h3>'
  +'<p class="np-hint">Esta materia tiene '+cards+' tarjeta(s). Se guardan en el Centro de estudio con repetición espaciada.</p>'
  +'<label class="np-lab">Frente (pregunta)<input id="npCardFront" type="text" maxlength="600" placeholder="Ej. ¿Qué es una derivada?"></label>'
  +'<label class="np-lab">Reverso (respuesta)<textarea id="npCardBack" rows="3" maxlength="2000" placeholder="La respuesta…"></textarea></label>'
  +'<div class="np-row"><button type="button" class="small" onmousedown="event.preventDefault()" onclick="npCardFromSelection()">Usar selección de la hoja</button>'
  +'<button type="button" class="small primary" onclick="npCardCreate(\''+n.id+'\')">Crear tarjeta</button></div>'
  +'<button type="button" class="small np-wide" onclick="npCardsFromHeadings(\''+n.id+'\')" '
  +(secs.length?'':'disabled title="Sin títulos con texto"')+'>Crear tarjetas desde los títulos ('+secs.length+')</button>'
  +(secs.length?'':'<p class="np-hint">Agrega subtítulos con texto en la hoja para generar tarjetas automáticamente.</p>')
  +'</section>'
  +'<section class="np-sec"><h3>Pregunta y respuesta</h3>'
  +'<label class="np-lab">Pregunta<input id="npQaQ" type="text" placeholder="¿Qué debo recordar?"></label>'
  +'<label class="np-lab">Respuesta<textarea id="npQaA" rows="2" placeholder="Respuesta oculta para repasar…"></textarea></label>'
  +'<button type="button" class="small primary np-wide" onclick="npQaCreate(\''+n.id+'\')">Añadir bloque de repaso</button>'
  +'</section>'
  +'<section class="np-sec"><h3>Nota adhesiva</h3>'
  +'<div class="np-row"><select id="npStickyColor" aria-label="Color de la nota adhesiva">'
  +[['🟨','Amarilla'],['🟩','Verde'],['🟦','Azul'],['🟪','Morada'],['🟧','Naranja']]
    .map(([v,l])=>'<option value="'+v+'">'+v+' '+l+'</option>').join('')+'</select>'
  +'<input id="npStickyText" type="text" placeholder="Recordatorio corto…" style="flex:1;min-width:0"></div>'
  +'<button type="button" class="small np-wide" onclick="npStickyCreate(\''+n.id+'\')">Pegar en el apunte</button>'
  +'<p class="np-hint">Queda como bloque destacado editable en la hoja.</p></section>'
  +'<section class="np-sec"><h3>Repaso</h3>'
  +'<div class="np-row"><button type="button" class="small" onclick="npRevealAll(\''+n.id+'\',false)">Ocultar respuestas</button>'
  +'<button type="button" class="small" onclick="npRevealAll(\''+n.id+'\',true)">Mostrar respuestas</button></div>'
  +'<button type="button" class="small np-wide" onclick="npBlurToggle()">Ocultar / mostrar todo el contenido</button>'
  +'<p class="np-hint">Difumina la hoja para intentar recordar; tócalo otra vez para verla. Se quita solo al cambiar de pantalla.</p></section>'
  +'<section class="np-sec"><h3>Marcadores</h3>'
  +'<div class="np-row"><button type="button" class="small" onclick="npFavToggle(\''+n.id+'\')">'+(n.fav?'★ Quitar favorito':'☆ Marcar favorito')+'</button>'
  +'<button type="button" class="small" onclick="npPinToggle(\''+n.id+'\')">'+(n.pinned?'📌 Desfijar':'📌 Fijar arriba')+'</button></div>'
  +'<button type="button" class="small np-wide" onmousedown="event.preventDefault()" onclick="npMarkerBlock(\''+n.id+'\')">🔖 Bloque marcador (usa la selección si hay)</button>'
  +'</section>'
  +'<section class="np-sec"><h3>Organizar por materia</h3>'
  +'<label class="np-lab">Mover este apunte a<select id="npMoveSubject">'
  +subsList.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===n.subjectId?' selected':'')+'>'+esc(x.name)+'</option>').join('')
  +'</select></label>'
  +'<button type="button" class="small np-wide" onclick="npMoveNote(\''+n.id+'\')">Mover apunte</button>'
  +'<p class="np-hint">Al moverlo pierde el tema del temario (pertenece a la materia anterior).</p></section>';
}
window.npCardFromSelection=function(){
  const sel=npLastSel||String(window.getSelection&&window.getSelection().toString()||'').trim();
  if(!sel){npOut('Flashcards',npMsg('Primero selecciona texto en la hoja y vuelve a tocar este botón.'));return}
  const back=document.getElementById('npCardBack'),front=document.getElementById('npCardFront');
  if(back)back.value=sel.slice(0,2000);
  if(front&&!front.value.trim()){
    const first=sel.split('\n')[0].trim();
    front.value=('¿Qué es «'+first.slice(0,80)+'»?').slice(0,600);
  }
  npOut('Flashcards',npMsg('Selección puesta en el reverso. Ajusta el frente y toca «Crear tarjeta».'));
};
window.npCardCreate=function(id){
  const n=npNote(id);if(!n)return;
  const front=(document.getElementById('npCardFront')||{}).value||'';
  const back=(document.getElementById('npCardBack')||{}).value||'';
  const r=npMakeCard(n,front,back,['apunte',n.name.slice(0,40)]);
  if(r==='empty'){npOut('Flashcards',npMsg('Escribe frente y reverso.'));return}
  if(r==='dup'){npOut('Flashcards',npMsg('Ya existe una tarjeta con ese frente en esta materia; no se duplicó.'));return}
  save();render();
  npOut('Flashcards',npMsg('✅ Tarjeta creada. La repasas en el Centro de estudio de la materia.'));
};
window.npCardsFromHeadings=function(id){
  const n=npNote(id);if(!n)return;
  let ok=0,dup=0;
  npSections(n).filter(x=>x.title&&x.text).forEach(sec=>{
    const r=npMakeCard(n,'Explica: '+sec.title,sec.text.slice(0,2000),['apunte',n.name.slice(0,40)]);
    if(r==='ok')ok++;else if(r==='dup')dup++;
  });
  if(ok)save();
  render();
  npOut('Flashcards',npMsg(ok?('✅ '+ok+' tarjeta(s) creada(s) desde los títulos.'+(dup?' '+dup+' ya existían.':''))
    :'No se creó ninguna: '+(dup?dup+' ya existían con ese frente.':'no hay títulos con texto.')));
};
window.npQaCreate=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const q=((document.getElementById('npQaQ')||{}).value||'').trim();
  const a=((document.getElementById('npQaA')||{}).value||'').trim();
  if(!q||!a){npOut('Pregunta y respuesta',npMsg('Escribe la pregunta y la respuesta.'));return}
  npAddBlock(n,{type:'reveal',text:'❓ '+q+'\n'+a});
  npOut('Pregunta y respuesta',npMsg('✅ Bloque de repaso añadido al final de la hoja (respuesta oculta).'));
};
window.npStickyCreate=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const color=(document.getElementById('npStickyColor')||{}).value||'🟨';
  const text=((document.getElementById('npStickyText')||{}).value||'').trim();
  if(!text){npOut('Nota adhesiva',npMsg('Escribe el texto de la nota.'));return}
  npAddBlock(n,{type:'callout',text:color+' '+text});
  npOut('Nota adhesiva',npMsg('✅ Nota pegada al final del apunte.'));
};
window.npRevealAll=function(id,open){
  const n=npNote(id);if(!n)return;
  if(typeof ui!=='undefined'&&ui){
    ui.revealed=ui.revealed||{};
    (n.blocks||[]).forEach((b,j)=>{if(b&&b.type==='reveal')ui.revealed[n.id+'_'+j]=!!open});
  }
  render();
  npOut('Repaso',npMsg(open?'Respuestas visibles.':'Respuestas ocultas: intenta recordar antes de revelar.'));
};
window.npBlurToggle=function(){
  const page=document.querySelector('.sheet-content')||document.querySelector('.doc-page');
  if(!page){npOut('Repaso',npMsg('No encontré la hoja en pantalla.'));return}
  page.classList.toggle('np-blur-all');
};
window.npFavToggle=function(id){
  const n=npNote(id);if(!n)return;
  n.fav=!n.fav;npEstTouch(n);save();render();
  npOut('Marcadores',npMsg(n.fav?'★ Marcado como favorito.':'Favorito quitado.'));
};
window.npPinToggle=function(id){
  if(typeof togglePin==='function'){togglePin(id);return}
  const n=npNote(id);if(!n)return;
  n.pinned=!n.pinned;npEstTouch(n);save();render();
};
window.npMarkerBlock=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const sel=npLastSel.trim();
  const text=sel||(prompt('Texto del marcador importante:')||'').trim();
  if(!text)return;
  npAddBlock(n,{type:'callout',text:'🔖 **Importante:** '+text.slice(0,1000)});
  npOut('Marcadores',npMsg('✅ Marcador añadido al final de la hoja.'));
};
window.npMoveNote=function(id){
  const n=npNote(id);if(!n)return;
  const target=(document.getElementById('npMoveSubject')||{}).value;
  if(!target||target===n.subjectId){npOut('Organizar',npMsg('Elige una materia distinta a la actual.'));return}
  const dest=(db.subjects||[]).find(x=>x.id===target);
  if(!dest){npOut('Organizar',npMsg('Esa materia ya no existe.'));return}
  n.subjectId=target;n.topicId=null;
  if((db.notes||[]).some(x=>x!==n&&x.subjectId===target&&npNorm(x.name)===npNorm(n.name)))
    n.name=npUniqueName(target,n.name);
  npEstTouch(n);save();
  if(typeof view!=='undefined'&&view)view={page:'subject',subjectId:target,tab:'apuntes'};
  if(typeof ui!=='undefined'&&ui)ui.openNote=n.id;
  render();window.scrollTo(0,0);
  npOut('Organizar',npMsg('✅ Apunte movido a «'+dest.name+'».'));
};

/* ================= PLANIFICADORES =================
   Cada plantilla crea un apunte NUEVO en la misma materia, con bloques
   reales y editables en la hoja (títulos, listas de tareas y tablas de
   texto con columnas separadas por |). Tareas, exámenes y horario se
   precargan con los datos reales de la materia si existen. */
const NP_DAYS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const npH=t=>({type:'h2',text:t});
const npT=t=>({type:'text',text:t});
const npChecks=items=>items.map(x=>'☐ '+x).join('\n');
function npPlanBlocks(kind,n){
  const sid=n.subjectId;
  const tasks=(db.tasks||[]).filter(t=>t.subjectId===sid&&!t.done)
    .sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999')));
  const exams=(db.exams||[]).filter(e=>e.subjectId===sid)
    .sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999')));
  const classes=(db.classes||[]).filter(c=>c.subjectId===sid);
  const fmtDate=d=>d?String(d):'sin fecha';
  switch(kind){
    case 'semanal':{
      const blocks=[npT('Semana del ____ al ____ · Objetivo de la semana: ____')];
      NP_DAYS.forEach(d=>{blocks.push(npH(d));blocks.push(npT(npChecks(['Prioridad 1','Prioridad 2','Estudio / repaso'])));});
      blocks.push(npH('Balance de la semana'));
      blocks.push(npT(npChecks(['¿Qué salió bien?','¿Qué queda pendiente?','Una cosa a mejorar'])));
      return{name:'Planificador semanal',blocks};
    }
    case 'mensual':{
      const blocks=[npT('Mes: ____ · Meta del mes: ____')];
      for(let w=1;w<=4;w++){blocks.push(npH('Semana '+w));
        blocks.push(npT(npChecks(['Entrega o examen importante','Tema a estudiar','Pendiente personal'])));}
      blocks.push(npH('Fechas importantes del mes'));
      blocks.push(npT('Fecha | Evento | Materia\n____ | ____ | ____\n____ | ____ | ____\n____ | ____ | ____'));
      return{name:'Planificador mensual',blocks};
    }
    case 'diario':{
      const hoy=new Date().toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
      return{name:'Planificador diario',blocks:[
        npT('Fecha: '+hoy),
        npH('Mis 3 prioridades'),npT(npChecks(['Prioridad 1','Prioridad 2','Prioridad 3'])),
        npH('Horario del día'),npT('Hora | Actividad\n____ | ____\n____ | ____\n____ | ____\n____ | ____'),
        npH('Notas rápidas'),npT(''),
        npH('Al cerrar el día'),npT(npChecks(['¿Qué logré hoy?','¿Qué pasa a mañana?','Una idea que no quiero olvidar']))
      ]};
    }
    case 'calendario':{
      const meses=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
      const blocks=[npT('Calendario académico · Semestre: ____')];
      const now=new Date();
      for(let i=0;i<6;i++){
        const d=new Date(now.getFullYear(),now.getMonth()+i,1);
        blocks.push(npH(meses[d.getMonth()]+' '+d.getFullYear()));
        blocks.push(npT(npChecks(['Fecha · Evento / entrega','Fecha · Examen','Fecha · Trámite o aviso'])));
      }
      return{name:'Calendario académico',blocks};
    }
    case 'horario':{
      const blocks=[npT('Horario de clases (edítalo en la hoja)')];
      NP_DAYS.slice(0,5).forEach(d=>{
        const dayClasses=classes.filter(c=>npNorm(c.day)===npNorm(d))
          .sort((a,b)=>String(a.start||'').localeCompare(String(b.start||'')));
        blocks.push(npH(d));
        blocks.push(npT(dayClasses.length
          ?dayClasses.map(c=>(c.start||'__')+'–'+(c.end||'__')+' | '+((typeof subName==='function')?subName(c.subjectId):'Clase')+(c.room?' | '+c.room:'')).join('\n')
          :'Hora | Materia | Salón\n____ | ____ | ____'));
      });
      return{name:'Horario',blocks};
    }
    case 'tareas':{
      const blocks=[npH('Pendientes de la materia')];
      blocks.push(npT(tasks.length
        ?tasks.map(t=>t.name+' · entrega: '+fmtDate(t.date)).map(x=>'☐ '+x).join('\n')
        :npChecks(['Tarea · entrega: ____','Tarea · entrega: ____','Tarea · entrega: ____'])));
      blocks.push(npH('Tabla de seguimiento'));
      blocks.push(npT('Tarea | Entrega | Estado\n____ | ____ | ____\n____ | ____ | ____\n____ | ____ | ____'));
      blocks.push(npH('Hechas'));blocks.push(npT('☑ Ejemplo terminado'));
      return{name:'Planificador de tareas',blocks};
    }
    case 'examenes':{
      const blocks=[npH('Exámenes de la materia')];
      blocks.push(npT(exams.length
        ?exams.map(e=>e.name+' · fecha: '+fmtDate(e.date)).map(x=>'☐ '+x).join('\n')
        :npChecks(['Examen · fecha: ____ · temas: ____','Examen · fecha: ____ · temas: ____'])));
      blocks.push(npH('Plan de estudio por examen'));
      blocks.push(npT(npChecks(['Reunir apuntes y temario','Hacer resumen / flashcards','Simulacro con tiempo','Repasar errores','Dormir bien la noche anterior'])));
      blocks.push(npH('Temas a dominar'));blocks.push(npT(npChecks(['Tema 1','Tema 2','Tema 3'])));
      return{name:'Planificador de exámenes',blocks};
    }
    case 'objetivos':{
      return{name:'Objetivos',blocks:[
        npH('Objetivo principal'),npT('Quiero lograr: ____\nPara cuándo: ____\nCómo sabré que lo logré: ____'),
        npH('Pasos'),npT(npChecks(['Paso 1','Paso 2','Paso 3','Paso 4'])),
        npH('Obstáculos y plan B'),npT('Si ____, entonces ____.'),
        npH('Revisión semanal'),npT(npChecks(['Avance de esta semana','Siguiente paso','Ajuste necesario']))
      ]};
    }
    case 'pendientes':{
      return{name:'Pendientes',blocks:[
        npH('Urgente e importante'),npT(npChecks(['Pendiente','Pendiente'])),
        npH('Importante, no urgente'),npT(npChecks(['Pendiente','Pendiente'])),
        npH('Urgente, no importante'),npT(npChecks(['Pendiente'])),
        npH('Ni urgente ni importante'),npT(npChecks(['Pendiente'])),
        npH('Hechos'),npT('☑ Ejemplo terminado')
      ]};
    }
    case 'habitos':{
      const row=h=>h+' | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐';
      return{name:'Registro de hábitos',blocks:[
        npT('Semana del ____ al ____ · Marca cada día que cumplas.'),
        npH('Tabla semanal'),
        npT('Hábito | L | M | X | J | V | S | D\n'+[row('Estudiar 25 min'),row('Repasar flashcards'),row('Dormir a mi hora'),row('Ejercicio'),row('____')].join('\n')),
        npH('Balance'),npT(npChecks(['Hábito que mejor va','Hábito a reforzar','Recompensa de la semana']))
      ]};
    }
  }
  return null;
}
const NP_PLANS=[['semanal','📅 Semanal'],['mensual','🗓 Mensual'],['diario','☀️ Diario'],
  ['calendario','🎓 Calendario académico'],['horario','🕘 Horario'],['tareas','✅ Tareas'],
  ['examenes','📝 Exámenes'],['objetivos','🎯 Objetivos'],['pendientes','📌 Pendientes'],
  ['habitos','🌱 Hábitos']];
function npPlanHtml(n){
  return '<section class="np-sec"><h3>Crear planificador</h3>'
  +'<p class="np-hint">Crea un apunte nuevo en esta materia con estructura editable (títulos, listas y tablas de texto). '
  +'Tareas, exámenes y horario se precargan con tus datos reales de la materia.</p>'
  +'<div class="np-grid">'
  +NP_PLANS.map(([k,l])=>'<button type="button" class="small" onclick="npPlanCreate(\''+n.id+'\',\''+k+'\')">'+l+'</button>').join('')
  +'</div></section>';
}
window.npPlanCreate=function(id,kind){
  const n=npNote(id);if(!n)return;
  const tpl=npPlanBlocks(kind,n);if(!tpl)return;
  const now=new Date().toISOString();
  const note={id:uid(),name:npUniqueName(n.subjectId,tpl.name),subjectId:n.subjectId,
    body:'',pinned:false,blocks:tpl.blocks,tags:['planificador'],folder:'',
    topicId:null,resourceIds:[],history:[],kind:'planificador',
    createdAt:now,updatedAt:now};
  db.notes.push(note);save();
  if(typeof ui!=='undefined'&&ui)ui.openNote=note.id;
  render();window.scrollTo(0,0);
  npOut('Planificadores',npMsg('✅ «'+note.name+'» creado y abierto. Todo es editable en la hoja.'));
};

/* ================= PDF =================
   note.kind='pdf'; note.pdf={name,data(dataURL),page,annots:{pagina:[trazos]},
   comments:[{page,text,at}]}. El visor es el nativo del navegador (iframe);
   la selección de texto funciona ahí. Las anotaciones se dibujan en un
   canvas transparente sobre el visor con coordenadas normalizadas 0..1.
   Exportar: descargar el original, o imprimir PDF + anotaciones (NO es un
   PDF fusionado: las anotaciones van como capa en la impresión). */
window.npImportPdf=function(file,subjectId){
  return new Promise(resolve=>{
    if(!file){resolve(null);return}
    const isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');
    if(!isPdf){alert('Ese archivo no es un PDF.');resolve(null);return}
    const mb=file.size/1048576;
    if(file.size>8*1048576){
      const ok=confirm('⚠ Este PDF pesa '+mb.toFixed(1)+' MB. Se guardará dentro de tus datos '
        +'(ocupa ~'+(mb*1.37).toFixed(1)+' MB con la codificación) y puede llenar el espacio local '
        +'del navegador o hacer lentos los respaldos. ¿Importarlo de todos modos?');
      if(!ok){resolve(null);return}
    }
    const reader=new FileReader();
    reader.onerror=()=>{alert('No se pudo leer el archivo.');resolve(null)};
    reader.onload=()=>{
      const data=String(reader.result||'');
      if(!data.startsWith('data:application/pdf')){
        alert('El archivo no se leyó como PDF válido.');resolve(null);return;
      }
      const now=new Date().toISOString();
      const base=(file.name||'PDF').replace(/\.pdf$/i,'').slice(0,120)||'PDF';
      const note={id:uid(),name:npUniqueName(subjectId,base),subjectId,
        body:'',pinned:false,blocks:[],tags:['pdf'],folder:'',topicId:null,
        resourceIds:[],history:[],kind:'pdf',
        pdf:{name:file.name||base+'.pdf',data,page:1,annots:{},comments:[]},
        createdAt:now,updatedAt:now};
      db.notes.push(note);save();
      if(typeof ui!=='undefined'&&ui)ui.openNote=note.id;
      npState.tab='pdf';
      render();window.scrollTo(0,0);
      resolve(note);
    };
    reader.readAsDataURL(file);
  });
};
function npPdfPageCount(n){
  /* Heurística: buscar /Count N en el diccionario de páginas. Puede fallar
     en PDFs comprimidos; si falla, el total queda desconocido. */
  if(n.pdf.pages)return n.pdf.pages;
  try{
    const b64=n.pdf.data.split(',')[1]||'';
    const bin=atob(b64.slice(0,400000));
    let max=0;const re=/\/Count\s+(\d+)/g;let m;
    while((m=re.exec(bin)))max=Math.max(max,+m[1]);
    if(max>0&&max<10000){n.pdf.pages=max;return max}
  }catch(e){}
  return null;
}
function npPdfHtml(n){
  if(n.kind!=='pdf'||!n.pdf){
    return '<section class="np-sec"><h3>Importar PDF</h3>'
    +'<p class="np-hint">Crea un apunte nuevo con el PDF dentro: visor, anotaciones por página '
    +'y comentarios. Si pesa más de 8 MB te aviso antes, porque se guarda en tus datos locales.</p>'
    +'<label class="np-lab">Archivo PDF<input type="file" accept="application/pdf,.pdf" '
    +'onchange="npPdfImportInput(this,\''+n.subjectId+'\')"></label></section>';
  }
  const pdf=n.pdf,page=Math.max(1,+pdf.page||1),total=npPdfPageCount(n);
  const tools=[['select','🖱 Seleccionar texto'],['pen','✎ Dibujar'],['highlight','🖍 Resaltar'],
    ['underline','⎯ Subrayar'],['eraser','⌫ Borrar trazo']];
  return '<section class="np-sec np-pdf-sec"><h3>'+esc(pdf.name)+'</h3>'
  +'<div class="np-row np-pdf-nav">'
  +'<button type="button" class="small" onclick="npPdfGo(\''+n.id+'\',-1)" '+(page<=1?'disabled':'')+'>← Anterior</button>'
  +'<label class="np-page-lab">Página <input id="npPdfPageInp" type="number" min="1" value="'+page+'" '
  +'onkeydown="if(event.key===\'Enter\')npPdfGoTo(\''+n.id+'\')"></label>'
  +(total?'<span class="np-hint">de '+total+'</span>':'<span class="np-hint">(total no detectado)</span>')
  +'<button type="button" class="small" onclick="npPdfGoTo(\''+n.id+'\')">Ir</button>'
  +'<button type="button" class="small" onclick="npPdfGo(\''+n.id+'\',1)" '+(total&&page>=total?'disabled':'')+'>Siguiente →</button>'
  +'</div>'
  +'<div class="np-row np-pdf-tools" role="toolbar" aria-label="Herramientas de anotación">'
  +tools.map(([k,l])=>'<button type="button" class="small'+(npState.pdfTool===k?' primary':'')
    +'" onclick="npPdfTool(\''+k+'\')">'+l+'</button>').join('')
  +'<input type="color" value="'+esc(npState.pdfColor)+'" aria-label="Color del trazo" '
  +'oninput="npPdfColorSet(this.value)">'
  +'<label class="np-page-lab">Grosor <input type="range" min="1" max="10" value="'+npState.pdfWidth+'" '
  +'oninput="npPdfWidthSet(this.value)"></label></div>'
  +'<p class="np-hint">Con «Seleccionar texto» usas el visor nativo (seleccionar y copiar). '
  +'Con las demás herramientas dibujas sobre la página actual; los trazos se guardan por página.</p>'
  +'<div class="np-pdf-wrap" id="npPdfWrap">'
  +'<iframe class="np-pdf-frame" title="Visor PDF" src="'+esc(pdf.data)+'#page='+page+'&toolbar=1"></iframe>'
  +'<canvas class="np-pdf-canvas'+(npState.pdfTool==='select'?' np-pdf-pass':'')+'" id="npPdfCanvas" '
  +'aria-label="Capa de anotación de la página '+page+'"></canvas></div>'
  +'<div class="np-row">'
  +'<button type="button" class="small" onclick="npPdfClearPage(\''+n.id+'\')">Borrar trazos de esta página</button>'
  +'<button type="button" class="small" onclick="npPdfDownload(\''+n.id+'\')">⬇ PDF original</button>'
  +'<button type="button" class="small" onclick="npPdfPrint(\''+n.id+'\')">🖨 Imprimir con anotaciones</button>'
  +'<button type="button" class="small" onclick="npPdfExportAnnots(\''+n.id+'\')">⬇ Anotaciones (JSON)</button></div>'
  +'<p class="np-hint">Honesto: imprimir genera una copia con las anotaciones como capa encima; '
  +'no fusiona los trazos dentro del PDF original.</p></section>'
  +'<section class="np-sec"><h3>Comentarios</h3>'
  +'<div id="npPdfComments">'+npPdfCommentsHtml(n)+'</div>'
  +'<label class="np-lab">Comentario en la página '+page
  +'<textarea id="npPdfCommentText" rows="2" placeholder="Escribe un comentario…"></textarea></label>'
  +'<button type="button" class="small primary np-wide" onclick="npPdfCommentAdd(\''+n.id+'\')">Añadir comentario</button></section>'
  +'<section class="np-sec"><h3>Insertar en el apunte</h3>'
  +'<label class="np-lab">Texto como bloque<textarea id="npPdfInsertText" rows="2" '
  +'placeholder="Texto que quedará en la hoja, bajo el PDF…"></textarea></label>'
  +'<button type="button" class="small np-wide" onclick="npPdfInsertTextBlock(\''+n.id+'\')">Insertar texto</button>'
  +'<label class="np-lab">Imagen como objeto flotante<input type="file" accept="image/*" '
  +'onchange="npPdfInsertImage(\''+n.id+'\',this)"></label></section>'
  +'<section class="np-sec"><h3>Importar otro PDF</h3>'
  +'<label class="np-lab">Archivo PDF<input type="file" accept="application/pdf,.pdf" '
  +'onchange="npPdfImportInput(this,\''+n.subjectId+'\')"></label></section>';
}
window.npPdfImportInput=function(inp,subjectId){
  const f=inp.files&&inp.files[0];inp.value='';
  if(f)window.npImportPdf(f,subjectId);
};
window.npPdfTool=function(tool){npState.pdfTool=tool;render()};
window.npPdfColorSet=function(v){if(/^#[0-9a-f]{6}$/i.test(v))npState.pdfColor=v};
window.npPdfWidthSet=function(v){npState.pdfWidth=Math.min(10,Math.max(1,+v||3))};
function npPdfSetPage(n,page){
  const total=npPdfPageCount(n);
  page=Math.max(1,Math.floor(+page)||1);
  if(total)page=Math.min(total,page);
  n.pdf.page=page;npEstTouch(n);save();render();
}
window.npPdfGo=function(id,delta){const n=npNote(id);if(n&&n.pdf)npPdfSetPage(n,(+n.pdf.page||1)+delta)};
window.npPdfGoTo=function(id){
  const n=npNote(id);if(!n||!n.pdf)return;
  npPdfSetPage(n,(document.getElementById('npPdfPageInp')||{}).value);
};
window.npPdfClearPage=function(id){
  const n=npNote(id);if(!n||!n.pdf||npLocked(n))return;
  const page=String(Math.max(1,+n.pdf.page||1));
  if(!(n.pdf.annots[page]||[]).length){npOut('PDF',npMsg('Esta página no tiene trazos.'));return}
  if(!confirm('¿Borrar todos los trazos de la página '+page+'?'))return;
  delete n.pdf.annots[page];npEstTouch(n);save();
  npPdfDraw(n);
  npOut('PDF',npMsg('Trazos de la página '+page+' borrados.'));
};
function npPdfCommentsHtml(n){
  const comments=(n.pdf&&n.pdf.comments)||[];
  if(!comments.length)return '<p class="np-hint">Sin comentarios todavía.</p>';
  return comments.map((c,i)=>'<div class="np-comment"><div class="np-comment-head">'
    +'<strong>Página '+esc(String(c.page))+'</strong>'
    +'<span class="np-hint">'+esc(String(c.at||'').slice(0,16).replace('T',' '))+'</span>'
    +'<button type="button" class="np-close" aria-label="Borrar comentario" '
    +'onclick="npPdfCommentDel(\''+n.id+'\','+i+')">✕</button></div>'
    +'<p>'+esc(c.text)+'</p></div>').join('');
}
window.npPdfCommentAdd=function(id){
  const n=npNote(id);if(!n||!n.pdf||npLocked(n))return;
  const el=document.getElementById('npPdfCommentText');
  const text=(el&&el.value||'').trim();if(!text)return;
  n.pdf.comments=n.pdf.comments||[];
  n.pdf.comments.push({page:Math.max(1,+n.pdf.page||1),text:text.slice(0,2000),at:new Date().toISOString()});
  npEstTouch(n);save();
  if(el)el.value='';
  const box=document.getElementById('npPdfComments');
  if(box)box.innerHTML=npPdfCommentsHtml(n);
};
window.npPdfCommentDel=function(id,i){
  const n=npNote(id);if(!n||!n.pdf||npLocked(n))return;
  (n.pdf.comments||[]).splice(i,1);npEstTouch(n);save();
  const box=document.getElementById('npPdfComments');
  if(box)box.innerHTML=npPdfCommentsHtml(n);
};
window.npPdfInsertTextBlock=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const text=((document.getElementById('npPdfInsertText')||{}).value||'').trim();
  if(!text){npOut('PDF',npMsg('Escribe el texto a insertar.'));return}
  npAddBlock(n,{type:'text',text:text.slice(0,5000)});
  npOut('PDF',npMsg('✅ Texto insertado como bloque en la hoja del apunte.'));
};
window.npPdfInsertImage=function(id,inp){
  const n=npNote(id);const f=inp.files&&inp.files[0];inp.value='';
  if(!n||!f||npLocked(n))return;
  const img=new Image();
  img.onload=()=>{
    const scale=Math.min(1,900/img.width),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(img.width*scale));
    c.height=Math.max(1,Math.round(img.height*scale));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    npAddBlock(n,{type:'image',src:c.toDataURL('image/jpeg',.78),
      layout:{x:.29,y:220,w:.42}});
    npOut('PDF',npMsg('✅ Imagen insertada como objeto flotante en la hoja (se puede mover).'));
  };
  img.onerror=()=>npOut('PDF',npMsg('No se pudo leer esa imagen.'));
  img.src=URL.createObjectURL(f);
};
window.npPdfDownload=function(id){
  const n=npNote(id);if(!n||!n.pdf)return;
  const a=document.createElement('a');
  a.href=n.pdf.data;a.download=n.pdf.name||'documento.pdf';
  document.body.appendChild(a);a.click();a.remove();
};
window.npPdfExportAnnots=function(id){
  const n=npNote(id);if(!n||!n.pdf)return;
  const payload=JSON.stringify({pdf:n.pdf.name,annots:n.pdf.annots||{},
    comments:n.pdf.comments||[]},null,2);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
  a.download=(n.pdf.name||'pdf').replace(/\.pdf$/i,'')+'-anotaciones.json';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};
function npStrokeSvg(strokes){
  return '<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" '
    +'style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none">'
    +(strokes||[]).map(st=>{
      const color=/^#[0-9a-f]{6}$/i.test(st.color||'')?st.color:'#dc2626';
      const w=(st.tool==='highlight'?(+st.width||3)*5:(+st.width||3)*2);
      const op=st.tool==='highlight'?' stroke-opacity="0.35"':'';
      const pts=(st.pts||[]).map(p=>(p[0]*1000).toFixed(1)+','+(p[1]*1000).toFixed(1)).join(' ');
      return '<polyline fill="none" stroke="'+color+'" stroke-width="'+w+'"'+op
        +' stroke-linecap="round" stroke-linejoin="round" points="'+pts+'"/>';
    }).join('')+'</svg>';
}
window.npPdfPrint=function(id){
  const n=npNote(id);if(!n||!n.pdf)return;
  const annots=n.pdf.annots||{},comments=n.pdf.comments||[];
  const pages=new Set();
  Object.keys(annots).forEach(p=>{if((annots[p]||[]).length)pages.add(+p)});
  comments.forEach(c=>pages.add(+c.page||1));
  if(!pages.size)pages.add(Math.max(1,+n.pdf.page||1));
  const sorted=[...pages].sort((a,b)=>a-b);
  const body=sorted.map(p=>{
    const pageComments=comments.filter(c=>(+c.page||1)===p);
    return '<section style="page-break-after:always">'
      +'<h2 style="font-family:sans-serif;font-size:15px">'+esc(n.pdf.name)+' · página '+p+'</h2>'
      +'<div style="position:relative;height:88vh;border:1px solid #ccc">'
      +'<iframe src="'+esc(n.pdf.data)+'#page='+p+'&toolbar=0" '
      +'style="width:100%;height:100%;border:0"></iframe>'
      +npStrokeSvg(annots[String(p)]||[])+'</div>'
      +(pageComments.length?'<div style="font-family:sans-serif"><h3>Comentarios</h3>'
        +pageComments.map(c=>'<p>• '+esc(c.text)+'</p>').join('')+'</div>':'')
      +'</section>';
  }).join('');
  const html='<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">'
    +'<title>'+esc(n.name)+' — anotaciones</title></head><body>'
    +'<p style="font-family:sans-serif;color:#555">Copia para imprimir: el PDF original con las '
    +'anotaciones como capa encima (no es un PDF fusionado; el resultado depende del navegador).</p>'
    +body+'</body></html>';
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  const w=window.open(url,'_blank');
  if(!w){alert('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes e inténtalo otra vez.');return}
  setTimeout(()=>{try{w.focus();w.print()}catch(e){}},1600);
  setTimeout(()=>URL.revokeObjectURL(url),60000);
};
/* Canvas de anotación: coordenadas normalizadas sobre el visor. */
function npPdfDraw(n){
  const cv=document.getElementById('npPdfCanvas');
  const wrap=document.getElementById('npPdfWrap');
  if(!cv||!wrap||!n||!n.pdf)return;
  const r=wrap.getBoundingClientRect();
  const dpr=window.devicePixelRatio||1;
  cv.width=Math.max(1,Math.round(r.width*dpr));
  cv.height=Math.max(1,Math.round(r.height*dpr));
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.lineCap='round';ctx.lineJoin='round';
  const page=String(Math.max(1,+n.pdf.page||1));
  ((n.pdf.annots||{})[page]||[]).forEach(st=>npPdfDrawStroke(ctx,cv,st));
}
function npPdfDrawStroke(ctx,cv,st){
  const pts=st.pts||[];if(!pts.length)return;
  ctx.strokeStyle=/^#[0-9a-f]{6}$/i.test(st.color||'')?st.color:'#dc2626';
  ctx.globalAlpha=st.tool==='highlight'?0.35:1;
  ctx.lineWidth=(st.tool==='highlight'?(+st.width||3)*5:(+st.width||3)*1.6)
    *(window.devicePixelRatio||1);
  ctx.beginPath();
  ctx.moveTo(pts[0][0]*cv.width,pts[0][1]*cv.height);
  if(pts.length===1)ctx.lineTo(pts[0][0]*cv.width+0.1,pts[0][1]*cv.height+0.1);
  else pts.slice(1).forEach(p=>ctx.lineTo(p[0]*cv.width,p[1]*cv.height));
  ctx.stroke();ctx.globalAlpha=1;
}
function npPdfInitCanvas(id){
  const n=npNote(id);
  const cv=document.getElementById('npPdfCanvas');
  if(!n||!n.pdf||!cv)return;
  npPdfDraw(n);
  if(cv.dataset.npBound)return;
  cv.dataset.npBound='1';
  let drawing=null;
  const pos=e=>{
    const r=cv.getBoundingClientRect();
    return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),
            Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))];
  };
  cv.addEventListener('pointerdown',e=>{
    if(npState.pdfTool==='select'||npLocked(n))return;
    e.preventDefault();
    cv.setPointerCapture&&e.pointerId!=null&&cv.setPointerCapture(e.pointerId);
    const page=String(Math.max(1,+n.pdf.page||1));
    n.pdf.annots=n.pdf.annots||{};
    if(npState.pdfTool==='eraser'){drawing={erase:true,page};npPdfEraseAt(n,page,pos(e));return}
    const st={tool:npState.pdfTool,color:npState.pdfColor,width:npState.pdfWidth,pts:[pos(e)]};
    (n.pdf.annots[page]=n.pdf.annots[page]||[]).push(st);
    drawing={st,page,startY:st.pts[0][1]};
    npPdfDraw(n);
  });
  cv.addEventListener('pointermove',e=>{
    if(!drawing)return;
    const p=pos(e);
    if(drawing.erase){npPdfEraseAt(n,drawing.page,p);return}
    if(drawing.st.tool==='underline'){
      drawing.st.pts=[drawing.st.pts[0],[p[0],drawing.startY]];
    }else{
      const last=drawing.st.pts[drawing.st.pts.length-1];
      if(Math.abs(p[0]-last[0])+Math.abs(p[1]-last[1])<0.002)return;
      drawing.st.pts.push(p);
    }
    npPdfDraw(n);
  });
  const finish=()=>{
    if(!drawing)return;
    drawing=null;npEstTouch(n);save();
  };
  cv.addEventListener('pointerup',finish);
  cv.addEventListener('pointercancel',finish);
  if(!window.__npPdfResizeBound){
    window.__npPdfResizeBound=true;
    window.addEventListener('resize',()=>{
      const cur=npState.noteId&&npNote(npState.noteId);
      if(cur&&npState.tab==='pdf')npPdfDraw(cur);
    });
  }
}
function npPdfEraseAt(n,page,p){
  const list=(n.pdf.annots||{})[page]||[];
  const kept=list.filter(st=>!(st.pts||[]).some(q=>
    Math.abs(q[0]-p[0])<0.02&&Math.abs(q[1]-p[1])<0.02));
  if(kept.length!==list.length){n.pdf.annots[page]=kept;npPdfDraw(n)}
}

/* ================= IA Y HERRAMIENTAS =================
   Local real: buscar, resumen extractivo, preguntas/tarjetas desde títulos
   y términos en negrita, índice. Externa: Pollinations solo si
   db.settings.aiExternal está activo y hay conexión (el texto del apunte
   se envía a ese servicio; se avisa en el panel). OCR real con Tesseract
   en el navegador tras consentimiento. Fórmulas: sin servicio real de
   reconocimiento, se dice claro y se ofrece escribirla/explicarla. */
function npAiReady(){
  return !!(db.settings&&db.settings.aiExternal)&&navigator.onLine
    &&typeof pollinationsAI==='function';
}
function npAiWhyNot(){
  if(!db.settings||!db.settings.aiExternal)
    return 'La IA externa está apagada (Ajustes → «Permitir IA externa»). Lo local sí funciona.';
  if(!navigator.onLine)return 'Sin conexión: la IA externa no está disponible. Lo local sí funciona.';
  return 'La IA externa no está disponible en esta versión.';
}
async function npAskAI(prompt){
  const out=await pollinationsAI(prompt.slice(0,1500));
  return String((out&&out.ans)||out||'').trim();
}
function npAiErrorText(e){
  const msg=String(e&&e.message||e||'');
  const cd=msg.match(/cooldown:(\d+)/);
  if(cd)return 'La IA gratis tiene una espera entre preguntas: inténtalo en '+cd[1]+' s.';
  if(/limit/.test(msg))return 'La IA gratis llegó a su límite por ahora; inténtalo en un minuto.';
  return 'La IA externa no respondió ('+msg.slice(0,80)+'). Prueba la opción local.';
}
function npIaHtml(n){
  const ready=npAiReady();
  return '<section class="np-sec"><h3>Estado</h3>'
  +'<p class="np-hint">'+(ready
    ?'IA externa permitida y con conexión (Pollinations). Al usarla se envía el texto necesario del apunte a ese servicio.'
    :esc(npAiWhyNot()))+'</p></section>'
  +'<section class="np-sec"><h3>Buscar en el apunte (local)</h3>'
  +'<div class="np-row"><input id="npSearchQ" type="search" placeholder="Palabra o frase…" style="flex:1;min-width:0" '
  +'onkeydown="if(event.key===\'Enter\')npSearch(\''+n.id+'\')">'
  +'<button type="button" class="small primary" onclick="npSearch(\''+n.id+'\')">Buscar</button></div></section>'
  +'<section class="np-sec"><h3>Resumir</h3>'
  +'<div class="np-row"><button type="button" class="small" onclick="npSummaryLocal(\''+n.id+'\')">Resumen local (extractivo)</button>'
  +'<button type="button" class="small" onclick="npSummaryAI(\''+n.id+'\')">Resumen con IA</button></div>'
  +'<button type="button" class="small np-wide" onclick="npInsertSummary(\''+n.id+'\')">Insertar el resumen en el apunte</button></section>'
  +'<section class="np-sec"><h3>Generar preguntas y tarjetas</h3>'
  +'<div class="np-row"><button type="button" class="small" onclick="npGenLocal(\''+n.id+'\')">Desde títulos y negritas (local)</button>'
  +'<button type="button" class="small" onclick="npGenAI(\''+n.id+'\')">Con IA</button></div>'
  +'<p class="np-hint">Se muestra una vista previa antes de guardar nada.</p></section>'
  +'<section class="np-sec"><h3>Explicar un concepto</h3>'
  +'<div class="np-row"><input id="npConceptQ" type="text" placeholder="Concepto (o selecciona texto en la hoja)" style="flex:1;min-width:0">'
  +'<button type="button" class="small" onmousedown="event.preventDefault()" onclick="npConceptFromSelection()">Usar selección</button></div>'
  +'<button type="button" class="small primary np-wide" onclick="npExplain(\''+n.id+'\')">Explicar</button></section>'
  +'<section class="np-sec"><h3>Organizar</h3>'
  +'<button type="button" class="small np-wide" onclick="npMakeIndex(\''+n.id+'\')">Crear índice desde los títulos</button></section>'
  +'<section class="np-sec"><h3>OCR: imagen o manuscrito a texto</h3>'
  +'<p class="np-hint">Usa Tesseract.js: se descarga de un CDN (necesita conexión la primera vez) '
  +'y la imagen se procesa en tu navegador, no se sube a ningún servidor. Funciona bien con texto '
  +'impreso; con manuscrito el resultado suele ser pobre y habrá que corregirlo.</p>'
  +'<label class="np-lab">Imagen con texto<input type="file" accept="image/*" '
  +'onchange="npOcrInput(\''+n.id+'\',this)"></label>'
  +'<button type="button" class="small np-wide" onclick="npInsertOcr(\''+n.id+'\')">Insertar el texto OCR en el apunte</button></section>'
  +'<section class="np-sec"><h3>Fórmulas</h3>'
  +'<p class="np-hint">No hay un servicio real de reconocimiento de fórmulas disponible aquí, '
  +'así que no se simula. Puedes escribir la fórmula en un bloque de código o pedir a la IA que '
  +'explique una que escribas.</p>'
  +'<label class="np-lab">Fórmula escrita por ti<input id="npFormulaQ" type="text" placeholder="Ej. x = (-b ± √(b²-4ac)) / 2a"></label>'
  +'<div class="np-row"><button type="button" class="small" onclick="npFormulaBlock(\''+n.id+'\')">Insertar como bloque</button>'
  +'<button type="button" class="small" onclick="npFormulaExplain()">Explicar con IA</button></div></section>';
}
window.npSearch=function(id){
  const n=npNote(id);if(!n)return;
  const q=((document.getElementById('npSearchQ')||{}).value||'').trim();
  if(!q){npOut('Buscar',npMsg('Escribe qué buscar.'));return}
  const nq=npNorm(q);
  const lines=npNoteText(n).split('\n').map(l=>l.trim()).filter(Boolean);
  const hits=lines.filter(l=>npNorm(l).includes(nq)).slice(0,30);
  if(!hits.length){npOut('Buscar',npMsg('Sin resultados para «'+q+'» en este apunte.'));return}
  npOut('Buscar: '+hits.length+' resultado(s)',
    hits.map(l=>'<p class="np-hit">'+esc(l.slice(0,240))+'</p>').join('')
    +'<button type="button" class="small np-wide" onclick="npSearchJump()">Ir a la primera coincidencia en la hoja</button>');
  npState.searchQ=q;
};
window.npSearchJump=function(){
  npState.tab=null;render();
  setTimeout(()=>{try{window.find&&window.find(npState.searchQ||'')}catch(e){}},80);
};
/* Resumen extractivo: frases puntuadas por frecuencia de palabras. */
function npExtractiveSummary(text,maxSentences){
  const clean=text.replace(/\s+/g,' ').trim();
  let sentences=clean.match(/[^.!?]+[.!?]+/g)||[];
  sentences=sentences.map(s=>s.trim()).filter(s=>s.length>25);
  if(sentences.length<3){
    const lines=text.split('\n').map(l=>l.trim()).filter(l=>l.length>15);
    return lines.slice(0,maxSentences||5).join('\n');
  }
  const stop=new Set(('el la los las un una unos unas de del en y o a con por para que es se su al lo como mas pero sus le ya este esta esto entre cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante uno ni contra eso ante ellos esto mi antes algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros').split(' '));
  const freq={};
  npNorm(clean).split(/[^a-z0-9ñ]+/).forEach(w=>{
    if(w.length>3&&!stop.has(w))freq[w]=(freq[w]||0)+1;
  });
  const scored=sentences.map((s,i)=>{
    const words=npNorm(s).split(/[^a-z0-9ñ]+/).filter(w=>w.length>3&&!stop.has(w));
    const score=words.reduce((acc,w)=>acc+(freq[w]||0),0)/Math.max(1,Math.sqrt(words.length));
    return{s,i,score};
  });
  return scored.sort((a,b)=>b.score-a.score).slice(0,maxSentences||5)
    .sort((a,b)=>a.i-b.i).map(x=>x.s).join(' ');
}
window.npSummaryLocal=function(id){
  const n=npNote(id);if(!n)return;
  const text=npNoteText(n);
  if(text.length<80){npOut('Resumen',npMsg('El apunte es muy corto para resumirlo; escribe más contenido primero.'));return}
  npState.summaryText=npExtractiveSummary(text,5);
  npOut('Resumen local (extractivo)',
    '<p>'+esc(npState.summaryText)+'</p>'
    +'<p class="np-hint">Frases tomadas tal cual del apunte, elegidas por frecuencia de palabras clave.</p>');
};
window.npSummaryAI=async function(id){
  const n=npNote(id);if(!n||npState.busy)return;
  if(!npAiReady()){npOut('Resumen con IA',npMsg(npAiWhyNot()));return}
  const text=npNoteText(n);
  if(text.length<80){npOut('Resumen con IA',npMsg('El apunte es muy corto para resumirlo.'));return}
  npState.busy=true;npOut('Resumen con IA',npMsg('⏳ Pidiendo el resumen a Pollinations…'));
  try{
    const ans=await npAskAI('Resume este apunte en español, en máximo 6 frases claras para estudiar. '
      +'No inventes nada que no esté en el texto.\n\n'+text.slice(0,1100));
    if(!ans)throw new Error('empty');
    npState.summaryText=ans;
    npOut('Resumen con IA (Pollinations)','<p>'+esc(ans)+'</p>');
  }catch(e){npOut('Resumen con IA',npMsg(npAiErrorText(e)))}
  npState.busy=false;
};
window.npInsertSummary=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  if(!npState.summaryText){npOut('Resumen',npMsg('Primero genera un resumen (local o con IA).'));return}
  npAddBlock(n,{type:'callout',text:'📝 **Resumen:** '+npState.summaryText.slice(0,3000)});
  npOut('Resumen',npMsg('✅ Resumen insertado como bloque destacado en la hoja.'));
};
/* Generación local: títulos -> pregunta/respuesta y tarjeta;
   términos en **negrita** -> pregunta de completar. */
function npLocalQA(n){
  const qa=[],cards=[];
  npSections(n).filter(s=>s.title&&s.text).forEach(s=>{
    qa.push({q:'Explica: '+s.title,a:s.text.slice(0,800)});
    cards.push({front:'Explica: '+s.title,back:s.text.slice(0,2000)});
  });
  const raw=(n.body||'')+'\n'+(n.blocks||[]).map(b=>b.text||'').join('\n');
  const boldRe=/\*\*([^*]{2,60})\*\*/g;let m;const seen=new Set();
  while((m=boldRe.exec(raw))&&qa.length<20){
    const term=m[1].trim();
    if(seen.has(npNorm(term)))continue;seen.add(npNorm(term));
    const line=raw.split('\n').find(l=>l.includes('**'+m[1]+'**'))||'';
    const cloze=npStrip(line).replace(term,'________');
    if(cloze.length>15)qa.push({q:'Completa: '+cloze.slice(0,300),a:term});
    cards.push({front:'¿Qué significa «'+term+'»?',back:npStrip(line).slice(0,500)||term});
  }
  return{qa:qa.slice(0,12),cards:cards.slice(0,12)};
}
function npPreviewGen(id,qa,cards,source){
  npState.pendingQA=qa;npState.pendingCards=cards;
  if(!qa.length&&!cards.length){
    npOut('Generar',npMsg('No salió material: agrega subtítulos con texto o términos en **negrita** en la hoja.'));
    return;
  }
  npOut('Vista previa ('+source+')',
    (qa.length?'<h4>Preguntas ('+qa.length+')</h4>'+qa.map(x=>
      '<p class="np-hit"><strong>'+esc(x.q)+'</strong><br>'+esc(x.a.slice(0,240))+'</p>').join(''):'')
    +(cards.length?'<h4>Tarjetas ('+cards.length+')</h4>'+cards.map(x=>
      '<p class="np-hit"><strong>'+esc(x.front)+'</strong><br>'+esc(x.back.slice(0,240))+'</p>').join(''):'')
    +'<div class="np-row">'
    +(qa.length?'<button type="button" class="small primary" onclick="npInsertQA(\''+id+'\')">Insertar preguntas (repaso)</button>':'')
    +(cards.length?'<button type="button" class="small primary" onclick="npInsertCards(\''+id+'\')">Crear tarjetas</button>':'')
    +'</div>');
}
window.npGenLocal=function(id){
  const n=npNote(id);if(!n)return;
  const{qa,cards}=npLocalQA(n);
  npPreviewGen(id,qa,cards,'local');
};
window.npGenAI=async function(id){
  const n=npNote(id);if(!n||npState.busy)return;
  if(!npAiReady()){npOut('Generar con IA',npMsg(npAiWhyNot()+' La opción local sí funciona.'));return}
  const text=npNoteText(n);
  if(text.length<120){npOut('Generar con IA',npMsg('El apunte es muy corto para generar preguntas.'));return}
  npState.busy=true;npOut('Generar con IA',npMsg('⏳ Pidiendo preguntas a Pollinations…'));
  try{
    const ans=await npAskAI('Del siguiente apunte, crea 5 preguntas de estudio con respuesta breve '
      +'y 5 flashcards. Formato exacto, una por línea:\nP: pregunta\nR: respuesta\n'
      +'TARJETA: frente :: reverso\nNo inventes datos fuera del texto.\n\n'+text.slice(0,1000));
    const qa=[],cards=[];let pendingQ=null;
    ans.split('\n').forEach(line=>{
      const l=line.trim();
      const pm=l.match(/^P:\s*(.+)/i),rm=l.match(/^R:\s*(.+)/i),tm=l.match(/^TARJETA:\s*(.+?)\s*::\s*(.+)/i);
      if(pm)pendingQ=pm[1];
      else if(rm&&pendingQ){qa.push({q:pendingQ,a:rm[1]});pendingQ=null}
      else if(tm)cards.push({front:tm[1],back:tm[2]});
    });
    if(!qa.length&&!cards.length)
      throw new Error('la IA no devolvió el formato esperado');
    npPreviewGen(id,qa.slice(0,10),cards.slice(0,10),'IA · Pollinations');
  }catch(e){npOut('Generar con IA',npMsg(npAiErrorText(e)))}
  npState.busy=false;
};
window.npInsertQA=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const qa=npState.pendingQA||[];
  if(!qa.length){npOut('Generar',npMsg('No hay preguntas en vista previa.'));return}
  const existing=new Set((n.blocks||[]).map(b=>npNorm(b.text||'')));
  let added=0;
  n.blocks=n.blocks||[];
  qa.forEach(x=>{
    const text='❓ '+x.q+'\n'+x.a;
    if(existing.has(npNorm(text)))return;
    n.blocks.push({type:'reveal',text});added++;
  });
  npState.pendingQA=null;
  if(added){npEstTouch(n);save()}
  render();
  npOut('Generar',npMsg(added?'✅ '+added+' bloque(s) de repaso insertados en la hoja.'
    :'Esas preguntas ya estaban en el apunte; no se duplicaron.'));
};
window.npInsertCards=function(id){
  const n=npNote(id);if(!n)return;
  const cards=npState.pendingCards||[];
  if(!cards.length){npOut('Generar',npMsg('No hay tarjetas en vista previa.'));return}
  let ok=0,dup=0;
  cards.forEach(c=>{
    const r=npMakeCard(n,c.front,c.back,['apunte',n.name.slice(0,40)]);
    if(r==='ok')ok++;else if(r==='dup')dup++;
  });
  npState.pendingCards=null;
  if(ok)save();
  render();
  npOut('Generar',npMsg(ok?'✅ '+ok+' tarjeta(s) creada(s).'+(dup?' '+dup+' ya existían.':'')
    :'No se creó ninguna: '+(dup?dup+' ya existían.':'sin datos válidos.')));
};
window.npConceptFromSelection=function(){
  const sel=npLastSel.trim();
  const inp=document.getElementById('npConceptQ');
  if(!sel){npOut('Explicar concepto',npMsg('Primero selecciona el concepto en la hoja.'));return}
  if(inp)inp.value=sel.slice(0,200);
};
window.npExplain=async function(id){
  const n=npNote(id);if(!n||npState.busy)return;
  const concept=((document.getElementById('npConceptQ')||{}).value||'').trim()||npLastSel.trim();
  if(!concept){npOut('Explicar concepto',npMsg('Escribe el concepto o selecciona texto en la hoja.'));return}
  if(!npAiReady()){
    const hits=npNoteText(n).split('\n').map(l=>l.trim()).filter(Boolean)
      .filter(l=>npNorm(l).includes(npNorm(concept))).slice(0,6);
    npOut('Explicar concepto',
      npMsg(npAiWhyNot())
      +(hits.length?'<p class="np-hint">Lo que tu apunte dice de «'+esc(concept)+'» (local, sin IA):</p>'
        +hits.map(l=>'<p class="np-hit">'+esc(l.slice(0,300))+'</p>').join('')
        :npMsg('Y tu apunte no menciona «'+concept+'».')));
    return;
  }
  npState.busy=true;npOut('Explicar concepto',npMsg('⏳ Pidiendo la explicación a Pollinations…'));
  try{
    const context=npNoteText(n).slice(0,500);
    const ans=await npAskAI('Explica el concepto «'+concept.slice(0,200)+'» en español claro, '
      +'con un ejemplo breve, para un estudiante universitario.'
      +(context?'\nContexto de su apunte:\n'+context:''));
    if(!ans)throw new Error('empty');
    npOut('«'+concept.slice(0,80)+'» (IA · Pollinations)','<p>'+esc(ans)+'</p>');
  }catch(e){npOut('Explicar concepto',npMsg(npAiErrorText(e)))}
  npState.busy=false;
};
window.npMakeIndex=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const titles=npSections(n).filter(s=>s.title).map(s=>s.title);
  if(!titles.length){
    npOut('Organizar',npMsg('Este apunte no tiene títulos todavía. Agrega subtítulos en la hoja y vuelve a intentarlo.'));
    return;
  }
  const text='🧭 **Índice**\n'+titles.map((t,i)=>(i+1)+'. '+t).join('\n');
  n.blocks=n.blocks||[];
  if(n.blocks.some(b=>npNorm(b.text||'')===npNorm(text))){
    npOut('Organizar',npMsg('Ese índice ya está en el apunte; no se duplicó.'));return;
  }
  n.blocks.unshift({type:'callout',text});
  npEstTouch(n);save();render();
  npOut('Organizar',npMsg('✅ Índice con '+titles.length+' título(s) insertado al inicio de la hoja.'));
};
/* OCR real con Tesseract.js (CDN, consentimiento, proceso local). */
let npTesseractPromise=null;
function npLoadTesseract(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  if(npTesseractPromise)return npTesseractPromise;
  npTesseractPromise=new Promise((resolve,reject)=>{
    const sc=document.createElement('script');
    sc.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    sc.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(new Error('carga incompleta'));
    sc.onerror=()=>{npTesseractPromise=null;reject(new Error('no se pudo descargar Tesseract.js'))};
    document.head.appendChild(sc);
  });
  return npTesseractPromise;
}
window.npOcrInput=async function(id,inp){
  const f=inp.files&&inp.files[0];inp.value='';
  if(!f||npState.busy)return;
  if(!navigator.onLine){
    npOut('OCR',npMsg('OCR no disponible sin conexión: la primera vez necesita descargar Tesseract.js. No se simula ningún resultado.'));
    return;
  }
  const ok=confirm('OCR con Tesseract.js: se descargará la librería desde un CDN (jsdelivr) '
    +'y la imagen se procesará en tu navegador; no se sube a ningún servidor. ¿Continuar?');
  if(!ok)return;
  npState.busy=true;
  npOut('OCR',npMsg('⏳ Cargando Tesseract.js…'));
  try{
    const Tesseract=await npLoadTesseract();
    npOut('OCR',npMsg('⏳ Reconociendo texto (puede tardar unos segundos)…'));
    const result=await Tesseract.recognize(f,'spa+eng',{
      logger:m=>{
        if(m&&m.status==='recognizing text')
          npOut('OCR',npMsg('⏳ Reconociendo texto… '+Math.round((m.progress||0)*100)+'%'));
      }});
    const text=String(result&&result.data&&result.data.text||'').trim();
    if(!text){
      npState.ocrText='';
      npOut('OCR',npMsg('No se reconoció texto en esa imagen. Con manuscrito es frecuente: prueba con una foto más nítida y derecha.'));
    }else{
      npState.ocrText=text;
      npOut('OCR (Tesseract, en tu navegador)',
        '<p style="white-space:pre-wrap">'+esc(text.slice(0,4000))+'</p>'
        +'<p class="np-hint">Revísalo antes de insertarlo: el OCR puede cometer errores, sobre todo con manuscrito.</p>');
    }
  }catch(e){
    npOut('OCR',npMsg('OCR no disponible: '+String(e&&e.message||e).slice(0,120)+'. No se generó texto falso.'));
  }
  npState.busy=false;
};
window.npInsertOcr=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  if(!npState.ocrText){npOut('OCR',npMsg('Primero procesa una imagen con OCR.'));return}
  npAddBlock(n,{type:'text',text:npState.ocrText.slice(0,10000)});
  npOut('OCR',npMsg('✅ Texto OCR insertado como bloque editable en la hoja.'));
};
window.npFormulaBlock=function(id){
  const n=npNote(id);if(!n||npLocked(n))return;
  const f=((document.getElementById('npFormulaQ')||{}).value||'').trim();
  if(!f){npOut('Fórmulas',npMsg('Escribe la fórmula primero.'));return}
  npAddBlock(n,{type:'code',text:f.slice(0,1000)});
  npOut('Fórmulas',npMsg('✅ Fórmula insertada como bloque de código/fórmula en la hoja.'));
};
window.npFormulaExplain=async function(){
  if(npState.busy)return;
  const f=((document.getElementById('npFormulaQ')||{}).value||'').trim();
  if(!f){npOut('Fórmulas',npMsg('Escribe la fórmula primero.'));return}
  if(!npAiReady()){npOut('Fórmulas',npMsg(npAiWhyNot()));return}
  npState.busy=true;npOut('Fórmulas',npMsg('⏳ Pidiendo la explicación a Pollinations…'));
  try{
    const ans=await npAskAI('Explica esta fórmula en español claro: qué calcula, qué significa '
      +'cada símbolo y un ejemplo numérico breve.\n'+f.slice(0,300));
    if(!ans)throw new Error('empty');
    npOut('Fórmula (IA · Pollinations)','<p>'+esc(ans)+'</p>');
  }catch(e){npOut('Fórmulas',npMsg(npAiErrorText(e)))}
  npState.busy=false;
};
})();
