/* ================= NOTION-STYLE CLEAN DOCUMENT NOTES ================= */
function renderNotesListHtml(list){
  const q=norm(ui.noteQ);
  const filtered=list.filter(n=>{
    if(ui.noteTag&&!(n.tags||[]).some(t=>norm(t)===norm(ui.noteTag)))return false;
    if(ui.noteFolder&&norm(n.folder||'')!==norm(ui.noteFolder))return false;
    if(!q)return true;
    const topic=n.topicId&&topicById(n.topicId)?topicById(n.topicId).title:'';
    return norm(n.name+' '+(n.body||'')+' '+(n.blocks||[]).map(b=>b.text||'').join(' ')
      +' '+(n.tags||[]).join(' ')+' '+(n.folder||'')+' '+topic).includes(q);
  }).sort((a,b)=>(b.pinned-a.pinned));

  if(!filtered.length)return emptyState('Sin apuntes todavía','Crea un documento limpio para escribir teoría, listas o bloques de código.',`<button class="primary small" onclick="createBlankNote('${view.subjectId}')">+ Nuevo apunte</button>`);

  return filtered.map(n=>{
    const preview=noteStripMarks(n.body||'').trim()||(n.blocks||[]).map(b=>b.text||'').filter(Boolean).join(' · ');
    return `<div class="item" style="cursor:pointer" onclick="ui.openNote='${n.id}';render();window.scrollTo(0,0)">
      <div style="flex:1;min-width:0">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <strong>${esc(n.name)}</strong>
          ${n.pinned?'<span class="pill">Fijado</span>':''}
          ${f4NoteBadges(n)}
          ${(n.blocks||[]).length?`<span class="meta">${n.blocks.length} bloque(s)</span>`:''}
        </div>
        <div class="meta" style="margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(preview.slice(0,140)||'Documento vacío')}</div>
      </div>
      <div class="row" style="gap:4px" onclick="event.stopPropagation()">
        <button class="icon-btn ghost" title="${n.pinned?'Desfijar':'Fijar'}" aria-label="Fijar o desfijar apunte" onclick="togglePin('${n.id}')">📌</button>
        <button class="icon-btn ghost danger" title="Eliminar" aria-label="Eliminar" onclick="removeItem('notes','${n.id}')">✕</button>
      </div>
    </div>`;
  }).join('');
}

function updateNotesOnly(sid){
  const el=$('notesContainer');if(!el)return;
  el.innerHTML=renderNotesListHtml(db.notes.filter(x=>x.subjectId===sid));
}

