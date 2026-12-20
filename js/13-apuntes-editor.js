/* ===== Editor PRO de Apuntes UniSO (componente 13, carga al final) =====
   Envuelve noteDocumentView y reasigna tinta/herramientas sin tocar js/04.
   Modelo: trazo {c,w,hl,tool,op,style,pts:[[x,y,presión]]}; objetos =
   blocks con layout{x,y,w} y obj{kind:sticker|shape|textbox|link|sticky,
   shape,color,text,url,rot,group,op,crop}; páginas note.pages=[{id,name,
   paper,tint,body,blocks}] con note.pageIdx (la página actual vive en
   n.body/n.blocks y se sincroniza a pages[pageIdx] antes de cambiar);
   note.pageCfg{size,orient,margin,spacing,grid}. Todo texto de usuario se
   escapa con esc(); enlaces solo http/https (UniPure.safeUrl) y multimedia
   solo data:video|audio base64 pequeña o enlace seguro. */
const NP_PREF_KEY='uniso-editor-pro-v1';
const NP_PENS={
  ballpoint:{label:'Bolígrafo',icon:'🖊',w:2.5,op:1},
  fountain:{label:'Pluma estilográfica',icon:'✒',w:3.5,op:1},
  inkpen:{label:'Tinta',icon:'🖋',w:4,op:.95},
  pencil:{label:'Lápiz',icon:'✎',w:2.5,op:.75},
  graphite:{label:'Grafito',icon:'✏',w:3,op:.55},
  colors:{label:'Colores',icon:'🖍',w:3.5,op:.85},
  marker:{label:'Rotulador',icon:'🖌',w:8,op:.9},
  highlighter:{label:'Resaltador',icon:'▰',w:14,op:.38},
  brush:{label:'Pincel',icon:'🖌',w:6,op:.9}
};
const NP_DRAW_TOOLS=Object.keys(NP_PENS);
const NP_TOOLS=[
  ['text','T','Texto'],['select','⬚','Selección rectángulo'],['lasso','◌','Selección lazo'],
  ['pan','✋','Mover vista (pan)']
];
const NP_SHAPES_PRO=[
  ['line','Línea'],['arrow','Flecha'],['rect','Rectángulo'],['square','Cuadrado'],
  ['circle','Círculo'],['oval','Óvalo'],['triangle','Triángulo'],['polygon','Polígono'],
  ['dashed','Línea punteada'],['star','Estrella'],['check','Palomita']
];
const NP_PAPERS=[
  ['blanco','Blanco'],['rayado','Rayado'],['cuadriculado','Cuadriculado'],['punteado','Punteado'],
  ['milimetrado','Milimetrado'],['cornell','Cornell'],['musical','Musical'],['matematicas','Matemáticas'],
  ['dibujo','Dibujo'],['planificacion','Planificación'],['listas','Listas'],['diagramas','Diagramas']
];
const NP_PAPER_ALIAS={lineas:'rayado',cuadricula:'cuadriculado',puntos:'punteado'};
const NP_SIZES={libre:null,a4:[794,1123],carta:[816,1056],a5:[559,794],legal:[816,1344],oficio:[816,1248]};
const NP_SWATCHES=['#111111','#dc2626','#ea580c','#facc15','#059669','#2563eb','#7c3aed','#db2777','#ffffff','#78716c'];
function npLoadPrefs(){
  let p={};try{p=JSON.parse(localStorage.getItem(NP_PREF_KEY)||'{}')}catch(e){}
  return {
    tool:typeof p.tool==='string'?p.tool:'text',
    color:/^#[0-9a-f]{6}$/i.test(p.color||'')?p.color:'#111111',
    width:noteClamp(p.width||3,1,24),opacity:noteClamp(p.opacity==null?1:p.opacity,.05,1),
    style:['solid','dashed','dotted'].includes(p.style)?p.style:'solid',
    pressure:p.pressure!==false,smooth:p.smooth!==false,recognize:!!p.recognize,
    palm:!!p.palm,eraserMode:['precision','stroke','object','area'].includes(p.eraserMode)?p.eraserMode:'precision',
    eraserSize:noteClamp(p.eraserSize||26,6,120),
    shape:NP_SHAPES_PRO.some(s=>s[0]===p.shape)?p.shape:'rect',
    sides:Math.round(noteClamp(p.sides||5,3,12)),
    textSize:Math.round(noteClamp(p.textSize||18,10,48)),
    recent:Array.isArray(p.recent)?p.recent.filter(c=>/^#[0-9a-f]{6}$/i.test(c)).slice(0,10):[],
    palette:Array.isArray(p.palette)?p.palette.filter(c=>/^#[0-9a-f]{6}$/i.test(c)).slice(0,24):[],
    instruments:(p.instruments&&typeof p.instruments==='object')?p.instruments:{}
  };
}
let npPrefs=npLoadPrefs();
let npCurId=null,npSel={strokes:new Set(),objs:new Set()},npClip=null;
let npDrag=null,npPendingObjDelete=new Set(),npView={scale:1,tx:0,ty:0},npUndoMap={},npRedoMap={},npPageDragIdx=null;
const NP_INST_DEFAULTS={
  ruler:{on:false,x:.08,y:180,rot:0,len:.8},
  protractor:{on:false,x:.3,y:260,rot:0,len:.42},
  compass:{on:false,x:.45,y:320,rot:0,radius:140}
};
function npSavePrefs(){try{localStorage.setItem(NP_PREF_KEY,JSON.stringify(npPrefs))}catch(e){}}
function npNote(){return db.notes.find(x=>x.id===npCurId)||null}
function npToast(msg){if(typeof v25Toast==='function')v25Toast(msg);else if(typeof v22Toast==='function')v22Toast(msg)}
function npClone(o){return JSON.parse(JSON.stringify(o))}
function npColor(c,fb){return /^#[0-9a-f]{6}$/i.test(c||'')?c:(fb||'#111111')}
function npPaperName(v){v=NP_PAPER_ALIAS[v]||v;return NP_PAPERS.some(p=>p[0]===v)?v:'blanco'}
function npIsProObj(b){
  return !!(b&&b.layout&&b.obj&&['textbox','link','sticky'].includes(b.obj.kind));
}
function npIsAnyObj(b){return noteIsObject(b)||npIsProObj(b)}
function npInkStrokes(n){const b=noteInkBlock(n,false);return b?b.ink.strokes:[]}
function npTouch(n){n.updatedAt=new Date().toISOString();npSyncPage(n);save()}

/* ---------- Páginas ---------- */
function npEnsurePages(n){
  if(!Array.isArray(n.pages)||!n.pages.length){
    const prefs=noteSheetPrefs(n.id);
    n.pages=[{id:uid(),name:'Página 1',paper:npPaperName(prefs.paper),tint:prefs.tint,
      body:n.body||'',blocks:npClone(n.blocks||[])}];
    n.pageIdx=0;
    if(!n.pageCfg||typeof n.pageCfg!=='object')n.pageCfg={size:'libre',orient:'vertical',margin:56,spacing:28,grid:false};
    return true;
  }
  n.pages=n.pages.filter(p=>p&&typeof p==='object');
  if(!n.pages.length)n.pages=[{id:uid(),name:'Página 1',paper:'blanco',tint:'blanco',body:n.body||'',blocks:npClone(n.blocks||[])}];
  n.pages.forEach((p,i)=>{
    if(!/^[A-Za-z0-9_-]{1,64}$/.test(p.id||''))p.id=uid();
    if(typeof p.name!=='string'||!p.name)p.name='Página '+(i+1);
    p.paper=npPaperName(p.paper);
    if(!NOTE_TINTS.includes(p.tint))p.tint='blanco';
    if(typeof p.body!=='string')p.body='';
    if(!Array.isArray(p.blocks))p.blocks=[];
  });
  n.pageIdx=Math.round(noteClamp(n.pageIdx||0,0,n.pages.length-1));
  if(!n.pageCfg||typeof n.pageCfg!=='object')n.pageCfg={};
  const c=n.pageCfg;
  if(!(c.size in NP_SIZES))c.size='libre';
  if(!['vertical','horizontal'].includes(c.orient))c.orient='vertical';
  c.margin=Math.round(noteClamp(c.margin==null?56:c.margin,12,140));
  c.spacing=Math.round(noteClamp(c.spacing==null?28:c.spacing,12,64));
  c.grid=!!c.grid;
  return false;
}
function npSyncPage(n){
  if(!n||!Array.isArray(n.pages)||!n.pages.length)return;
  const p=n.pages[n.pageIdx||0];if(!p)return;
  p.body=n.body||'';p.blocks=npClone(n.blocks||[]);
}
function npLoadPage(n,i){
  const p=n.pages[i];if(!p)return;
  n.pageIdx=i;n.body=p.body||'';n.blocks=npClone(p.blocks||[]);
  npSel={strokes:new Set(),objs:new Set()};noteSelObj=null;
}
function npPageGo(i){
  const n=npNote();if(!n)return;
  npEnsurePages(n);npSyncPage(n);
  i=Math.round(noteClamp(i,0,n.pages.length-1));
  if(i===n.pageIdx)return;
  npLoadPage(n,i);npTouch(n);render();window.scrollTo(0,0);
}
function npPageAdd(){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  const cur=n.pages[n.pageIdx];
  n.pages.splice(n.pageIdx+1,0,{id:uid(),name:'Página '+(n.pages.length+1),
    paper:cur?cur.paper:'blanco',tint:cur?cur.tint:'blanco',body:'',blocks:[]});
  npLoadPage(n,n.pageIdx+1);npTouch(n);render();
}
function npPageDuplicate(i){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  const copy=npClone(n.pages[i]);copy.id=uid();copy.name=(copy.name||'Página')+' copia';
  n.pages.splice(i+1,0,copy);npLoadPage(n,i+1);npTouch(n);render();
}
function npPageDelete(i){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);
  if(n.pages.length<=1)return npToast('El apunte necesita al menos una página.');
  if(!confirm('¿Eliminar «'+n.pages[i].name+'»? Puedes deshacer con Ctrl+Z.'))return;
  npPushUndo(n);npSyncPage(n);n.pages.splice(i,1);
  npLoadPage(n,Math.min(i,n.pages.length-1));npTouch(n);render();
}
function npPageRename(i){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);
  const name=prompt('Nombre de la página:',n.pages[i].name);
  if(name==null||!name.trim())return;
  npPushUndo(n);n.pages[i].name=name.trim().slice(0,80);npTouch(n);render();
}
function npPageMove(i,d){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);const j=i+d;
  if(j<0||j>=n.pages.length)return;
  npPushUndo(n);npSyncPage(n);
  const curId=n.pages[n.pageIdx].id;
  const [p]=n.pages.splice(i,1);n.pages.splice(j,0,p);
  n.pageIdx=n.pages.findIndex(x=>x.id===curId);
  npTouch(n);render();
}
function npPageDragStart(e,i){npPageDragIdx=i;try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))}catch(err){}}
function npPageDrop(e,j){
  e.preventDefault();
  const n=npNote();if(!n||npPageDragIdx==null||npPageDragIdx===j)return;
  if(noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  const curId=n.pages[n.pageIdx].id;
  const [p]=n.pages.splice(npPageDragIdx,1);n.pages.splice(j,0,p);
  n.pageIdx=n.pages.findIndex(x=>x.id===curId);npPageDragIdx=null;
  npTouch(n);render();
}
function npPagePaper(i,paper){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  n.pages[i].paper=npPaperName(paper);npTouch(n);render();
}
function npPagePaperAll(paper){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  n.pages.forEach(p=>p.paper=npPaperName(paper));npTouch(n);render();
}
function npPageTint(tint){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  if(NOTE_TINTS.includes(tint))n.pages[n.pageIdx].tint=tint;
  npTouch(n);render();
}
function npCfgSet(key,val){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  if(key==='margin'||key==='spacing')val=Math.round(noteClamp(val,12,key==='margin'?140:64));
  if(key==='grid')val=!!val;
  n.pageCfg[key]=val;npTouch(n);render();
}
function npOtherNotes(n){return db.notes.filter(x=>x.id!==n.id)}
function npNoteLabel(x){
  const s=typeof subj==='function'?subj(x.subjectId):null;
  return (s?s.name+' · ':'')+x.name;
}
function npPageMoveToNotebook(){
  const n=npNote(),sel=$('npMoveTarget');if(!n||!sel||noteGuardLocked(n.id))return;
  const target=db.notes.find(x=>x.id===sel.value);
  if(!target)return npToast('Elige otro cuaderno (apunte) de destino.');
  if(noteLocked(target))return npToast('Ese cuaderno está bloqueado.');
  npEnsurePages(n);npEnsurePages(target);npPushUndo(n);npSyncPage(n);
  const page=npClone(n.pages[n.pageIdx]);page.id=uid();
  target.pages.push(page);target.updatedAt=new Date().toISOString();
  if(n.pages.length>1){
    n.pages.splice(n.pageIdx,1);
    npLoadPage(n,Math.min(n.pageIdx,n.pages.length-1));
    npToast('Página movida a «'+target.name+'».');
  }else npToast('Era la única página: se copió a «'+target.name+'» y se quedó aquí.');
  npTouch(n);render();
}
function npFillInsertPages(){
  const sel=$('npInsertNote'),out=$('npInsertPage');if(!sel||!out)return;
  const src=db.notes.find(x=>x.id===sel.value);
  if(!src){out.innerHTML='<option value="">—</option>';return}
  npEnsurePages(src);
  out.innerHTML=src.pages.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+'</option>').join('');
}
function npPageInsertFrom(){
  const n=npNote(),sel=$('npInsertNote'),pg=$('npInsertPage');
  if(!n||!sel||!pg||noteGuardLocked(n.id))return;
  const src=db.notes.find(x=>x.id===sel.value);
  if(!src)return npToast('Elige el documento de origen.');
  npEnsurePages(src);npEnsurePages(n);npPushUndo(n);npSyncPage(n);
  const page=npClone(src.pages[+pg.value||0]);if(!page)return;
  page.id=uid();
  n.pages.splice(n.pageIdx+1,0,page);
  npLoadPage(n,n.pageIdx+1);npTouch(n);render();
  npToast('Página insertada desde «'+src.name+'».');
}

