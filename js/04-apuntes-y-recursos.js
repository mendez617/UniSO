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
    const preview=(n.body||'').trim()||(n.blocks||[]).map(b=>b.text||'').filter(Boolean).join(' · ');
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
   Datos intactos: body + blocks (schema 6). El formato vive como marcas
   seguras en el texto (**negrita**, *cursiva*, ==resaltado==,
   [color=rojo]..[/color]) y solo se renderiza escapado en Vista/Imprimir.
   Preferencias de hoja por apunte: localStorage, fuera de respaldos. */
const NOTE_SHEET_KEY='uniso-hoja-apuntes-v1';
const NOTE_COLORS={rojo:'#dc2626',azul:'#2563eb',verde:'#059669',morado:'#7c3aed',naranja:'#ea580c',rosa:'#db2777'};
function noteSheetPrefs(id){
  let all={};try{all=JSON.parse(localStorage.getItem(NOTE_SHEET_KEY)||'{}')}catch(e){}
  const p=all[id]||{};
  return {paper:['blanco','lineas','cuadricula','puntos'].includes(p.paper)?p.paper:'blanco',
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
function noteAutoGrow(el){if(!el||el.tagName!=='TEXTAREA')return;el.style.height='auto';el.style.height=Math.max(el.scrollHeight,34)+'px'}
function noteAutoGrowAll(){document.querySelectorAll('.sheet-page textarea').forEach(noteAutoGrow)}
function noteActiveEditor(){
  if(noteFocusEl&&document.contains(noteFocusEl))return noteFocusEl;
  return document.querySelector('.doc-body-input');
}
function noteApplyEdit(el,newVal,selStart,selEnd){
  el.value=newVal;
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.focus();try{el.setSelectionRange(selStart,selEnd)}catch(e){}
  noteAutoGrow(el);
}
function noteFormat(kind){
  const el=noteActiveEditor();if(!el)return;
  const v=el.value||'',a=el.selectionStart||0,b=el.selectionEnd||0;
  const sel=v.slice(a,b);
  const wrap=(pre,post,ph)=>{const t=sel||ph;noteApplyEdit(el,v.slice(0,a)+pre+t+post+v.slice(b),a+pre.length,a+pre.length+t.length)};
  if(kind==='bold')return wrap('**','**','texto');
  if(kind==='italic')return wrap('*','*','texto');
  if(kind==='highlight')return wrap('==','==','texto');
  if(kind.startsWith('color:'))return wrap('[color='+kind.slice(6)+']','[/color]','texto');
  if(kind==='ul'||kind==='ol'){
    const lines=(sel||'Elemento').split('\n');
    const out=lines.map((l,i)=>(kind==='ul'?'• ':(i+1)+'. ')+l.replace(/^(• |\d+\. )/,'')).join('\n');
    return noteApplyEdit(el,v.slice(0,a)+out+v.slice(b),a,a+out.length);
  }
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
/* Render seguro: primero esc(), luego marcas de una lista blanca. */
function noteInlineHtml(text){
  let h=esc(text||'');
  h=h.replace(/\[color=(rojo|azul|verde|morado|naranja|rosa)\]([\s\S]*?)\[\/color\]/g,(m,c,t)=>'<span style="color:'+NOTE_COLORS[c]+'">'+t+'</span>');
  h=h.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  h=h.replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>');
  h=h.replace(/==([^=]+)==/g,'<mark>$1</mark>');
  return h;
}
function noteTextHtml(text){
  const lines=String(text||'').split('\n');let html='',list=null;
  const close=()=>{if(list){html+='</'+list+'>';list=null}};
  for(const line of lines){
    const ul=line.match(/^\s*[•\-]\s+(.*)$/),ol=line.match(/^\s*\d+\.\s+(.*)$/),h=line.match(/^(#{1,3})\s+(.*)$/);
    if(ul){if(list!=='ul'){close();html+='<ul>';list='ul'}html+='<li>'+noteInlineHtml(ul[1])+'</li>';continue}
    if(ol){if(list!=='ol'){close();html+='<ol>';list='ol'}html+='<li>'+noteInlineHtml(ol[1])+'</li>';continue}
    close();
    if(h){const lv=h[1].length+1;html+='<h'+lv+'>'+noteInlineHtml(h[2])+'</h'+lv+'>'}
    else if(line.trim())html+='<p>'+noteInlineHtml(line)+'</p>';
  }
  close();return html;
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
function noteDocumentView(n,s){
  const prefs=noteSheetPrefs(n.id);
  const preview=!!ui.notePreview;
  const blocksHtml=(n.blocks||[]).map((b,j)=>{
    const tools=`<div class="doc-block-tools">
      <button class="small ghost" title="Subir" onclick="moveBlock('${n.id}',${j},-1)">↑</button>
      <button class="small ghost" title="Bajar" onclick="moveBlock('${n.id}',${j},1)">↓</button>
      <button class="small ghost danger" title="Quitar bloque" onclick="delBlock('${n.id}',${j})">✕</button>
    </div>`;
    const foc=`data-block="${j}" onfocus="noteTrackFocus(this)" oninput="updateBlockText('${n.id}',${j},this.value);noteAutoGrow(this)"`;
    if(b.type==='h2')return `<div class="doc-block">${tools}<input class="b-h2" ${foc} value="${esc(b.text)}" placeholder="Subtítulo…"></div>`;
    if(b.type==='code')return `<div class="doc-block">${tools}<textarea class="b-code" spellcheck="false" ${foc} placeholder="// Código o fórmula…">${esc(b.text)}</textarea></div>`;
    if(b.type==='callout')return `<div class="doc-block">${tools}<div class="b-callout"><textarea class="b-text" ${foc} placeholder="Nota destacada…">${esc(b.text)}</textarea></div></div>`;
    if(b.type==='reveal'){
      const open=!!ui.revealed[n.id+'_'+j];
      return `<div class="doc-block">${tools}
        <div class="b-reveal" onclick="ui.revealed['${n.id}_${j}']=!ui.revealed['${n.id}_${j}'];render()">
          <span class="eyebrow">${open?'Respuesta visible (toca para ocultar)':'Bloque de repaso (toca para revelar)'}</span>
          <div style="${open?'':'filter:blur(5px);user-select:none'}">${esc(b.text)}</div>
        </div></div>`;
    }
    if(b.type==='image')return `<div class="doc-block">${tools}<img alt="Imagen del apunte" src="${esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')}" style="max-width:100%;border-radius:10px;border:1px solid var(--border)"></div>`;
    return `<div class="doc-block">${tools}<textarea class="b-text" ${foc} placeholder="Escribe aquí…">${esc(b.text)}</textarea></div>`;
  }).join('');
  const tb=(label,title,fn)=>`<button type="button" class="sheet-tool" title="${title}" aria-label="${title}" onmousedown="event.preventDefault()" onclick="${fn}">${label}</button>`;
  setTimeout(noteAutoGrowAll,30);
  return `<div class="doc-shell sheet-shell">
    <div class="doc-toolbar sheet-topbar">
      <button class="ghost small" onclick="ui.openNote=null;ui.notePreview=false;render()">← ${esc(s.name)}</button>
      <span class="meta sheet-saved">Guardado automático</span>
      <div class="row">
        <button class="small" onclick="togglePin('${n.id}')">${n.pinned?'Fijado':'Fijar'}</button>
        <button class="small" onclick="ui.notePreview=!ui.notePreview;render()">${preview?'Editar':'Vista'}</button>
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
      ${tb('T','Título',`noteConvertBlock('${n.id}','h2')`)}
      ${tb('P','Párrafo',`noteConvertBlock('${n.id}','text')`)}
      <span class="sheet-sep"></span>
      ${tb('<b>B</b>','Negrita',"noteFormat('bold')")}
      ${tb('<i>I</i>','Cursiva',"noteFormat('italic')")}
      ${tb('•≡','Lista con viñetas',"noteFormat('ul')")}
      ${tb('1≡','Lista numerada',"noteFormat('ol')")}
      ${tb('<span class="sheet-hl">A</span>','Resaltado',"noteFormat('highlight')")}
      ${Object.keys(NOTE_COLORS).map(c=>`<button type="button" class="sheet-tool sheet-dot" title="Color ${c}" aria-label="Color ${c}" style="--dot:${NOTE_COLORS[c]}" onmousedown="event.preventDefault()" onclick="noteFormat('color:${c}')"></button>`).join('')}
      <span class="sheet-sep"></span>
      ${tb('&lt;/&gt;','Código',`noteConvertBlock('${n.id}','code')`)}
      ${tb('Nota','Nota destacada',`noteConvertBlock('${n.id}','callout')`)}
      ${tb('Repaso','Repaso oculto',`addRevealBlock('${n.id}')`)}
      <label class="sheet-tool sheet-img" title="Imagen">Imagen<input type="file" accept="image/*" hidden onchange="addImage('${n.id}',this)"></label>
      <span class="sheet-sep"></span>
      <label class="sheet-ctl"><span>Papel</span>
        <select onchange="noteSheetSet('${n.id}','paper',this.value)">
          ${[['blanco','Blanco'],['lineas','Líneas'],['cuadricula','Cuadrícula'],['puntos','Puntos']].map(([v,l])=>`<option value="${v}" ${prefs.paper===v?'selected':''}>${l}</option>`).join('')}
        </select></label>
      <label class="sheet-ctl"><span>Ancho</span>
        <input type="range" min="620" max="1150" step="10" value="${prefs.width}" onchange="noteSheetSet('${n.id}','width',+this.value)"></label>
      <span class="sheet-ctl"><span>Zoom</span>
        <button type="button" class="sheet-tool" title="Alejar" onclick="noteSheetStep('${n.id}','zoom',-10)">−</button>
        <span class="meta">${prefs.zoom}%</span>
        <button type="button" class="sheet-tool" title="Acercar" onclick="noteSheetStep('${n.id}','zoom',10)">+</button></span>
      <span class="sheet-ctl"><span>Letra</span>
        <button type="button" class="sheet-tool" title="Letra más chica" onclick="noteSheetStep('${n.id}','font',-1)">A−</button>
        <button type="button" class="sheet-tool" title="Letra más grande" onclick="noteSheetStep('${n.id}','font',1)">A+</button></span>
    </div>

    <div class="sheet-scroll">
    <article class="doc-page sheet-page paper-${prefs.paper}" style="--sheet-w:${prefs.width}px;--sheet-font:${Math.round(prefs.font*prefs.zoom/100)}px">
      <input id="docTitleInp" class="doc-title-input" data-no-i18n value="${esc(n.name)}" placeholder="Título del apunte" onfocus="noteTrackFocus(this)" oninput="updateNoteMeta('${n.id}','name',this.value)">
      ${preview
        ? `<div class="sheet-preview">${notePreviewHtml(n)}</div>`
        : `<textarea class="doc-body-input" data-block="" placeholder="Empieza a escribir tu apunte…" onfocus="noteTrackFocus(this)" oninput="updateNoteMeta('${n.id}','body',this.value);noteAutoGrow(this)">${esc(n.body||'')}</textarea>
           <div class="doc-blocks">${blocksHtml}</div>`}
    </article>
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
  let md='# '+n.name+'\n\n'+(n.body||'');
  (n.blocks||[]).forEach(b=>{
    if(b.type==='h2')md+='\n\n## '+(b.text||'');
    else if(b.type==='code')md+='\n\n```\n'+(b.text||'')+'\n```';
    else if(b.type==='callout')md+='\n\n> '+(b.text||'');
    else if(b.type==='reveal')md+='\n\n**Repaso:** '+(b.text||'');
    else if(b.type==='image')md+='\n\n![Imagen]('+b.src+')';
    else if(b.text)md+='\n\n'+b.text;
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
  const blocksHtml=(n.blocks||[]).map(b=>{
    if(b.type==='h2')return `<h2>${esc(b.text)}</h2>`;
    if(b.type==='code')return `<pre style="background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto"><code>${esc(b.text)}</code></pre>`;
    if(b.type==='callout')return `<blockquote style="border-left:3px solid #111;padding-left:12px;margin:12px 0">${esc(b.text)}</blockquote>`;
    if(b.type==='image')return `<img alt="" src="${esc((typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'')}" style="max-width:100%">`;
    return noteTextHtml(b.text||'');
  }).join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(n.name)}</title>
    <style>body{font-family:-apple-system,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111;line-height:1.6}h1{margin-bottom:16px}</style></head>
    <body><h1>${esc(n.name)}</h1>${noteTextHtml(n.body||'')}${blocksHtml}</body></html>`);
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