function uniqueNoteName(subjectId,base){
  let name=base,i=2;
  while(dupOf(db.notes,name,'name',x=>x.subjectId===subjectId))name=base+' '+(i++);
  return name;
}
function createBlankNote(subjectId){
  const n={id:uid(),name:uniqueNoteName(subjectId,'Apunte sin título'),subjectId,body:'',pinned:false,blocks:[],tags:[],folder:'',topicId:null,resourceIds:[],history:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  db.notes.push(n);ui.openNote=n.id;save();render();
  setTimeout(()=>{const el=$('docTitleInp');if(el){el.focus();el.select()}},40);
}

const NOTE_TEMPLATES={
  resumen:{
    name:'Resumen de unidad',
    blocks:[
      {type:'h2',text:'Idea principal'},
      {type:'text',text:'Escribe aquí el concepto central del tema…'},
      {type:'h2',text:'Puntos clave'},
      {type:'text',text:'• Punto 1\n• Punto 2\n• Punto 3'},
      {type:'reveal',text:'Definición o pregunta de repaso (toca para revelar)'}
    ]
  },
  formulas:{
    name:'Apunte con código / fórmulas',
    blocks:[
      {type:'h2',text:'Sintaxis / Fórmula'},
      {type:'code',text:'// Escribe aquí tu código o fórmula\npublic class Main {\n  public static void main(String[] args) {\n    System.out.println("Hola");\n  }\n}'},
      {type:'callout',text:'Nota: explica aquí cómo funciona o qué parámetros recibe.'}
    ]
  }
};

function noteFromTemplate(kind,subjectId){
  const t=NOTE_TEMPLATES[kind];if(!t)return;
  const n={id:uid(),name:uniqueNoteName(subjectId,t.name),subjectId,body:'',pinned:false,blocks:JSON.parse(JSON.stringify(t.blocks)),tags:[],folder:'',topicId:null,resourceIds:[],history:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  db.notes.push(n);ui.openNote=n.id;save();render();
}

/* ===== Editor de apuntes tipo hoja (Word/FreeNotes, reconstruido) =====
   Método replica-skill (recon -> design -> build -> test -> diff), clean-room:
   se reconstruye la experiencia, nunca código/assets propietarios.
   Datos intactos: body + blocks (schema 6). Edición directa WYSIWYG sobre la
   hoja (contenteditable); al guardar se serializa a marcas seguras conocidas
   (**negrita**, *cursiva*, __subrayado__, ~~tachado~~, ==resaltado==,
   [color=rojo]..[/color], [align=center]..[/align]) y al renderizar todo se
   escapa primero: ningún HTML del usuario llega al DOM. Pegar = texto plano.
   Preferencias de hoja por apunte: localStorage, fuera de respaldos. */
const NOTE_SHEET_KEY='uniso-hoja-apuntes-v1';
const NOTE_COLORS={rojo:'#dc2626',azul:'#2563eb',verde:'#059669',morado:'#7c3aed',naranja:'#ea580c',rosa:'#db2777'};
const NOTE_TINTS=['blanco','crema','rosa','celeste','menta','oscuro'];
const NOTE_FONTS=['sans','serif','mono','manuscrita'];
function noteSheetPrefs(id){
  let all={};try{all=JSON.parse(localStorage.getItem(NOTE_SHEET_KEY)||'{}')}catch(e){}
  const p=all[id]||{};
  return {paper:['blanco','lineas','cuadricula','puntos','cornell'].includes(p.paper)?p.paper:'blanco',
    tint:NOTE_TINTS.includes(p.tint)?p.tint:'blanco',
    fontFamily:NOTE_FONTS.includes(p.fontFamily)?p.fontFamily:'sans',
    leading:[1.4,1.75,2.1].includes(+p.leading)?+p.leading:1.75,
    width:Math.min(1150,Math.max(620,+p.width||900)),
    zoom:Math.min(200,Math.max(50,+p.zoom||100)),
    font:Math.min(22,Math.max(13,+p.font||16))};
}
function noteSheetSet(id,key,val){
  let all={};try{all=JSON.parse(localStorage.getItem(NOTE_SHEET_KEY)||'{}')}catch(e){}
  all[id]=Object.assign(noteSheetPrefs(id),{[key]:val});
  try{localStorage.setItem(NOTE_SHEET_KEY,JSON.stringify(all))}catch(e){}
  render();
}
function noteSheetStep(id,key,delta){
  const p=noteSheetPrefs(id);
  noteSheetSet(id,key,p[key]+delta);
}

/* ===== Diff FreeNotes: objetos flotantes + tinta sobre la hoja =====
   Compatibilidad schema 6: se reutilizan bloques existentes con campos
   opcionales. Imagen = type image + layout; pegatina/forma = type text +
   obj; tinta = type text vacío + ink. Versiones anteriores ignoran los
   campos extra y el contenido de texto sigue intacto. Coordenadas: x/ancho
   como fracción de la hoja, y como px base a 900px de ancho, para que el
   objeto no se mueva al cambiar zoom o tamaño de pantalla. */
let noteTool='text';
let notePen={color:'#111111',width:3};
let noteSelObj=null;
let noteCursor={x:.5,y:220};
let noteInkDrag=null;
let noteObjDrag=null;
const NOTE_STICKERS=['⭐','📌','💡','✅','❗','❓','🔥','🎯','📚','🧠','✏️','🌸','🐾','💜','🩵','🍀','☀️','🌙','⚡','🎨'];
const NOTE_SHAPES=[['rect','Rectángulo'],['circle','Círculo'],['line','Línea'],['arrow','Flecha'],['star','Estrella'],['check','Palomita']];
function noteClamp(v,a,b){v=+v;return Number.isFinite(v)?Math.min(b,Math.max(a,v)):a}
function noteLayout(b){
  const l=(b&&b.layout)||{};
  return {x:noteClamp(l.x,0,.95),y:noteClamp(l.y,0,20000),w:noteClamp(l.w,.06,1)};
}
function noteIsInk(b){return !!(b&&b.type==='text'&&b.ink&&Array.isArray(b.ink.strokes))}
function noteIsObject(b){
  return !!(b&&((b.type==='image'&&b.layout)||(b.type==='text'&&b.obj&&['sticker','shape'].includes(b.obj.kind))));
}
function notePageEl(){return document.querySelector('.sheet-page')}
function noteCursorCapture(){
  try{
    const sel=window.getSelection(),page=notePageEl();
    if(!sel||!sel.rangeCount||!page)return;
    const r=sel.getRangeAt(0).getBoundingClientRect(),pr=page.getBoundingClientRect();
    if(!pr.width||(!r.width&&!r.height&&!r.top))return;
    noteCursor={x:noteClamp((r.left-pr.left)/pr.width,0,1),
      y:noteClamp((r.top-pr.top)/pr.width*900,40,20000)};
  }catch(e){}
}
function noteInsertObject(id,block){
  const n=db.notes.find(x=>x.id===id);if(!n||noteGuardLocked(id))return;
  n.blocks=n.blocks||[];n.blocks.push(block);
  noteSelObj=n.blocks.length-1;n.updatedAt=new Date().toISOString();
  save();render();
}
function noteAddSticker(id,emoji){
  if(!NOTE_STICKERS.includes(emoji))return;
  noteInsertObject(id,{type:'text',text:emoji,
    obj:{kind:'sticker',emoji},
    layout:{x:noteClamp(noteCursor.x-.05,0,.9),y:noteCursor.y,w:.11}});
}
function noteAddShape(id,kind){
  if(!NOTE_SHAPES.some(s=>s[0]===kind))return;
  noteInsertObject(id,{type:'text',text:'',
    obj:{kind:'shape',shape:kind,color:notePen.color},
    layout:{x:noteClamp(noteCursor.x-.11,0,.78),y:noteCursor.y,w:kind==='line'||kind==='arrow'?.34:.22}});
}
function noteShapeSvg(shape,color){
  const c=/^#[0-9a-f]{6}$/i.test(color||'')?color:'#111111';
  const common='fill="none" stroke="'+c+'" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
  if(shape==='circle')return '<svg viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="50" rx="44" ry="40" '+common+'/></svg>';
  if(shape==='line')return '<svg viewBox="0 0 100 40" aria-hidden="true"><path d="M4 30 C30 8 70 34 96 12" '+common+'/></svg>';
  if(shape==='arrow')return '<svg viewBox="0 0 100 60" aria-hidden="true"><path d="M6 48 C38 18 66 42 90 16 M76 12 L92 14 L88 30" '+common+'/></svg>';
  if(shape==='star')return '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 L62 38 L96 39 L69 60 L79 94 L50 74 L21 94 L31 60 L4 39 L38 38 Z" fill="'+c+'" fill-opacity=".22" stroke="'+c+'" stroke-width="4" stroke-linejoin="round"/></svg>';
  if(shape==='check')return '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 55 L40 82 L90 18" '+common+' stroke-width="9"/></svg>';
  return '<svg viewBox="0 0 100 80" aria-hidden="true"><rect x="6" y="8" width="88" height="64" rx="8" fill="'+c+'" fill-opacity=".12" stroke="'+c+'" stroke-width="5"/></svg>';
}
function noteObjectHtml(n,b,j){
  const l=noteLayout(b),sel=noteSelObj===j;
  let inner='';
  if(b.type==='image'){
    const src=(typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'';
    inner='<img alt="Imagen del apunte" draggable="false" src="'+esc(src)+'">';
  }else if(b.obj.kind==='sticker'){
    inner='<span class="sheet-sticker-emoji" aria-hidden="true">'+esc(NOTE_STICKERS.includes(b.obj.emoji)?b.obj.emoji:'⭐')+'</span>';
  }else inner=noteShapeSvg(b.obj.shape,b.obj.color);
  return '<div class="sheet-obj'+(sel?' selected':'')+'" data-obj="'+j+'" role="button" tabindex="0" aria-label="Objeto del apunte" '
    +'style="left:'+(l.x*100)+'%;top:calc('+(l.y/9)+'% * 0 + '+(l.y)+'px * var(--sheet-scale,1));width:'+(l.w*100)+'%" '
    +'onpointerdown="noteObjDown(event,\''+n.id+'\','+j+')" onkeydown="noteObjKey(event,\''+n.id+'\','+j+')">'
    +inner
    +('<button type="button" class="sheet-obj-del" title="Eliminar objeto" aria-label="Eliminar objeto" onpointerdown="event.stopPropagation()" onclick="noteObjDelete(\''+n.id+'\','+j+')">✕</button>'
      +'<span class="sheet-obj-resize" title="Cambiar tamaño" aria-hidden="true" onpointerdown="noteObjResizeDown(event,\''+n.id+'\','+j+')"></span>')
    +'</div>';
}
function noteObjSelect(j){
  noteSelObj=j;
  document.querySelectorAll('.sheet-obj').forEach(el=>el.classList.toggle('selected',+el.dataset.obj===j));
}
function noteObjDown(e,id,j){
  if(noteTool==='pen'||noteTool==='highlight'||noteTool==='eraser')return;
  const el=e.currentTarget,page=notePageEl();if(!page)return;
  e.preventDefault();e.stopPropagation();noteObjSelect(j);
  const n=db.notes.find(x=>x.id===id);if(!n||!n.blocks[j])return;
  const l=noteLayout(n.blocks[j]),pr=page.getBoundingClientRect();
  noteObjDrag={id,j,mode:'move',startX:e.clientX,startY:e.clientY,orig:l,pageW:pr.width};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=noteObjMove;el.onpointerup=noteObjUp;el.onpointercancel=noteObjUp;
}
function noteObjResizeDown(e,id,j){
  e.preventDefault();e.stopPropagation();
  const el=e.currentTarget.closest('.sheet-obj'),page=notePageEl();if(!el||!page)return;
  const n=db.notes.find(x=>x.id===id);if(!n||!n.blocks[j])return;
  noteObjDrag={id,j,mode:'resize',startX:e.clientX,startY:e.clientY,orig:noteLayout(n.blocks[j]),pageW:page.getBoundingClientRect().width};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=noteObjMove;el.onpointerup=noteObjUp;el.onpointercancel=noteObjUp;
}
function noteObjMove(e){
  if(!noteObjDrag)return;
  const d=noteObjDrag,el=document.querySelector('.sheet-obj[data-obj="'+d.j+'"]');if(!el)return;
  const dx=(e.clientX-d.startX)/d.pageW,dy=(e.clientY-d.startY)/d.pageW*900;
  if(d.mode==='move'){
    el.style.left=(noteClamp(d.orig.x+dx,0,.97)*100)+'%';
    el.style.top='calc('+(noteClamp(d.orig.y+dy,0,20000)/9)+'cqw)';
  }else{
    el.style.width=(noteClamp(d.orig.w+dx,.06,1)*100)+'%';
  }
}
function noteObjUp(e){
  if(!noteObjDrag)return;
  const d=noteObjDrag,el=document.querySelector('.sheet-obj[data-obj="'+d.j+'"]');
  const n=db.notes.find(x=>x.id===d.id);
  if(n&&n.blocks[d.j]&&el){
    const dx=(e.clientX-d.startX)/d.pageW,dy=(e.clientY-d.startY)/d.pageW*900;
    if(d.mode==='move')n.blocks[d.j].layout={x:noteClamp(d.orig.x+dx,0,.97),y:noteClamp(d.orig.y+dy,0,20000),w:d.orig.w};
    else n.blocks[d.j].layout={x:d.orig.x,y:d.orig.y,w:noteClamp(d.orig.w+dx,.06,1)};
    n.updatedAt=new Date().toISOString();save();
  }
  noteObjDrag=null;
  if(el){el.onpointermove=null;el.onpointerup=null;el.onpointercancel=null}
}
function noteObjDelete(id,j){
  const n=db.notes.find(x=>x.id===id);if(!n||noteGuardLocked(id))return;
  n.blocks.splice(j,1);noteSelObj=null;n.updatedAt=new Date().toISOString();save();render();
}
function noteObjKey(e,id,j){
  const n=db.notes.find(x=>x.id===id);if(!n||!n.blocks[j])return;
  const l=noteLayout(n.blocks[j]),step=e.shiftKey?.05:.01;let used=true;
  if(e.key==='ArrowLeft')l.x=noteClamp(l.x-step,0,.97);
  else if(e.key==='ArrowRight')l.x=noteClamp(l.x+step,0,.97);
  else if(e.key==='ArrowUp')l.y=noteClamp(l.y-step*900,0,20000);
  else if(e.key==='ArrowDown')l.y=noteClamp(l.y+step*900,0,20000);
  else if(e.key==='+'||e.key==='=')l.w=noteClamp(l.w+.02,.06,1);
  else if(e.key==='-')l.w=noteClamp(l.w-.02,.06,1);
  else if(e.key==='Delete'||e.key==='Backspace'){noteObjDelete(id,j);return}
  else used=false;
  if(used){e.preventDefault();n.blocks[j].layout=l;n.updatedAt=new Date().toISOString();save();render();
    setTimeout(()=>{const el=document.querySelector('.sheet-obj[data-obj="'+j+'"]');if(el)el.focus()},30)}
}
/* Tinta: trazos vectoriales sobre la hoja (dedo/lápiz/mouse). */
function noteInkBlock(n,create){
  n.blocks=n.blocks||[];
  let b=n.blocks.find(noteIsInk);
  if(!b&&create){b={type:'text',text:'',ink:{strokes:[]}};n.blocks.push(b)}
  return b||null;
}
function noteInkDraw(id){
  const page=notePageEl(),cv=document.querySelector('.sheet-ink');if(!page||!cv)return;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  const w=page.clientWidth,h=Math.max(page.scrollHeight,page.clientHeight);
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
  cv.style.width=w+'px';cv.style.height=h+'px';
  const ctx=cv.getContext('2d');ctx.setTransform(dpr*w/900,0,0,dpr*w/900,0,0);
  ctx.clearRect(0,0,900,h/(w/900));ctx.lineCap='round';ctx.lineJoin='round';
  const b=noteInkBlock(n,false);if(!b)return;
  for(const s of b.ink.strokes){
    if(!s.pts||!s.pts.length)continue;
    ctx.strokeStyle=/^#[0-9a-f]{6}$/i.test(s.c||'')?s.c:'#111111';
    ctx.globalAlpha=s.hl?.38:1;ctx.lineWidth=noteClamp(s.w,1,24)*(s.hl?4:1);
    ctx.beginPath();
    s.pts.forEach((pt,i)=>{const x=noteClamp(pt[0],0,1)*900,y=noteClamp(pt[1],0,20000);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    if(s.pts.length===1)ctx.lineTo(s.pts[0][0]*900+.1,s.pts[0][1]+.1);
    ctx.stroke();
  }
  ctx.globalAlpha=1;
}
function noteInkInit(id){
  noteInkDraw(id);
  const page=notePageEl();if(!page||page.dataset.inkObserved)return;
  page.dataset.inkObserved='1';
  if(window.ResizeObserver)new ResizeObserver(()=>noteInkDraw(id)).observe(page);
}
function noteInkPoint(e){
  const page=notePageEl(),r=page.getBoundingClientRect();
  return [noteClamp((e.clientX-r.left)/r.width,0,1),noteClamp((e.clientY-r.top)/r.width*900,0,20000)];
}
function noteInkDown(e,id){
  if(!['pen','highlight','eraser'].includes(noteTool))return;
  const lockedNote=db.notes.find(x=>x.id===id);if(noteLocked(lockedNote))return;
  e.preventDefault();
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const pt=noteInkPoint(e);
  if(noteTool==='eraser'){noteInkErase(id,pt);noteInkDrag={id,erase:true};return}
  const b=noteInkBlock(n,true);
  const stroke={c:noteTool==='highlight'?'#facc15':notePen.color,w:notePen.width,hl:noteTool==='highlight',pts:[pt]};
  b.ink.strokes.push(stroke);if(b.ink.strokes.length>400)b.ink.strokes.splice(0,b.ink.strokes.length-400);
  noteInkDrag={id,stroke};
  e.currentTarget.setPointerCapture&&e.pointerId!=null&&e.currentTarget.setPointerCapture(e.pointerId);
  noteInkDraw(id);
}
function noteInkMove(e,id){
  if(!noteInkDrag||noteInkDrag.id!==id)return;
  e.preventDefault();
  const pt=noteInkPoint(e);
  if(noteInkDrag.erase){noteInkErase(id,pt);return}
  const pts=noteInkDrag.stroke.pts,last=pts[pts.length-1];
  if(Math.hypot((pt[0]-last[0])*900,pt[1]-last[1])<2)return;
  if(pts.length<1200)pts.push(pt);
  noteInkDraw(id);
}
function noteInkUp(id){
  if(!noteInkDrag)return;
  const n=db.notes.find(x=>x.id===id);
  if(n){n.updatedAt=new Date().toISOString();save()}
  noteInkDrag=null;noteInkDraw(id);
}
function noteInkErase(id,pt){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const b=noteInkBlock(n,false);if(!b)return;
  const before=b.ink.strokes.length;
  b.ink.strokes=b.ink.strokes.filter(s=>!(s.pts||[]).some(p=>Math.hypot((p[0]-pt[0])*900,p[1]-pt[1])<26));
  if(b.ink.strokes.length!==before)noteInkDraw(id);
}
function noteInkUndo(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const b=noteInkBlock(n,false);if(!b||!b.ink.strokes.length)return;
  b.ink.strokes.pop();n.updatedAt=new Date().toISOString();save();noteInkDraw(id);
}
function noteInkClear(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const b=noteInkBlock(n,false);if(!b||!b.ink.strokes.length)return;
  if(!confirm('¿Borrar toda la tinta de esta hoja?'))return;
  b.ink.strokes=[];n.updatedAt=new Date().toISOString();save();noteInkDraw(id);
}
function noteSetTool(id,tool){
  if(tool==='highlight'){
    const sel=window.getSelection();
    if(sel&&String(sel).trim()&&noteActiveEditor()&&noteActiveEditor().contains(sel.anchorNode)){
      noteFormat('highlight');tool='text';
    }
  }
  noteTool=tool;
  document.querySelectorAll('.sheet-rail-btn[data-tool]').forEach(el=>el.classList.toggle('active',el.dataset.tool===tool));
  const cv=document.querySelector('.sheet-ink');
  if(cv)cv.classList.toggle('active',['pen','highlight','eraser'].includes(tool));
  const panel=$('notePenPanel');
  if(panel)panel.style.display=['pen','highlight','eraser'].includes(tool)?'flex':'none';
  if(tool==='text'){const el=noteActiveEditor();if(el)el.focus()}
}
function notePenSet(key,val){
  notePen[key]=key==='width'?noteClamp(val,1,12):val;
  document.querySelectorAll('.sheet-pen-dot').forEach(el=>el.classList.toggle('active',el.dataset.color===notePen.color));
}
function noteToggleDarkSheet(id){
  const p=noteSheetPrefs(id);
  noteSheetSet(id,'tint',p.tint==='oscuro'?'blanco':'oscuro');
}

let noteFocusEl=null;
function noteTrackFocus(el){noteFocusEl=el}
function noteActiveEditor(){
  if(noteFocusEl&&document.contains(noteFocusEl))return noteFocusEl;
  return document.querySelector('.sheet-rich');
}
function noteCmd(cmd,val){
  const el=noteActiveEditor();if(!el)return;
  el.focus();
  try{document.execCommand('styleWithCSS',false,true)}catch(e){}
  document.execCommand(cmd,false,val||null);
  noteRichSync(el);
}
function noteFormat(kind){
  if(kind==='bold')return noteCmd('bold');
  if(kind==='italic')return noteCmd('italic');
  if(kind==='underline')return noteCmd('underline');
  if(kind==='strike')return noteCmd('strikeThrough');
  if(kind==='ul')return noteCmd('insertUnorderedList');
  if(kind==='ol')return noteCmd('insertOrderedList');
  if(kind==='highlight')return noteCmd('hiliteColor','#fde68a');
  if(kind.startsWith('color:'))return noteCmd('foreColor',NOTE_COLORS[kind.slice(6)]);
  if(kind.startsWith('align:'))return noteCmd({left:'justifyLeft',center:'justifyCenter',right:'justifyRight',justify:'justifyFull'}[kind.slice(6)]);
  if(kind.startsWith('block:'))return noteCmd('formatBlock',kind.slice(6));
  if(kind==='checklist')return noteInsertChecklist();
  if(kind==='divider')return noteCmd('insertHTML','<hr><p><br></p>');
  if(kind==='link'){
    const url=prompt('Pega el enlace (https://…):');if(!url)return;
    const safe=UniPure.safeUrl(url.trim());
    if(!safe||!safe.startsWith('https://'))return alert('Ese enlace no es válido (solo https).');
    return noteCmd('createLink',safe);
  }
}
function noteInsertText(t){
  const el=noteActiveEditor();if(!el)return;el.focus();
  document.execCommand('insertText',false,t);noteRichSync(el);
}
function noteCheckHtml(done,text){
  return '<p class="sheet-check" data-check="'+(done?'1':'0')+'"><span class="sheet-check-box" contenteditable="false" role="checkbox" aria-checked="'+(done?'true':'false')+'" tabindex="0" title="Marcar tarea" onclick="noteToggleCheck(event,this)" onkeydown="if(event.key===\' \'||event.key===\'Enter\'){event.preventDefault();noteToggleCheck(event,this)}">'+(done?'☑':'☐')+'</span> <span class="sheet-check-text">'+noteInlineHtml(text||'')+'</span></p>';
}
function noteInsertChecklist(){
  const el=noteActiveEditor();if(!el)return;el.focus();
  document.execCommand('insertHTML',false,noteCheckHtml(false,'')+'<p><br></p>');
  noteRichSync(el);
}
function noteToggleCheck(e,box){
  e.preventDefault();e.stopPropagation();
  const row=box.closest('.sheet-check');if(!row)return;
  const done=row.dataset.check!=='1';
  row.dataset.check=done?'1':'0';box.textContent=done?'☑':'☐';
  box.setAttribute('aria-checked',done?'true':'false');
  const editor=row.closest('.sheet-rich');if(editor)noteRichSync(editor);
}
function notePaste(e){
  e.preventDefault();
  const t=(e.clipboardData||window.clipboardData).getData('text/plain');
  document.execCommand('insertText',false,t);
  noteRichSync(e.currentTarget);
}
function noteConvertBlock(id,type){
  const el=noteActiveEditor();
  const j=el&&el.dataset?el.dataset.block:null;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  if(j!=null&&j!==''&&n.blocks&&n.blocks[+j]&&n.blocks[+j].type!=='image'){
    n.blocks[+j].type=type;n.updatedAt=new Date().toISOString();save();render();
    setTimeout(()=>{const t=document.querySelector('[data-block="'+j+'"]');if(t){t.focus();noteTrackFocus(t)}},40);
  }else addDocBlock(id,type);
}
/* --- Serializar el DOM editable a marcas seguras (lista blanca) --- */
function noteColorName(css){
  if(!css)return null;
  const m=String(css).match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  let hex=String(css).trim().toLowerCase();
  if(m)hex='#'+m.slice(1).map(x=>(+x).toString(16).padStart(2,'0')).join('');
  for(const k in NOTE_COLORS)if(NOTE_COLORS[k]===hex)return k;
  return null;
}
function noteSerializeNode(node){
  if(node.nodeType===3)return node.nodeValue;
  if(node.nodeType!==1)return '';
  const tag=node.tagName;
  if(tag==='BR')return '\n';
  if(tag==='HR')return '\n---\n';
  const inner=[...node.childNodes].map(noteSerializeNode).join('');
  if(tag==='STRONG'||tag==='B')return inner.trim()?'**'+inner+'**':inner;
  if(tag==='EM'||tag==='I')return inner.trim()?'*'+inner+'*':inner;
  if(tag==='U')return inner.trim()?'__'+inner+'__':inner;
  if(tag==='S'||tag==='DEL'||tag==='STRIKE')return inner.trim()?'~~'+inner+'~~':inner;
  if(tag==='MARK')return inner.trim()?'=='+inner+'==':inner;
  if(tag==='A'){
    const href=node.getAttribute('href')||'';
    return /^https:\/\//i.test(href)?'['+inner+']('+href+')':inner;
  }
  if(tag==='SPAN'||tag==='FONT'){
    const bg=node.style&&node.style.backgroundColor;
    if(bg&&bg!=='transparent'&&bg!=='rgba(0, 0, 0, 0)')return inner.trim()?'=='+inner+'==':inner;
    const c=noteColorName((node.style&&node.style.color)||node.getAttribute('color'));
    if(c)return inner.trim()?'[color='+c+']'+inner+'[/color]':inner;
    return inner;
  }
  if(tag==='LI'){
    const parent=node.parentElement;
    let prefix='• ';
    if(parent&&parent.tagName==='OL')prefix=([...parent.children].indexOf(node)+1)+'. ';
    return prefix+inner.replace(/\n+$/,'')+'\n';
  }
  if(tag==='UL'||tag==='OL')return inner;
  if(/^H[1-6]$/.test(tag))return '#'.repeat(Math.min(3,+tag[1]))+' '+inner.replace(/\n/g,' ')+'\n';
  if(tag==='P'||tag==='DIV'||tag==='BLOCKQUOTE'){
    if(node.classList&&node.classList.contains('sheet-check')){
      const textEl=node.querySelector('.sheet-check-text');
      const text=(textEl?[...textEl.childNodes].map(noteSerializeNode).join(''):inner)
        .replace(/^[☐☑\s]+/,'').replace(/\n+$/,'');
      return (node.dataset.check==='1'?'☑ ':'☐ ')+text+'\n';
    }
    if(node.classList&&node.classList.contains('sheet-check-box'))return '';
    const rawAlign=(node.style&&node.style.textAlign)||node.getAttribute('align')||'';
    const align=String(rawAlign).toLowerCase().replace('-webkit-','');
    const body=inner.replace(/\n+$/,'');
    if(['center','right','justify'].includes(align)&&body.trim())return '[align='+align+']\n'+body+'\n[/align]\n';
    return body+'\n';
  }
  return inner;
}
function noteSerialize(el){
  return [...el.childNodes].map(noteSerializeNode).join('')
    .replace(/\n{3,}/g,'\n\n').replace(/^\n+/,'').replace(/\n+$/,'');
}
function noteRichSync(el){
  if(!el||!el.classList||!el.classList.contains('sheet-rich'))return;
  const id=el.dataset.note,j=el.dataset.block;
  const val=noteSerialize(el);
  if(j===''||j==null)updateNoteMeta(id,'body',val);else updateBlockText(id,+j,val);
  noteWordCount(id);
}
function noteStripMarks(t){
  return String(t||'').replace(/\[color=\w+\]|\[\/color\]|\[align=\w+\]|\[\/align\]/g,'')
    .replace(/\*\*|__|~~|==/g,'').replace(/(^|[^*])\*([^*]+)\*/g,'$1$2')
    .replace(/\[([^\]]+)\]\(https:\/\/[^)]+\)/g,'$1').replace(/^#{1,3}\s+/gm,'');
}
function noteWordCount(id){
  const el=$('noteWordCount');if(!el)return;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const text=noteStripMarks((n.body||'')+' '+(n.blocks||[]).map(b=>b.text||'').join(' '));
  const words=(text.match(/\S+/g)||[]).length;
  el.textContent=words+' palabras · '+text.trim().length+' caracteres';
}
/* Render seguro: primero esc(), luego marcas de una lista blanca. */
function noteInlineHtml(text){
  let h=esc(text||'');
  h=h.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  h=h.replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g,'$1');
  h=h.replace(/\[color=(rojo|azul|verde|morado|naranja|rosa)\]([\s\S]*?)\[\/color\]/g,(m,c,t)=>'<span style="color:'+NOTE_COLORS[c]+'">'+t+'</span>');
  h=h.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  h=h.replace(/__([^_]+)__/g,'<u>$1</u>');
  h=h.replace(/~~([^~]+)~~/g,'<s>$1</s>');
  h=h.replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>');
  h=h.replace(/==([^=]+)==/g,'<mark>$1</mark>');
  /* Ninguna marca interna debe verse, aunque venga incompleta o repetida. */
  h=h.replace(/\[\/?(?:color|align)(?:=[^\]]*)?\]/g,'');
  return h;
}
function noteTextHtml(text){
  let src=String(text||'').replace(/\r\n?/g,'\n');
  /* Alineación: puede venir repetida por párrafo (Safari/Word), no solo
     envolviendo todo el apunte. Se convierte a div real y jamás se muestra. */
  let alignedHtml='';
  const alignRe=/\[align=(center|right|justify)\]\s*\n?([\s\S]*?)\n?\s*\[\/align\]/g;
  let last=0,m;
  while((m=alignRe.exec(src))){
    alignedHtml+=noteTextHtml(src.slice(last,m.index));
    alignedHtml+='<div class="sheet-aligned" style="text-align:'+m[1]+'">'+noteTextHtml(m[2])+'</div>';
    last=alignRe.lastIndex;
  }
  if(last){
    alignedHtml+=noteTextHtml(src.slice(last));
    return alignedHtml;
  }
  /* Marcas sueltas/incompletas de versiones anteriores: fuera de la vista. */
  src=src.replace(/\[\/?align(?:=[^\]]*)?\]/g,'');
  const lines=src.split('\n');let html='',list=null;
  const close=()=>{if(list){html+='</'+list+'>';list=null}};
  for(const line of lines){
    const ul=line.match(/^\s*[•\-]\s+(.*)$/),ol=line.match(/^\s*\d+\.\s+(.*)$/),h=line.match(/^(#{1,3})\s+(.*)$/);
    const check=line.match(/^\s*(☐|☑)(?:\s*[☐☑])*\s*(.*)$/);
    if(/^\s*---\s*$/.test(line)){close();html+='<hr class="sheet-hr">';continue}
    if(check){close();html+=noteCheckHtml(check[1]==='☑',check[2]);continue}
    if(ul){if(list!=='ul'){close();html+='<ul>';list='ul'}html+='<li>'+noteInlineHtml(ul[1])+'</li>';continue}
    if(ol){if(list!=='ol'){close();html+='<ol>';list='ol'}html+='<li>'+noteInlineHtml(ol[1])+'</li>';continue}
    close();
    if(h){const lv=h[1].length+1;html+='<h'+lv+'>'+noteInlineHtml(h[2])+'</h'+lv+'>'}
    else if(line.trim())html+='<p>'+noteInlineHtml(line)+'</p>';
  }
  close();return html;
}
function noteRichHtml(text){
  return noteTextHtml(text)||'<p><br></p>';
}
function notePreviewHtml(n){
  let html=noteTextHtml(n.body||'');
  (n.blocks||[]).forEach((b,j)=>{
    if(noteIsInk(b)){
      const maxY=Math.max(120,...b.ink.strokes.flatMap(s=>(s.pts||[]).map(pt=>pt[1]+20)));
      html+='<svg viewBox="0 0 900 '+Math.ceil(maxY)+'" style="width:100%;height:auto" aria-label="Tinta del apunte">'
        +b.ink.strokes.map(s=>'<polyline fill="none" stroke="'+(/^#[0-9a-f]{6}$/i.test(s.c||'')?s.c:'#111111')+'" stroke-opacity="'+(s.hl?.38:1)+'" stroke-width="'+(noteClamp(s.w,1,24)*(s.hl?4:1))+'" stroke-linecap="round" stroke-linejoin="round" points="'+(s.pts||[]).map(pt=>(noteClamp(pt[0],0,1)*900)+','+noteClamp(pt[1],0,20000)).join(' ')+'"/>').join('')
        +'</svg>';
    }
    else if(noteIsObject(b)&&b.type==='image')html+='<img alt="Imagen del apunte" src="'+esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')+'" style="width:'+(noteLayout(b).w*100)+'%;max-width:100%;border-radius:10px">';
    else if(noteIsObject(b)&&b.obj.kind==='sticker')html+='<p style="font-size:44px;margin:.2em 0">'+esc(NOTE_STICKERS.includes(b.obj.emoji)?b.obj.emoji:'⭐')+'</p>';
    else if(noteIsObject(b))html+='<div style="width:'+(noteLayout(b).w*100)+'%">'+noteShapeSvg(b.obj.shape,b.obj.color)+'</div>';
    else if(b.type==='h2')html+='<h2>'+noteInlineHtml(b.text)+'</h2>';
    else if(b.type==='code')html+='<pre class="sheet-code"><code>'+esc(b.text)+'</code></pre>';
    else if(b.type==='callout')html+='<blockquote class="sheet-callout">'+noteTextHtml(b.text)+'</blockquote>';
    else if(b.type==='reveal'){
      const open=!!ui.revealed[n.id+'_'+j];
      html+='<div class="b-reveal" onclick="ui.revealed[\''+n.id+'_'+j+'\']=!ui.revealed[\''+n.id+'_'+j+'\'];render()"><span class="eyebrow">'+(open?'Respuesta visible (toca para ocultar)':'Bloque de repaso (toca para revelar)')+'</span><div style="'+(open?'':'filter:blur(5px);user-select:none')+'">'+noteTextHtml(b.text)+'</div></div>';
    }
    else if(b.type==='image')html+='<img alt="Imagen del apunte" src="'+esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')+'" style="max-width:100%;border-radius:10px">';
    else html+=noteTextHtml(b.text||'');
  });
  return html||'<p class="meta">Documento vacío</p>';
}
/* --- Dibujo a mano (FreeNotes): canvas -> bloque imagen --- */
let noteDrawState=null;
function noteDrawOpen(id){
  const box=$('noteDrawBox');if(!box)return;
  box.style.display='flex';
  const cv=$('noteDrawCanvas');
  const w=Math.min(900,window.innerWidth-48),h=Math.min(560,window.innerHeight-220);
  if(cv.width!==w||cv.height!==h){
    cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);
    ctx.lineCap='round';ctx.lineJoin='round';
  }
  noteDrawState={id,drawing:false,last:null};
}
function noteDrawClose(){const box=$('noteDrawBox');if(box)box.style.display='none';noteDrawState=null}
function noteDrawClear(){
  const cv=$('noteDrawCanvas');if(!cv)return;
  const ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cv.width,cv.height);
}
function noteDrawSave(){
  const cv=$('noteDrawCanvas');if(!cv||!noteDrawState)return;
  const n=db.notes.find(x=>x.id===noteDrawState.id);if(!n)return;
  n.blocks=n.blocks||[];n.blocks.push({type:'image',src:cv.toDataURL('image/png'),layout:{x:.14,y:noteCursor.y,w:.72}});noteSelObj=n.blocks.length-1;
  noteDrawClose();save();render();
}
function noteDrawPoint(e){
  const cv=$('noteDrawCanvas'),r=cv.getBoundingClientRect();
  return {x:(e.clientX-r.left)*cv.width/r.width,y:(e.clientY-r.top)*cv.height/r.height};
}
function noteDrawDown(e){
  if(!noteDrawState)return;e.preventDefault();
  noteDrawState.drawing=true;noteDrawState.last=noteDrawPoint(e);
  noteDrawMove(e);
}
function noteDrawMove(e){
  if(!noteDrawState||!noteDrawState.drawing)return;
  const cv=$('noteDrawCanvas'),ctx=cv.getContext('2d'),p=noteDrawPoint(e);
  const eraser=$('noteDrawEraser')&&$('noteDrawEraser').checked;
  ctx.strokeStyle=eraser?'#ffffff':($('noteDrawColor')?$('noteDrawColor').value:'#111111');
  ctx.lineWidth=eraser?22:+($('noteDrawWidth')?$('noteDrawWidth').value:3);
  ctx.beginPath();ctx.moveTo(noteDrawState.last.x,noteDrawState.last.y);
  ctx.lineTo(p.x,p.y);ctx.stroke();
  noteDrawState.last=p;
}
function noteDrawUp(){if(noteDrawState)noteDrawState.drawing=false}
function noteFloatImage(id,j){
  const n=db.notes.find(x=>x.id===id);if(!n||!n.blocks[j])return;
  n.blocks[j].layout={x:.29,y:noteCursor.y,w:.42};noteSelObj=j;
  n.updatedAt=new Date().toISOString();save();render();
}
function noteDocumentView(n,s){
  const prefs=noteSheetPrefs(n.id);
  const rich=(j,text,cls,ph)=>`<div class="sheet-rich ${cls||''}" contenteditable="${n.locked?'false':'true'}" role="textbox" aria-multiline="true"
    data-note="${n.id}" data-block="${j}" data-placeholder="${ph||''}" data-no-i18n
    onfocus="noteTrackFocus(this);noteCursorCapture()" onkeyup="noteCursorCapture()" onclick="noteCursorCapture()"
    oninput="noteRichSync(this)" onpaste="notePaste(event)">${noteRichHtml(text)}</div>`;
  const blocksHtml=(n.blocks||[]).map((b,j)=>{
    if(noteIsObject(b)||noteIsInk(b))return '';
    const tools=`<div class="doc-block-tools">
      <button class="small ghost" title="Subir" onclick="moveBlock('${n.id}',${j},-1)">↑</button>
      <button class="small ghost" title="Bajar" onclick="moveBlock('${n.id}',${j},1)">↓</button>
      ${b.type==='image'?`<button class="small ghost" title="Flotar sobre la hoja" onclick="noteFloatImage('${n.id}',${j})">Flotar</button>`:''}
      <button class="small ghost danger" title="Quitar bloque" onclick="delBlock('${n.id}',${j})">✕</button>
    </div>`;
    if(b.type==='h2')return `<div class="doc-block">${tools}<div class="sheet-rich b-h2" contenteditable="${n.locked?'false':'true'}" role="textbox"
      data-note="${n.id}" data-block="${j}" data-placeholder="Subtítulo…" data-no-i18n
      onfocus="noteTrackFocus(this);noteCursorCapture()" onkeyup="noteCursorCapture()" onclick="noteCursorCapture()"
      oninput="noteRichSync(this)" onpaste="notePaste(event)"
      onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}">${noteInlineHtml(b.text)}</div></div>`;
    if(b.type==='code')return `<div class="doc-block">${tools}<textarea class="b-code" spellcheck="false" ${n.locked?'readonly':''} data-block="${j}"
      onfocus="noteTrackFocus(this)" oninput="updateBlockText('${n.id}',${j},this.value)" placeholder="// Código o fórmula…">${esc(b.text)}</textarea></div>`;
    if(b.type==='callout')return `<div class="doc-block">${tools}<div class="b-callout">${rich(j,b.text,'b-text','Nota destacada…')}</div></div>`;
    if(b.type==='reveal'){
      const open=!!ui.revealed[n.id+'_'+j];
      return `<div class="doc-block">${tools}
        <div class="b-reveal sheet-reveal">
          <button type="button" class="eyebrow sheet-reveal-btn" onclick="ui.revealed['${n.id}_${j}']=!ui.revealed['${n.id}_${j}'];render()">${open?'Respuesta visible (toca para ocultar)':'Bloque de repaso (toca para revelar)'}</button>
          <div class="${open?'':'sheet-blur'}">${rich(j,b.text,'b-text','Definición o respuesta…')}</div>
        </div></div>`;
    }
    if(b.type==='image')return `<div class="doc-block">${tools}<img alt="Imagen del apunte" src="${esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')}" style="max-width:100%;border-radius:10px;border:1px solid var(--border)"></div>`;
    return `<div class="doc-block">${tools}${rich(j,b.text,'b-text','Escribe aquí…')}</div>`;
  }).join('');
  const objectsHtml=(n.blocks||[]).map((b,j)=>noteIsObject(b)?noteObjectHtml(n,b,j):'').join('');
  const tb=(label,title,fn)=>`<button type="button" class="sheet-tool" title="${title}" aria-label="${title}" onmousedown="event.preventDefault()" onclick="${fn}">${label}</button>`;
  const rail=(tool,icon,title)=>`<button type="button" class="sheet-rail-btn ${noteTool===tool?'active':''}" data-tool="${tool}" title="${title}" aria-label="${title}" onclick="noteSetTool('${n.id}','${tool}')">${icon}</button>`;
  const sel=(label,key,opts)=>`<label class="sheet-ctl sheet-ctl-stack"><span>${label}</span>
    <select onchange="noteSheetSet('${n.id}','${key}',this.value)">
      ${opts.map(([v,l])=>`<option value="${v}" ${String(prefs[key])===String(v)?'selected':''}>${l}</option>`).join('')}
    </select></label>`;
  setTimeout(()=>{noteWordCount(n.id);noteInkInit(n.id)},40);
  return `<div class="doc-shell sheet-shell ${n.locked?'note-locked':''}">
    <div class="sheet-pillbar" role="toolbar" aria-label="Herramientas de apunte">
      <button class="sheet-pill-btn" title="Volver" aria-label="Volver" onclick="ui.openNote=null;render()">←</button>
      <span class="sheet-pill-title">${esc(s.name)}</span>
      <span class="sheet-pill-sep"></span>
      ${tb('↩','Deshacer',"noteCmd('undo')")}
      ${tb('↪','Rehacer',"noteCmd('redo')")}
      <button type="button" class="sheet-tool" title="Añadir texto" aria-label="Añadir texto" onclick="addDocBlock('${n.id}','text')">＋</button>
      <label class="sheet-ctl sheet-zoom-ctl"><span>Zoom</span>
        <select aria-label="Zoom" onchange="noteSheetSet('${n.id}','zoom',+this.value)">
          ${[50,75,100,125,150,200].map(z=>`<option value="${z}" ${prefs.zoom===z?'selected':''}>${z}%</option>`).join('')}
        </select></label>
      <span class="meta sheet-saved">${n.locked?'🔒 Bloqueado':'Guardado automático'}</span>
      <span class="meta sheet-count" id="noteWordCount"></span>
      <button type="button" class="small primary sheet-export-btn" title="Exportar apunte" aria-label="Exportar apunte" onclick="openNoteExport('${n.id}')">⇪ Exportar</button>
      <button class="small sheet-pin" onclick="togglePin('${n.id}')">${n.pinned?'Fijado':'Fijar'}</button>
      <span class="sheet-menu">
        <button type="button" class="small sheet-menu-btn" title="Menú del apunte" aria-label="Menú del apunte" aria-haspopup="true" aria-expanded="false" onclick="noteMenuToggle(event,this)">··· Menú</button>
        <div class="sheet-menu-panel" hidden role="menu" aria-label="Menú del apunte">
          ${noteMenuHtml(n,s)}
          ${f4NoteMetaHtml(n,s)}
        </div>
      </span>
    </div>

    <div class="sheet-formatbar" role="toolbar" aria-label="Formato del apunte">
      ${tb('Título','Título',"noteFormat('block:H2')")}
      ${tb('Subtítulo','Subtítulo',"noteFormat('block:H3')")}
      ${tb('Párrafo','Párrafo',"noteFormat('block:P')")}
      <span class="sheet-sep"></span>
      ${tb('<b>B</b>','Negrita',"noteFormat('bold')")}
      ${tb('<i>I</i>','Cursiva',"noteFormat('italic')")}
      ${tb('<u>U</u>','Subrayado',"noteFormat('underline')")}
      ${tb('<s>S</s>','Tachado',"noteFormat('strike')")}
      ${tb('<span class="sheet-hl">A</span>','Resaltado',"noteFormat('highlight')")}
      ${Object.keys(NOTE_COLORS).map(c=>`<button type="button" class="sheet-tool sheet-dot" title="Color ${c}" aria-label="Color ${c}" style="--dot:${NOTE_COLORS[c]}" onmousedown="event.preventDefault()" onclick="noteFormat('color:${c}')"></button>`).join('')}
      <span class="sheet-sep"></span>
      ${tb('•≡','Lista con viñetas',"noteFormat('ul')")}
      ${tb('1≡','Lista numerada',"noteFormat('ol')")}
      ${tb('☐','Lista de tareas',"noteFormat('checklist')")}
      ${tb('⇤','Alinear a la izquierda',"noteFormat('align:left')")}
      ${tb('⇔','Centrar',"noteFormat('align:center')")}
      ${tb('⇥','Alinear a la derecha',"noteFormat('align:right')")}
      ${tb('☰','Justificar',"noteFormat('align:justify')")}
      <span class="sheet-sep"></span>
      ${tb('🔗','Enlace',"noteFormat('link')")}
      ${tb('―','Separador',"noteFormat('divider')")}
      ${tb('&lt;/&gt;','Código',`noteConvertBlock('${n.id}','code')`)}
      ${tb('Nota','Nota destacada',`noteConvertBlock('${n.id}','callout')`)}
      ${tb('Repaso','Repaso oculto',`addRevealBlock('${n.id}')`)}
    </div>

    <div class="sheet-stage">
      <nav class="sheet-rail" aria-label="Herramientas de apunte">
        ${rail('text','<span class="sheet-rail-txt">T</span>','Texto')}
        ${rail('pen','✎','Lápiz')}
        ${rail('highlight','<span class="sheet-rail-marker"></span>','Resaltado')}
        ${rail('eraser','⌫','Borrador')}
        <span class="sheet-rail-sep"></span>
        <label class="sheet-rail-btn" title="Insertar imagen" aria-label="Insertar imagen">▧<input type="file" accept="image/*" hidden onchange="addImage('${n.id}',this)"></label>
        <details class="sheet-rail-pop">
          <summary class="sheet-rail-btn" title="Añadir pegatina" aria-label="Añadir pegatina">☺</summary>
          <div class="sheet-rail-panel sheet-sticker-grid">
            ${NOTE_STICKERS.map(e=>`<button type="button" class="sheet-tool" onclick="noteAddSticker('${n.id}','${e}')">${e}</button>`).join('')}
          </div>
        </details>
        <details class="sheet-rail-pop">
          <summary class="sheet-rail-btn" title="Añadir forma" aria-label="Añadir forma">△</summary>
          <div class="sheet-rail-panel sheet-shape-grid">
            ${NOTE_SHAPES.map(([k,l])=>`<button type="button" class="sheet-shape-btn" title="${l}" aria-label="${l}" onclick="noteAddShape('${n.id}','${k}')">${noteShapeSvg(k,notePen.color)}<span>${l}</span></button>`).join('')}
          </div>
        </details>
        <details class="sheet-rail-pop">
          <summary class="sheet-rail-btn" title="Ajustes de hoja" aria-label="Ajustes de hoja">▤</summary>
          <div class="sheet-rail-panel sheet-paper-panel">
            ${sel('Hoja','width',[[680,'Estrecha'],[794,'A4'],[816,'Carta'],[900,'Ancha'],[1050,'Extra ancha']])}
            ${sel('Papel','paper',[['blanco','Blanco'],['lineas','Líneas'],['cuadricula','Cuadrícula'],['puntos','Puntos'],['cornell','Cornell']])}
            ${sel('Color de hoja','tint',[['blanco','Blanco'],['crema','Crema'],['rosa','Rosa'],['celeste','Celeste'],['menta','Menta'],['oscuro','Oscuro']])}
            ${sel('Letra','fontFamily',[['sans','Sans'],['serif','Serif'],['mono','Mono'],['manuscrita','Manuscrita']])}
            ${sel('Interlineado','leading',[[1.4,'Compacto'],[1.75,'Normal'],[2.1,'Amplio']])}
            <label class="sheet-ctl sheet-ctl-stack"><span>Ancho</span>
              <input type="range" min="620" max="1150" step="10" value="${prefs.width}" onchange="noteSheetSet('${n.id}','width',+this.value)"></label>
            <span class="sheet-ctl"><span>Tamaño</span>
              <button type="button" class="sheet-tool" title="Letra más chica" onclick="noteSheetStep('${n.id}','font',-1)">A−</button>
              <button type="button" class="sheet-tool" title="Letra más grande" onclick="noteSheetStep('${n.id}','font',1)">A+</button></span>
          </div>
        </details>
        <button type="button" class="sheet-rail-btn ${prefs.tint==='oscuro'?'active':''}" title="Modo oscuro de hoja" aria-label="Modo oscuro de hoja" onclick="noteToggleDarkSheet('${n.id}')">◐</button>
      </nav>

      <div id="notePenPanel" class="sheet-pen-panel" style="display:${['pen','highlight','eraser'].includes(noteTool)?'flex':'none'}">
        ${['#111111','#dc2626','#2563eb','#059669','#7c3aed','#ea580c','#db2777'].map(c=>`<button type="button" class="sheet-pen-dot ${notePen.color===c?'active':''}" data-color="${c}" title="Color de lápiz" aria-label="Color de lápiz" style="--dot:${c}" onclick="notePenSet('color','${c}')"></button>`).join('')}
        <label class="sheet-ctl"><span>Grosor</span><input type="range" min="1" max="12" value="${notePen.width}" oninput="notePenSet('width',+this.value)"></label>
        <button type="button" class="small" onclick="noteInkUndo('${n.id}')">Deshacer trazo</button>
        <button type="button" class="small danger" onclick="noteInkClear('${n.id}')">Borrar tinta</button>
      </div>

      <div class="sheet-scroll">
        <div class="sheet-scroll-inner">
          <article class="doc-page sheet-page paper-${prefs.paper} tint-${prefs.tint} font-${prefs.fontFamily}" style="--sheet-w:${prefs.width}px;--sheet-zoom:${prefs.zoom/100};--sheet-font:${Math.round(prefs.font*prefs.zoom/100)}px;--sheet-leading:${prefs.leading}">
            <div class="sheet-content">
              <input id="docTitleInp" class="doc-title-input" data-no-i18n ${n.locked?'readonly':''} value="${esc(n.name)}" placeholder="Título del apunte" onfocus="noteTrackFocus(this)" oninput="updateNoteMeta('${n.id}','name',this.value)">
              ${rich('',n.body||'','doc-body-input','Empieza a escribir tu apunte…')}
              <div class="doc-blocks">${blocksHtml}</div>
            </div>
            <div class="sheet-objects">${objectsHtml}</div>
            <canvas class="sheet-ink ${['pen','highlight','eraser'].includes(noteTool)?'active':''}" aria-label="Capa de dibujo"
              onpointerdown="noteInkDown(event,'${n.id}')" onpointermove="noteInkMove(event,'${n.id}')"
              onpointerup="noteInkUp('${n.id}')" onpointercancel="noteInkUp('${n.id}')"></canvas>
          </article>
        </div>
      </div>
    </div>
  </div>`;
}

let noteSaveDebounce=null;
function updateNoteMeta(id,field,val){
  const n=db.notes.find(x=>x.id===id);if(!n||n.locked)return;
  if(field==='name'&&val.trim()){
    const dup=dupOf(db.notes,val,'name',x=>x.subjectId===n.subjectId,id);
    if(dup){alert('Ya existe un apunte con ese nombre en esta materia: «'+dup.name+'». No se guardó el cambio.');
      const inp=$('docTitleInp');if(inp)inp.value=n.name;return}
  }
  if(n[field]!==val)f4MaybeSnapshot(n); /* historial ligero: versión anterior, máx. cada 5 min */
  n[field]=val;n.updatedAt=new Date().toISOString();
  clearTimeout(noteSaveDebounce);noteSaveDebounce=setTimeout(save,350);
}
function updateBlockText(id,j,val){
  const n=db.notes.find(x=>x.id===id);if(!n||n.locked||!n.blocks[j])return;
  if(n.blocks[j].text!==val)f4MaybeSnapshot(n);
  n.blocks[j].text=val;n.updatedAt=new Date().toISOString();
  clearTimeout(noteSaveDebounce);noteSaveDebounce=setTimeout(save,350);
}
function addDocBlock(id,type){
  const n=db.notes.find(x=>x.id===id);if(!n||noteGuardLocked(id))return;
  n.blocks=n.blocks||[];n.blocks.push({type,text:''});save();render();
}
function addRevealBlock(id){
  const text=prompt('Escribe la definición o respuesta que quedará oculta para repasar:');
  if(!text||!text.trim())return;
  const n=db.notes.find(x=>x.id===id);n.blocks=n.blocks||[];n.blocks.push({type:'reveal',text:text.trim()});save();render();
}
function addImage(id,inp){
  const f=inp.files[0];if(!f)return;
  const img=new Image();
  img.onload=()=>{
    const scale=Math.min(1,900/img.width),c=document.createElement('canvas');
    c.width=img.width*scale;c.height=img.height*scale;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const n=db.notes.find(x=>x.id===id);n.blocks=n.blocks||[];
    n.blocks.push({type:'image',src:c.toDataURL('image/jpeg',.78),layout:{x:noteClamp(noteCursor.x-.21,0,.58),y:noteCursor.y,w:.42}});noteSelObj=n.blocks.length-1;
    URL.revokeObjectURL(img.src);save();render();
  };
  img.src=URL.createObjectURL(f);
}
function moveBlock(id,j,d){const b=db.notes.find(x=>x.id===id).blocks,k=j+d;if(k<0||k>=b.length)return;[b[j],b[k]]=[b[k],b[j]];save();render()}
function delBlock(id,j){db.notes.find(x=>x.id===id).blocks.splice(j,1);save();render()}
function togglePin(id){const n=db.notes.find(x=>x.id===id);n.pinned=!n.pinned;save();render()}

function noteMarkdown(n){
  const clean=t=>String(t||'').replace(/\[color=\w+\]|\[\/color\]|\[align=\w+\]|\[\/align\]/g,'');
  let md='# '+n.name+'\n\n'+clean(n.body);
  (n.blocks||[]).forEach(b=>{
    if(b.type==='h2')md+='\n\n## '+(b.text||'');
    else if(b.type==='code')md+='\n\n```\n'+(b.text||'')+'\n```';
    else if(b.type==='callout')md+='\n\n> '+(b.text||'');
    else if(b.type==='reveal')md+='\n\n**Repaso:** '+(b.text||'');
    else if(noteIsInk(b))md+='';
    else if(noteIsObject(b)&&b.obj&&b.obj.kind==='sticker')md+='\n\n'+(NOTE_STICKERS.includes(b.obj.emoji)?b.obj.emoji:'');
    else if(noteIsObject(b))md+='';
    else if(b.type==='image')md+='\n\n![Imagen]('+b.src+')';
    else if(b.text)md+='\n\n'+clean(b.text);
  });
  return md.trim()+'\n';
}
async function copyNoteMd(id){
  const n=db.notes.find(x=>x.id===id);
  try{await navigator.clipboard.writeText(noteMarkdown(n));alert('Markdown copiado.')}
  catch(e){prompt('Copia tu apunte:',noteMarkdown(n))}
}
function downloadNoteMd(id){
  const n=db.notes.find(x=>x.id===id);const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([noteMarkdown(n)],{type:'text/markdown'}));
  a.download=(n.name||'apunte').replace(/[^\wáéíóúñ ]/gi,'')+'.md';a.click();
}
function printNote(id){
  const n=db.notes.find(x=>x.id===id);
  const w=window.open('','_blank');if(!w)return alert('Permite ventanas emergentes para imprimir.');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(n.name)}</title>
    <style>body{font-family:-apple-system,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111;line-height:1.6}h1{margin-bottom:16px}mark{background:#fde68a}pre{background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto}blockquote{border-left:3px solid #111;padding-left:12px;margin:12px 0}img{max-width:100%}</style></head>
    <body><h1>${esc(n.name)}</h1>${notePreviewHtml(n)}</body></html>`);
  w.document.close();w.focus();w.print();
}

/* ===== Exportación + menú premium (FreeNotes, clean-room) =====
   Diálogo Exportar archivo: PDF limpio (ventana de impresión vectorial),
   PDF de imagen e Imagen PNG (lienzo), archivo propio .uniso (JSON).
   La hoja exportada no lleva interfaz: papel, texto, imágenes, stickers,
   formas y tinta en su lugar. Toggles: fondo, tinta/anotaciones,
   cinta/repaso (cubierto o visible) y enlaces. */
let noteExportId=null;
function noteLocked(n){return !!(n&&n.locked)}
function noteGuardLocked(id){
  const n=db.notes.find(x=>x.id===id);
  if(noteLocked(n)){alert('Este apunte está bloqueado. Desbloquéalo desde el menú ··· para editarlo.');return true}
  return false;
}
function noteExportOpts(){
  const g=id=>{const el=$(id);return el?el.checked:true};
  return {bg:g('nxBg'),ink:g('nxInk'),tape:g('nxTape'),links:g('nxLinks')};
}
function noteExportFlowHtml(n,opts){
  let html=noteTextHtml(n.body||'');
  (n.blocks||[]).forEach(b=>{
    if(noteIsInk(b)||noteIsObject(b))return;
    if(b.type==='h2')html+='<h2>'+noteInlineHtml(b.text)+'</h2>';
    else if(b.type==='code')html+='<pre class="nx-code"><code>'+esc(b.text)+'</code></pre>';
    else if(b.type==='callout')html+='<blockquote class="nx-callout">'+noteTextHtml(b.text)+'</blockquote>';
    else if(b.type==='reveal')html+='<div class="nx-reveal"><span class="nx-reveal-tag">Repaso</span><div class="'+(opts.tape?'nx-covered':'')+'">'+noteTextHtml(b.text)+'</div></div>';
    else if(b.type==='image')html+='<img alt="Imagen del apunte" src="'+esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')+'" style="max-width:100%;border-radius:10px">';
    else html+=noteTextHtml(b.text||'');
  });
  if(!opts.links)html=html.replace(/<a [^>]*>([\s\S]*?)<\/a>/g,'$1');
  return html;
}
function noteExportObjectsHtml(n,opts){
  return (n.blocks||[]).filter(b=>noteIsObject(b)).map(b=>{
    const l=noteLayout(b);
    if(b.obj&&b.obj.kind==='shape'&&!opts.ink)return '';
    let inner='';
    if(b.type==='image')inner='<img alt="" src="'+esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')+'" style="display:block;width:100%;height:auto;border-radius:10px">';
    else if(b.obj.kind==='sticker')inner='<span style="display:block;text-align:center;line-height:1.1;font-size:'+Math.round(l.w*900*.8)+'px">'+esc(NOTE_STICKERS.includes(b.obj.emoji)?b.obj.emoji:'⭐')+'</span>';
    else inner=noteShapeSvg(b.obj.shape,b.obj.color);
    return '<div style="position:absolute;left:'+(l.x*100)+'%;top:'+l.y+'px;width:'+(l.w*100)+'%">'+inner+'</div>';
  }).join('');
}
function noteExportInkSvg(n,height){
  const b=(n.blocks||[]).find(noteIsInk);
  if(!b||!b.ink.strokes.length)return '';
  return '<svg viewBox="0 0 900 '+height+'" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none">'
    +b.ink.strokes.map(s=>'<polyline fill="none" stroke="'+(/^#[0-9a-f]{6}$/i.test(s.c||'')?s.c:'#111111')+'" stroke-opacity="'+(s.hl?.38:1)+'" stroke-width="'+(noteClamp(s.w,1,24)*(s.hl?4:1))+'" stroke-linecap="round" stroke-linejoin="round" points="'+(s.pts||[]).map(pt=>(noteClamp(pt[0],0,1)*900)+','+noteClamp(pt[1],0,20000)).join(' ')+'"/>').join('')
    +'</svg>';
}
function noteExportHeight(n){
  let h=1100;
  (n.blocks||[]).forEach(b=>{
    if(noteIsObject(b))h=Math.max(h,noteLayout(b).y+320);
    if(noteIsInk(b))b.ink.strokes.forEach(s=>(s.pts||[]).forEach(pt=>{h=Math.max(h,pt[1]+90)}));
  });
  const chars=((n.body||'')+(n.blocks||[]).map(b=>b.text||'').join('')).length;
  return Math.min(20000,Math.max(h,420+Math.ceil(chars/72)*30));
}
const NOTE_TINT_BG={blanco:'#ffffff',crema:'#fff8e7',rosa:'#fff1f5',celeste:'#eff7ff',menta:'#effbf3',oscuro:'#171a21'};
function noteExportPageHtml(n,opts){
  const p=noteSheetPrefs(n.id),height=noteExportHeight(n);
  const dark=opts.bg&&p.tint==='oscuro';
  const bgColor=opts.bg?(NOTE_TINT_BG[p.tint]||'#ffffff'):'#ffffff';
  const inkColor=dark?'#e8eaf0':'#17181c';
  const line=dark?'rgba(232,234,240,.22)':'rgba(23,24,28,.16)';
  let paperCss='';
  if(opts.bg&&p.paper==='lineas')paperCss='background-image:repeating-linear-gradient(transparent,transparent 27px,'+line+' 27px,'+line+' 28px);background-position:0 96px;';
  if(opts.bg&&p.paper==='cuadricula')paperCss='background-image:linear-gradient('+line+' 1px,transparent 1px),linear-gradient(90deg,'+line+' 1px,transparent 1px);background-size:28px 28px;';
  if(opts.bg&&p.paper==='puntos')paperCss='background-image:radial-gradient('+(dark?'rgba(232,234,240,.35)':'rgba(23,24,28,.28)')+' 1.4px,transparent 1.5px);background-size:26px 26px;';
  if(opts.bg&&p.paper==='cornell')paperCss='background-image:linear-gradient(90deg,transparent calc(28% - 1px),rgba(220,38,38,.45) calc(28% - 1px),rgba(220,38,38,.45) 28%,transparent 28%),linear-gradient(transparent calc(100% - 18% - 1px),rgba(220,38,38,.45) calc(100% - 18% - 1px),rgba(220,38,38,.45) calc(100% - 18%),transparent calc(100% - 18%)),repeating-linear-gradient(transparent,transparent 27px,'+line+' 27px,'+line+' 28px);background-position:0 0,0 0,0 96px;';
  const font={sans:"-apple-system,'Segoe UI',Roboto,sans-serif",serif:"Georgia,'Times New Roman',serif",mono:"ui-monospace,Menlo,monospace",manuscrita:"'Segoe Print','Bradley Hand','Comic Sans MS',cursive"}[p.fontFamily];
  return '<div class="nx-page" style="position:relative;width:900px;min-height:'+height+'px;box-sizing:border-box;padding:56px 72px;background-color:'+bgColor+';color:'+inkColor+';font-family:'+font+';font-size:'+p.font+'px;line-height:'+p.leading+';'+paperCss+'">'
    +'<style>.nx-page h1{font-size:2em;margin:0 0 .6em;line-height:1.15}.nx-page p{margin:.55em 0}.nx-page ul,.nx-page ol{margin:.5em 0 .5em 1.4em}.nx-page mark{background:#fde68a;color:#111;border-radius:4px;padding:0 3px}.nx-page a{color:#2563eb}.nx-code{background:'+(dark?'#22262f':'#f4f4f5')+';border:1px solid '+(dark?'#343a46':'#e4e4e7')+';border-radius:10px;padding:14px;overflow:auto;font-size:.88em;white-space:pre-wrap}.nx-callout{border-left:4px solid #111;padding-left:14px;margin:14px 0}.nx-reveal{border:1.5px dashed '+(dark?'#4b5563':'#a1a1aa')+';border-radius:12px;padding:12px 16px;margin:14px 0}.nx-reveal-tag{font-size:.72em;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.65}.nx-covered{filter:blur(6px)}.sheet-check{display:flex;gap:.45em;margin:.35em 0}.sheet-check[data-check="1"] .sheet-check-text{text-decoration:line-through;opacity:.65}.sheet-hr{border:none;border-top:2px solid '+(dark?'#343a46':'#e4e4e7')+';margin:1.2em 0}</style>'
    +'<h1>'+esc(n.name)+'</h1>'
    +noteExportFlowHtml(n,opts)
    +noteExportObjectsHtml(n,opts)
    +(opts.ink?noteExportInkSvg(n,height):'')
    +'</div>';
}
function noteExportFileName(name,ext){
  const clean=String(name||'apunte').trim().replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').slice(0,80)||'apunte';
  return clean+'.'+ext;
}
function noteDownloadBlob(blob,filename){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
async function noteExportCanvas(n,opts){
  const page=noteExportPageHtml(n,opts),height=noteExportHeight(n);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+height+'"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">'+page+'</div></foreignObject></svg>';
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const img=new Image();
    await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});
    const scale=2,c=document.createElement('canvas');
    c.width=900*scale;c.height=height*scale;
    const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(img,0,0,c.width,c.height);
    return c;
  }finally{URL.revokeObjectURL(url)}
}
function noteCanvasBlob(canvas,type,q){
  return new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(new Error('canvas')),'image/'+type,q));
}
async function noteExportPdfImage(n,opts,filename){
  const canvas=await noteExportCanvas(n,opts);
  const jpg=new Uint8Array(await (await noteCanvasBlob(canvas,'jpeg',.92)).arrayBuffer());
  const pw=595,ph=Math.round(pw*canvas.height/canvas.width);
  const enc=s=>new TextEncoder().encode(s);
  const parts=[];let len=0;const offsets=[];
  const push=b=>{parts.push(b);len+=b.length};
  const obj=(num,body)=>{offsets[num]=len;push(enc(num+' 0 obj\n'));push(typeof body==='string'?enc(body):body);push(enc('\nendobj\n'))};
  push(enc('%PDF-1.4\n'));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4]=len;
  push(enc('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n'));
  push(jpg);push(enc('\nendstream\nendobj\n'));
  const content='q '+pw+' 0 0 '+ph+' 0 0 cm /Im1 Do Q';
  obj(5,'<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream');
  const xref=len;
  let tail='xref\n0 6\n0000000000 65535 f \n';
  for(let i=1;i<=5;i++)tail+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
  tail+='trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  push(enc(tail));
  noteDownloadBlob(new Blob(parts,{type:'application/pdf'}),filename);
}
function openNoteExport(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  noteExportId=id;
  const dlg=$('noteExportDlg');if(!dlg)return;
  $('nxName').value=n.name||'Apunte sin título';
  const first=dlg.querySelector('input[name="nxFmt"][value="pdf"]');
  if(first)first.checked=true;
  noteExportFmtHint();
  if(!dlg.open)dlg.showModal();
}
function noteExportFmtHint(){
  const fmt=(document.querySelector('input[name="nxFmt"]:checked')||{}).value||'pdf';
  const hints={pdf:'PDF limpio y nítido, sin interfaz. Se abre la ventana de imprimir: elige «Guardar como PDF».',
    pdfimg:'PDF de imagen: la hoja tal cual se ve, en una sola página.',
    png:'Imagen PNG de la hoja completa, sin interfaz.',
    uniso:'Archivo propio de UniSO con el apunte completo y su hoja.'};
  const el=$('nxHint');if(el)el.textContent=hints[fmt]||'';
  document.querySelectorAll('.nx-fmt').forEach(c=>c.classList.toggle('on',c.querySelector('input').checked));
}
async function doNoteExport(){
  const n=db.notes.find(x=>x.id===noteExportId);if(!n)return;
  const fmt=(document.querySelector('input[name="nxFmt"]:checked')||{}).value||'pdf';
  const name=($('nxName').value||n.name||'apunte').trim()||'apunte';
  const opts=noteExportOpts();
  const dlg=$('noteExportDlg');
  try{
    if(fmt==='pdf'){
      const w=window.open('','_blank');
      if(!w)return alert('Permite ventanas emergentes para exportar el PDF.');
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(name)+'</title>'
        +'<style>@page{size:A4;margin:12mm}body{margin:0;background:#e8e8ea;display:flex;justify-content:center}.nx-page{box-shadow:0 4px 24px rgba(0,0,0,.18)}@media print{body{background:#fff}.nx-page{box-shadow:none;width:100%!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>'
        +noteExportPageHtml(n,opts)+'</body></html>');
      w.document.close();w.focus();
      setTimeout(()=>{try{w.print()}catch(e){}},350);
    }else if(fmt==='png'){
      noteDownloadBlob(await noteCanvasBlob(await noteExportCanvas(n,opts),'png'),noteExportFileName(name,'png'));
    }else if(fmt==='pdfimg'){
      await noteExportPdfImage(n,opts,noteExportFileName(name,'pdf'));
    }else{
      const payload={app:'UniSO',kind:'apunte',version:1,schema:6,exportedAt:new Date().toISOString(),
        note:JSON.parse(JSON.stringify(n)),sheet:noteSheetPrefs(n.id)};
      noteDownloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),noteExportFileName(name,'uniso'));
    }
    if(dlg&&dlg.open)dlg.close();
  }catch(e){
    alert('No se pudo exportar así (puede ser una imagen externa bloqueada). Prueba con PDF limpio.');
  }
}
function noteOpenWindow(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const w=window.open('','_blank');
  if(!w)return alert('Permite ventanas emergentes para abrir el apunte en una ventana nueva.');
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(n.name)+'</title>'
    +'<style>body{margin:0;background:#26262a;display:flex;justify-content:center;padding:28px 12px}.nx-page{border-radius:10px;box-shadow:0 24px 60px rgba(0,0,0,.45);max-width:100%}</style></head><body>'
    +noteExportPageHtml(n,{bg:true,ink:true,tape:true,links:true})+'</body></html>');
  w.document.close();w.focus();
}
/* --- Menú premium del apunte ---
   Panel fijo calculado desde el botón: dentro de la píldora (overflow-x)
   un panel absoluto quedaba recortado y el menú "no servía". */
function noteMenuClose(){
  document.querySelectorAll('.sheet-menu-panel:not([hidden])').forEach(p=>{p.hidden=true});
  document.querySelectorAll('.sheet-menu-btn[aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));
}
function noteMenuToggle(ev,btn){
  ev.stopPropagation();
  const panel=btn.parentElement.querySelector('.sheet-menu-panel');
  const open=panel.hidden;
  noteMenuClose();
  if(!open)return;
  const r=btn.getBoundingClientRect();
  panel.hidden=false;
  panel.style.top=Math.round(r.bottom+8)+'px';
  panel.style.right=Math.max(8,Math.round(innerWidth-r.right))+'px';
  panel.style.maxHeight=Math.max(220,innerHeight-r.bottom-24)+'px';
  btn.setAttribute('aria-expanded','true');
}
if(!window.__noteMenuBound){window.__noteMenuBound=true;
  document.addEventListener('click',e=>{
    const p=e.target.closest&&e.target.closest('.sheet-menu-panel');
    if(p){if(e.target.closest('button,a,label'))setTimeout(noteMenuClose,0);return}
    if(!(e.target.closest&&e.target.closest('.sheet-menu-btn')))noteMenuClose();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')noteMenuClose()});
  addEventListener('resize',noteMenuClose);
}
function noteMenuHtml(n,s){
  const item=(icon,label,fn,cls)=>'<button type="button" class="nx-menu-item '+(cls||'')+'" onclick="'+fn+'"><span aria-hidden="true">'+icon+'</span>'+label+'</button>';
  const subjects=db.subjects.slice().sort((a,b)=>(a.sem-b.sem)||a.name.localeCompare(b.name));
  const semName=num=>{const sm=db.semesters.find(x=>x.n===num);return sm?sm.name:('Semestre '+num)};
  return '<nav class="nx-menu" aria-label="Menú del apunte">'
    +item('✎','Renombrar',"noteRename('"+n.id+"')")
    +item('⧉','Copiar',"noteDuplicate('"+n.id+"')")
    +'<details class="nx-menu-sub"><summary class="nx-menu-item"><span aria-hidden="true">➜</span>Mover a…</summary>'
    +'<div class="nx-move"><label class="meta">Materia<select id="nxMoveSubject-'+n.id+'">'
    +subjects.map(x=>'<option value="'+x.id+'" '+(x.id===n.subjectId?'selected':'')+'>'+esc(x.name)+' · '+esc(semName(x.sem))+'</option>').join('')
    +'</select></label><label class="meta">Carpeta<input id="nxMoveFolder-'+n.id+'" value="'+esc(n.folder||'')+'" placeholder="Ej. Unidad 1"></label>'
    +'<button type="button" class="small primary" onclick="noteMove(\''+n.id+'\')">Mover apunte</button></div></details>'
    +item('▦','Abrir en ventana nueva',"noteOpenWindow('"+n.id+"')")
    +item('⇪','Exportar…',"openNoteExport('"+n.id+"')")
    +item(n.locked?'🔓':'🔒',n.locked?'Desbloquear apunte':'Bloquear apunte',"noteToggleLock('"+n.id+"')")
    +'<details class="nx-menu-sub"><summary class="nx-menu-item"><span aria-hidden="true">↺</span>Restaurar versión anterior</summary>'
    +'<div class="nx-move">'+((n.history||[]).length
      ?(n.history||[]).map((h,i)=>'<div class="backup-row"><span>'+esc(new Date(h.at).toLocaleString(appLocale()))+' · '+esc(h.name||'Sin título')+'</span><button type="button" class="small" onclick="f4RestoreNoteVersion(\''+n.id+'\','+i+')">Restaurar</button></div>').join('')
      :'<p class="meta">Sin versiones guardadas todavía.</p>')
    +'</div></details>'
    +'<details class="nx-menu-sub"><summary class="nx-menu-item"><span aria-hidden="true">▤</span>Cambiar plantilla</summary>'
    +'<div class="nx-templates">'
    +[['blanco','Blanco'],['lineas','Líneas'],['cuadricula','Cuadrícula'],['puntos','Puntos'],['cornell','Cornell']]
      .map(([v,l])=>'<button type="button" class="nx-template '+(noteSheetPrefs(n.id).paper===v?'on':'')+'" onclick="noteSheetSet(\''+n.id+'\',\'paper\',\''+v+'\')"><span class="nx-template-paper paper-'+v+'" aria-hidden="true"></span>'+l+'</button>').join('')
    +'</div></details>'
    +'<div class="nx-menu-sep"></div>'
    +item('⧉','Copiar MD',"copyNoteMd('"+n.id+"')")
    +item('↓','Descargar .md',"downloadNoteMd('"+n.id+"')")
    +item('⎙','Imprimir',"printNote('"+n.id+"')")
    +'<div class="nx-menu-sep"></div>'
    +item('🗑','Borrar',"noteDelete('"+n.id+"')",'danger')
    +'</nav>';
}
function noteRename(id){
  if(noteGuardLocked(id))return;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const name=prompt('Nombre del apunte:',n.name);
  if(name==null)return;
  const clean=name.trim().slice(0,200);
  if(!clean)return alert('Escribe un nombre para el apunte.');
  const dup=dupOf(db.notes,clean,'name',x=>x.subjectId===n.subjectId,id);
  if(dup)return alert('Ya existe un apunte con ese nombre en esta materia: «'+dup.name+'».');
  f4MaybeSnapshot(n);n.name=clean;n.updatedAt=new Date().toISOString();save();render();
}
function noteDuplicate(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const copy=JSON.parse(JSON.stringify(n));
  copy.id=uid();copy.name=uniqueNoteName(n.subjectId,(n.name||'Apunte')+' copia');
  copy.history=[];copy.locked=false;copy.pinned=false;
  copy.createdAt=new Date().toISOString();copy.updatedAt=copy.createdAt;
  db.notes.push(copy);
  try{
    let all=JSON.parse(localStorage.getItem(NOTE_SHEET_KEY)||'{}');
    if(all[id]){all[copy.id]=all[id];localStorage.setItem(NOTE_SHEET_KEY,JSON.stringify(all))}
  }catch(e){}
  ui.openNote=copy.id;save();render();window.scrollTo(0,0);
}
function noteMove(id){
  if(noteGuardLocked(id))return;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const target=$('nxMoveSubject-'+id).value;
  const folder=$('nxMoveFolder-'+id).value.trim().slice(0,80);
  if(!db.subjects.some(x=>x.id===target))return alert('Elige una materia válida.');
  if(target!==n.subjectId){
    n.name=uniqueNoteName(target,n.name);
    n.subjectId=target;n.topicId=null;n.resourceIds=[];
  }
  n.folder=folder;n.updatedAt=new Date().toISOString();
  view={page:'subject',subjectId:target,tab:'apuntes'};ui.openNote=id;
  save();render();window.scrollTo(0,0);
}
function noteToggleLock(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  n.locked=!n.locked;n.updatedAt=new Date().toISOString();save();render();
}
function noteDelete(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  if(!confirm('¿Borrar el apunte «'+n.name+'»? No se puede deshacer.'))return;
  db.notes=db.notes.filter(x=>x.id!==id);
  if(ui.openNote===id)ui.openNote=null;
  save();render();
}

/* Resources */
const ytId=u=>{if(!UniPure.safeUrl(u))return null;const m=String(u||'').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/);return m?m[1]:null};
function resourceKind(url){
  const u=UniPure.safeUrl(url);if(!u)return'link';
  if(ytId(u))return'youtube';
  let path='';try{path=new URL(u).pathname.toLowerCase()}catch(e){}
  if(/\.pdf$/.test(path))return'pdf';
  if(/\.(mp4|webm|mov|m4v)$/.test(path))return'video';
  if(/\.(png|jpe?g|gif|webp|svg|avif)$/.test(path))return'image';
  if(/scribd\.com\/document\/\d+/.test(u))return'scribd';
  if(/\.(docx?|pptx?|xlsx?|odt|ods|odp)$/.test(path))return'doc';
  return'link';
}
function resourceEmbedUrl(url){
  const u=UniPure.safeUrl(url),k=resourceKind(u);
  if(k==='youtube')return'https://www.youtube-nocookie.com/embed/'+ytId(u)+'?rel=0';
  if(k==='scribd'){const m=u.match(/scribd\.com\/document\/(\d+)/);return'https://es.scribd.com/embeds/'+m[1]+'/content'}
  if(k==='doc')return'https://docs.google.com/viewer?url='+encodeURIComponent(u)+'&embedded=true';
  return u&&u.startsWith('https://')?u:'';
}
function openResourceViewer(name,url){
  const u=UniPure.safeUrl(url);if(!u)return alert('Ese enlace no es válido (solo http/https).');
  const k=resourceKind(u),body=$('resBody'),note=$('resNote');
  $('resTitle').textContent=name||'Recurso';
  $('resExternal').href=u;
  $('resExternal').textContent=k==='youtube'?'Abrir en YouTube ↗':'Abrir fuera ↗';
  note.style.display='none';note.textContent='';
  if(k==='youtube'&&location.protocol==='file:'){
    /* file:// no manda referer válido y YouTube responde Error 153:
       visor propio con miniatura grande + botón, nunca el error feo. */
    const id=ytId(u);
    body.innerHTML=`<div class="res-fallback">
      <a class="res-thumb" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="Ver video en YouTube">
        <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" onerror="this.style.display='none'">
        <span class="res-play"><span>▶</span></span>
      </a>
      <strong style="font-size:17px;max-width:760px">${esc(name||'Video de YouTube')}</strong>
      <a class="primary f4-linkbtn" style="padding:10px 18px;font-size:14px" href="${esc(u)}" target="_blank" rel="noopener noreferrer">▶ Ver video</a>
    </div>`;
  }else if(k==='youtube'){
    body.innerHTML=`<iframe title="${esc(name||'Video')}" src="${esc(resourceEmbedUrl(u))}" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
  }else if(k==='pdf'){
    body.innerHTML=u.startsWith('https://')?`<iframe class="pdf" title="${esc(name||'PDF')}" src="${esc(u)}#toolbar=1&navpanes=0" sandbox="allow-scripts allow-same-origin" referrerpolicy="strict-origin-when-cross-origin"></iframe>`:`<div class="res-fallback"><strong>${esc(name||'PDF')}</strong><p class="meta">Este enlace no es https, así que no se abre dentro de UniSO por seguridad.</p><a class="primary f4-linkbtn" style="padding:10px 18px;font-size:14px" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Abrir fuera ↗</a></div>`;
    note.style.display='';note.textContent='Si el PDF no carga dentro, usa «Abrir fuera ↗».';
  }else if(k==='video'){
    body.innerHTML=`<video controls playsinline preload="metadata" src="${esc(u)}"></video>`;
  }else if(k==='image'){
    body.innerHTML=`<div class="res-fallback"><img src="${esc(u)}" alt="${esc(name||'Imagen')}" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:10px"></div>`;
  }else{
    body.innerHTML=resourceEmbedUrl(u)?`<iframe title="${esc(name||'Recurso')}" src="${esc(resourceEmbedUrl(u))}" sandbox="allow-scripts allow-same-origin allow-popups" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`:`<div class="res-fallback"><strong>${esc(name||'Recurso')}</strong><p class="meta">Este enlace no es https, así que no se abre dentro de UniSO por seguridad.</p><a class="primary f4-linkbtn" style="padding:10px 18px;font-size:14px" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Abrir fuera ↗</a></div>`;
    note.style.display='';note.textContent='Si la página no se deja ver dentro de UniSO, usa «Abrir fuera ↗».';
  }
  const dlg=$('resourceDlg');if(!dlg.open)dlg.showModal();
}
function openResource(id){
  const r=db.resources.find(x=>x.id===id);if(r)openResourceViewer(r.name,r.url);
}
function closeResourceViewer(){
  const dlg=$('resourceDlg');$('resBody').innerHTML='';if(dlg.open)dlg.close();
}
function resourceItem(r){
  const k=resourceKind(r.url);
  const label={youtube:'▶ Ver video',pdf:'Ver PDF',video:'▶ Ver video',image:'Ver imagen',scribd:'Ver documento',doc:'Ver documento',link:'Ver aquí'}[k];
  return `<div class="item">
    <div style="flex:1;min-width:220px">
      <strong>${esc(r.name)}</strong>
      <div class="meta">${esc(r.topic||'General')}${r.note?' · '+esc(r.note):''}</div>
      <div class="row" style="margin-top:8px">
        <button class="small primary" onclick="openResource('${r.id}')">${label}</button>
        <a href="${esc(UniPure.safeUrl(r.url)||'#')}" target="_blank" rel="noopener noreferrer" class="small f4-linkbtn">Abrir fuera ↗</a>
      </div>
    </div>
    <button class="icon-btn ghost danger" aria-label="Eliminar recurso" onclick="removeItem('resources','${r.id}')">✕</button>
  </div>`;
}
function addResource(subjectId){
  const raw=$('rUrl').value.trim(),name=$('rName').value.trim();
  const url=UniPure.safeUrl(raw);
  if(!url)return alert('Pega un enlace válido que empiece con http:// o https:// (no se aceptan otros esquemas).');
  if(name.length>200)return alert('El título es demasiado largo.');
  const finalName=name||(ytId(url)?'Video de YouTube':'Recurso');
  if(dupBlock(dupOf(db.resources,finalName,'name',x=>x.subjectId===subjectId),'un recurso',()=>focusExistingItem('resources',dupOf(db.resources,finalName,'name',x=>x.subjectId===subjectId).id)))return;
  if(db.resources.some(x=>x.subjectId===subjectId&&x.url===url))return alert('Ese enlace ya está guardado en esta materia. No se duplicó.');
  db.resources.push({id:uid(),subjectId,name:finalName,url,topic:$('rTopic').value.trim().slice(0,120),note:$('rNote').value.trim().slice(0,300)});
  save();render();
}

/* CRUD */
function addSemester(){
  const n=Math.max(...db.semesters.map(s=>s.n))+1;
  const names={3:'Tercer Semestre',4:'Cuarto Semestre',5:'Quinto Semestre',6:'Sexto Semestre',7:'Séptimo Semestre',8:'Octavo Semestre',9:'Noveno Semestre',10:'Décimo Semestre'};
  db.semesters.push({n,name:names[n]||('Semestre '+n)});db.sem=n;save();toggleDrawer(false);goHome();
}
function renameSemester(){
  const s=curSemObj();const name=prompt('Nombre del semestre:',s.name);
  if(name&&name.trim()){if(name.trim().length>80)return alert('Nombre demasiado largo.');if(dupBlock(dupOf(db.semesters,name.trim(),'name',null,s.n),'un semestre'))return;s.name=name.trim();save();render()}
}
function deleteSemester(){
  const s=curSemObj();
  if(db.semesters.length===1)return alert('No puedes eliminar el único semestre.');
  if(!confirm('¿Eliminar "'+s.name+'" con todas sus materias y registros?'))return;
  const ids=db.subjects.filter(x=>x.sem===db.sem).map(x=>x.id);
  db.subjects=db.subjects.filter(x=>x.sem!==db.sem);
  ['tasks','exams','notes','classes','grades','resources','events','syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'].forEach(k=>db[k]=(db[k]||[]).filter(x=>!ids.includes(x.subjectId)));
  db.semesters=db.semesters.filter(x=>x.n!==db.sem);db.sem=db.semesters[0].n;
  save();toggleDrawer(false);goHome();
}

let editingSubject=null;
function openSubjectDlg(id){
  editingSubject=id||null;const s=subj(id);
  $('dlgTitle').textContent=s?(isActividad(s)?'Editar actividad complementaria':'Editar materia'):'Nueva materia / actividad';
  $('sKind').value=s&&isActividad(s)?'actividad':'materia';
  $('sName').value=s?s.name:'';$('sProf').value=s?s.prof||'':'';
  $('sCredits').value=s?s.credits||'':'';$('sState').value=s?s.state:'Cursando';
  $('sEmoji').value=s?s.emoji||'':'';$('subjectDlg').showModal();
}
function saveSubject(){
  const name=$('sName').value.trim();
  const creditsRaw=$('sCredits').value;
  const kind=$('sKind').value==='actividad'?'actividad':'materia';
  const data={id:editingSubject||uid(),name,prof:kind==='actividad'?'':$('sProf').value.trim(),
    credits:creditsRaw===''?'':Number(creditsRaw),state:$('sState').value,kind,
    emoji:$('sEmoji').value.trim().slice(0,4),sem:editingSubject?subj(editingSubject).sem:db.sem};
  if(kind==='actividad')data.comp=editingSubject?compOf(subj(editingSubject)):{type:'',hours:0,creditsDone:0,targetCredits:5,constancias:[],avisos:[],notes:''};
  const err=UniPure.subjectError(data,db.subjects);
  if(err){
    const dup=dupOf(db.subjects,name,'name',x=>x.sem===data.sem,editingSubject);
    if(dup&&/Ya existe/.test(err)){dupBlock(dup,'una materia o actividad',()=>focusExistingSubject(dup.id));return}
    return alert(err);
  }
  if(editingSubject)Object.assign(subj(editingSubject),data);
  else db.subjects.push(data);
  $('subjectDlg').close();save();render();
}
function deleteSubject(id){
  const s=subj(id);
  if(!confirm('¿Eliminar "'+s.name+'" y todo su contenido?'))return;
  db.subjects=db.subjects.filter(x=>x.id!==id);
  ['tasks','exams','notes','classes','grades','resources','events','syllabusUnits','topics','flashcards','questions','mockExams','projects','concepts'].forEach(k=>db[k]=(db[k]||[]).filter(x=>x.subjectId!==id));
  save();goSubjects();
}

function addTask(subjectId){
  const name=$('tName').value.trim();if(!name)return alert('Escribe el nombre de la tarea.');
  if(name.length>200)return alert('Nombre demasiado largo.');
  const date=$('tDate').value;
  if(date&&!UniPure.isValidDateStr(date))return alert('La fecha no es válida.');
  {const dup=dupOf(db.tasks,name,'name',x=>x.subjectId===subjectId);
   if(dupBlock(dup,'una tarea',()=>focusExistingItem('tasks',dup.id)))return}
  db.tasks.push({id:uid(),name,subjectId,date,pri:$('tPri').value,done:false,checklist:[],createdAt:new Date().toISOString()});
  save();render();
}
function addExam(subjectId){
  const name=$('eName').value.trim();if(!name)return alert('Escribe el nombre del examen.');
  if(name.length>200)return alert('Nombre demasiado largo.');
  const date=$('eDate').value;
  if(date&&!UniPure.isValidDateStr(date))return alert('La fecha no es válida. Sin fecha se guarda, pero no cuenta como próximo.');
  {const dup=dupOf(db.exams,name,'name',x=>x.subjectId===subjectId);
   if(dupBlock(dup,'un examen',()=>focusExistingItem('exams',dup.id)))return}
  db.exams.push({id:uid(),name,subjectId,date,checklist:[],createdAt:new Date().toISOString()});
  save();render();
}
function addClass(subjectId){
  const candidate={id:ui.editClassId||uid(),subjectId,day:$('hDay').value,start:$('hStart').value,end:$('hEnd').value,room:$('hRoom').value.trim()};
  const semOf=c=>{const s=subj(c.subjectId);return s?s.sem:null};
  const res=UniPure.findClash(candidate,db.classes.filter(c=>c.id!==candidate.id),semOf);
  if(res.error){if(typeof v22Toast==='function')v22Toast(res.error);return}
  if(res.clash){if(typeof v22Toast==='function')v22Toast('Choque de horario: se cruza con '+subName(res.clash.subjectId)+' el '+res.clash.day+' '+res.clash.start+'–'+res.clash.end+'. Ajusta las horas.');return}
  if(ui.editClassId){const i=db.classes.findIndex(c=>c.id===ui.editClassId);if(i>=0)db.classes[i]=candidate;else db.classes.push(candidate);ui.editClassId=null}else db.classes.push(candidate);
  save();render();
  if(typeof v22Toast==='function')v22Toast('Clase guardada.');
}
let editingGrade=null,gradeDlgSubject=null;
function openGradeDlg(subjectId){
  gradeDlgSubject=subjectId;editingGrade=null;
  const used=new Set(db.grades.filter(g=>g.subjectId===subjectId).map(g=>Number(g.unit)));
  let u=1;while(used.has(u))u++;
  $('gradeDlgTitle').textContent='Nueva unidad';
  $('gdUnit').value=u;$('gdName').value='';$('gdValue').value='';$('gdError').textContent='';
  $('gdDelete').style.display='none';
  const dlg=$('gradeDlg');if(!dlg.open)dlg.showModal();
  setTimeout(()=>$('gdValue').focus(),40);
}
function editGrade(id){
  const g=db.grades.find(x=>x.id===id);if(!g)return;
  editingGrade=id;gradeDlgSubject=g.subjectId;
  $('gradeDlgTitle').textContent='Editar calificación · Unidad '+g.unit;
  $('gdUnit').value=g.unit;$('gdName').value=g.name||'';$('gdValue').value=g.value;$('gdError').textContent='';
  $('gdDelete').style.display='';
  const dlg=$('gradeDlg');if(!dlg.open)dlg.showModal();
  setTimeout(()=>$('gdValue').focus(),40);
}
function saveGradeDlg(){
  const existing=editingGrade?db.grades.find(x=>x.id===editingGrade):null;
  const unit=$('gdUnit').value===''?'':Number($('gdUnit').value);
  const cand={...(existing||{id:uid(),subjectId:gradeDlgSubject,createdAt:new Date().toISOString()}),
    unit,name:$('gdName').value.trim()||('Unidad '+unit),
    value:$('gdValue').value===''?'':Number($('gdValue').value)};
  const err=UniPure.gradeError(cand,db.grades.filter(x=>x.subjectId===cand.subjectId));
  if(err){$('gdError').textContent=err;return}
  if(existing)Object.assign(existing,cand);else db.grades.push(cand);
  $('gradeDlg').close();editingGrade=null;save();render();
  if(typeof v22Toast==='function')v22Toast(existing?'Unidad actualizada.':'Unidad registrada.');
}
function deleteGradeFromDlg(){
  const g=db.grades.find(x=>x.id===editingGrade);if(!g)return;
  const undo=typeof v22UndoSnapshot==='function'?v22UndoSnapshot():null;
  db.grades=db.grades.filter(x=>x.id!==g.id);
  $('gradeDlg').close();editingGrade=null;save();render();
  if(typeof v22Toast==='function')v22Toast('Unidad '+g.unit+' eliminada.',undo?{actionLabel:'Deshacer',actionFn:undo}:{});
}
function toggleTask(id){const t=db.tasks.find(x=>x.id===id);t.done=!t.done;save();render()}
function removeItem(kind,id){if(!confirm('¿Eliminar este elemento?'))return;db[kind]=db[kind].filter(x=>x.id!==id);save();render()}

let editingItem=null;
function openEdit(kind,id){
  const x=db[kind].find(y=>y.id===id);if(!x||!inSem(x))return;editingItem={kind,id};
  $('iTitle').textContent=kind==='tasks'?'Editar tarea':'Editar examen';
  $('iName').value=x.name;$('iDate').value=x.date||'';
  $('iPri').value=x.pri||'Media';$('iPriWrap').style.display=kind==='tasks'?'':'none';
  $('iSubject').innerHTML=subjectOptions(x.subjectId);$('itemDlg').showModal();
}
function saveEdit(){
  const x=db[editingItem.kind].find(y=>y.id===editingItem.id);
  const name=$('iName').value.trim();if(!name)return alert('Escribe un nombre.');
  if(name.length>200)return alert('Nombre demasiado largo.');
  const date=$('iDate').value;
  if(date&&!UniPure.isValidDateStr(date))return alert('La fecha no es válida.');
  if(!$('iSubject').value)return alert('Elige una materia.');
  {const dup=dupOf(db[editingItem.kind],name,'name',y=>y.subjectId===$('iSubject').value,x.id);
   if(dupBlock(dup,editingItem.kind==='tasks'?'una tarea':'un examen',()=>focusExistingItem(editingItem.kind,dup.id)))return}
  x.name=name;x.date=date;x.subjectId=$('iSubject').value;
  if(editingItem.kind==='tasks')x.pri=$('iPri').value;
  $('itemDlg').close();save();render();
}