/* ---------- Deshacer / rehacer propio del editor ---------- */
function npSnapshot(n){
  npSyncPage(n);
  return JSON.stringify({body:n.body||'',blocks:n.blocks||[],pages:n.pages,pageIdx:n.pageIdx,pageCfg:n.pageCfg});
}
function npPushUndo(n){
  if(!n)return;
  npEnsurePages(n);
  (npUndoMap[n.id]=npUndoMap[n.id]||[]).push(npSnapshot(n));
  if(npUndoMap[n.id].length>50)npUndoMap[n.id].shift();
  npRedoMap[n.id]=[];
}
function npRestore(n,json){
  try{
    const d=JSON.parse(json);
    n.body=d.body||'';n.blocks=d.blocks||[];n.pages=d.pages;n.pageIdx=d.pageIdx||0;n.pageCfg=d.pageCfg;
    npEnsurePages(n);npLoadPage(n,n.pageIdx);
    npSel={strokes:new Set(),objs:new Set()};
    n.updatedAt=new Date().toISOString();save();render();
  }catch(e){npToast('No se pudo deshacer.')}
}
function npUndo(){
  const n=npNote();if(!n)return;
  const stack=npUndoMap[n.id]||[];
  if(!stack.length)return npToast('Nada que deshacer en el editor.');
  (npRedoMap[n.id]=npRedoMap[n.id]||[]).push(npSnapshot(n));
  npRestore(n,stack.pop());
}
function npRedo(){
  const n=npNote();if(!n)return;
  const stack=npRedoMap[n.id]||[];
  if(!stack.length)return npToast('Nada que rehacer en el editor.');
  (npUndoMap[n.id]=npUndoMap[n.id]||[]).push(npSnapshot(n));
  npRestore(n,stack.pop());
}

/* ---------- Geometría (x fracción de hoja, y px base a 900 de ancho) ---------- */
function npPt(e){
  const page=notePageEl();if(!page)return [0,0,.5];
  const r=page.getBoundingClientRect();
  const pressure=(e.pressure&&e.pressure>0)?noteClamp(e.pressure,0,1):.5;
  return [noteClamp((e.clientX-r.left)/r.width,0,1),
          noteClamp((e.clientY-r.top)/r.width*900,0,20000),pressure];
}
function npStrokeBBox(s){
  let x0=1,y0=1e9,x1=0,y1=0;
  (s.pts||[]).forEach(p=>{x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])});
  return {x0,y0:y0===1e9?0:y0,x1,y1};
}
function npObjBBox(n,j){
  const b=n.blocks[j],l=noteLayout(b);
  const el=document.querySelector('.sheet-obj[data-obj="'+j+'"]');
  let h=l.w*900*.75;
  if(el){const page=notePageEl();if(page)h=el.getBoundingClientRect().height/page.getBoundingClientRect().width*900}
  return {x0:l.x,y0:l.y,x1:l.x+l.w,y1:l.y+h};
}
function npSelBBox(n){
  let bb=null;
  const grow=b=>{bb=bb?{x0:Math.min(bb.x0,b.x0),y0:Math.min(bb.y0,b.y0),x1:Math.max(bb.x1,b.x1),y1:Math.max(bb.y1,b.y1)}:b};
  const strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{if(strokes[i])grow(npStrokeBBox(strokes[i]))});
  npSel.objs.forEach(j=>{if(n.blocks[j])grow(npObjBBox(n,j))});
  return bb;
}
function npInRect(pt,r){return pt[0]>=r.x0&&pt[0]<=r.x1&&pt[1]>=r.y0&&pt[1]<=r.y1}
function npRectsHit(a,b){return a.x0<=b.x1&&b.x0<=a.x1&&a.y0<=b.y1&&b.y0<=a.y1}
function npPointInPoly(pt,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i][0]*900,yi=poly[i][1],xj=poly[j][0]*900,yj=poly[j][1],x=pt[0]*900,y=pt[1];
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
function npDistSeg(p,a,b){
  const px=p[0]*900,py=p[1],ax=a[0]*900,ay=a[1],bx=b[0]*900,by=b[1];
  const dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy||1;
  const t=noteClamp(((px-ax)*dx+(py-ay)*dy)/len2,0,1);
  return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
}
function npStrokeNear(s,pt,radius){
  const pts=s.pts||[];
  if(pts.length===1)return Math.hypot((pts[0][0]-pt[0])*900,pts[0][1]-pt[1])<radius;
  for(let i=1;i<pts.length;i++)if(npDistSeg(pt,pts[i-1],pts[i])<radius)return true;
  return false;
}

