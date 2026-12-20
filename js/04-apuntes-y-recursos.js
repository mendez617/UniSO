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
  return {paper:['blanco','lineas','cuadricula','puntos'].includes(p.paper)?p.paper:'blanco',
    tint:NOTE_TINTS.includes(p.tint)?p.tint:'blanco',
    fontFamily:NOTE_FONTS.includes(p.fontFamily)?p.fontFamily:'sans',
    leading:[1.4,1.75,2.1].includes(+p.leading)?+p.leading:1.75,
    width:Math.min(1150,Math.max(620,+p.width||900)),
    zoom:Math.min(140,Math.max(75,+p.zoom||100)),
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
    if(b.type==='h2')html+='<h2>'+noteInlineHtml(b.text)+'</h2>';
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
  n.blocks=n.blocks||[];n.blocks.push({type:'image',src:cv.toDataURL('image/png')});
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
function noteDocumentView(n,s){
  const prefs=noteSheetPrefs(n.id);
  const rich=(j,text,cls,ph)=>`<div class="sheet-rich ${cls||''}" contenteditable="true" role="textbox" aria-multiline="true"
    data-note="${n.id}" data-block="${j}" data-placeholder="${ph||''}" data-no-i18n
    onfocus="noteTrackFocus(this)" oninput="noteRichSync(this)" onpaste="notePaste(event)">${noteRichHtml(text)}</div>`;
  const blocksHtml=(n.blocks||[]).map((b,j)=>{
    const tools=`<div class="doc-block-tools">
      <button class="small ghost" title="Subir" onclick="moveBlock('${n.id}',${j},-1)">↑</button>
      <button class="small ghost" title="Bajar" onclick="moveBlock('${n.id}',${j},1)">↓</button>
      <button class="small ghost danger" title="Quitar bloque" onclick="delBlock('${n.id}',${j})">✕</button>
    </div>`;
    if(b.type==='h2')return `<div class="doc-block">${tools}<div class="sheet-rich b-h2" contenteditable="true" role="textbox"
      data-note="${n.id}" data-block="${j}" data-placeholder="Subtítulo…" data-no-i18n
      onfocus="noteTrackFocus(this)" oninput="noteRichSync(this)" onpaste="notePaste(event)"
      onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}">${noteInlineHtml(b.text)}</div></div>`;
    if(b.type==='code')return `<div class="doc-block">${tools}<textarea class="b-code" spellcheck="false" data-block="${j}"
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
  const tb=(label,title,fn)=>`<button type="button" class="sheet-tool" title="${title}" aria-label="${title}" onmousedown="event.preventDefault()" onclick="${fn}">${label}</button>`;
  const sel=(label,key,opts)=>`<label class="sheet-ctl"><span>${label}</span>
    <select onchange="noteSheetSet('${n.id}','${key}',this.value)">
      ${opts.map(([v,l])=>`<option value="${v}" ${String(prefs[key])===String(v)?'selected':''}>${l}</option>`).join('')}
    </select></label>`;
  setTimeout(()=>noteWordCount(n.id),30);
  return `<div class="doc-shell sheet-shell">
    <div class="doc-toolbar sheet-topbar">
      <button class="ghost small" onclick="ui.openNote=null;render()">← ${esc(s.name)}</button>
      <span class="meta sheet-saved">Guardado automático</span>
      <span class="meta" id="noteWordCount"></span>
      <div class="row">
        <button class="small" onclick="togglePin('${n.id}')">${n.pinned?'Fijado':'Fijar'}</button>
        <details class="sheet-menu">
          <summary class="small sheet-menu-btn" title="Más opciones" aria-label="Más opciones">···</summary>
          <div class="sheet-menu-panel">
            <div class="row" style="margin-bottom:10px">
              <button class="small" onclick="copyNoteMd('${n.id}')">Copiar MD</button>
              <button class="small" onclick="downloadNoteMd('${n.id}')">Descargar .md</button>
              <button class="small" onclick="printNote('${n.id}')">Imprimir</button>
            </div>
            ${f4NoteMetaHtml(n,s)}
          </div>
        </details>
      </div>
    </div>

    <div class="sheet-toolbar" role="toolbar" aria-label="Formato del apunte">
      <div class="sheet-row sheet-row-format">
      ${tb('↩','Deshacer',"noteCmd('undo')")}
      ${tb('↪','Rehacer',"noteCmd('redo')")}
      <span class="sheet-sep"></span>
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
      <label class="sheet-tool sheet-img" title="Imagen">Imagen<input type="file" accept="image/*" hidden onchange="addImage('${n.id}',this)"></label>
      ${tb('✎','Dibujar',`noteDrawOpen('${n.id}')`)}
      <details class="sheet-menu sheet-stickers">
        <summary class="sheet-tool" title="Pegatinas" aria-label="Pegatinas">☺</summary>
        <div class="sheet-sticker-panel">${['⭐','📌','💡','✅','❗','❓','🔥','🎯','📚','🧠','✏️','🌸','🐾','💜','🩵','🍀'].map(e=>`<button type="button" class="sheet-tool" onmousedown="event.preventDefault()" onclick="noteInsertText('${e} ')">${e}</button>`).join('')}</div>
      </details>
      </div>
      <div class="sheet-row sheet-row-sheet">
      ${sel('Hoja','width',[[680,'Estrecha'],[794,'A4'],[816,'Carta'],[900,'Ancha'],[1050,'Extra ancha']])}
      ${sel('Papel','paper',[['blanco','Blanco'],['lineas','Líneas'],['cuadricula','Cuadrícula'],['puntos','Puntos']])}
      ${sel('Color de hoja','tint',[['blanco','Blanco'],['crema','Crema'],['rosa','Rosa'],['celeste','Celeste'],['menta','Menta'],['oscuro','Oscuro']])}
      ${sel('Letra','fontFamily',[['sans','Sans'],['serif','Serif'],['mono','Mono'],['manuscrita','Manuscrita']])}
      ${sel('Interlineado','leading',[[1.4,'Compacto'],[1.75,'Normal'],[2.1,'Amplio']])}
      <label class="sheet-ctl"><span>Ancho</span>
        <input type="range" min="620" max="1150" step="10" value="${prefs.width}" onchange="noteSheetSet('${n.id}','width',+this.value)"></label>
      <span class="sheet-ctl"><span>Zoom</span>
        <button type="button" class="sheet-tool" title="Alejar" onclick="noteSheetStep('${n.id}','zoom',-10)">−</button>
        <span class="meta">${prefs.zoom}%</span>
        <button type="button" class="sheet-tool" title="Acercar" onclick="noteSheetStep('${n.id}','zoom',10)">+</button></span>
      <span class="sheet-ctl"><span>Tamaño</span>
        <button type="button" class="sheet-tool" title="Letra más chica" onclick="noteSheetStep('${n.id}','font',-1)">A−</button>
        <button type="button" class="sheet-tool" title="Letra más grande" onclick="noteSheetStep('${n.id}','font',1)">A+</button></span>
      </div>
    </div>

    <div class="sheet-scroll">
    <article class="doc-page sheet-page paper-${prefs.paper} tint-${prefs.tint} font-${prefs.fontFamily}" style="--sheet-w:${prefs.width}px;--sheet-font:${Math.round(prefs.font*prefs.zoom/100)}px;--sheet-leading:${prefs.leading}">
      <input id="docTitleInp" class="doc-title-input" data-no-i18n value="${esc(n.name)}" placeholder="Título del apunte" onfocus="noteTrackFocus(this)" oninput="updateNoteMeta('${n.id}','name',this.value)">
      ${rich('',n.body||'','doc-body-input','Empieza a escribir tu apunte…')}
      <div class="doc-blocks">${blocksHtml}</div>
    </article>
    </div>

    <div id="noteDrawBox" class="sheet-draw" style="display:none">
      <div class="sheet-draw-panel">
        <div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:10px">
          <strong>Dibujar</strong>
          <label class="sheet-ctl"><span>Lápiz</span><input type="color" id="noteDrawColor" value="#111111"></label>
          <label class="sheet-ctl"><span>Grosor</span><input type="range" id="noteDrawWidth" min="1" max="12" value="3"></label>
          <label class="sheet-ctl"><input type="checkbox" id="noteDrawEraser"><span>Borrador</span></label>
          <button class="small" onclick="noteDrawClear()">Borrar todo</button>
          <span style="flex:1"></span>
          <button class="small" onclick="noteDrawClose()">Cancelar</button>
          <button class="small primary" onclick="noteDrawSave()">Guardar dibujo</button>
        </div>
        <canvas id="noteDrawCanvas" class="sheet-draw-canvas"
          onpointerdown="noteDrawDown(event)" onpointermove="noteDrawMove(event)"
          onpointerup="noteDrawUp()" onpointerleave="noteDrawUp()"></canvas>
      </div>
    </div>
  </div>`;
}

let noteSaveDebounce=null;
function updateNoteMeta(id,field,val){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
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
  const n=db.notes.find(x=>x.id===id);if(!n||!n.blocks[j])return;
  if(n.blocks[j].text!==val)f4MaybeSnapshot(n);
  n.blocks[j].text=val;n.updatedAt=new Date().toISOString();
  clearTimeout(noteSaveDebounce);noteSaveDebounce=setTimeout(save,350);
}
function addDocBlock(id,type){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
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
    n.blocks.push({type:'image',src:c.toDataURL('image/jpeg',.78)});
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