/* ---------- Tinta PRO: presión, inclinación, estilo, opacidad ---------- */
function npStrokeAlpha(s){
  const base=s.op==null?(s.hl?.38:1):noteClamp(s.op,.02,1);
  return base;
}
function npSegWidth(s,p0,p1){
  let w=noteClamp(s.w||3,.5,40);
  if(s.hl||s.tool==='highlighter')w*=1.6;
  if(s.pressure!==false&&['fountain','brush','inkpen','ballpoint'].includes(s.tool||'ballpoint')){
    const pr=((p0[2]==null?.5:p0[2])+(p1[2]==null?.5:p1[2]))/2;
    w*=.35+pr*1.3;
  }
  if(s.tool==='fountain'||s.tool==='brush'){
    const speed=Math.hypot((p1[0]-p0[0])*900,p1[1]-p0[1]);
    w*=noteClamp(1.25-speed/90,.45,1.25);
    if(s.tilt)w*=1+noteClamp(s.tilt,0,1)*.5;
  }
  return Math.max(.4,w);
}
function npDrawStroke(ctx,s,halo){
  const pts=s.pts||[];if(!pts.length)return;
  const color=halo?'rgba(37,99,235,.55)':npColor(s.c);
  ctx.strokeStyle=color;
  ctx.globalAlpha=halo?1:npStrokeAlpha(s);
  ctx.globalCompositeOperation=(!halo&&(s.hl||s.tool==='highlighter'))?'multiply':'source-over';
  ctx.lineCap=(s.tool==='marker'||s.tool==='highlighter')?'butt':'round';
  ctx.lineJoin='round';
  const xy=p=>[p[0]*900,p[1]];
  if(pts.length===1){
    ctx.lineWidth=npSegWidth(s,pts[0],pts[0])+(halo?8:0);
    ctx.beginPath();const [x,y]=xy(pts[0]);ctx.moveTo(x,y);ctx.lineTo(x+.1,y+.1);ctx.stroke();
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';return;
  }
  if(s.style==='dashed'||s.style==='dotted'){
    ctx.lineWidth=noteClamp(s.w||3,.5,40)+(halo?8:0);
    ctx.setLineDash(s.style==='dashed'?[ctx.lineWidth*3,ctx.lineWidth*2]:[.1,ctx.lineWidth*2.4]);
    ctx.beginPath();
    pts.forEach((p,i)=>{const [x,y]=xy(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.stroke();ctx.setLineDash([]);
  }else if(s.smooth&&pts.length>2){
    /* curva suave por puntos medios, ancho medio del trazo */
    ctx.lineWidth=npSegWidth(s,pts[0],pts[pts.length-1])+(halo?8:0);
    ctx.beginPath();
    let [x0,y0]=xy(pts[0]);ctx.moveTo(x0,y0);
    for(let i=1;i<pts.length-1;i++){
      const [x,y]=xy(pts[i]),[nx,ny]=xy(pts[i+1]);
      ctx.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
    }
    const [lx,ly]=xy(pts[pts.length-1]);ctx.lineTo(lx,ly);ctx.stroke();
  }else{
    for(let i=1;i<pts.length;i++){
      ctx.lineWidth=npSegWidth(s,pts[i-1],pts[i])+(halo?8:0);
      ctx.beginPath();
      const [ax,ay]=xy(pts[i-1]),[bx,by]=xy(pts[i]);
      ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
      if(!halo&&(s.tool==='pencil'||s.tool==='graphite'||s.tool==='colors')){
        ctx.globalAlpha=npStrokeAlpha(s)*.35;
        ctx.beginPath();ctx.moveTo(ax+1,ay+1);ctx.lineTo(bx+1,by+1);ctx.stroke();
        ctx.globalAlpha=npStrokeAlpha(s);
      }
    }
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
const npOrigInkDraw=noteInkDraw;
noteInkDraw=function(id){
  const page=notePageEl(),cv=document.querySelector('.sheet-ink');if(!page||!cv)return;
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  const w=page.clientWidth,h=Math.max(page.scrollHeight,page.clientHeight);
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
  cv.style.width=w+'px';cv.style.height=h+'px';
  const ctx=cv.getContext('2d');ctx.setTransform(dpr*w/900,0,0,dpr*w/900,0,0);
  ctx.clearRect(0,0,900,h/(w/900));
  const strokes=npInkStrokes(n);
  strokes.forEach((s,i)=>{if(npSel.strokes.has(i))npDrawStroke(ctx,s,true)});
  strokes.forEach(s=>npDrawStroke(ctx,s,false));
};

/* ---------- Borradores ---------- */
function npEraseAt(n,pt){
  const mode=npPrefs.eraserMode,radius=npPrefs.eraserSize;
  const b=noteInkBlock(n,false);
  if(mode==='object'){
    let changed=false;
    for(let j=n.blocks.length-1;j>=0;j--){
      if(npPendingObjDelete.has(j))continue;
      if(npIsAnyObj(n.blocks[j])&&npInRect(pt,npObjBBox(n,j))){
        npPendingObjDelete.add(j);changed=true;
        const el=document.querySelector('.sheet-obj[data-obj="'+j+'"]');
        if(el)el.style.display='none';
      }
    }
    return changed;
  }
  if(!b)return false;
  if(mode==='stroke'){
    const before=b.ink.strokes.length;
    b.ink.strokes=b.ink.strokes.filter(s=>!npStrokeNear(s,pt,radius));
    if(b.ink.strokes.length!==before){npSel.strokes.clear();noteInkDraw(n.id);return true}
    return false;
  }
  /* precisión: parte el trazo en segmentos fuera del radio */
  let changed=false;const out=[];
  for(const s of b.ink.strokes){
    let run=[];
    const flush=()=>{if(run.length){out.push(Object.assign({},s,{pts:run}));run=[]}};
    for(const p of (s.pts||[])){
      if(Math.hypot((p[0]-pt[0])*900,p[1]-pt[1])<radius){flush();changed=true}
      else run.push(p);
    }
    flush();
  }
  if(changed){b.ink.strokes=out;npSel.strokes.clear();noteInkDraw(n.id)}
  return changed;
}
function npEraseArea(n,rect){
  let changed=false;
  const b=noteInkBlock(n,false);
  if(b){
    const before=b.ink.strokes.length;
    b.ink.strokes=b.ink.strokes.filter(s=>!(s.pts||[]).some(p=>npInRect(p,rect)));
    if(b.ink.strokes.length!==before)changed=true;
  }
  for(let j=n.blocks.length-1;j>=0;j--){
    if(npIsAnyObj(n.blocks[j])&&npRectsHit(npObjBBox(n,j),rect)){n.blocks.splice(j,1);changed=true}
  }
  npSel={strokes:new Set(),objs:new Set()};
  if(changed)render();else noteInkDraw(n.id);
  return changed;
}

/* ---------- Reconocimiento de forma dibujada ---------- */
function npSimplify(pts,eps){
  if(pts.length<3)return pts.slice();
  const keep=new Array(pts.length).fill(false);keep[0]=keep[pts.length-1]=true;
  const rec=(a,b)=>{
    let dmax=0,idx=-1;
    for(let i=a+1;i<b;i++){const d=npDistSeg(pts[i],pts[a],pts[b]);if(d>dmax){dmax=d;idx=i}}
    if(dmax>eps&&idx>0){keep[idx]=true;rec(a,idx);rec(idx,b)}
  };
  rec(0,pts.length-1);
  return pts.filter((_,i)=>keep[i]);
}
function npClassifyStroke(s){
  const pts=s.pts||[];if(pts.length<3)return null;
  const bb=npStrokeBBox(s),bw=(bb.x1-bb.x0)*900,bh=bb.y1-bb.y0;
  if(bw<14&&bh<14)return null;
  const diag=Math.hypot(bw,bh)||1;
  const endDist=Math.hypot((pts[0][0]-pts[pts.length-1][0])*900,pts[0][1]-pts[pts.length-1][1]);
  const closed=endDist<diag*.22;
  if(!closed){
    const simple=npSimplify(pts,diag*.06);
    if(simple.length<=3)return {shape:'line',bb};
    return null;
  }
  const corners=npSimplify(pts,diag*.09);
  const nCorners=Math.max(0,corners.length-1);
  const aspect=bw/Math.max(1,bh);
  if(nCorners===3)return {shape:'triangle',bb};
  if(nCorners===4)return {shape:(aspect>.8&&aspect<1.25)?'square':'rect',bb};
  if(nCorners===5||nCorners===6)return {shape:'polygon',sides:nCorners,bb};
  return {shape:(aspect>.8&&aspect<1.25)?'circle':'oval',bb};
}
function npShapeBlock(shape,bb,color,extra){
  return {type:'text',text:'',
    obj:Object.assign({kind:'shape',shape,color:npColor(color),rot:0,op:1},extra||{}),
    layout:{x:noteClamp(bb.x0,0,.97),y:noteClamp(bb.y0,0,20000),w:noteClamp(bb.x1-bb.x0,.05,1)}};
}
function npRecognizeLast(){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  const strokes=npInkStrokes(n);if(!strokes.length)return npToast('No hay trazos para reconocer.');
  const found=npClassifyStroke(strokes[strokes.length-1]);
  if(!found)return npToast('No reconocí una forma en el último trazo (prueba cerrar la figura).');
  npPushUndo(n);
  const s=strokes.pop();
  n.blocks.push(npShapeBlock(found.shape,found.bb,s.c,found.sides?{sides:found.sides}:null));
  npTouch(n);render();
  npToast('Forma reconocida: '+(NP_SHAPES_PRO.find(x=>x[0]===found.shape)||[])[1]);
}

/* ---------- Selección: rectángulo y lazo sobre trazos + objetos ---------- */
function npSelectInRect(n,rect){
  npSel={strokes:new Set(),objs:new Set()};
  npInkStrokes(n).forEach((s,i)=>{if((s.pts||[]).some(p=>npInRect(p,rect)))npSel.strokes.add(i)});
  n.blocks.forEach((b,j)=>{if(npIsAnyObj(b)&&npRectsHit(npObjBBox(n,j),rect))npSel.objs.add(j)});
  npExpandGroups(n);
}
function npSelectInLasso(n,poly){
  npSel={strokes:new Set(),objs:new Set()};
  npInkStrokes(n).forEach((s,i)=>{if((s.pts||[]).some(p=>npPointInPoly(p,poly)))npSel.strokes.add(i)});
  n.blocks.forEach((b,j)=>{
    if(!npIsAnyObj(b))return;
    const bb=npObjBBox(n,j),center=[(bb.x0+bb.x1)/2,(bb.y0+bb.y1)/2];
    if(npPointInPoly(center,poly))npSel.objs.add(j);
  });
  npExpandGroups(n);
}
function npExpandGroups(n){
  const groups=new Set();
  npSel.objs.forEach(j=>{const g=n.blocks[j]&&n.blocks[j].obj&&n.blocks[j].obj.group;if(g)groups.add(g)});
  npInkStrokes(n).forEach(s=>{if(s.g&&npSel.strokes.has(npInkStrokes(n).indexOf(s)))groups.add(s.g)});
  if(!groups.size)return;
  n.blocks.forEach((b,j)=>{if(b.obj&&groups.has(b.obj.group))npSel.objs.add(j)});
  npInkStrokes(n).forEach((s,i)=>{if(s.g&&groups.has(s.g))npSel.strokes.add(i)});
}
function npSelCount(){return npSel.strokes.size+npSel.objs.size}
function npSelClear(){
  const n=npNote();npSel={strokes:new Set(),objs:new Set()};noteSelObj=null;
  document.querySelectorAll('.sheet-obj.np-selected').forEach(el=>el.classList.remove('np-selected'));
  if(n)noteInkDraw(n.id);
  npRefreshSelUi();
}
function npSelAll(){
  const n=npNote();if(!n)return;
  npSel={strokes:new Set(npInkStrokes(n).map((_,i)=>i)),
         objs:new Set(n.blocks.map((b,j)=>npIsAnyObj(b)?j:-1).filter(j=>j>=0))};
  npRefreshSelUi();noteInkDraw(n.id);
}
function npSelDelete(){
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return;
  npPushUndo(n);
  const b=noteInkBlock(n,false);
  if(b)b.ink.strokes=b.ink.strokes.filter((_,i)=>!npSel.strokes.has(i));
  [...npSel.objs].sort((a,b2)=>b2-a).forEach(j=>n.blocks.splice(j,1));
  npSel={strokes:new Set(),objs:new Set()};noteSelObj=null;
  npTouch(n);render();
}
function npSelTransform(fn){
  /* fn(x,y) en coords de hoja -> [x,y]; objetos: se mueve su esquina y
     ancho según la transformación de sus dos esquinas horizontales. */
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return false;
  const strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{const s=strokes[i];if(s)s.pts=s.pts.map(p=>{const q=fn(p[0],p[1]);return [noteClamp(q[0],0,1),noteClamp(q[1],0,20000),p[2]==null?.5:p[2]]})});
  npSel.objs.forEach(j=>{
    const b=n.blocks[j];if(!b)return;
    const l=noteLayout(b),a=fn(l.x,l.y),c=fn(l.x+l.w,l.y);
    b.layout={x:noteClamp(Math.min(a[0],c[0]),0,.97),y:noteClamp(a[1],0,20000),
              w:noteClamp(Math.abs(c[0]-a[0]),.04,1)};
  });
  return true;
}
function npSelMove(dx,dy,commit){
  const n=npNote();if(!n||!npSelCount())return;
  if(commit!==false)npPushUndo(n);
  if(npSelTransform((x,y)=>[x+dx,y+dy])){
    npTouch(n);
    if(commit!==false)render();else{noteInkDraw(n.id);npPositionSelObjs(n);npRefreshSelUi()}
  }
}
function npPositionSelObjs(n){
  npSel.objs.forEach(j=>{
    const el=document.querySelector('.sheet-obj[data-obj="'+j+'"]');if(!el||!n.blocks[j])return;
    const l=noteLayout(n.blocks[j]);
    el.style.left=(l.x*100)+'%';el.style.top='calc('+(l.y/9)+'cqw)';el.style.width=(l.w*100)+'%';
  });
}
function npSelScale(factor){
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return;
  const bb=npSelBBox(n);if(!bb)return;
  const cx=(bb.x0+bb.x1)/2,cy=(bb.y0+bb.y1)/2;
  npPushUndo(n);
  npSelTransform((x,y)=>[cx+(x-cx)*factor,cy+(y-cy)*factor]);
  npTouch(n);render();
}
function npSelRotate(deg){
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return;
  const bb=npSelBBox(n);if(!bb)return;
  const cx=(bb.x0+bb.x1)/2*900,cy=(bb.y0+bb.y1)/2,rad=deg*Math.PI/180;
  const cos=Math.cos(rad),sin=Math.sin(rad);
  npPushUndo(n);
  const strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{
    const s=strokes[i];if(!s)return;
    s.pts=s.pts.map(p=>{
      const x=p[0]*900-cx,y=p[1]-cy;
      return [noteClamp((cx+x*cos-y*sin)/900,0,1),noteClamp(cy+x*sin+y*cos,0,20000),p[2]==null?.5:p[2]];
    });
  });
  npSel.objs.forEach(j=>{
    const b=n.blocks[j];if(!b)return;
    b.obj=b.obj||{kind:'shape'};
    b.obj.rot=((+b.obj.rot||0)+deg)%360;
    const l=noteLayout(b),ox=l.x*900+l.w*450-cx,oy=l.y-cy;
    const nx=cx+ox*cos-oy*sin,ny=cy+ox*sin+oy*cos;
    b.layout={x:noteClamp((nx-l.w*450)/900,0,.97),y:noteClamp(ny,0,20000),w:l.w};
  });
  npTouch(n);render();
}
function npSelRecolor(){
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return;
  npPushUndo(n);
  const strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{if(strokes[i])strokes[i].c=npPrefs.color});
  npSel.objs.forEach(j=>{
    const b=n.blocks[j];if(!b||b.type==='image')return;
    b.obj=b.obj||{kind:'shape'};b.obj.color=npPrefs.color;
  });
  npTouch(n);render();
}
function npSelGroup(group){
  const n=npNote();if(!n||!npSelCount()||noteGuardLocked(n.id))return;
  npPushUndo(n);
  const gid=group?uid():null,strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{if(strokes[i]){if(gid)strokes[i].g=gid;else delete strokes[i].g}});
  npSel.objs.forEach(j=>{
    const b=n.blocks[j];if(!b)return;
    b.obj=b.obj||{kind:'shape'};
    if(gid)b.obj.group=gid;else delete b.obj.group;
  });
  npTouch(n);render();
  npToast(group?'Selección agrupada.':'Grupo deshecho.');
}
function npSelCopy(cut){
  const n=npNote();if(!n||!npSelCount())return;
  const strokes=npInkStrokes(n);
  npClip={
    strokes:[...npSel.strokes].map(i=>npClone(strokes[i])).filter(Boolean),
    objs:[...npSel.objs].map(j=>npClone(n.blocks[j])).filter(Boolean)
  };
  try{navigator.clipboard&&navigator.clipboard.writeText(JSON.stringify({unisoEditorPro:npClip}))}catch(e){}
  if(cut)npSelDelete();else npToast('Selección copiada ('+npSelCount()+' elemento(s)).');
}
function npSelPaste(){
  const n=npNote();if(!n||!npClip||noteGuardLocked(n.id))return npToast('No hay nada copiado en el editor.');
  npPushUndo(n);
  const dx=.03,dy=28;
  const b=noteInkBlock(n,true),newStrokes=new Set(),newObjs=new Set();
  npClip.strokes.forEach(s=>{
    const c=npClone(s);delete c.g;
    c.pts=c.pts.map(p=>[noteClamp(p[0]+dx,0,1),noteClamp(p[1]+dy,0,20000),p[2]==null?.5:p[2]]);
    b.ink.strokes.push(c);newStrokes.add(b.ink.strokes.length-1);
  });
  npClip.objs.forEach(o=>{
    const c=npClone(o);if(c.obj)delete c.obj.group;
    const l=noteLayout(c);c.layout={x:noteClamp(l.x+dx,0,.95),y:noteClamp(l.y+dy,0,20000),w:l.w};
    n.blocks.push(c);newObjs.add(n.blocks.length-1);
  });
  npSel={strokes:newStrokes,objs:newObjs};
  npTouch(n);render();
}
function npSelDuplicate(){npSelCopy(false);npSelPaste()}

/* ---------- Formas PRO y objetos ---------- */
function npShapeSvg(shape,color,sides){
  const c=npColor(color);
  const common='fill="none" stroke="'+c+'" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
  const fill='fill="'+c+'" fill-opacity=".14" stroke="'+c+'" stroke-width="5" stroke-linejoin="round"';
  if(shape==='line')return '<svg viewBox="0 0 100 40" aria-hidden="true"><path d="M4 20 L96 20" '+common+'/></svg>';
  if(shape==='dashed')return '<svg viewBox="0 0 100 40" aria-hidden="true"><path d="M4 20 L96 20" '+common+' stroke-dasharray="10 8"/></svg>';
  if(shape==='arrow')return '<svg viewBox="0 0 100 60" aria-hidden="true"><path d="M6 48 L88 16 M72 10 L90 14 L86 32" '+common+'/></svg>';
  if(shape==='square')return '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="8" y="8" width="84" height="84" rx="4" '+fill+'/></svg>';
  if(shape==='circle')return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43" '+fill+'/></svg>';
  if(shape==='oval')return '<svg viewBox="0 0 100 70" aria-hidden="true"><ellipse cx="50" cy="35" rx="45" ry="30" '+fill+'/></svg>';
  if(shape==='triangle')return '<svg viewBox="0 0 100 90" aria-hidden="true"><path d="M50 8 L92 82 L8 82 Z" '+fill+'/></svg>';
  if(shape==='polygon'){
    const n=Math.round(noteClamp(sides||5,3,12));let pts='';
    for(let i=0;i<n;i++){
      const a=-Math.PI/2+i*2*Math.PI/n;
      pts+=(50+43*Math.cos(a)).toFixed(1)+','+(50+43*Math.sin(a)).toFixed(1)+' ';
    }
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="'+pts.trim()+'" '+fill+'/></svg>';
  }
  if(shape==='star')return '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 L62 38 L96 39 L69 60 L79 94 L50 74 L21 94 L31 60 L4 39 L38 38 Z" '+fill+'/></svg>';
  if(shape==='check')return '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 55 L40 82 L90 18" '+common+' stroke-width="9"/></svg>';
  return '<svg viewBox="0 0 100 80" aria-hidden="true"><rect x="6" y="8" width="88" height="64" rx="8" '+fill+'/></svg>';
}
function npSafeMediaUrl(u){
  if(typeof u!=='string')return null;
  if(/^data:(video|audio)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(u)&&u.length<1200000)return u;
  return UniPure.safeUrl(u);
}
function npObjInnerHtml(b){
  const o=b.obj||{};
  if(o.kind==='textbox'||o.kind==='sticky'){
    return '<div class="np-obj-text'+(o.kind==='sticky'?' np-sticky':'')+'" contenteditable="true" '
      +'data-no-i18n spellcheck="false" style="color:'+npColor(o.color,'#111111')
      +';font-size:calc('+(noteClamp(o.size||18,10,48)/9)+'cqw)">'+esc(o.text||'')+'</div>';
  }
  if(o.kind==='link'&&o.media){
    const src=npSafeMediaUrl(o.url);
    if(!src)return '<div class="np-obj-bad">Multimedia no válida</div>';
    return o.media==='video'
      ?'<video class="np-obj-media" controls preload="metadata" src="'+esc(src)+'"></video>'
      :'<audio class="np-obj-media" controls preload="metadata" src="'+esc(src)+'"></audio>';
  }
  if(o.kind==='link'){
    const href=UniPure.safeUrl(o.url);
    if(!href)return '<div class="np-obj-bad">Enlace no válido</div>';
    return '<a class="np-obj-link" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">🔗 '+esc(o.text||href)+'</a>';
  }
  return '';
}
function npRenderProObjects(n){
  const layer=document.querySelector('.sheet-objects');if(!layer)return;
  /* oculta los bloques de flujo que en realidad son objetos PRO */
  const flow=[...document.querySelectorAll('.doc-blocks > .doc-block')];
  const flowBlocks=(n.blocks||[]).filter(b=>!noteIsObject(b)&&!noteIsInk(b));
  flow.forEach((el,i)=>{if(flowBlocks[i]&&npIsProObj(flowBlocks[i]))el.style.display='none'});
  (n.blocks||[]).forEach((b,j)=>{
    if(!npIsProObj(b))return;
    const l=noteLayout(b),o=b.obj||{};
    const div=document.createElement('div');
    div.className='sheet-obj np-obj np-obj-'+o.kind+(npSel.objs.has(j)?' selected np-selected':'');
    div.dataset.obj=j;div.tabIndex=0;div.setAttribute('role','button');
    div.setAttribute('aria-label','Objeto del apunte');
    div.style.left=(l.x*100)+'%';div.style.top='calc('+(l.y/9)+'cqw)';div.style.width=(l.w*100)+'%';
    div.innerHTML=npObjInnerHtml(b)
      +'<button type="button" class="sheet-obj-del" title="Eliminar objeto" aria-label="Eliminar objeto">✕</button>'
      +'<span class="sheet-obj-resize" title="Cambiar tamaño" aria-hidden="true"></span>'
      +'<span class="np-obj-rotate" title="Rotar" aria-hidden="true">⟳</span>';
    div.addEventListener('pointerdown',e=>npObjDown(e,j));
    div.querySelector('.sheet-obj-del').addEventListener('pointerdown',e=>e.stopPropagation());
    div.querySelector('.sheet-obj-del').addEventListener('click',()=>npObjDelete(j));
    div.querySelector('.sheet-obj-resize').addEventListener('pointerdown',e=>npObjResizeDown(e,j));
    div.querySelector('.np-obj-rotate').addEventListener('pointerdown',e=>npObjRotateDown(e,j));
    const textEl=div.querySelector('.np-obj-text');
    if(textEl){
      textEl.addEventListener('pointerdown',e=>{if(npPrefs.tool==='text')e.stopPropagation()});
      textEl.addEventListener('input',()=>{
        const note=npNote();if(!note||!note.blocks[j])return;
        note.blocks[j].obj.text=textEl.innerText.slice(0,5000);
        note.blocks[j].text=note.blocks[j].obj.text;
        clearTimeout(npTextSaveTimer);npTextSaveTimer=setTimeout(()=>npTouch(note),400);
      });
    }
    layer.appendChild(div);
  });
  npPatchObjects(n);
}
let npTextSaveTimer=null;
function npPatchObjects(n){
  document.querySelectorAll('.sheet-obj[data-obj]').forEach(el=>{
    const j=+el.dataset.obj,b=n.blocks[j];if(!b)return;
    const o=b.obj||{};
    if(npSel.objs.has(j))el.classList.add('np-selected');
    if(o.rot)el.style.transform='rotate('+noteClamp(o.rot,-360,360)+'deg)';
    if(o.op!=null)el.style.opacity=noteClamp(o.op,.05,1);
    if(b.type==='image'&&o.crop){
      const img=el.querySelector('img');
      if(img){
        const c=o.crop;
        img.style.clipPath='inset('+noteClamp(c.t||0,0,90)+'% '+noteClamp(c.r||0,0,90)+'% '
          +noteClamp(c.b||0,0,90)+'% '+noteClamp(c.l||0,0,90)+'%)';
      }
    }
    if(o.kind==='shape'){
      const svg=el.querySelector('svg');
      if(svg)svg.outerHTML=npShapeSvg(o.shape,o.color,o.sides);
    }
    if(!el.querySelector('.np-obj-rotate')&&!npIsProObj(b)){
      const rot=document.createElement('span');
      rot.className='np-obj-rotate';rot.title='Rotar';rot.textContent='⟳';
      rot.addEventListener('pointerdown',e=>npObjRotateDown(e,j));
      el.appendChild(rot);
    }
  });
}
function npObjDelete(j){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  npPushUndo(n);n.blocks.splice(j,1);npSel.objs.delete(j);noteSelObj=null;
  npTouch(n);render();
}
function npObjDown(e,j){
  if(npPrefs.tool!=='text')return;
  if(e.target.closest('a,video,audio,.np-obj-text'))return;
  const n=npNote(),page=notePageEl();if(!n||!page||!n.blocks[j])return;
  e.preventDefault();e.stopPropagation();
  npSel={strokes:new Set(),objs:new Set([j])};noteSelObj=j;npRefreshSelUi();
  const el=e.currentTarget,pr=page.getBoundingClientRect();
  npDrag={mode:'obj-move',j,startX:e.clientX,startY:e.clientY,orig:noteLayout(n.blocks[j]),pageW:pr.width,pushed:false};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=npObjDragMove;el.onpointerup=npObjDragUp;el.onpointercancel=npObjDragUp;
}
function npObjResizeDown(e,j){
  e.preventDefault();e.stopPropagation();
  const n=npNote(),page=notePageEl();if(!n||!page||!n.blocks[j])return;
  const el=e.currentTarget.closest('.sheet-obj');
  npSel={strokes:new Set(),objs:new Set([j])};npRefreshSelUi();
  npDrag={mode:'obj-resize',j,startX:e.clientX,startY:e.clientY,orig:noteLayout(n.blocks[j]),
    pageW:page.getBoundingClientRect().width,pushed:false};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=npObjDragMove;el.onpointerup=npObjDragUp;el.onpointercancel=npObjDragUp;
}
function npObjRotateDown(e,j){
  e.preventDefault();e.stopPropagation();
  const n=npNote(),page=notePageEl();if(!n||!page||!n.blocks[j])return;
  const el=e.currentTarget.closest('.sheet-obj'),r=el.getBoundingClientRect();
  npSel={strokes:new Set(),objs:new Set([j])};npRefreshSelUi();
  npDrag={mode:'obj-rotate',j,cx:r.left+r.width/2,cy:r.top+r.height/2,
    startAng:Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2)),
    origRot:+(n.blocks[j].obj&&n.blocks[j].obj.rot)||0,pushed:false};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=npObjDragMove;el.onpointerup=npObjDragUp;el.onpointercancel=npObjDragUp;
}
function npObjDragMove(e){
  if(!npDrag||!npDrag.mode.startsWith('obj-'))return;
  const n=npNote();if(!n||!n.blocks[npDrag.j])return;
  if(!npDrag.pushed){npPushUndo(n);npDrag.pushed=true}
  const b=n.blocks[npDrag.j],el=document.querySelector('.sheet-obj[data-obj="'+npDrag.j+'"]');
  if(npDrag.mode==='obj-rotate'){
    const ang=Math.atan2(e.clientY-npDrag.cy,e.clientX-npDrag.cx);
    b.obj=b.obj||{kind:'shape'};
    b.obj.rot=Math.round((npDrag.origRot+(ang-npDrag.startAng)*180/Math.PI)%360);
    if(el)el.style.transform='rotate('+b.obj.rot+'deg)';
    return;
  }
  const dx=(e.clientX-npDrag.startX)/npDrag.pageW,dy=(e.clientY-npDrag.startY)/npDrag.pageW*900;
  if(npDrag.mode==='obj-move'){
    b.layout={x:noteClamp(npDrag.orig.x+dx,0,.97),y:noteClamp(npDrag.orig.y+dy,0,20000),w:npDrag.orig.w};
  }else{
    b.layout={x:npDrag.orig.x,y:npDrag.orig.y,w:noteClamp(npDrag.orig.w+dx,.05,1)};
  }
  if(el){
    el.style.left=(b.layout.x*100)+'%';el.style.top='calc('+(b.layout.y/9)+'cqw)';
    el.style.width=(b.layout.w*100)+'%';
  }
}
function npObjDragUp(){
  if(!npDrag||!npDrag.mode.startsWith('obj-'))return;
  const n=npNote(),el=document.querySelector('.sheet-obj[data-obj="'+npDrag.j+'"]');
  if(el){el.onpointermove=null;el.onpointerup=null;el.onpointercancel=null}
  npDrag=null;
  if(n)npTouch(n);
  npRefreshSelUi();
}

/* ---------- Insertar ---------- */
function npInsertBlock(block){
  const n=npNote();if(!n||noteGuardLocked(n.id))return -1;
  npPushUndo(n);n.blocks=n.blocks||[];n.blocks.push(block);
  const j=n.blocks.length-1;
  npSel={strokes:new Set(),objs:new Set([j])};noteSelObj=j;
  npTouch(n);render();
  return j;
}
function npCursorLayout(w){
  return {x:noteClamp(noteCursor.x-w/2,0,1-w),y:noteClamp(noteCursor.y,0,20000),w};
}
function npInsertShape(shape){
  npPrefs.shape=shape;npSavePrefs();
  npInsertBlock({type:'text',text:'',
    obj:{kind:'shape',shape,color:npPrefs.color,sides:npPrefs.sides,rot:0,op:npPrefs.opacity},
    layout:npCursorLayout(shape==='line'||shape==='arrow'||shape==='dashed'?.36:.24)});
}
function npInsertTextbox(sticky){
  npInsertBlock({type:'text',text:sticky?'Nota…':'Escribe aquí…',
    obj:{kind:sticky?'sticky':'textbox',text:sticky?'Nota…':'Escribe aquí…',
      color:sticky?'#111111':npPrefs.color,size:npPrefs.textSize,rot:0,op:1},
    layout:npCursorLayout(sticky?.26:.4)});
}
function npInsertLink(){
  const url=prompt('Enlace (https://…):');if(url==null)return;
  const safe=UniPure.safeUrl(url.trim());
  if(!safe)return alert('Ese enlace no es válido (solo http/https).');
  const text=prompt('Texto del enlace:',safe)||safe;
  npInsertBlock({type:'text',text:text.slice(0,200),
    obj:{kind:'link',url:safe,text:text.slice(0,200),rot:0,op:1},
    layout:npCursorLayout(.42)});
}
function npInsertMediaLink(){
  const url=prompt('Enlace de video o audio (https://…):');if(url==null)return;
  const safe=UniPure.safeUrl(url.trim());
  if(!safe)return alert('Ese enlace no es válido (solo http/https).');
  const kind=/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(safe)?'audio':'video';
  npInsertBlock({type:'text',text:'',
    obj:{kind:'link',media:kind,url:safe,text:'',rot:0,op:1},
    layout:npCursorLayout(.5)});
}
function npInsertMediaFile(inp){
  const f=inp.files&&inp.files[0];inp.value='';if(!f)return;
  if(!/^(video|audio)\//.test(f.type))return alert('Elige un archivo de video o audio.');
  if(f.size>700000)return alert('Ese archivo pesa demasiado para guardarlo dentro del apunte (máx. ~700 KB). Usa «Multimedia por enlace».');
  const reader=new FileReader();
  reader.onload=()=>{
    const data=String(reader.result||'');
    if(!npSafeMediaUrl(data))return alert('No se pudo leer ese archivo multimedia.');
    npInsertBlock({type:'text',text:'',
      obj:{kind:'link',media:f.type.startsWith('audio')?'audio':'video',url:data,text:'',rot:0,op:1},
      layout:npCursorLayout(.5)});
  };
  reader.readAsDataURL(f);
}
function npInsertImage(inp){
  const f=inp.files&&inp.files[0];inp.value='';if(!f)return;
  const img=new Image();
  img.onload=()=>{
    const scale=Math.min(1,1000/img.width),c=document.createElement('canvas');
    c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(img.src);
    npInsertBlock({type:'image',src:c.toDataURL('image/jpeg',.8),
      obj:{kind:'image',crop:{t:0,r:0,b:0,l:0},rot:0,op:1},
      layout:npCursorLayout(.46)});
  };
  img.onerror=()=>alert('No se pudo leer esa imagen.');
  img.src=URL.createObjectURL(f);
}
function npCropSet(side,val){
  const n=npNote();if(!n||npSel.objs.size!==1)return;
  const j=[...npSel.objs][0],b=n.blocks[j];
  if(!b||b.type!=='image')return;
  b.obj=b.obj||{kind:'image'};
  b.obj.crop=b.obj.crop||{t:0,r:0,b:0,l:0};
  b.obj.crop[side]=Math.round(noteClamp(val,0,90));
  npTouch(n);npPatchObjects(n);
}
function npObjWidthSet(val){
  const n=npNote();if(!n||npSel.objs.size!==1)return;
  const j=[...npSel.objs][0],b=n.blocks[j];if(!b)return;
  const l=noteLayout(b);b.layout={x:l.x,y:l.y,w:noteClamp(val,.05,1)};
  npTouch(n);npPositionSelObjs(n);
}
function npObjOpacitySet(val){
  const n=npNote();if(!n||!npSelCount())return;
  npSel.objs.forEach(j=>{
    const b=n.blocks[j];if(!b)return;
    b.obj=b.obj||{kind:'shape'};b.obj.op=noteClamp(val,.05,1);
  });
  const strokes=npInkStrokes(n);
  npSel.strokes.forEach(i=>{if(strokes[i])strokes[i].op=noteClamp(val,.05,1)});
  npTouch(n);npPatchObjects(n);noteInkDraw(n.id);
}

/* ---------- Instrumentos: regla, transportador, compás ---------- */
function npInst(name){
  const base=NP_INST_DEFAULTS[name];
  npPrefs.instruments[name]=Object.assign({},base,npPrefs.instruments[name]||{});
  return npPrefs.instruments[name];
}
function npInstToggle(name){
  const inst=npInst(name);inst.on=!inst.on;npSavePrefs();npRenderInstruments();npRefreshBar();
}
function npInstSvg(name,inst){
  if(name==='ruler'){
    let marks='';
    for(let i=0;i<=30;i++){
      const x=10+i*31.3,h=i%5===0?26:(i%1===0?14:8);
      marks+='<line x1="'+x+'" y1="0" x2="'+x+'" y2="'+h+'" stroke="#78716c" stroke-width="1.5"/>'
        +(i%5===0?'<text x="'+x+'" y="44" font-size="15" text-anchor="middle" fill="#57534e">'+i+'</text>':'');
    }
    return '<svg viewBox="0 0 960 64" aria-hidden="true"><rect x="1" y="1" width="958" height="62" rx="8" fill="rgba(254,243,199,.82)" stroke="#d6d3d1"/>'+marks+'</svg>';
  }
  if(name==='protractor'){
    let marks='';
    for(let d=0;d<=180;d+=10){
      const a=Math.PI-d*Math.PI/180,r1=d%30===0?128:142;
      marks+='<line x1="'+(180+r1*Math.cos(a)).toFixed(1)+'" y1="'+(180-r1*Math.sin(a)).toFixed(1)
        +'" x2="'+(180+158*Math.cos(a)).toFixed(1)+'" y2="'+(180-158*Math.sin(a)).toFixed(1)+'" stroke="#78716c" stroke-width="1.5"/>'
        +(d%30===0?'<text x="'+(180+112*Math.cos(a)).toFixed(1)+'" y="'+(186-112*Math.sin(a)).toFixed(1)+'" font-size="15" text-anchor="middle" fill="#57534e">'+d+'</text>':'');
    }
    return '<svg viewBox="0 0 360 190" aria-hidden="true"><path d="M20 180 A160 160 0 0 1 340 180 Z" fill="rgba(224,242,254,.75)" stroke="#bae6fd"/>'+marks
      +'<circle cx="180" cy="180" r="4" fill="#57534e"/></svg>';
  }
  const r=noteClamp(inst.radius||140,30,420),spread=noteClamp(r/3.2,14,80);
  return '<svg viewBox="0 0 240 300" aria-hidden="true">'
    +'<circle cx="120" cy="34" r="13" fill="none" stroke="#57534e" stroke-width="6"/>'
    +'<line x1="120" y1="44" x2="'+(120-spread)+'" y2="286" stroke="#57534e" stroke-width="7" stroke-linecap="round"/>'
    +'<line x1="120" y1="44" x2="'+(120+spread)+'" y2="286" stroke="#2563eb" stroke-width="7" stroke-linecap="round"/>'
    +'<circle cx="'+(120+spread)+'" cy="286" r="7" fill="#2563eb"/></svg>';
}
function npRenderInstruments(){
  const page=notePageEl();if(!page)return;
  let layer=page.querySelector('.np-instruments');
  if(!layer){layer=document.createElement('div');layer.className='np-instruments';page.appendChild(layer)}
  layer.innerHTML='';
  ['ruler','protractor','compass'].forEach(name=>{
    const inst=npInst(name);if(!inst.on)return;
    const div=document.createElement('div');
    div.className='np-inst np-inst-'+name;div.dataset.inst=name;
    div.style.left=(noteClamp(inst.x,0,.95)*100)+'%';
    div.style.top='calc('+(noteClamp(inst.y,0,20000)/9)+'cqw)';
    div.style.width=((inst.len||.4)*100)+'%';
    div.style.transform='rotate('+(+inst.rot||0)+'deg)';
    div.innerHTML=npInstSvg(name,inst)
      +'<span class="np-inst-rot" title="Rotar instrumento">⟳</span>'
      +(name==='compass'?'<button type="button" class="np-inst-draw" title="Trazar círculo con el compás">○ Trazar</button>':'');
    div.addEventListener('pointerdown',e=>npInstDown(e,name,false));
    div.querySelector('.np-inst-rot').addEventListener('pointerdown',e=>npInstDown(e,name,true));
    const drawBtn=div.querySelector('.np-inst-draw');
    if(drawBtn){
      drawBtn.addEventListener('pointerdown',e=>e.stopPropagation());
      drawBtn.addEventListener('click',()=>npCompassDraw());
    }
    layer.appendChild(div);
  });
}
function npInstDown(e,name,rotate){
  e.preventDefault();e.stopPropagation();
  const inst=npInst(name),page=notePageEl();if(!page)return;
  const el=e.currentTarget.closest('.np-inst'),r=el.getBoundingClientRect();
  npDrag={mode:rotate?'inst-rotate':'inst-move',name,startX:e.clientX,startY:e.clientY,
    orig:Object.assign({},inst),pageW:page.getBoundingClientRect().width,
    cx:r.left+r.width/2,cy:r.top+r.height/2,
    startAng:Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))};
  el.setPointerCapture&&e.pointerId!=null&&el.setPointerCapture(e.pointerId);
  el.onpointermove=npInstMove;el.onpointerup=npInstUp;el.onpointercancel=npInstUp;
}
function npInstMove(e){
  if(!npDrag||!npDrag.mode.startsWith('inst-'))return;
  const inst=npInst(npDrag.name);
  if(npDrag.mode==='inst-rotate'){
    const ang=Math.atan2(e.clientY-npDrag.cy,e.clientX-npDrag.cx);
    inst.rot=Math.round(((+npDrag.orig.rot||0)+(ang-npDrag.startAng)*180/Math.PI)%360);
  }else{
    inst.x=noteClamp(npDrag.orig.x+(e.clientX-npDrag.startX)/npDrag.pageW,0,.95);
    inst.y=noteClamp(npDrag.orig.y+(e.clientY-npDrag.startY)/npDrag.pageW*900,0,20000);
  }
  const el=document.querySelector('.np-inst[data-inst="'+npDrag.name+'"]');
  if(el){
    el.style.left=(inst.x*100)+'%';el.style.top='calc('+(inst.y/9)+'cqw)';
    el.style.transform='rotate('+(+inst.rot||0)+'deg)';
  }
}
function npInstUp(){
  if(!npDrag||!npDrag.mode.startsWith('inst-'))return;
  const el=document.querySelector('.np-inst[data-inst="'+npDrag.name+'"]');
  if(el){el.onpointermove=null;el.onpointerup=null;el.onpointercancel=null}
  npDrag=null;npSavePrefs();
}
function npCompassRadius(val){
  const inst=npInst('compass');inst.radius=noteClamp(val,30,420);npSavePrefs();npRenderInstruments();
}
function npCompassDraw(){
  const n=npNote();if(!n||noteGuardLocked(n.id))return;
  const inst=npInst('compass');
  const cx=noteClamp(inst.x+.13,0,1),cy=inst.y+40,r=noteClamp(inst.radius||140,30,420);
  npPushUndo(n);
  const pts=[];
  for(let i=0;i<=72;i++){
    const a=i/72*2*Math.PI;
    pts.push([noteClamp(cx+Math.cos(a)*r/900,0,1),noteClamp(cy+Math.sin(a)*r,0,20000),.5]);
  }
  noteInkBlock(n,true).ink.strokes.push({c:npPrefs.color,w:npPrefs.width,hl:false,
    tool:'inkpen',op:npPrefs.opacity,style:npPrefs.style,pts});
  npTouch(n);noteInkDraw(n.id);
}

/* ---------- Overlay de selección / vista previa ---------- */
function npOverlay(){
  const page=notePageEl();if(!page)return null;
  let ov=page.querySelector('.np-overlay');
  if(!ov){
    ov=document.createElement('div');ov.className='np-overlay';
    ov.innerHTML='<svg class="np-overlay-svg" preserveAspectRatio="none" aria-hidden="true"></svg>'
      +'<div class="np-sel-box" hidden></div><div class="np-eraser-ring" hidden></div>';
    page.appendChild(ov);
  }
  return ov;
}
function npOverlayRect(rect,lassoPts){
  const ov=npOverlay();if(!ov)return;
  const page=notePageEl(),h=Math.max(page.scrollHeight,page.clientHeight)/(page.clientWidth/900);
  const svg=ov.querySelector('.np-overlay-svg');
  svg.setAttribute('viewBox','0 0 900 '+Math.round(h));
  if(lassoPts&&lassoPts.length>1){
    svg.innerHTML='<polygon points="'+lassoPts.map(p=>(p[0]*900).toFixed(1)+','+p[1].toFixed(1)).join(' ')
      +'" fill="rgba(37,99,235,.10)" stroke="#2563eb" stroke-width="2" stroke-dasharray="7 5"/>';
  }else if(rect){
    svg.innerHTML='<rect x="'+(rect.x0*900)+'" y="'+rect.y0+'" width="'+((rect.x1-rect.x0)*900)
      +'" height="'+(rect.y1-rect.y0)+'" fill="rgba(37,99,235,.10)" stroke="#2563eb" stroke-width="2" stroke-dasharray="7 5"/>';
  }else svg.innerHTML='';
}
function npRefreshSelUi(){
  const n=npNote(),ov=npOverlay();
  document.querySelectorAll('.sheet-obj[data-obj]').forEach(el=>{
    el.classList.toggle('np-selected',npSel.objs.has(+el.dataset.obj));
  });
  if(ov){
    const box=ov.querySelector('.np-sel-box'),bb=n?npSelBBox(n):null;
    if(bb&&npSelCount()){
      box.hidden=false;
      box.style.left=(bb.x0*100)+'%';box.style.top='calc('+(bb.y0/9)+'cqw)';
      box.style.width=((bb.x1-bb.x0)*100)+'%';
      box.style.height='calc('+((bb.y1-bb.y0)/9)+'cqw)';
    }else box.hidden=true;
  }
  const bar=$('npSelBar');
  if(bar){bar.innerHTML=npSelBarHtml();bar.hidden=!npSelCount()}
  if(n)noteInkDraw(n.id);
}

/* ---------- Herramientas y preferencias ---------- */
function npToolCategory(tool){
  if(NP_DRAW_TOOLS.includes(tool))return 'draw';
  if(tool==='eraser')return 'eraser';
  if(tool==='shape')return 'shape';
  if(tool==='select'||tool==='lasso')return 'select';
  if(tool==='textbox')return 'textbox';
  return tool;
}
const npOrigSetTool=noteSetTool;
noteSetTool=function(id,tool){
  /* el riel original sigue funcionando y se traduce a herramientas PRO */
  if(tool==='pen')tool='ballpoint';
  if(tool==='highlight')tool='highlighter';
  npSetTool(tool);
};
function npSetTool(tool){
  const n=npNote();
  if(tool==='highlighter'){
    const sel=window.getSelection();
    if(sel&&String(sel).trim()&&noteActiveEditor()&&noteActiveEditor().contains(sel.anchorNode)){
      noteFormat('highlight');tool='text';
    }
  }
  npPrefs.tool=tool;
  if(NP_DRAW_TOOLS.includes(tool)){
    const preset=NP_PENS[tool];
    npPrefs.width=preset.w;
    if(tool==='highlighter'&&npPrefs.color==='#111111')npPrefs.color='#facc15';
    npPrefs.opacity=preset.op;
  }
  npSavePrefs();
  noteTool=tool==='text'?'text':(tool==='eraser'?'eraser':'pen');
  notePen.color=npPrefs.color;notePen.width=npPrefs.width;
  document.querySelectorAll('.sheet-rail-btn[data-tool]').forEach(el=>{
    const map={text:'text',ballpoint:'pen',highlighter:'highlight',eraser:'eraser'};
    el.classList.toggle('active',el.dataset.tool===(map[tool]||''));
  });
  const cv=document.querySelector('.sheet-ink');
  if(cv)cv.classList.toggle('active',tool!=='text');
  const panel=$('notePenPanel');if(panel)panel.style.display='none';
  const fb=document.querySelector('.sheet-formatbar');
  if(fb)fb.style.display=tool==='text'?'':'none';
  if(tool==='text'){const el=noteActiveEditor();if(el)el.focus()}
  npRefreshBar();
  if(n)npRefreshSelUi();
}
const npOrigPenSet=notePenSet;
notePenSet=function(key,val){
  if(key==='color')npSetColor(val);
  else if(key==='width'){npPrefs.width=noteClamp(val,1,24);notePen.width=npPrefs.width;npSavePrefs();npRefreshBar()}
};
function npSetColor(c){
  if(!/^#[0-9a-f]{6}$/i.test(c||''))return;
  npPrefs.color=c;notePen.color=c;
  npPrefs.recent=[c,...npPrefs.recent.filter(x=>x!==c)].slice(0,10);
  npSavePrefs();npRefreshBar();
}
function npPaletteAdd(){
  if(!npPrefs.palette.includes(npPrefs.color))npPrefs.palette.push(npPrefs.color);
  npPrefs.palette=npPrefs.palette.slice(0,24);npSavePrefs();npRefreshBar();
}
function npPaletteRemove(c){
  npPrefs.palette=npPrefs.palette.filter(x=>x!==c);npSavePrefs();npRefreshBar();
}
function npPrefSet(key,val){
  if(key==='width')val=noteClamp(val,1,24);
  if(key==='opacity')val=noteClamp(val,.05,1);
  if(key==='eraserSize')val=noteClamp(val,6,120);
  if(key==='sides')val=Math.round(noteClamp(val,3,12));
  if(key==='textSize')val=Math.round(noteClamp(val,10,48));
  npPrefs[key]=val;npSavePrefs();
  notePen.color=npPrefs.color;notePen.width=npPrefs.width;
  npRefreshBar();
}

/* ---------- Puntero sobre la hoja (sustituye tinta de js/04) ---------- */
let npPinch=null;
function npRectFrom(a,b){
  return {x0:Math.min(a[0],b[0]),y0:Math.min(a[1],b[1]),x1:Math.max(a[0],b[0]),y1:Math.max(a[1],b[1])};
}
const npOrigInkDown=noteInkDown,npOrigInkMove=noteInkMove,npOrigInkUp=noteInkUp;
noteInkDown=function(e,id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  npCurId=id;
  const tool=npPrefs.tool;
  if(tool==='text')return;
  if(npPrefs.palm&&e.pointerType==='touch'&&tool!=='pan')return; /* rechazo de palma/dedo */
  if(noteLocked(n)&&tool!=='pan'&&tool!=='select'&&tool!=='lasso')return;
  e.preventDefault();
  const pt=npPt(e);
  e.currentTarget.setPointerCapture&&e.pointerId!=null&&e.currentTarget.setPointerCapture(e.pointerId);
  if(tool==='pan'){
    npDrag={mode:'pan',startX:e.clientX,startY:e.clientY,origTx:npView.tx,origTy:npView.ty};
    return;
  }
  if(tool==='textbox'){
    noteCursor={x:pt[0],y:pt[1]};
    npInsertTextbox(false);
    npSetTool('text');
    return;
  }
  if(tool==='select'||tool==='lasso'){
    const bb=npSelBBox(n);
    if(bb&&npSelCount()&&npInRect(pt,bb)){
      npPushUndo(n);
      npDrag={mode:'sel-move',start:pt,last:pt,moved:false};
      return;
    }
    npDrag={mode:tool,start:pt,last:pt,pts:[pt]};
    return;
  }
  if(tool==='eraser'){
    npPushUndo(n);npPendingObjDelete=new Set();
    if(npPrefs.eraserMode==='area'){npDrag={mode:'erase-area',start:pt,last:pt};return}
    npDrag={mode:'erase',last:pt};
    npEraseAt(n,pt);
    return;
  }
  if(tool==='shape'){
    npDrag={mode:'shape',start:pt,last:pt};
    return;
  }
  if(NP_DRAW_TOOLS.includes(tool)){
    npPushUndo(n);
    const b=noteInkBlock(n,true);
    const stroke={c:npPrefs.color,w:npPrefs.width,hl:tool==='highlighter',tool,
      op:npPrefs.opacity,style:npPrefs.style,pressure:npPrefs.pressure,
      smooth:npPrefs.smooth,
      tilt:noteClamp((Math.abs(e.tiltX||0)+Math.abs(e.tiltY||0))/90,0,1),
      pts:[[pt[0],pt[1],npPrefs.pressure?pt[2]:.5]]};
    b.ink.strokes.push(stroke);
    if(b.ink.strokes.length>600)b.ink.strokes.splice(0,b.ink.strokes.length-600);
    npDrag={mode:'draw',stroke,last:pt};
    noteInkDraw(id);
  }
};
noteInkMove=function(e,id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  if(npPinch)return;
  const pt=npPt(e);
  /* anillo del borrador */
  const ov=npOverlay();
  if(ov){
    const ring=ov.querySelector('.np-eraser-ring');
    if(npPrefs.tool==='eraser'&&npPrefs.eraserMode!=='area'){
      ring.hidden=false;
      const d=npPrefs.eraserSize*2/9;
      ring.style.left='calc('+(pt[0]*100)+'% - '+(d/2)+'cqw)';
      ring.style.top='calc('+((pt[1]-npPrefs.eraserSize)/9)+'cqw)';
      ring.style.width=d+'cqw';ring.style.height=d+'cqw';
    }else ring.hidden=true;
  }
  if(!npDrag)return;
  e.preventDefault();
  const d=npDrag;
  if(d.mode==='pan'){
    npView.tx=d.origTx+(e.clientX-d.startX);
    npView.ty=d.origTy+(e.clientY-d.startY);
    npApplyView();return;
  }
  if(d.mode==='draw'){
    const pts=d.stroke.pts,last=pts[pts.length-1];
    if(Math.hypot((pt[0]-last[0])*900,pt[1]-last[1])<1.6)return;
    if(pts.length<1500)pts.push([pt[0],pt[1],npPrefs.pressure?pt[2]:.5]);
    d.stroke.tilt=noteClamp((Math.abs(e.tiltX||0)+Math.abs(e.tiltY||0))/90,0,1);
    d.last=pt;noteInkDraw(id);return;
  }
  if(d.mode==='erase'){d.last=pt;npEraseAt(n,pt);return}
  if(d.mode==='erase-area'||d.mode==='select'||d.mode==='shape'){
    d.last=pt;npOverlayRect(npRectFrom(d.start,pt));return;
  }
  if(d.mode==='lasso'){
    d.last=pt;
    const last=d.pts[d.pts.length-1];
    if(Math.hypot((pt[0]-last[0])*900,pt[1]-last[1])>4)d.pts.push(pt);
    npOverlayRect(null,d.pts);return;
  }
  if(d.mode==='sel-move'){
    const dx=pt[0]-d.last[0],dy=pt[1]-d.last[1];
    d.last=pt;d.moved=true;
    npSelTransform((x,y)=>[x+dx,y+dy]);
    noteInkDraw(id);npPositionSelObjs(n);npRefreshSelUi();
  }
};
noteInkUp=function(id){
  const n=db.notes.find(x=>x.id===id);
  if(!npDrag||!n){npDrag=null;return}
  const d=npDrag;npDrag=null;
  npOverlayRect(null);
  if(d.mode==='pan'){return}
  if(d.mode==='draw'){
    if(npPrefs.smooth&&d.stroke.pts.length>4){
      /* suavizado Chaikin ligero, conserva presión */
      const pts=d.stroke.pts,out=[pts[0]];
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i];
        out.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25,(a[2]+b[2])/2]);
        out.push([a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75,(a[2]+b[2])/2]);
      }
      out.push(pts[pts.length-1]);
      d.stroke.pts=out.slice(0,1500);
    }
    if(npPrefs.recognize){
      const found=npClassifyStroke(d.stroke);
      if(found){
        const strokes=npInkStrokes(n),idx=strokes.indexOf(d.stroke);
        if(idx>=0)strokes.splice(idx,1);
        n.blocks.push(npShapeBlock(found.shape,found.bb,d.stroke.c,found.sides?{sides:found.sides}:null));
        npTouch(n);render();return;
      }
    }
    npTouch(n);noteInkDraw(id);return;
  }
  if(d.mode==='erase'){
    if(npPendingObjDelete.size){
      [...npPendingObjDelete].sort((a,b)=>b-a).forEach(j=>n.blocks.splice(j,1));
      npPendingObjDelete=new Set();npSel.objs.clear();noteSelObj=null;
      npTouch(n);render();return;
    }
    npTouch(n);return;
  }
  if(d.mode==='erase-area'){
    npEraseArea(n,npRectFrom(d.start,d.last));npTouch(n);return;
  }
  if(d.mode==='select'){
    const rect=npRectFrom(d.start,d.last);
    if((rect.x1-rect.x0)*900<6&&rect.y1-rect.y0<6){
      npSel={strokes:new Set(),objs:new Set()};
      for(let j=n.blocks.length-1;j>=0;j--){
        if(npIsAnyObj(n.blocks[j])&&npInRect(d.last,npObjBBox(n,j))){npSel.objs.add(j);break}
      }
      if(!npSel.objs.size){
        const strokes=npInkStrokes(n);
        for(let i=strokes.length-1;i>=0;i--){
          if(npStrokeNear(strokes[i],d.last,14)){npSel.strokes.add(i);break}
        }
      }
      npExpandGroups(n);npRefreshSelUi();
    }
    else{npSelectInRect(n,rect);npRefreshSelUi()}
    return;
  }
  if(d.mode==='lasso'){
    if(d.pts.length<3)npSelClear();
    else{npSelectInLasso(n,d.pts);npRefreshSelUi()}
    return;
  }
  if(d.mode==='sel-move'){if(d.moved)npTouch(n);npRefreshSelUi();return}
  if(d.mode==='shape'){
    const rect=npRectFrom(d.start,d.last);
    if((rect.x1-rect.x0)*900<10&&rect.y1-rect.y0<10){
      noteCursor={x:d.start[0],y:d.start[1]};npInsertShape(npPrefs.shape);return;
    }
    npPushUndo(n);
    n.blocks.push(npShapeBlock(npPrefs.shape,rect,npPrefs.color,
      {sides:npPrefs.sides,op:npPrefs.opacity}));
    npSel={strokes:new Set(),objs:new Set([n.blocks.length-1])};
    npTouch(n);render();
  }
};
function npApplyView(){
  const page=notePageEl();if(!page)return;
  page.style.transform='translate('+npView.tx+'px,'+npView.ty+'px) scale('+npView.scale+')';
  page.style.transformOrigin='top center';
  const label=$('npZoomLabel');if(label)label.textContent=Math.round(npView.scale*100)+'%';
}
function npZoomSet(scale){
  npView.scale=noteClamp(scale,.4,3);
  if(npView.scale===1){npView.tx=0;npView.ty=0}
  npApplyView();
}

/* ---------- Captura PNG de la hoja ---------- */
function npWrapText(ctx,text,x,y,maxW,lineH){
  const words=String(text||'').split(/\s+/);let line='';
  for(const word of words){
    const test=line?line+' '+word:word;
    if(ctx.measureText(test).width>maxW&&line){ctx.fillText(line,x,y);y+=lineH;line=word}
    else line=test;
  }
  if(line){ctx.fillText(line,x,y);y+=lineH}
  return y;
}
async function npCapturePng(){
  const n=npNote();if(!n)return;
  npSyncPage(n);
  const page=n.pages[n.pageIdx],cfg=n.pageCfg||{};
  const W=1600,scale=W/900;
  const pageEl=notePageEl();
  const contentH=pageEl?Math.max(pageEl.scrollHeight,pageEl.clientHeight)/(pageEl.clientWidth/900):1240;
  const H=Math.round(Math.max(1100,Math.min(6000,contentH))*scale);
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');ctx.scale(scale,scale);
  const hBase=H/scale;
  const tints={blanco:'#ffffff',crema:'#fff8e7',rosa:'#fff1f5',celeste:'#eff7ff',menta:'#effbf3',oscuro:'#171a21'};
  ctx.fillStyle=tints[page.tint]||'#ffffff';ctx.fillRect(0,0,900,hBase);
  /* patrón de papel aproximado */
  const spacing=cfg.spacing||28;ctx.strokeStyle='rgba(120,113,108,.35)';ctx.lineWidth=1;
  const paper=page.paper;
  if(['rayado','cornell','listas','planificacion'].includes(paper)){
    for(let y=spacing*2;y<hBase;y+=spacing){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(900,y);ctx.stroke()}
  }
  if(['cuadriculado','matematicas','milimetrado'].includes(paper)){
    const step=paper==='milimetrado'?Math.max(6,spacing/5):spacing;
    for(let x=step;x<900;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,hBase);ctx.stroke()}
    for(let y=step;y<hBase;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(900,y);ctx.stroke()}
  }
  if(['punteado','diagramas'].includes(paper)){
    ctx.fillStyle='rgba(120,113,108,.5)';
    for(let x=spacing;x<900;x+=spacing)for(let y=spacing;y<hBase;y+=spacing){
      ctx.beginPath();ctx.arc(x,y,1.6,0,7);ctx.fill();
    }
  }
  if(paper==='musical'){
    for(let top=60;top<hBase;top+=spacing*6)for(let i=0;i<5;i++){
      ctx.beginPath();ctx.moveTo(30,top+i*spacing*.55);ctx.lineTo(870,top+i*spacing*.55);ctx.stroke();
    }
  }
  if(paper==='cornell'){
    ctx.strokeStyle='rgba(220,38,38,.45)';
    ctx.beginPath();ctx.moveTo(252,0);ctx.lineTo(252,hBase);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,hBase*.82);ctx.lineTo(900,hBase*.82);ctx.stroke();
  }
  const dark=page.tint==='oscuro';
  ctx.fillStyle=dark?'#e8eaf0':'#1c1917';
  const margin=cfg.margin||56;
  let y=margin+34;
  ctx.font='700 40px system-ui,sans-serif';
  y=npWrapText(ctx,n.name||'',margin,y,900-margin*2,48)+16;
  ctx.font='24px system-ui,sans-serif';
  const strip=t=>typeof noteStripMarks==='function'?noteStripMarks(t||''):String(t||'');
  String(strip(n.body)).split('\n').forEach(line=>{y=npWrapText(ctx,line,margin,y,900-margin*2,36)});
  (n.blocks||[]).forEach(b=>{
    if(noteIsInk(b)||npIsAnyObj(b))return;
    if(b.type==='h2'){ctx.font='700 32px system-ui,sans-serif';y=npWrapText(ctx,strip(b.text),margin,y+14,900-margin*2,42);ctx.font='24px system-ui,sans-serif'}
    else if(b.text)String(strip(b.text)).split('\n').forEach(line=>{y=npWrapText(ctx,line,margin,y,900-margin*2,36)});
  });
  /* objetos */
  for(const b of (n.blocks||[])){
    if(!npIsAnyObj(b))continue;
    const l=noteLayout(b),o=b.obj||{},x=l.x*900,w=l.w*900;
    ctx.save();
    ctx.globalAlpha=o.op==null?1:noteClamp(o.op,.05,1);
    if(o.rot){ctx.translate(x+w/2,l.y+w/2);ctx.rotate(o.rot*Math.PI/180);ctx.translate(-(x+w/2),-(l.y+w/2))}
    if(b.type==='image'){
      const src=(typeof b.src==='string'&&(b.src.startsWith('data:image/')||UniPure.safeUrl(b.src)))?b.src:'';
      if(src){
        try{
          const img=await new Promise((res,rej)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>res(im);im.onerror=rej;im.src=src});
          const crop=o.crop||{t:0,r:0,b:0,l:0};
          const sx=img.width*(crop.l||0)/100,sy=img.height*(crop.t||0)/100;
          const sw=img.width*(1-((crop.l||0)+(crop.r||0))/100),sh=img.height*(1-((crop.t||0)+(crop.b||0))/100);
          ctx.drawImage(img,sx,sy,sw,sh,x,l.y,w,w*sh/Math.max(1,sw));
        }catch(e){ctx.strokeStyle='#a8a29e';ctx.strokeRect(x,l.y,w,w*.66)}
      }
    }else if(o.kind==='sticker'){
      ctx.font=Math.round(w*.9)+'px system-ui';ctx.textAlign='center';
      ctx.fillText(NOTE_STICKERS.includes(o.emoji)?o.emoji:'⭐',x+w/2,l.y+w*.85);ctx.textAlign='left';
    }else if(o.kind==='shape'){
      ctx.strokeStyle=npColor(o.color);ctx.fillStyle=npColor(o.color)+'24';ctx.lineWidth=5;
      const h=w*.8;
      ctx.beginPath();
      if(o.shape==='circle'||o.shape==='oval')ctx.ellipse(x+w/2,l.y+h/2,w/2,h/2,0,0,7);
      else if(o.shape==='triangle'){ctx.moveTo(x+w/2,l.y);ctx.lineTo(x+w,l.y+h);ctx.lineTo(x,l.y+h);ctx.closePath()}
      else if(o.shape==='line'||o.shape==='dashed'||o.shape==='arrow'){
        if(o.shape==='dashed')ctx.setLineDash([14,10]);
        ctx.moveTo(x,l.y+h/2);ctx.lineTo(x+w,l.y+h/2);
        if(o.shape==='arrow'){ctx.moveTo(x+w-22,l.y+h/2-14);ctx.lineTo(x+w,l.y+h/2);ctx.lineTo(x+w-22,l.y+h/2+14)}
      }else if(o.shape==='polygon'){
        const sides=Math.round(noteClamp(o.sides||5,3,12));
        for(let i=0;i<sides;i++){
          const a=-Math.PI/2+i*2*Math.PI/sides,px=x+w/2+Math.cos(a)*w/2,py=l.y+h/2+Math.sin(a)*h/2;
          i?ctx.lineTo(px,py):ctx.moveTo(px,py);
        }
        ctx.closePath();
      }else ctx.rect(x,l.y,w,o.shape==='square'?w:h);
      ctx.fill();ctx.stroke();ctx.setLineDash([]);
    }else if(o.kind==='textbox'||o.kind==='sticky'){
      if(o.kind==='sticky'){ctx.fillStyle='#fef08a';ctx.fillRect(x,l.y,w,Math.max(90,w*.7))}
      ctx.fillStyle=npColor(o.color,'#111111');
      ctx.font=(o.size||18)*1.6+'px system-ui,sans-serif';
      let ty=l.y+34;
      String(o.text||'').split('\n').forEach(line=>{ty=npWrapText(ctx,line,x+12,ty,w-24,(o.size||18)*2.1)});
    }else if(o.kind==='link'){
      ctx.fillStyle='#2563eb';ctx.font='24px system-ui,sans-serif';
      npWrapText(ctx,'🔗 '+(o.text||o.url||''),x,l.y+28,w,32);
    }
    ctx.restore();
  }
  npInkStrokes(n).forEach(s=>npDrawStroke(ctx,s,false));
  const blob=await new Promise(res=>cv.toBlob(res,'image/png'));
  if(!blob)return npToast('No se pudo generar la captura.');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=((n.name||'apunte').replace(/[^\wáéíóúñ -]+/gi,'').trim()||'apunte')
    +'-'+(page.name||'pagina').replace(/[^\wáéíóúñ -]+/gi,'').trim()+'.png';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  npToast('Captura PNG descargada.');
}

/* ---------- Barra PRO, propiedades y páginas (HTML) ---------- */
function npToolBtn(tool,icon,label){
  return '<button type="button" class="np-tool'+(npPrefs.tool===tool?' active':'')
    +'" data-np-tool="'+tool+'" title="'+esc(label)+'" aria-label="'+esc(label)
    +'" aria-pressed="'+(npPrefs.tool===tool)+'" onclick="npSetTool(\''+tool+'\')">'
    +'<span aria-hidden="true">'+icon+'</span><small>'+esc(label)+'</small></button>';
}
function npSwatchesHtml(){
  const sw=c=>'<button type="button" class="np-swatch'+(npPrefs.color===c?' active':'')
    +'" style="--dot:'+c+'" title="'+c+'" aria-label="Color '+c+'" onclick="npSetColor(\''+c+'\')"></button>';
  let h='<span class="np-group" role="group" aria-label="Colores">'+NP_SWATCHES.map(sw).join('')
    +'<label class="np-color-input" title="Color personalizado">🎨<input type="color" value="'
    +npPrefs.color+'" onchange="npSetColor(this.value)" aria-label="Color personalizado"></label></span>';
  if(npPrefs.recent.length)h+='<span class="np-group" aria-label="Colores recientes"><small>Recientes</small>'
    +npPrefs.recent.map(sw).join('')+'</span>';
  h+='<span class="np-group" aria-label="Paleta personalizada"><small>Mi paleta</small>'
    +npPrefs.palette.map(c=>'<span class="np-pal">'+sw(c)
      +'<button type="button" class="np-pal-del" title="Quitar de mi paleta" aria-label="Quitar '+c
      +' de mi paleta" onclick="npPaletteRemove(\''+c+'\')">×</button></span>').join('')
    +'<button type="button" class="small" onclick="npPaletteAdd()">+ Guardar color</button></span>';
  return h;
}
function npPropsHtml(){
  const cat=npToolCategory(npPrefs.tool);
  let h='';
  if(cat==='draw'||cat==='shape'||cat==='textbox'){
    h+=npSwatchesHtml();
    h+='<label class="sheet-ctl"><span>Grosor '+npPrefs.width+'</span>'
      +'<input type="range" min="1" max="24" step="0.5" value="'+npPrefs.width
      +'" oninput="npPrefSet(\'width\',+this.value)"></label>'
      +'<label class="sheet-ctl"><span>Opacidad '+Math.round(npPrefs.opacity*100)+'%</span>'
      +'<input type="range" min="0.05" max="1" step="0.05" value="'+npPrefs.opacity
      +'" oninput="npPrefSet(\'opacity\',+this.value)"></label>';
  }
  if(cat==='draw'){
    h+='<label class="sheet-ctl"><span>Estilo</span><select onchange="npPrefSet(\'style\',this.value)">'
      +[['solid','Continuo'],['dashed','Punteado (guiones)'],['dotted','Punteado (puntos)']]
        .map(([v,l])=>'<option value="'+v+'"'+(npPrefs.style===v?' selected':'')+'>'+l+'</option>').join('')
      +'</select></label>'
      +'<label class="np-check"><input type="checkbox" '+(npPrefs.pressure?'checked':'')
      +' onchange="npPrefSet(\'pressure\',this.checked)"> Presión</label>'
      +'<label class="np-check"><input type="checkbox" '+(npPrefs.smooth?'checked':'')
      +' onchange="npPrefSet(\'smooth\',this.checked)"> Suavizado</label>'
      +'<label class="np-check"><input type="checkbox" '+(npPrefs.recognize?'checked':'')
      +' onchange="npPrefSet(\'recognize\',this.checked)"> Reconocer forma al dibujar</label>'
      +'<button type="button" class="small" onclick="npRecognizeLast()">Reconocer último trazo</button>';
  }
  if(cat==='eraser'){
    h+='<span class="np-group" role="group" aria-label="Tipo de borrador">'
      +[['precision','Precisión'],['stroke','Trazo completo'],['object','Objeto'],['area','Área']]
        .map(([v,l])=>'<button type="button" class="chip'+(npPrefs.eraserMode===v?' on':'')
          +'" onclick="npPrefSet(\'eraserMode\',\''+v+'\')">'+l+'</button>').join('')
      +'</span><label class="sheet-ctl"><span>Tamaño '+npPrefs.eraserSize+'</span>'
      +'<input type="range" min="6" max="120" value="'+npPrefs.eraserSize
      +'" oninput="npPrefSet(\'eraserSize\',+this.value)"></label>';
  }
  if(cat==='shape'){
    h+='<span class="np-group" role="group" aria-label="Formas">'
      +NP_SHAPES_PRO.map(([k,l])=>'<button type="button" class="np-shape-btn'+(npPrefs.shape===k?' active':'')
        +'" title="'+l+' (arrastra en la hoja o toca para insertar)" aria-label="'+l
        +'" onclick="npPrefSet(\'shape\',\''+k+'\')">'+npShapeSvg(k,npPrefs.color,npPrefs.sides)
        +'<small>'+l+'</small></button>').join('')
      +'</span><label class="sheet-ctl"><span>Lados polígono</span>'
      +'<input type="number" min="3" max="12" value="'+npPrefs.sides
      +'" onchange="npPrefSet(\'sides\',+this.value)"></label>'
      +'<button type="button" class="small" onclick="npInsertShape(npPrefs.shape)">Insertar forma</button>';
  }
  if(cat==='select'){
    h+='<span class="meta">Arrastra para seleccionar trazos y objetos; arrastra dentro de la selección para moverla.</span>'
      +'<button type="button" class="small" onclick="npSelAll()">Seleccionar todo</button>';
  }
  if(cat==='textbox'){
    h+='<label class="sheet-ctl"><span>Letra '+npPrefs.textSize+'</span>'
      +'<input type="range" min="10" max="48" value="'+npPrefs.textSize
      +'" oninput="npPrefSet(\'textSize\',+this.value)"></label>'
      +'<span class="meta">Toca la hoja para colocar el cuadro de texto.</span>';
  }
  if(cat==='pan')h+='<span class="meta">Arrastra la hoja para desplazarla. Pellizca con dos dedos para zoom.</span>';
  h+='<label class="np-check" title="Ignora el dedo/palma; solo lápiz (y mouse)">'
    +'<input type="checkbox" '+(npPrefs.palm?'checked':'')
    +' onchange="npPrefSet(\'palm\',this.checked)"> Solo lápiz</label>';
  return h;
}
function npSelBarHtml(){
  if(!npSelCount())return '';
  const n=npNote();
  let h='<strong>'+npSelCount()+' seleccionado(s)</strong>'
    +'<button type="button" class="small" onclick="npSelCopy(false)">Copiar</button>'
    +'<button type="button" class="small" onclick="npSelCopy(true)">Cortar</button>'
    +'<button type="button" class="small" onclick="npSelPaste()">Pegar</button>'
    +'<button type="button" class="small" onclick="npSelDuplicate()">Duplicar</button>'
    +'<button type="button" class="small" onclick="npSelRecolor()">Recolorear</button>'
    +'<button type="button" class="small" onclick="npSelGroup(true)">Agrupar</button>'
    +'<button type="button" class="small" onclick="npSelGroup(false)">Desagrupar</button>'
    +'<span class="np-group"><small>Escalar</small>'
    +'<button type="button" class="small" onclick="npSelScale(0.85)">−</button>'
    +'<button type="button" class="small" onclick="npSelScale(1.18)">+</button></span>'
    +'<span class="np-group"><small>Rotar</small>'
    +'<button type="button" class="small" onclick="npSelRotate(-15)">⟲ 15°</button>'
    +'<button type="button" class="small" onclick="npSelRotate(15)">⟳ 15°</button>'
    +'<input type="number" class="np-rot-input" value="45" min="-360" max="360" aria-label="Grados a rotar" id="npRotDeg">'
    +'<button type="button" class="small" onclick="npSelRotate(+document.getElementById(\'npRotDeg\').value||0)">Rotar</button></span>'
    +'<label class="sheet-ctl"><span>Opacidad</span><input type="range" min="0.05" max="1" step="0.05" value="1" '
    +'oninput="npObjOpacitySet(+this.value)"></label>'
    +'<button type="button" class="small danger" onclick="npSelDelete()">Eliminar</button>'
    +'<button type="button" class="small ghost" onclick="npSelClear()">Quitar selección</button>';
  if(n&&npSel.objs.size===1){
    const j=[...npSel.objs][0],b=n.blocks[j];
    if(b){
      const l=noteLayout(b);
      h+='<label class="sheet-ctl"><span>Ancho objeto</span><input type="range" min="0.05" max="1" step="0.01" value="'
        +l.w+'" oninput="npObjWidthSet(+this.value)"></label>';
      if(b.type==='image'){
        const c=(b.obj&&b.obj.crop)||{t:0,r:0,b:0,l:0};
        h+='<span class="np-group" aria-label="Recorte de imagen"><small>Recorte %</small>'
          +[['t','Arriba'],['r','Derecha'],['b','Abajo'],['l','Izquierda']]
            .map(([k,l2])=>'<label class="sheet-ctl"><span>'+l2+'</span>'
              +'<input type="range" min="0" max="90" value="'+(c[k]||0)
              +'" oninput="npCropSet(\''+k+'\',+this.value)"></label>').join('')
          +'</span>';
      }
    }
  }
  return h;
}
function npBarHtml(n){
  const instBtn=(name,label)=>'<button type="button" class="chip'+(npInst(name).on?' on':'')
    +'" onclick="npInstToggle(\''+name+'\')">'+label+'</button>';
  return '<section class="np-bar" aria-label="Editor PRO de apuntes">'
    +'<div class="np-tools" role="toolbar" aria-label="Herramientas de dibujo">'
    +NP_TOOLS.map(([t,i,l])=>npToolBtn(t,i,l)).join('')
    +NP_DRAW_TOOLS.map(t=>npToolBtn(t,NP_PENS[t].icon,NP_PENS[t].label)).join('')
    +npToolBtn('eraser','⌫','Borrador')
    +npToolBtn('shape','△','Formas')
    +npToolBtn('textbox','▭','Cuadro de texto')
    +'</div>'
    +'<div class="np-props" id="npProps"'+(npPrefs.tool==='text'?' hidden':'')+'>'+npPropsHtml()+'</div>'
    +'<div class="np-actions">'
    +'<button type="button" class="small" onclick="npUndo()" title="Ctrl+Z">↩ Deshacer</button>'
    +'<button type="button" class="small" onclick="npRedo()" title="Ctrl+Y">↪ Rehacer</button>'
    +'<span class="np-group"><small>Zoom</small>'
    +'<button type="button" class="small" onclick="npZoomSet(npView.scale-0.15)">−</button>'
    +'<span id="npZoomLabel" class="meta">'+Math.round(npView.scale*100)+'%</span>'
    +'<button type="button" class="small" onclick="npZoomSet(npView.scale+0.15)">+</button>'
    +'<button type="button" class="small ghost" onclick="npZoomSet(1)">Restablecer</button></span>'
    +'<button type="button" class="small" onclick="npCapturePng()">📷 Captura PNG</button>'
    +'<details class="np-menu"><summary class="small">＋ Insertar</summary><div class="np-menu-panel">'
    +'<label class="np-menu-item">🖼 Imagen<input type="file" accept="image/*" hidden onchange="npInsertImage(this)"></label>'
    +'<button type="button" class="np-menu-item" onclick="npInsertTextbox(false)">▭ Cuadro de texto</button>'
    +'<button type="button" class="np-menu-item" onclick="npInsertTextbox(true)">🗒 Nota adhesiva</button>'
    +'<button type="button" class="np-menu-item" onclick="npInsertLink()">🔗 Enlace</button>'
    +'<label class="np-menu-item">🎬 Video/audio (archivo chico)<input type="file" accept="video/*,audio/*" hidden onchange="npInsertMediaFile(this)"></label>'
    +'<button type="button" class="np-menu-item" onclick="npInsertMediaLink()">🎬 Video/audio por enlace</button>'
    +'</div></details>'
    +'<span class="np-group"><small>Instrumentos</small>'
    +instBtn('ruler','📏 Regla')+instBtn('protractor','◐ Transportador')+instBtn('compass','🧭 Compás')
    +(npInst('compass').on?'<label class="sheet-ctl"><span>Radio compás</span>'
      +'<input type="range" min="30" max="420" value="'+(npInst('compass').radius||140)
      +'" oninput="npCompassRadius(+this.value)"></label>':'')
    +'</span>'
    +'</div>'
    +'<div class="np-selbar" id="npSelBar" '+(npSelCount()?'':'hidden')+'>'+npSelBarHtml()+'</div>'
    +'</section>';
}
function npRefreshBar(){
  const ae=document.activeElement;
  const draggingRange=ae&&ae.tagName==='INPUT'&&ae.type==='range';
  const props=$('npProps');
  if(props){props.hidden=npPrefs.tool==='text';
    if(!(draggingRange&&props.contains(ae)))props.innerHTML=npPropsHtml();}
  document.querySelectorAll('[data-np-tool]').forEach(el=>{
    const on=el.dataset.npTool===npPrefs.tool;
    el.classList.toggle('active',on);el.setAttribute('aria-pressed',on);
  });
  const bar=document.querySelector('.np-bar');
  if(bar&&npNote()){
    /* refresca chips de instrumentos sin reconstruir toda la barra */
    const fresh=document.createElement('div');fresh.innerHTML=npBarHtml(npNote());
    const oldActions=bar.querySelector('.np-actions'),newActions=fresh.querySelector('.np-actions');
    if(oldActions&&newActions&&!(draggingRange&&oldActions.contains(ae)))oldActions.replaceWith(newActions);
  }
}
function npThumbHtml(n,p,i){
  const strokes=[];
  (p.blocks||[]).forEach(b=>{if(noteIsInk(b))strokes.push(...b.ink.strokes)});
  const lines=strokes.slice(0,60).map(s=>'<polyline points="'
    +(s.pts||[]).filter((_,k)=>k%3===0).map(pt=>(pt[0]*900).toFixed(0)+','+Math.min(1240,pt[1]).toFixed(0)).join(' ')
    +'" fill="none" stroke="'+npColor(s.c)+'" stroke-width="'+Math.max(3,(s.w||3)*2)+'" opacity="'+npStrokeAlpha(s)+'"/>').join('');
  const snippet=typeof noteStripMarks==='function'?noteStripMarks(p.body||'').trim().slice(0,60):'';
  return '<div class="np-thumb'+(i===n.pageIdx?' active':'')+'" draggable="true" '
    +'ondragstart="npPageDragStart(event,'+i+')" ondragover="event.preventDefault()" ondrop="npPageDrop(event,'+i+')">'
    +'<button type="button" class="np-thumb-page np-paper-'+p.paper+' tint-'+p.tint+'" '
    +'onclick="npPageGo('+i+')" title="Ir a '+esc(p.name)+'" aria-label="Ir a '+esc(p.name)+'">'
    +'<svg viewBox="0 0 900 1240" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg>'
    +'<span class="np-thumb-text">'+esc(snippet)+'</span></button>'
    +'<span class="np-thumb-name">'+(i+1)+'. '+esc(p.name)+'</span>'
    +'<span class="np-thumb-ops">'
    +'<button type="button" title="Mover antes" aria-label="Mover página antes" onclick="npPageMove('+i+',-1)">←</button>'
    +'<button type="button" title="Mover después" aria-label="Mover página después" onclick="npPageMove('+i+',1)">→</button>'
    +'<button type="button" title="Renombrar" aria-label="Renombrar página" onclick="npPageRename('+i+')">✎</button>'
    +'<button type="button" title="Duplicar" aria-label="Duplicar página" onclick="npPageDuplicate('+i+')">⧉</button>'
    +'<button type="button" class="danger" title="Eliminar" aria-label="Eliminar página" onclick="npPageDelete('+i+')">✕</button>'
    +'</span></div>';
}
function npPagesHtml(n){
  npEnsurePages(n);
  const page=n.pages[n.pageIdx],cfg=n.pageCfg;
  const others=npOtherNotes(n);
  const noteOpts=others.map(x=>'<option value="'+esc(x.id)+'">'+esc(npNoteLabel(x))+'</option>').join('');
  return '<section class="np-pages" aria-label="Páginas del apunte">'
    +'<div class="np-pages-head">'
    +'<button type="button" class="small" onclick="npPageGo('+(n.pageIdx-1)+')" '+(n.pageIdx===0?'disabled':'')+'>← Anterior</button>'
    +'<strong>Página '+(n.pageIdx+1)+' de '+n.pages.length+'</strong>'
    +'<button type="button" class="small" onclick="npPageGo('+(n.pageIdx+1)+')" '+(n.pageIdx>=n.pages.length-1?'disabled':'')+'>Siguiente →</button>'
    +'<button type="button" class="small primary" onclick="npPageAdd()">＋ Página</button>'
    +'<label class="sheet-ctl"><span>Papel de esta página</span><select onchange="npPagePaper('+n.pageIdx+',this.value)">'
    +NP_PAPERS.map(([v,l])=>'<option value="'+v+'"'+(page.paper===v?' selected':'')+'>'+l+'</option>').join('')
    +'</select></label>'
    +'<button type="button" class="small ghost" onclick="npPagePaperAll(document.querySelector(\'.np-pages select\').value)">Aplicar a todas</button>'
    +'<label class="sheet-ctl"><span>Fondo</span><select onchange="npPageTint(this.value)">'
    +NOTE_TINTS.map(t=>'<option value="'+t+'"'+(page.tint===t?' selected':'')+'>'+t+'</option>').join('')
    +'</select></label>'
    +'<details class="np-menu"><summary class="small">⚙ Hoja</summary><div class="np-menu-panel np-cfg-panel">'
    +'<label class="sheet-ctl sheet-ctl-stack"><span>Tamaño</span><select onchange="npCfgSet(\'size\',this.value)">'
    +[['libre','Libre'],['a4','A4'],['carta','Carta'],['a5','A5'],['legal','Legal'],['oficio','Oficio']]
      .map(([v,l])=>'<option value="'+v+'"'+(cfg.size===v?' selected':'')+'>'+l+'</option>').join('')
    +'</select></label>'
    +'<label class="sheet-ctl sheet-ctl-stack"><span>Orientación</span><select onchange="npCfgSet(\'orient\',this.value)">'
    +[['vertical','Vertical'],['horizontal','Horizontal']]
      .map(([v,l])=>'<option value="'+v+'"'+(cfg.orient===v?' selected':'')+'>'+l+'</option>').join('')
    +'</select></label>'
    +'<label class="sheet-ctl sheet-ctl-stack"><span>Márgenes '+cfg.margin+'px</span>'
    +'<input type="range" min="12" max="140" value="'+cfg.margin+'" onchange="npCfgSet(\'margin\',+this.value)"></label>'
    +'<label class="sheet-ctl sheet-ctl-stack"><span>Separación '+cfg.spacing+'px</span>'
    +'<input type="range" min="12" max="64" value="'+cfg.spacing+'" onchange="npCfgSet(\'spacing\',+this.value)"></label>'
    +'<label class="np-check"><input type="checkbox" '+(cfg.grid?'checked':'')
    +' onchange="npCfgSet(\'grid\',this.checked)"> Cuadrícula extra</label>'
    +'</div></details>'
    +'<details class="np-menu"><summary class="small">⇄ Mover / insertar</summary><div class="np-menu-panel np-cfg-panel">'
    +(others.length
      ?'<label class="sheet-ctl sheet-ctl-stack"><span>Mover esta página a otro cuaderno</span>'
        +'<select id="npMoveTarget">'+noteOpts+'</select></label>'
        +'<button type="button" class="small" onclick="npPageMoveToNotebook()">Mover página</button>'
        +'<label class="sheet-ctl sheet-ctl-stack"><span>Insertar página desde otro documento</span>'
        +'<select id="npInsertNote" onchange="npFillInsertPages()">'+noteOpts+'</select></label>'
        +'<label class="sheet-ctl sheet-ctl-stack"><span>Página de origen</span>'
        +'<select id="npInsertPage"></select></label>'
        +'<button type="button" class="small" onclick="npPageInsertFrom()">Insertar copia aquí</button>'
      :'<span class="meta">No hay otros apuntes (cuadernos) todavía.</span>')
    +'</div></details>'
    +'</div>'
    +'<details class="np-thumbs-wrap"><summary class="small ghost">Miniaturas ('+n.pages.length+')</summary>'
    +'<div class="np-thumbs" role="list" aria-label="Miniaturas de páginas (arrastra para reordenar)">'
    +n.pages.map((p,i)=>npThumbHtml(n,p,i)).join('')
    +'</div></details></section>';
}

/* ---------- Montaje tras render: papel, objetos, pinch, teclado ---------- */
function npApplyPaper(n){
  const page=notePageEl();if(!page)return;
  npEnsurePages(n);
  const p=n.pages[n.pageIdx],cfg=n.pageCfg;
  [...page.classList].filter(c=>c.startsWith('paper-')||c.startsWith('np-paper-')||c.startsWith('tint-'))
    .forEach(c=>page.classList.remove(c));
  page.classList.add('np-page','np-paper-'+p.paper,'tint-'+p.tint);
  page.style.setProperty('--np-spacing',cfg.spacing+'px');
  page.classList.toggle('np-grid-extra',!!cfg.grid);
  const size=NP_SIZES[cfg.size];
  if(size){
    let [w,h]=size;
    if(cfg.orient==='horizontal')[w,h]=[h,w];
    page.style.setProperty('--sheet-w',w+'px');
    requestAnimationFrame(()=>{
      const ratio=page.clientWidth/w;
      page.style.minHeight=Math.round(h*ratio)+'px';
      page.style.padding=Math.round(cfg.margin*ratio)+'px';
    });
  }else{
    page.style.minHeight='';
    page.style.padding=cfg.margin+'px';
  }
}
function npBindPinch(page){
  if(page.dataset.npPinch)return;
  page.dataset.npPinch='1';
  const pointers=new Map();
  page.addEventListener('pointerdown',e=>{
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){
      const [a,b]=[...pointers.values()];
      npPinch={dist:Math.hypot(a.x-b.x,a.y-b.y),scale:npView.scale,
        midX:(a.x+b.x)/2,midY:(a.y+b.y)/2,tx:npView.tx,ty:npView.ty};
      if(npDrag&&npDrag.mode==='draw'){
        const n=npNote(),strokes=n?npInkStrokes(n):[];
        const idx=strokes.indexOf(npDrag.stroke);
        if(idx>=0)strokes.splice(idx,1);
        if(n)noteInkDraw(n.id);
      }
      npDrag=null;npOverlayRect(null);
    }
  },true);
  page.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(npPinch&&pointers.size>=2){
      e.preventDefault();
      const [a,b]=[...pointers.values()];
      const dist=Math.hypot(a.x-b.x,a.y-b.y);
      npView.scale=noteClamp(npPinch.scale*dist/Math.max(1,npPinch.dist),.4,3);
      npView.tx=npPinch.tx+((a.x+b.x)/2-npPinch.midX);
      npView.ty=npPinch.ty+((a.y+b.y)/2-npPinch.midY);
      npApplyView();
    }
  },true);
  const end=e=>{pointers.delete(e.pointerId);if(pointers.size<2)npPinch=null};
  page.addEventListener('pointerup',end,true);
  page.addEventListener('pointercancel',end,true);
  page.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    e.preventDefault();
    npZoomSet(npView.scale+(e.deltaY<0?.12:-.12));
  },{passive:false});
}
let npKeysBound=false;
function npBindKeys(){
  if(npKeysBound)return;npKeysBound=true;
  document.addEventListener('keydown',e=>{
    if(!document.querySelector('.sheet-page')||!npNote())return;
    const t=e.target;
    const editable=t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const mod=e.ctrlKey||e.metaKey;
    if(mod&&(e.key==='z'||e.key==='Z')){
      if(editable)return; /* en texto manda el deshacer nativo */
      e.preventDefault();
      if(e.shiftKey)npRedo();else npUndo();
      return;
    }
    if(mod&&(e.key==='y'||e.key==='Y')){if(!editable){e.preventDefault();npRedo()}return}
    if(editable)return;
    if(mod&&['c','x','v','d','a'].includes(e.key.toLowerCase())){
      if(npPrefs.tool!=='select'&&npPrefs.tool!=='lasso'&&!npSelCount())return;
      e.preventDefault();
      const k=e.key.toLowerCase();
      if(k==='c')npSelCopy(false);else if(k==='x')npSelCopy(true);
      else if(k==='v')npSelPaste();else if(k==='d')npSelDuplicate();else npSelAll();
      return;
    }
    if((e.key==='Delete'||e.key==='Backspace')&&npSelCount()){
      e.preventDefault();npSelDelete();return;
    }
    if(e.key==='Escape'){npSelClear();npSetTool('text');return}
    if(e.key.startsWith('Arrow')&&npSelCount()){
      e.preventDefault();
      const step=e.shiftKey?.03:.008,stepY=e.shiftKey?27:7;
      if(e.key==='ArrowLeft')npSelMove(-step,0);
      else if(e.key==='ArrowRight')npSelMove(step,0);
      else if(e.key==='ArrowUp')npSelMove(0,-stepY);
      else npSelMove(0,stepY);
      return;
    }
    if(e.key==='[')npPrefSet('width',npPrefs.width-1);
    if(e.key===']')npPrefSet('width',npPrefs.width+1);
  });
}
function npMount(id){
  const n=db.notes.find(x=>x.id===id);if(!n)return;
  npCurId=id;
  npApplyPaper(n);
  npRenderProObjects(n);
  npRenderInstruments();
  npOverlay();
  const page=notePageEl();
  if(page){
    npBindPinch(page);
    page.style.touchAction=(npPrefs.tool==='text')?'auto':'none';
  }
  npBindKeys();
  const panel=$('notePenPanel');if(panel)panel.style.display='none';
  const fb=document.querySelector('.sheet-formatbar');
  if(fb)fb.style.display=npPrefs.tool==='text'?'':'none';
  const cv=document.querySelector('.sheet-ink');
  if(cv)cv.classList.toggle('active',npPrefs.tool!=='text');
  noteTool=npPrefs.tool==='text'?'text':(npPrefs.tool==='eraser'?'eraser':'pen');
  npApplyView();
  npRefreshSelUi();
  npFillInsertPages();
  noteInkDraw(id);
}

/* ---------- Envoltura de la vista del documento ---------- */
const npOrigDocView=noteDocumentView;
noteDocumentView=function(n,s){
  const isNewNote=npCurId!==n.id;
  npCurId=n.id;
  if(isNewNote){npSel={strokes:new Set(),objs:new Set()};npView={scale:1,tx:0,ty:0}}
  const migrated=npEnsurePages(n);
  npSyncPage(n); /* la página actual (body/blocks) manda sobre su copia */
  if(migrated)save();
  let html=npOrigDocView(n,s);
  if(html.includes('<div class="sheet-stage">')){
    html=html.replace('<div class="sheet-stage">',npBarHtml(n)+'<div class="sheet-stage">');
  }else html=npBarHtml(n)+html;
  html+=npPagesHtml(n); /* páginas discretas abajo: la hoja manda */
  setTimeout(()=>npMount(n.id),60);
  return html;
};
