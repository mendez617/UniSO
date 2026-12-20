/* ================= BIBLIOTECA DE APUNTES (componente nuevo, carga al final) =================
   Sustituye SOLO la lista de la pestaña Apuntes de una materia por una biblioteca
   completa (carpetas/subcarpetas, cuadernos/documentos/PDF, portadas, favoritos,
   papelera, búsqueda, orden, cuadrícula/lista, multiselección, compartir,
   importar/exportar). En cualquier otro contexto (fijados en Resumen/Estudio,
   etc.) delega en la lista original guardada en npOrigNotesList.
   Modelo: campos opcionales schema 6 ya saneados en js/01:
     note.fav, note.deletedAt, note.kind ('cuaderno'|'documento'|'pdf'),
     note.cover {color,pattern,font,image}, note.folder como ruta 'A/B',
     db.settings.noteFolders = [{path,color}] (carpetas vacías y colores;
     ojo: ese modelo no lleva materia, así que una carpeta vacía se ve en
     todas las materias hasta que tenga apuntes; las notas sí son por materia).
   Seguridad: todo texto pasa por esc(); ids y rutas viajan a los onclick
   codificados con encodeURIComponent (npLibEnc) y se decodifican en el handler;
   colores/patrones/tipografías/imágenes se validan contra listas blancas. */

const npOrigNotesList = (typeof renderNotesListHtml === 'function') ? renderNotesListHtml : null;

const NP_LIB_COLORS = ['#1f2937','#7c3aed','#2563eb','#0891b2','#059669','#65a30d','#d97706','#ea580c','#dc2626','#db2777','#9333ea','#0f766e','#b45309','#334155','#111113','#f4f4f5'];
const NP_LIB_PATTERNS = [['plain','Liso'],['dots','Puntos'],['lines','Líneas'],['grid','Cuadrícula'],['waves','Ondas'],['stars','Estrellas']];
const NP_LIB_FONTS = [['sans','Moderna'],['serif','Clásica'],['mono','Mono'],['manuscrita','Manuscrita']];
const NP_LIB_KINDS = {cuaderno:'Cuaderno',documento:'Documento',pdf:'PDF'};

window.npLib = window.npLib || {
  subjectId:null, folder:'', filter:'all', q:'',
  view:'grid', sort:'mod', dir:-1,
  selecting:false, sel:{}, msg:'',
  moveIds:null, coverId:null, coverDraft:null, createKind:'cuaderno', createFolder:'', createColor:NP_LIB_COLORS[1]
};
try{
  const npLibSaved = JSON.parse(localStorage.getItem('uniso-np-lib-v1') || '{}');
  if(['grid','list'].includes(npLibSaved.view)) window.npLib.view = npLibSaved.view;
  if(['name','created','mod'].includes(npLibSaved.sort)) window.npLib.sort = npLibSaved.sort;
  if([1,-1].includes(npLibSaved.dir)) window.npLib.dir = npLibSaved.dir;
}catch(e){}

/* ---------- utilidades seguras ---------- */
function npLibEnc(s){ return encodeURIComponent(String(s == null ? '' : s)).replace(/'/g,'%27'); }
function npLibHex(c,d){ return /^#[0-9a-f]{6}$/i.test(String(c||'')) ? String(c) : (d || '#1f2937'); }
function npLibSafeImg(u){
  u = String(u || '');
  if(/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u)) return u;
  if(/^https:\/\/[^\s"'()\\<>]+$/.test(u)) return u;
  return '';
}
function npLibKind(n){ return NP_LIB_KINDS[n && n.kind] ? n.kind : 'documento'; }
function npLibCover(n){
  const c = (n && n.cover && typeof n.cover === 'object') ? n.cover : {};
  return {
    color: npLibHex(c.color, npLibKind(n) === 'cuaderno' ? '#7c3aed' : '#1f2937'),
    pattern: NP_LIB_PATTERNS.some(p => p[0] === c.pattern) ? c.pattern : 'plain',
    font: NP_LIB_FONTS.some(f => f[0] === c.font) ? c.font : 'sans',
    image: npLibSafeImg(c.image)
  };
}
function npLibPathClean(p){
  return String(p || '').split('/').map(s => s.trim().replace(/\s+/g,' ').slice(0,60)).filter(Boolean).join('/').slice(0,80);
}
function npLibFolderOf(n){ return npLibPathClean(n && n.folder); }
function npLibParent(p){ p = npLibPathClean(p); const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0,i); }
function npLibLeaf(p){ p = npLibPathClean(p); const i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i+1); }
function npLibUnder(path, folder){ /* path está dentro de folder (o es folder) */
  if(!folder) return true;
  return path === folder || path.startsWith(folder + '/');
}
function npLibNote(id){ return (db.notes || []).find(n => n.id === id) || null; }
function npLibSubjectNotes(sid){ return (db.notes || []).filter(n => n.subjectId === sid); }
function npLibAlive(n){ return !(n && n.deletedAt); }
function npLibDate(iso){
  const d = new Date(iso || '');
  if(isNaN(d)) return 'sin fecha';
  try{ return d.toLocaleDateString((typeof appLocale === 'function') ? appLocale() : 'es-MX', {day:'numeric',month:'short',year:'numeric'}); }
  catch(e){ return d.toLocaleDateString(); }
}
function npLibPreview(n){
  let t = '';
  if(typeof noteStripMarks === 'function') t = noteStripMarks(n.body || '');
  else t = String(n.body || '');
  t = t.trim() || (n.blocks || []).map(b => (b && b.text) || '').filter(Boolean).join(' · ');
  return t.replace(/\s+/g,' ').trim();
}
function npLibSay(msg){
  window.npLib.msg = msg || '';
  try{ if(msg && typeof v25Toast === 'function') v25Toast(msg); }catch(e){}
}
function npLibPersistUi(){
  try{ localStorage.setItem('uniso-np-lib-v1', JSON.stringify({view:window.npLib.view, sort:window.npLib.sort, dir:window.npLib.dir})); }catch(e){}
}
function npLibRefresh(){
  const body = document.getElementById('npLibBody');
  if(!body || !window.npLib.subjectId){ render(); return; }
  body.innerHTML = npLibBodyHtml(window.npLib.subjectId);
  const g = document.getElementById('npLibViewGrid'), l = document.getElementById('npLibViewList'), s = document.getElementById('npLibSelBtn');
  if(g){ g.classList.toggle('on', window.npLib.view === 'grid'); g.setAttribute('aria-pressed', window.npLib.view === 'grid'); }
  if(l){ l.classList.toggle('on', window.npLib.view === 'list'); l.setAttribute('aria-pressed', window.npLib.view === 'list'); }
  if(s) s.textContent = window.npLib.selecting ? 'Cancelar selección' : 'Seleccionar';
}
function npLibSaveRefresh(){ save(); npLibRefresh(); }
function npLibCloseMenus(except){
  document.querySelectorAll('details.np-lib-menu[open],details.np-lib-new[open]').forEach(d => { if(d !== except) d.removeAttribute('open'); });
}
function npLibSummaryClick(el){
  const d = el && el.closest ? el.closest('details') : null;
  npLibCloseMenus(d);
}
document.addEventListener('click', function(ev){
  if(ev.target && ev.target.closest && !ev.target.closest('details.np-lib-menu,details.np-lib-new')) npLibCloseMenus(null);
});

/* ---------- carpetas ---------- */
function npLibFolderSettings(){
  db.settings = db.settings || {};
  if(!Array.isArray(db.settings.noteFolders)) db.settings.noteFolders = [];
  return db.settings.noteFolders;
}
function npLibFolderColor(path){
  const e = npLibFolderSettings().find(f => f && npLibPathClean(f.path) === path);
  if(e) return npLibHex(e.color, '#64748b');
  let h = 0; for(let i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) >>> 0;
  return NP_LIB_COLORS[h % (NP_LIB_COLORS.length - 2)];
}
function npLibEnsureFolder(path, color){
  path = npLibPathClean(path); if(!path) return;
  const list = npLibFolderSettings();
  const e = list.find(f => f && npLibPathClean(f.path) === path);
  if(e){ if(color) e.color = npLibHex(color, e.color); }
  else list.push({path:path, color:npLibHex(color, npLibFolderColor(path))});
}
function npLibAllPaths(sid){
  const set = new Set();
  const addAncestors = p => { p = npLibPathClean(p); while(p){ set.add(p); p = npLibParent(p); } };
  npLibFolderSettings().forEach(f => addAncestors(f && f.path));
  npLibSubjectNotes(sid).filter(npLibAlive).forEach(n => addAncestors(npLibFolderOf(n)));
  return set;
}
function npLibChildFolders(sid, folder){
  const notes = npLibSubjectNotes(sid).filter(npLibAlive);
  const out = [];
  npLibAllPaths(sid).forEach(p => {
    if(npLibParent(p) !== folder) return;
    out.push({
      path:p, name:npLibLeaf(p), color:npLibFolderColor(p),
      count:notes.filter(n => npLibUnder(npLibFolderOf(n), p)).length,
      subs:[...npLibAllPaths(sid)].filter(x => npLibParent(x) === p).length
    });
  });
  return out.sort((a,b) => a.name.localeCompare(b.name));
}
function npLibFolderExists(sid, path){ return !path || npLibAllPaths(sid).has(path); }

/* ---------- filtrado / orden ---------- */
function npLibMatches(n, q){
  if(!q) return true;
  const hay = norm((n.name || '') + ' ' + (n.body || '') + ' ' + (n.blocks || []).map(b => (b && b.text) || '').join(' ')
    + ' ' + (n.tags || []).join(' ') + ' ' + npLibFolderOf(n) + ' ' + NP_LIB_KINDS[npLibKind(n)]);
  return hay.includes(q);
}
function npLibSortNotes(list){
  const L = window.npLib, dir = L.dir;
  return list.slice().sort((a,b) => {
    if(!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1; /* fijados primero, como la lista original */
    let r = 0;
    if(L.sort === 'name') r = String(a.name || '').localeCompare(String(b.name || ''));
    else if(L.sort === 'created') r = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    else r = String(a.updatedAt || a.createdAt || '').localeCompare(String(b.updatedAt || b.createdAt || ''));
    return r * dir || String(a.name || '').localeCompare(String(b.name || ''));
  });
}
function npLibVisible(sid){
  const L = window.npLib;
  const all = npLibSubjectNotes(sid);
  const alive = all.filter(npLibAlive), trash = all.filter(n => !npLibAlive(n));
  const counts = {
    all:alive.length, fav:alive.filter(n => n.fav).length, trash:trash.length,
    cuaderno:alive.filter(n => npLibKind(n) === 'cuaderno').length,
    documento:alive.filter(n => npLibKind(n) === 'documento').length,
    pdf:alive.filter(n => npLibKind(n) === 'pdf').length
  };
  if(L.filter === 'all' && !L.q && L.folder && !npLibFolderExists(sid, L.folder)) L.folder = '';
  const q = norm(L.q);
  let notes, folders = [];
  if(L.filter === 'trash'){
    notes = trash.filter(n => npLibMatches(n, q));
  }else{
    notes = alive.filter(n => {
      if(L.filter === 'fav' && !n.fav) return false;
      if(NP_LIB_KINDS[L.filter] && npLibKind(n) !== L.filter) return false;
      if(typeof ui !== 'undefined' && ui.noteTag && !(n.tags || []).some(t => norm(t) === norm(ui.noteTag))) return false;
      if(typeof ui !== 'undefined' && ui.noteFolder && !npLibUnder(npLibFolderOf(n), npLibPathClean(ui.noteFolder))) return false;
      if(!npLibMatches(n, q)) return false;
      if(L.filter === 'all' && !q && npLibFolderOf(n) !== L.folder) return false;
      return true;
    });
    if(L.filter === 'all' && !q) folders = npLibChildFolders(sid, L.folder);
  }
  return {notes:npLibSortNotes(notes), folders:folders, counts:counts};
}

/* ---------- render principal ---------- */
function npLibHtml(sid){
  const L = window.npLib;
  if(L.subjectId !== sid){ L.subjectId = sid; L.folder = ''; L.filter = 'all'; L.selecting = false; L.sel = {}; L.msg = ''; }
  L.q = (typeof ui !== 'undefined' && ui.noteQ) || '';
  const sortOpts = [['mod','Última modificación'],['created','Fecha de creación'],['name','Nombre']]
    .map(o => '<option value="' + o[0] + '"' + (L.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('');
  return '<section class="np-lib" id="npLibRoot" aria-label="Biblioteca de apuntes">'
    + '<div class="np-lib-bar">'
    +   '<label class="np-lib-search"><span aria-hidden="true">⌕</span>'
    +     '<input id="npLibSearchInp" type="search" placeholder="Buscar en la biblioteca…" aria-label="Buscar en la biblioteca" value="' + esc(L.q) + '" oninput="npLibSearchInput(this)"></label>'
    +   '<label class="np-lib-sort"><span class="np-lib-sort-label">Ordenar</span>'
    +     '<select aria-label="Ordenar apuntes" onchange="npLibSetSort(this.value)">' + sortOpts + '</select></label>'
    +   '<button type="button" class="small" title="Cambiar sentido del orden" aria-label="Cambiar sentido del orden" onclick="npLibToggleDir()">' + (L.dir < 0 ? '↓' : '↑') + '</button>'
    +   '<div class="np-lib-viewtoggle" role="group" aria-label="Vista">'
    +     '<button type="button" id="npLibViewGrid" class="small' + (L.view === 'grid' ? ' on' : '') + '" aria-pressed="' + (L.view === 'grid') + '" title="Cuadrícula" onclick="npLibSetView(\'grid\')">▦</button>'
    +     '<button type="button" id="npLibViewList" class="small' + (L.view === 'list' ? ' on' : '') + '" aria-pressed="' + (L.view === 'list') + '" title="Lista" onclick="npLibSetView(\'list\')">☰</button>'
    +   '</div>'
    +   '<button type="button" id="npLibSelBtn" class="small" onclick="npLibToggleSelecting()">' + (L.selecting ? 'Cancelar selección' : 'Seleccionar') + '</button>'
    +   '<details class="np-lib-new"><summary class="np-lib-new-btn" onclick="npLibSummaryClick(this)">+ Nuevo</summary>'
    +     '<div class="np-lib-pop" role="menu">'
    +       npLibMenuBtn('📓','Cuaderno', "npLibNewNote('cuaderno','')")
    +       npLibMenuBtn('📄','Documento', "npLibNewNote('documento','')")
    +       npLibMenuBtn('📁', L.folder ? 'Subcarpeta' : 'Carpeta', "npLibNewFolder('')")
    +       '<div class="np-lib-sep"></div>'
    +       npLibMenuBtn('⬆','Importar archivo…', 'npLibImportClick()')
    +       '<p class="np-lib-pop-note">.uniso, .md, .txt, imagen o PDF</p>'
    +     '</div></details>'
    +   '<input id="npLibFile" type="file" multiple hidden accept=".uniso,.md,.markdown,.txt,.pdf,application/pdf,image/*" onchange="npLibImportFiles(this)">'
    + '</div>'
    + '<div id="npLibBody">' + npLibBodyHtml(sid) + '</div>'
    + '</section>';
}
function npLibMenuBtn(icon, label, fn, cls){
  return '<button type="button" class="np-lib-menu-item' + (cls ? ' ' + cls : '') + '" onclick="' + fn + '"><span aria-hidden="true">' + icon + '</span>' + esc(label) + '</button>';
}
function npLibBodyHtml(sid){
  const L = window.npLib;
  const v = npLibVisible(sid);
  const chips = [['all','Todos',v.counts.all],['fav','★ Favoritos',v.counts.fav],
    ['cuaderno','Cuadernos',v.counts.cuaderno],['documento','Documentos',v.counts.documento],
    ['pdf','PDF',v.counts.pdf],['trash','🗑 Papelera',v.counts.trash]]
    .map(c => '<button type="button" class="np-lib-chip' + (L.filter === c[0] ? ' on' : '') + '" aria-pressed="' + (L.filter === c[0]) + '" onclick="npLibSetFilter(\'' + c[0] + '\')">' + esc(c[1]) + ' <span>' + c[2] + '</span></button>').join('');
  let crumb = '';
  if(L.filter === 'all' && !L.q){
    const parts = L.folder ? L.folder.split('/') : [];
    let acc = '';
    crumb = '<nav class="np-lib-crumb" aria-label="Carpeta actual">'
      + '<button type="button" class="np-lib-crumb-btn' + (!L.folder ? ' on' : '') + '" onclick="npLibGoFolder(\'\')">Biblioteca</button>'
      + parts.map(p => { acc = acc ? acc + '/' + p : p;
          return '<span aria-hidden="true">›</span><button type="button" class="np-lib-crumb-btn' + (acc === L.folder ? ' on' : '') + '" onclick="npLibGoFolder(decodeURIComponent(\'' + npLibEnc(acc) + '\'))">' + esc(p) + '</button>'; }).join('')
      + (L.folder ? '<button type="button" class="small np-lib-crumb-new" onclick="npLibNewFolder(\'\')">+ Subcarpeta</button>' : '')
      + '</nav>';
  }else if(L.q){
    crumb = '<p class="np-lib-context">Resultados para «' + esc(L.q) + '» en toda la materia · ' + v.notes.length + ' apunte(s)</p>';
  }else if(L.filter === 'trash'){
    crumb = '<p class="np-lib-context">Papelera: recupera un apunte o bórralo para siempre.'
      + (v.counts.trash ? ' <button type="button" class="small danger" onclick="npLibEmptyTrash()">Vaciar papelera</button>' : '') + '</p>';
  }else{
    crumb = '<p class="np-lib-context">' + v.notes.length + ' apunte(s) en toda la materia</p>';
  }
  const extFilters = ((typeof ui !== 'undefined' && ui.noteTag) ? '<span class="np-lib-extfilter">Etiqueta: #' + esc(ui.noteTag) + ' <button type="button" aria-label="Quitar filtro de etiqueta" onclick="npLibClearExtFilter(\'tag\')">✕</button></span>' : '')
    + ((typeof ui !== 'undefined' && ui.noteFolder) ? '<span class="np-lib-extfilter">Carpeta: ' + esc(ui.noteFolder) + ' <button type="button" aria-label="Quitar filtro de carpeta" onclick="npLibClearExtFilter(\'folder\')">✕</button></span>' : '');
  const selBar = L.selecting ? npLibSelBarHtml(v) : '';
  let main = '';
  if(!v.folders.length && !v.notes.length){
    main = npLibEmptyHtml(sid, v);
  }else{
    main = '<div class="np-lib-grid' + (L.view === 'list' ? ' list' : '') + '">'
      + v.folders.map(f => npLibFolderCardHtml(f)).join('')
      + v.notes.map(n => npLibNoteCardHtml(n)).join('')
      + '</div>';
  }
  return '<div class="np-lib-chips" role="group" aria-label="Filtrar apuntes">' + chips + '</div>'
    + (L.msg ? '<p class="np-lib-msg" role="status">' + esc(L.msg) + '</p>' : '')
    + crumb + (extFilters ? '<div class="np-lib-extfilters">' + extFilters + '</div>' : '')
    + main + selBar;
}
function npLibEmptyHtml(sid, v){
  const L = window.npLib;
  let title, desc, action = '';
  if(L.q){ title = 'Sin resultados'; desc = 'Ningún apunte coincide con «' + L.q + '» en esta materia.'; }
  else if(L.filter === 'trash'){ title = 'Papelera vacía'; desc = 'Los apuntes que elimines quedan aquí hasta que los recuperes o los borres para siempre.'; }
  else if(L.filter === 'fav'){ title = 'Sin favoritos'; desc = 'Marca la estrella ☆ de un apunte para tenerlo aquí.'; }
  else if(NP_LIB_KINDS[L.filter]){ title = 'Sin ' + NP_LIB_KINDS[L.filter].toLowerCase() + 's'; desc = 'Crea uno nuevo o importa un archivo.'; }
  else if(L.folder){ title = 'Carpeta vacía'; desc = 'Crea un cuaderno o documento dentro de «' + npLibLeaf(L.folder) + '», o una subcarpeta.'; }
  else{ title = 'Biblioteca vacía'; desc = 'Crea tu primer cuaderno o documento, una carpeta, o importa un archivo.'; }
  if(L.filter !== 'trash' && !L.q){
    action = '<div class="np-lib-empty-actions">'
      + '<button type="button" class="primary small" onclick="npLibNewNote(\'cuaderno\',\'\')">+ Cuaderno</button>'
      + '<button type="button" class="small" onclick="npLibNewNote(\'documento\',\'\')">+ Documento</button>'
      + '<button type="button" class="small" onclick="npLibNewFolder(\'\')">+ ' + (L.folder ? 'Subcarpeta' : 'Carpeta') + '</button>'
      + '<button type="button" class="small" onclick="npLibImportClick()">Importar…</button></div>';
  }
  if(typeof emptyState === 'function') return emptyState(title, desc, action);
  return '<div class="empty"><strong>' + esc(title) + '</strong><p>' + esc(desc) + '</p>' + action + '</div>';
}
function npLibSelBarHtml(v){
  const L = window.npLib;
  const ids = Object.keys(L.sel).filter(id => L.sel[id]);
  const trash = L.filter === 'trash';
  const dis = ids.length ? '' : ' disabled';
  return '<div class="np-lib-selbar" role="toolbar" aria-label="Acciones en lote">'
    + '<strong>' + ids.length + ' seleccionado(s)</strong>'
    + '<button type="button" class="small" onclick="npLibSelAll()">Todos los visibles</button>'
    + '<button type="button" class="small" onclick="npLibClearSel()"' + dis + '>Ninguno</button>'
    + (trash
      ? '<button type="button" class="small" onclick="npLibBatchRestore()"' + dis + '>Recuperar</button>'
        + '<button type="button" class="small danger" onclick="npLibBatchPurge()"' + dis + '>Borrar para siempre</button>'
      : '<button type="button" class="small" onclick="npLibMoveDlgSel()"' + dis + '>Mover…</button>'
        + '<button type="button" class="small" onclick="npLibBatchFav()"' + dis + '>★ Favorito</button>'
        + '<button type="button" class="small" onclick="npLibBatchExport(\'uniso\')"' + dis + '>Exportar .uniso</button>'
        + '<button type="button" class="small" onclick="npLibBatchExport(\'md\')"' + dis + '>Exportar .md</button>'
        + '<button type="button" class="small danger" onclick="npLibBatchTrash()"' + dis + '>Eliminar</button>')
    + '<button type="button" class="small" onclick="npLibToggleSelecting()">Terminar</button>'
    + '</div>';
}

/* ---------- tarjetas ---------- */
function npLibCoverHtml(n, extraCls){
  const c = npLibCover(n), kind = npLibKind(n);
  const style = 'background-color:' + c.color + ';--np-cover:' + c.color + (c.image ? ';background-image:url(&quot;' + esc(c.image) + '&quot;)' : '');
  const preview = kind === 'documento' && !c.image ? npLibPreview(n).slice(0, 220) : '';
  const pdfMeta = kind === 'pdf' && n.pdf && n.pdf.name ? n.pdf.name : '';
  return '<span class="np-lib-cover pat-' + c.pattern + ' font-' + c.font + ' kind-' + kind + (c.image ? ' has-img' : '') + (extraCls ? ' ' + extraCls : '') + '" style="' + style + '" aria-hidden="true">'
    + '<span class="np-lib-cover-spine"></span>'
    + '<span class="np-lib-cover-kind">' + esc(NP_LIB_KINDS[kind]) + '</span>'
    + (preview
      ? '<span class="np-lib-cover-doc"><strong>' + esc(n.name || 'Sin título') + '</strong><span>' + esc(preview || 'Documento vacío') + '</span></span>'
      : '<span class="np-lib-cover-title">' + esc(n.name || 'Sin título') + '</span>')
    + (pdfMeta ? '<span class="np-lib-cover-pdf">' + esc(pdfMeta) + '</span>' : '')
    + '</span>';
}
function npLibNoteCardHtml(n){
  const L = window.npLib;
  const id = npLibEnc(n.id);
  const trash = !npLibAlive(n);
  const selected = !!L.sel[n.id];
  const folder = npLibFolderOf(n);
  const showPath = folder && (L.q || L.filter !== 'all' || folder !== L.folder);
  const meta = trash
    ? 'Eliminado el ' + npLibDate(n.deletedAt)
    : 'Modificado el ' + npLibDate(n.updatedAt || n.createdAt);
  const click = L.selecting
    ? "npLibToggleSel(decodeURIComponent('" + id + "'))"
    : (trash ? "npLibTrashInfo(decodeURIComponent('" + id + "'))" : "npLibOpen(decodeURIComponent('" + id + "'))");
  const menu = trash
    ? npLibMenuBtn('↩','Recuperar', "npLibRestore(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('⇪','Exportar…', "npLibExportMenu(decodeURIComponent('" + id + "'))")
      + '<div class="np-lib-sep"></div>'
      + npLibMenuBtn('🗑','Borrar para siempre', "npLibPurge(decodeURIComponent('" + id + "'))", 'danger')
    : npLibMenuBtn('↗','Abrir', "npLibOpen(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('✎','Renombrar', "npLibRename(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('🎨','Personalizar portada', "npLibCoverDlg(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn(n.fav ? '★' : '☆', n.fav ? 'Quitar de favoritos' : 'Marcar favorito', "npLibToggleFav(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('📌', n.pinned ? 'Desfijar' : 'Fijar', "npLibTogglePin(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('⧉','Duplicar', "npLibDuplicate(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('➜','Mover a…', "npLibMoveDlg(decodeURIComponent('" + id + "'))")
      + '<div class="np-lib-sep"></div>'
      + npLibMenuBtn('⇪','Exportar…', "npLibExportMenu(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('↓','Exportar .md', "npLibExportMd(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('↓','Exportar .uniso', "npLibExportUniso(decodeURIComponent('" + id + "'))")
      + npLibMenuBtn('↥','Compartir', "npLibShare(decodeURIComponent('" + id + "'))")
      + '<div class="np-lib-sep"></div>'
      + npLibMenuBtn('🗑','Eliminar', "npLibTrash(decodeURIComponent('" + id + "'))", 'danger');
  return '<article class="np-lib-card' + (selected ? ' sel' : '') + (trash ? ' trash' : '') + '">'
    + '<div class="np-lib-coverwrap">'
    +   '<button type="button" class="np-lib-coverbtn" onclick="' + click + '" aria-label="' + esc((L.selecting ? 'Seleccionar ' : trash ? 'Ver opciones de ' : 'Abrir ') + (n.name || 'apunte')) + '">' + npLibCoverHtml(n) + '</button>'
    +   (L.selecting
        ? '<label class="np-lib-check"><input type="checkbox"' + (selected ? ' checked' : '') + ' aria-label="Seleccionar ' + esc(n.name || 'apunte') + '" onchange="npLibToggleSel(decodeURIComponent(\'' + id + '\'))"></label>'
        : (!trash ? '<button type="button" class="np-lib-fav' + (n.fav ? ' on' : '') + '" title="' + (n.fav ? 'Quitar de favoritos' : 'Marcar favorito') + '" aria-label="' + (n.fav ? 'Quitar de favoritos' : 'Marcar favorito') + '" aria-pressed="' + !!n.fav + '" onclick="npLibToggleFav(decodeURIComponent(\'' + id + '\'))">' + (n.fav ? '★' : '☆') + '</button>' : ''))
    +   (n.pinned && !trash ? '<span class="np-lib-pin" title="Fijado" aria-label="Fijado">📌</span>' : '')
    +   (n.locked ? '<span class="np-lib-lock" title="Bloqueado" aria-label="Bloqueado">🔒</span>' : '')
    + '</div>'
    + '<div class="np-lib-cardinfo">'
    +   '<div class="np-lib-titlerow"><button type="button" class="np-lib-title" onclick="' + click + '">' + esc(n.name || 'Sin título') + '</button>'
    +     '<details class="np-lib-menu"><summary class="np-lib-dots" aria-label="Opciones de ' + esc(n.name || 'apunte') + '" onclick="npLibSummaryClick(this)">···</summary>'
    +       '<div class="np-lib-pop" role="menu">' + menu + '</div></details></div>'
    +   '<p class="np-lib-meta">' + esc(NP_LIB_KINDS[npLibKind(n)]) + ' · ' + esc(meta) + '</p>'
    +   (showPath ? '<p class="np-lib-meta">📁 ' + esc(folder) + '</p>' : '')
    +   ((n.tags || []).length ? '<p class="np-lib-tags">' + n.tags.slice(0,4).map(t => '<span>#' + esc(t) + '</span>').join('') + '</p>' : '')
    + '</div></article>';
}
function npLibFolderCardHtml(f){
  const p = npLibEnc(f.path);
  const colorBtns = NP_LIB_COLORS.slice(0,12).map(c =>
    '<button type="button" class="np-lib-swatch' + (npLibHex(f.color) === c ? ' on' : '') + '" style="background:' + c + '" title="Color ' + c + '" aria-label="Pintar carpeta de ' + c + '" onclick="npLibFolderColorSet(decodeURIComponent(\'' + p + '\'),\'' + c + '\')"></button>').join('');
  return '<article class="np-lib-card folder">'
    + '<div class="np-lib-coverwrap">'
    +   '<button type="button" class="np-lib-coverbtn np-lib-folderbtn" onclick="npLibGoFolder(decodeURIComponent(\'' + p + '\'))" aria-label="Abrir carpeta ' + esc(f.name) + '">'
    +     '<span class="np-lib-foldericon" aria-hidden="true"><svg viewBox="0 0 100 80" focusable="false"><path d="M4 14a6 6 0 0 1 6-6h24l8 10h48a6 6 0 0 1 6 6v42a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" fill="' + npLibHex(f.color, '#64748b') + '"/><path d="M4 30h92v36a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" fill="rgba(255,255,255,.22)"/></svg></span>'
    +     '<span class="np-lib-foldercount">' + f.count + ' apunte(s)' + (f.subs ? ' · ' + f.subs + ' subcarpeta(s)' : '') + '</span>'
    +   '</button></div>'
    + '<div class="np-lib-cardinfo"><div class="np-lib-titlerow">'
    +   '<button type="button" class="np-lib-title" onclick="npLibGoFolder(decodeURIComponent(\'' + p + '\'))">' + esc(f.name) + '</button>'
    +   '<details class="np-lib-menu"><summary class="np-lib-dots" aria-label="Opciones de la carpeta ' + esc(f.name) + '" onclick="npLibSummaryClick(this)">···</summary>'
    +     '<div class="np-lib-pop" role="menu">'
    +       npLibMenuBtn('↗','Abrir', "npLibGoFolder(decodeURIComponent('" + p + "'))")
    +       npLibMenuBtn('📓','Nuevo cuaderno aquí', "npLibNewNote('cuaderno',decodeURIComponent('" + p + "'))")
    +       npLibMenuBtn('📄','Nuevo documento aquí', "npLibNewNote('documento',decodeURIComponent('" + p + "'))")
    +       npLibMenuBtn('📁','Nueva subcarpeta', "npLibNewFolder(decodeURIComponent('" + p + "'))")
    +       npLibMenuBtn('✎','Renombrar', "npLibRenameFolder(decodeURIComponent('" + p + "'))")
    +       '<p class="np-lib-pop-label">Color de la carpeta</p><div class="np-lib-swatches">' + colorBtns + '</div>'
    +       '<div class="np-lib-sep"></div>'
    +       npLibMenuBtn('🗑','Eliminar carpeta…', "npLibFolderDeleteDlg(decodeURIComponent('" + p + "'))", 'danger')
    +     '</div></details></div>'
    +   '<p class="np-lib-meta">Carpeta · ' + f.count + ' apunte(s)</p>'
    + '</div></article>';
}

/* ---------- navegación / estado ---------- */
function npLibSearchInput(el){
  const L = window.npLib;
  L.q = el.value; L.msg = '';
  if(typeof ui !== 'undefined'){
    ui.noteQ = el.value;
    const outer = document.getElementById('noteSearchInp');
    if(outer && outer !== el) outer.value = el.value;
  }
  npLibRefresh(); /* solo el cuerpo: el input conserva el foco */
}
function npLibSetFilter(f){
  const L = window.npLib;
  L.filter = f; L.msg = ''; L.sel = {}; /* L.folder se conserva para volver a Todos */
  npLibCloseMenus(null); npLibRefresh();
}
function npLibGoFolder(path){
  const L = window.npLib;
  L.folder = npLibPathClean(path); L.filter = 'all'; L.q = ''; L.msg = ''; L.sel = {};
  if(typeof ui !== 'undefined'){ ui.noteQ = ''; const outer = document.getElementById('noteSearchInp'); if(outer) outer.value = ''; }
  const inp = document.getElementById('npLibSearchInp'); if(inp) inp.value = '';
  npLibCloseMenus(null); npLibRefresh();
}
function npLibSetSort(v){ window.npLib.sort = ['name','created','mod'].includes(v) ? v : 'mod'; npLibPersistUi(); npLibRefresh(); }
function npLibToggleDir(){ window.npLib.dir = window.npLib.dir < 0 ? 1 : -1; npLibPersistUi(); render(); }
function npLibSetView(v){ window.npLib.view = v === 'list' ? 'list' : 'grid'; npLibPersistUi(); npLibRefresh(); }
function npLibClearExtFilter(which){
  if(typeof ui !== 'undefined'){ if(which === 'tag') ui.noteTag = ''; else ui.noteFolder = ''; }
  npLibRefresh();
}
function npLibToggleSelecting(){
  const L = window.npLib;
  L.selecting = !L.selecting; if(!L.selecting) L.sel = {};
  npLibRefresh();
}
function npLibToggleSel(id){
  const L = window.npLib;
  L.sel[id] = !L.sel[id]; if(!L.sel[id]) delete L.sel[id];
  npLibRefresh();
}
function npLibSelIds(){ const L = window.npLib; return Object.keys(L.sel).filter(id => L.sel[id] && npLibNote(id)); }
function npLibSelAll(){
  const L = window.npLib;
  npLibVisible(L.subjectId).notes.forEach(n => { L.sel[n.id] = true; });
  npLibRefresh();
}
function npLibClearSel(){ window.npLib.sel = {}; npLibRefresh(); }
function npLibOpen(id){
  const n = npLibNote(id); if(!n || !npLibAlive(n)) return;
  npLibCloseMenus(null);
  if(typeof ui !== 'undefined') ui.openNote = id;
  render(); window.scrollTo(0,0);
}
function npLibTrashInfo(id){
  const n = npLibNote(id); if(!n) return;
  npLibSay('«' + (n.name || 'Apunte') + '» está en la papelera. Recupéralo desde su menú ··· para abrirlo.');
  npLibRefresh();
}

/* ---------- acciones de un apunte ---------- */
function npLibTouch(n){ n.updatedAt = new Date().toISOString(); }
function npLibToggleFav(id){
  const n = npLibNote(id); if(!n) return;
  n.fav = !n.fav; npLibTouch(n);
  npLibSay(n.fav ? '★ «' + n.name + '» agregado a favoritos.' : '«' + n.name + '» quitado de favoritos.');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibTogglePin(id){
  const n = npLibNote(id); if(!n) return;
  n.pinned = !n.pinned; npLibTouch(n);
  npLibSay(n.pinned ? '📌 «' + n.name + '» fijado.' : '«' + n.name + '» desfijado.');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibDuplicate(id){
  const n = npLibNote(id); if(!n) return;
  const copy = JSON.parse(JSON.stringify(n));
  copy.id = uid();
  copy.name = (typeof uniqueNoteName === 'function')
    ? uniqueNoteName(n.subjectId, (n.name || 'Apunte') + ' copia')
    : (n.name || 'Apunte') + ' copia';
  copy.history = []; copy.locked = false; copy.pinned = false; copy.deletedAt = '';
  copy.createdAt = new Date().toISOString(); copy.updatedAt = copy.createdAt;
  db.notes.push(copy);
  try{
    if(typeof NOTE_SHEET_KEY !== 'undefined'){
      const all = JSON.parse(localStorage.getItem(NOTE_SHEET_KEY) || '{}');
      if(all[id]){ all[copy.id] = all[id]; localStorage.setItem(NOTE_SHEET_KEY, JSON.stringify(all)); }
    }
  }catch(e){}
  npLibSay('⧉ Copia creada: «' + copy.name + '».');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibTrash(id){
  const n = npLibNote(id); if(!n) return;
  n.deletedAt = new Date().toISOString(); npLibTouch(n);
  if(typeof ui !== 'undefined' && ui.openNote === id) ui.openNote = null;
  delete window.npLib.sel[id];
  npLibSay('🗑 «' + n.name + '» movido a la papelera. Puedes recuperarlo ahí.');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibRestore(id){
  const n = npLibNote(id); if(!n) return;
  n.deletedAt = ''; npLibTouch(n);
  delete window.npLib.sel[id];
  npLibSay('↩ «' + n.name + '» recuperado' + (npLibFolderOf(n) ? ' en 📁 ' + npLibFolderOf(n) : '') + '.');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibPurgeOne(id){
  db.notes = db.notes.filter(x => x.id !== id);
  delete window.npLib.sel[id];
  try{
    if(typeof NOTE_SHEET_KEY !== 'undefined'){
      const all = JSON.parse(localStorage.getItem(NOTE_SHEET_KEY) || '{}');
      if(all[id]){ delete all[id]; localStorage.setItem(NOTE_SHEET_KEY, JSON.stringify(all)); }
    }
  }catch(e){}
}
function npLibPurge(id){
  const n = npLibNote(id); if(!n) return;
  if(!confirm('¿Borrar para siempre «' + n.name + '»?\n\nEsto NO se puede deshacer.')) return;
  npLibPurgeOne(id);
  npLibSay('«' + n.name + '» borrado para siempre.');
  npLibCloseMenus(null); npLibSaveRefresh();
}
function npLibEmptyTrash(){
  const L = window.npLib;
  const trash = npLibSubjectNotes(L.subjectId).filter(n => !npLibAlive(n));
  if(!trash.length) return;
  if(!confirm('¿Vaciar la papelera de esta materia?\n\nSe borrarán para siempre ' + trash.length + ' apunte(s). Esto NO se puede deshacer.')) return;
  trash.forEach(n => npLibPurgeOne(n.id));
  npLibSay('Papelera vaciada: ' + trash.length + ' apunte(s) borrados para siempre.');
  npLibSaveRefresh();
}
function npLibExportMenu(id){
  npLibCloseMenus(null);
  if(typeof openNoteExport === 'function') openNoteExport(id);
  else npLibExportUniso(id);
}
function npLibExportMd(id){
  npLibCloseMenus(null);
  if(typeof downloadNoteMd === 'function'){ downloadNoteMd(id); return; }
  const n = npLibNote(id); if(!n) return;
  npLibDownload(new Blob(['# ' + n.name + '\n\n' + (n.body || '')], {type:'text/markdown'}), npLibFileName(n.name, 'md'));
}

/* ---------- diálogos ---------- */
function npLibDlg(html){
  let dlg = document.getElementById('npLibDlg');
  if(!dlg){
    dlg = document.createElement('dialog');
    dlg.id = 'npLibDlg'; dlg.className = 'np-lib-dlg';
    document.body.appendChild(dlg);
  }
  dlg.innerHTML = html;
  if(typeof dlg.showModal === 'function'){ if(!dlg.open) dlg.showModal(); }
  else dlg.setAttribute('open','');
  const first = dlg.querySelector('input:not([type=file]):not([type=color]),select,textarea');
  if(first) setTimeout(() => { first.focus(); if(first.select) first.select(); }, 40);
  return dlg;
}
function npLibCloseDlg(){
  const dlg = document.getElementById('npLibDlg');
  if(dlg){ if(typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open'); }
}
function npLibDlgHead(title){
  return '<div class="np-lib-dlg-head"><h3>' + esc(title) + '</h3>'
    + '<button type="button" class="icon-btn ghost" aria-label="Cerrar" onclick="npLibCloseDlg()">✕</button></div>';
}
function npLibSwatchesHtml(current, fnName){
  return '<div class="np-lib-swatches">' + NP_LIB_COLORS.map(c =>
    '<button type="button" class="np-lib-swatch' + (npLibHex(current) === c ? ' on' : '') + '" style="background:' + c + '" title="' + c + '" aria-label="Color ' + c + '" onclick="' + fnName + '(\'' + c + '\',this)"></button>').join('') + '</div>';
}

/* crear cuaderno / documento */
function npLibNewNote(kind, folder){
  const L = window.npLib;
  npLibCloseMenus(null);
  L.createKind = NP_LIB_KINDS[kind] && kind !== 'pdf' ? kind : 'cuaderno';
  L.createFolder = folder ? npLibPathClean(folder) : (L.filter === 'all' ? L.folder : '');
  L.createColor = NP_LIB_COLORS[1 + Math.floor(Math.random() * 10)];
  const base = L.createKind === 'cuaderno' ? 'Cuaderno sin título' : 'Apunte sin título';
  const name = (typeof uniqueNoteName === 'function') ? uniqueNoteName(L.subjectId, base) : base;
  npLibDlg(npLibDlgHead('Nuevo ' + NP_LIB_KINDS[L.createKind].toLowerCase())
    + '<form onsubmit="return npLibCreateNote(event,true)">'
    + '<label class="np-lib-field">Título<input id="npLibNewName" maxlength="200" value="' + esc(name) + '"></label>'
    + '<p class="np-lib-field-label">Color de portada</p>' + npLibSwatchesHtml(L.createColor, 'npLibPickCreateColor')
    + (L.createFolder ? '<p class="np-lib-context">Se guardará en 📁 ' + esc(L.createFolder) + '</p>' : '<p class="np-lib-context">Se guardará en la raíz de la biblioteca.</p>')
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="button" class="small" onclick="npLibCreateNote(event,false)">Crear</button>'
    + '<button type="submit" class="small primary">Crear y abrir</button></div></form>');
}
function npLibPickCreateColor(c, el){
  window.npLib.createColor = npLibHex(c);
  const box = el && el.parentElement;
  if(box) box.querySelectorAll('.np-lib-swatch').forEach(b => b.classList.toggle('on', b === el));
}
function npLibCreateNote(ev, openAfter){
  if(ev && ev.preventDefault) ev.preventDefault();
  const L = window.npLib;
  const inp = document.getElementById('npLibNewName');
  let name = inp ? inp.value.trim().slice(0,200) : '';
  if(!name){ alert('Escribe un título.'); return false; }
  if(typeof dupOf === 'function'){
    const dup = dupOf(db.notes, name, 'name', x => x.subjectId === L.subjectId && npLibAlive(x));
    if(dup){ alert('Ya existe un apunte con ese nombre en esta materia: «' + dup.name + '».'); return false; }
  }
  const now = new Date().toISOString();
  const n = {id:uid(), name:name, subjectId:L.subjectId, body:'', pinned:false, fav:false, deletedAt:'',
    kind:L.createKind, cover:{color:npLibHex(L.createColor), pattern:'plain', font:'sans', image:''},
    blocks:[], tags:[], folder:L.createFolder || '', topicId:null, resourceIds:[], history:[],
    createdAt:now, updatedAt:now};
  db.notes.push(n);
  if(n.folder) npLibEnsureFolder(n.folder);
  npLibCloseDlg();
  L.filter = 'all'; L.folder = n.folder; L.q = '';
  if(typeof ui !== 'undefined') ui.noteQ = '';
  save();
  if(openAfter){ if(typeof ui !== 'undefined') ui.openNote = n.id; render(); window.scrollTo(0,0);
    setTimeout(() => { const el = document.getElementById('docTitleInp'); if(el){ el.focus(); el.select(); } }, 60);
  }else{ npLibSay('✓ ' + NP_LIB_KINDS[n.kind] + ' «' + n.name + '» creado.'); render(); }
  return false;
}

/* renombrar apunte */
function npLibRename(id){
  const n = npLibNote(id); if(!n) return;
  npLibCloseMenus(null);
  window.npLib.renameId = id;
  npLibDlg(npLibDlgHead('Renombrar apunte')
    + '<form onsubmit="return npLibSubmitRename(event)">'
    + '<label class="np-lib-field">Nombre<input id="npLibRenameInp" maxlength="200" value="' + esc(n.name || '') + '"></label>'
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="submit" class="small primary">Guardar</button></div></form>');
}
function npLibSubmitRename(ev){
  if(ev && ev.preventDefault) ev.preventDefault();
  const n = npLibNote(window.npLib.renameId); if(!n) return false;
  const name = document.getElementById('npLibRenameInp').value.trim().slice(0,200);
  if(!name){ alert('Escribe un nombre para el apunte.'); return false; }
  if(typeof dupOf === 'function'){
    const dup = dupOf(db.notes, name, 'name', x => x.subjectId === n.subjectId && npLibAlive(x), n.id);
    if(dup){ alert('Ya existe un apunte con ese nombre en esta materia: «' + dup.name + '».'); return false; }
  }
  n.name = name; npLibTouch(n);
  npLibCloseDlg(); npLibSay('✓ Renombrado a «' + name + '».'); npLibSaveRefresh();
  return false;
}

/* carpetas: crear / renombrar / color / eliminar */
function npLibNewFolder(parent){
  const L = window.npLib;
  npLibCloseMenus(null);
  L.folderParent = parent ? npLibPathClean(parent) : (L.filter === 'all' ? L.folder : '');
  npLibDlg(npLibDlgHead(L.folderParent ? 'Nueva subcarpeta' : 'Nueva carpeta')
    + '<form onsubmit="return npLibCreateFolder(event)">'
    + (L.folderParent ? '<p class="np-lib-context">Dentro de 📁 ' + esc(L.folderParent) + '</p>' : '')
    + '<label class="np-lib-field">Nombre<input id="npLibFolderName" maxlength="60" placeholder="Ej. Unidad 1"></label>'
    + '<p class="np-lib-field-label">Color</p>' + npLibSwatchesHtml(NP_LIB_COLORS[3], 'npLibPickFolderColor')
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="submit" class="small primary">Crear carpeta</button></div></form>');
  L.folderColor = NP_LIB_COLORS[3];
}
function npLibPickFolderColor(c, el){
  window.npLib.folderColor = npLibHex(c);
  const box = el && el.parentElement;
  if(box) box.querySelectorAll('.np-lib-swatch').forEach(b => b.classList.toggle('on', b === el));
}
function npLibSiblingTaken(sid, parent, name, exceptPath){
  return [...npLibAllPaths(sid)].some(p => p !== exceptPath && npLibParent(p) === parent && norm(npLibLeaf(p)) === norm(name));
}
function npLibCreateFolder(ev){
  if(ev && ev.preventDefault) ev.preventDefault();
  const L = window.npLib;
  const name = document.getElementById('npLibFolderName').value.trim().replace(/\//g,' ').replace(/\s+/g,' ').slice(0,60);
  if(!name){ alert('Escribe un nombre para la carpeta.'); return false; }
  const path = L.folderParent ? L.folderParent + '/' + name : name;
  if(path.length > 80){ alert('La ruta es demasiado larga. Usa nombres más cortos.'); return false; }
  if(npLibSiblingTaken(L.subjectId, L.folderParent, name, null)){ alert('Ya existe una carpeta llamada «' + name + '» aquí.'); return false; }
  npLibEnsureFolder(path, L.folderColor);
  npLibCloseDlg();
  L.filter = 'all'; L.folder = L.folderParent || '';
  npLibSay('📁 Carpeta «' + path + '» creada.');
  save(); render();
  return false;
}
function npLibRenameFolder(path){
  npLibCloseMenus(null);
  window.npLib.folderPath = npLibPathClean(path);
  npLibDlg(npLibDlgHead('Renombrar carpeta')
    + '<form onsubmit="return npLibSubmitRenameFolder(event)">'
    + '<p class="np-lib-context">Ruta actual: 📁 ' + esc(path) + '</p>'
    + '<label class="np-lib-field">Nombre<input id="npLibFolderRenameInp" maxlength="60" value="' + esc(npLibLeaf(path)) + '"></label>'
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="submit" class="small primary">Guardar</button></div></form>');
}
function npLibSubmitRenameFolder(ev){
  if(ev && ev.preventDefault) ev.preventDefault();
  const L = window.npLib, oldPath = L.folderPath, parent = npLibParent(oldPath);
  const name = document.getElementById('npLibFolderRenameInp').value.trim().replace(/\//g,' ').replace(/\s+/g,' ').slice(0,60);
  if(!name){ alert('Escribe un nombre para la carpeta.'); return false; }
  const newPath = parent ? parent + '/' + name : name;
  if(newPath.length > 80){ alert('La ruta es demasiado larga. Usa un nombre más corto.'); return false; }
  if(newPath !== oldPath && npLibSiblingTaken(L.subjectId, parent, name, oldPath)){ alert('Ya existe una carpeta llamada «' + name + '» aquí.'); return false; }
  if(newPath !== oldPath){
    (db.notes || []).forEach(n => {
      const f = npLibFolderOf(n);
      if(npLibUnder(f, oldPath)) n.folder = newPath + f.slice(oldPath.length);
    });
    npLibFolderSettings().forEach(e => {
      const p = npLibPathClean(e.path);
      if(npLibUnder(p, oldPath)) e.path = newPath + p.slice(oldPath.length);
    });
    if(npLibUnder(L.folder, oldPath)) L.folder = newPath + L.folder.slice(oldPath.length);
  }
  npLibCloseDlg(); npLibSay('📁 Carpeta renombrada a «' + newPath + '».'); npLibSaveRefresh();
  return false;
}
function npLibFolderColorSet(path, color){
  npLibEnsureFolder(path, color);
  npLibCloseMenus(null);
  npLibSay('🎨 Color de «' + npLibLeaf(path) + '» actualizado.');
  npLibSaveRefresh();
}
function npLibFolderDeleteDlg(path){
  npLibCloseMenus(null);
  const L = window.npLib;
  L.folderPath = npLibPathClean(path);
  const inside = (db.notes || []).filter(n => npLibAlive(n) && npLibUnder(npLibFolderOf(n), L.folderPath));
  const otherSubjects = inside.filter(n => n.subjectId !== L.subjectId).length;
  npLibDlg(npLibDlgHead('Eliminar carpeta')
    + '<p class="np-lib-context">📁 ' + esc(L.folderPath) + ' contiene ' + inside.length + ' apunte(s)'
    + (otherSubjects ? ' (' + otherSubjects + ' de otras materias)' : '') + '.</p>'
    + '<div class="np-lib-dlg-stack">'
    + '<button type="button" class="small" onclick="npLibDeleteFolder(\'up\')">Eliminar carpeta y subir sus apuntes a ' + esc(npLibParent(L.folderPath) || 'la raíz') + '</button>'
    + '<button type="button" class="small danger" onclick="npLibDeleteFolder(\'trash\')">Eliminar carpeta y mandar sus apuntes a la papelera</button>'
    + '<button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button></div>');
}
function npLibDeleteFolder(mode){
  const L = window.npLib, path = L.folderPath, parent = npLibParent(path);
  let moved = 0;
  (db.notes || []).forEach(n => {
    const f = npLibFolderOf(n);
    if(!npLibUnder(f, path)) return;
    if(mode === 'trash'){ if(npLibAlive(n)){ n.deletedAt = new Date().toISOString(); moved++; } }
    else n.folder = parent ? parent + f.slice(path.length) : f.slice(path.length).replace(/^\//,'');
  });
  db.settings.noteFolders = npLibFolderSettings().filter(e => !npLibUnder(npLibPathClean(e.path), path));
  if(npLibUnder(L.folder, path)) L.folder = parent;
  npLibCloseDlg();
  npLibSay(mode === 'trash'
    ? '🗑 Carpeta «' + path + '» eliminada y ' + moved + ' apunte(s) a la papelera.'
    : '📁 Carpeta «' + path + '» eliminada; sus apuntes quedaron en ' + (parent || 'la raíz') + '.');
  save(); render();
}

/* mover (uno o lote): carpeta y materia */
function npLibMoveDlg(id){ window.npLib.moveIds = [id]; npLibMoveDlgOpen(); }
function npLibMoveDlgSel(){ window.npLib.moveIds = npLibSelIds(); npLibMoveDlgOpen(); }
function npLibMoveDlgOpen(){
  const L = window.npLib;
  npLibCloseMenus(null);
  const ids = (L.moveIds || []).filter(id => npLibNote(id));
  if(!ids.length){ alert('Selecciona al menos un apunte.'); return; }
  const first = npLibNote(ids[0]);
  const semName = num => { const sm = (db.semesters || []).find(x => x.n === num); return sm ? sm.name : ('Semestre ' + num); };
  const subjects = (db.subjects || []).slice().sort((a,b) => (a.sem - b.sem) || String(a.name).localeCompare(String(b.name)));
  const paths = [...npLibAllPaths(L.subjectId)].sort((a,b) => a.localeCompare(b));
  npLibDlg(npLibDlgHead(ids.length === 1 ? 'Mover «' + (first.name || 'apunte') + '»' : 'Mover ' + ids.length + ' apuntes')
    + '<form onsubmit="return npLibSubmitMove(event)">'
    + '<label class="np-lib-field">Materia<select id="npLibMoveSubject">'
    +   subjects.map(s => '<option value="' + esc(s.id) + '"' + (s.id === first.subjectId ? ' selected' : '') + '>' + esc(s.name) + ' · ' + esc(semName(s.sem)) + '</option>').join('')
    + '</select></label>'
    + '<label class="np-lib-field">Carpeta<select id="npLibMoveFolder">'
    +   '<option value=""' + (!npLibFolderOf(first) ? ' selected' : '') + '>Raíz (sin carpeta)</option>'
    +   paths.map(p => '<option value="' + esc(p) + '"' + (p === npLibFolderOf(first) ? ' selected' : '') + '>📁 ' + esc(p) + '</option>').join('')
    + '</select></label>'
    + '<label class="np-lib-field">…o carpeta nueva (ruta con / para subcarpetas)<input id="npLibMoveNewFolder" maxlength="80" placeholder="Ej. Unidad 1/Teoría"></label>'
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="submit" class="small primary">Mover</button></div></form>');
}
function npLibSubmitMove(ev){
  if(ev && ev.preventDefault) ev.preventDefault();
  const L = window.npLib;
  const target = document.getElementById('npLibMoveSubject').value;
  const newFolder = npLibPathClean(document.getElementById('npLibMoveNewFolder').value);
  const folder = newFolder || npLibPathClean(document.getElementById('npLibMoveFolder').value);
  if(!(db.subjects || []).some(s => s.id === target)){ alert('Elige una materia válida.'); return false; }
  if(folder.length > 80){ alert('La ruta de carpeta es demasiado larga.'); return false; }
  let movedOut = 0;
  (L.moveIds || []).forEach(id => {
    const n = npLibNote(id); if(!n) return;
    if(target !== n.subjectId){
      if(typeof uniqueNoteName === 'function') n.name = uniqueNoteName(target, n.name);
      n.subjectId = target; n.topicId = null; n.resourceIds = [];
      movedOut++;
    }
    n.folder = folder; npLibTouch(n);
  });
  if(folder) npLibEnsureFolder(folder);
  const total = (L.moveIds || []).length;
  L.moveIds = null; L.sel = {}; L.selecting = false;
  npLibCloseDlg();
  npLibSay('➜ ' + total + ' apunte(s) movidos a ' + (folder ? '📁 ' + folder : 'la raíz')
    + (movedOut ? ' de otra materia (ya no se ven aquí).' : '.'));
  if(!movedOut && L.filter === 'all'){ L.folder = folder; L.q = ''; if(typeof ui !== 'undefined') ui.noteQ = ''; }
  save(); render();
  return false;
}

/* portada personalizable */
function npLibCoverDlg(id){
  const n = npLibNote(id); if(!n) return;
  npLibCloseMenus(null);
  const L = window.npLib;
  L.coverId = id;
  L.coverDraft = Object.assign(npLibCover(n), {title:n.name || ''});
  const d = L.coverDraft;
  npLibDlg(npLibDlgHead('Personalizar portada')
    + '<div class="np-lib-cover-editor">'
    +   '<div class="np-lib-cover-preview" id="npLibCoverPreview">' + npLibCoverDraftHtml(n) + '</div>'
    +   '<div class="np-lib-cover-controls">'
    +     '<label class="np-lib-field">Título en la portada<input id="npLibCoverTitle" maxlength="200" value="' + esc(d.title) + '" oninput="npLibCoverDraftSet(\'title\',this.value)"></label>'
    +     '<p class="np-lib-field-label">Color</p>' + npLibSwatchesHtml(d.color, 'npLibCoverColor')
    +     '<label class="np-lib-field np-lib-colorcustom">Color exacto<input type="color" value="' + npLibHex(d.color) + '" oninput="npLibCoverDraftSet(\'color\',this.value)"></label>'
    +     '<p class="np-lib-field-label">Diseño</p><div class="np-lib-patterns">'
    +       NP_LIB_PATTERNS.map(p => '<button type="button" class="np-lib-pattern pat-' + p[0] + (d.pattern === p[0] ? ' on' : '') + '" data-pattern="' + p[0] + '" onclick="npLibCoverDraftSet(\'pattern\',\'' + p[0] + '\',this)">' + esc(p[1]) + '</button>').join('')
    +     '</div>'
    +     '<p class="np-lib-field-label">Tipografía</p><div class="np-lib-patterns">'
    +       NP_LIB_FONTS.map(f => '<button type="button" class="np-lib-pattern font-' + f[0] + (d.font === f[0] ? ' on' : '') + '" data-font="' + f[0] + '" onclick="npLibCoverDraftSet(\'font\',\'' + f[0] + '\',this)">' + esc(f[1]) + '</button>').join('')
    +     '</div>'
    +     '<p class="np-lib-field-label">Imagen de portada</p>'
    +     '<div class="np-lib-dlg-actions" style="justify-content:flex-start">'
    +       '<label class="small np-lib-filebtn">Subir imagen<input type="file" accept="image/*" hidden onchange="npLibCoverImageInput(this)"></label>'
    +       (d.image ? '<button type="button" class="small danger" id="npLibCoverImgRemove" onclick="npLibCoverDraftSet(\'image\',\'\')">Quitar imagen</button>' : '')
    +     '</div>'
    +   '</div></div>'
    + '<div class="np-lib-dlg-actions"><button type="button" class="small" onclick="npLibCloseDlg()">Cancelar</button>'
    + '<button type="button" class="small primary" onclick="npLibCoverSave()">Guardar portada</button></div>');
}
function npLibCoverDraftHtml(n){
  const d = window.npLib.coverDraft || npLibCover(n);
  const ghost = Object.assign({}, n, {name:d.title || n.name, cover:d});
  return npLibCoverHtml(ghost, 'preview');
}
function npLibCoverPreviewRefresh(){
  const n = npLibNote(window.npLib.coverId), box = document.getElementById('npLibCoverPreview');
  if(n && box) box.innerHTML = npLibCoverDraftHtml(n);
}
function npLibCoverColor(c, el){
  const box = el && el.parentElement;
  if(box) box.querySelectorAll('.np-lib-swatch').forEach(b => b.classList.toggle('on', b === el));
  npLibCoverDraftSet('color', c);
}
function npLibCoverDraftSet(key, val, el){
  const d = window.npLib.coverDraft; if(!d) return;
  if(key === 'color') d.color = npLibHex(val, d.color);
  else if(key === 'pattern') d.pattern = NP_LIB_PATTERNS.some(p => p[0] === val) ? val : 'plain';
  else if(key === 'font') d.font = NP_LIB_FONTS.some(f => f[0] === val) ? val : 'sans';
  else if(key === 'image') d.image = npLibSafeImg(val);
  else if(key === 'title') d.title = String(val || '').slice(0,200);
  if(el && el.parentElement) el.parentElement.querySelectorAll('.np-lib-pattern').forEach(b => b.classList.toggle('on', b === el));
  if(key === 'image' && !val){ const r = document.getElementById('npLibCoverImgRemove'); if(r) r.remove(); }
  npLibCoverPreviewRefresh();
}
function npLibCoverImageInput(el){
  const f = el.files && el.files[0]; el.value = '';
  if(!f) return;
  npLibCompressImage(f, 900).then(dataUrl => {
    if(!dataUrl){ alert('No se pudo leer esa imagen.'); return; }
    npLibCoverDraftSet('image', dataUrl);
  });
}
function npLibCoverSave(){
  const L = window.npLib, n = npLibNote(L.coverId), d = L.coverDraft;
  if(!n || !d) return;
  const title = String(d.title || '').trim().slice(0,200);
  if(!title){ alert('El título no puede quedar vacío.'); return; }
  if(title !== n.name && typeof dupOf === 'function'){
    const dup = dupOf(db.notes, title, 'name', x => x.subjectId === n.subjectId && npLibAlive(x), n.id);
    if(dup){ alert('Ya existe un apunte con ese nombre en esta materia: «' + dup.name + '».'); return; }
  }
  n.name = title;
  n.cover = {color:npLibHex(d.color), pattern:d.pattern, font:d.font, image:npLibSafeImg(d.image)};
  npLibTouch(n);
  L.coverId = null; L.coverDraft = null;
  npLibCloseDlg(); npLibSay('🎨 Portada de «' + n.name + '» guardada.'); npLibSaveRefresh();
}

/* ---------- acciones en lote ---------- */
function npLibBatchFav(){
  const ids = npLibSelIds(); if(!ids.length) return;
  const allFav = ids.every(id => npLibNote(id).fav);
  ids.forEach(id => { const n = npLibNote(id); n.fav = !allFav; npLibTouch(n); });
  npLibSay(allFav ? '☆ ' + ids.length + ' apunte(s) quitados de favoritos.' : '★ ' + ids.length + ' apunte(s) agregados a favoritos.');
  npLibSaveRefresh();
}
function npLibBatchTrash(){
  const ids = npLibSelIds(); if(!ids.length) return;
  ids.forEach(id => { const n = npLibNote(id); n.deletedAt = new Date().toISOString(); npLibTouch(n); });
  window.npLib.sel = {};
  npLibSay('🗑 ' + ids.length + ' apunte(s) movidos a la papelera.');
  npLibSaveRefresh();
}
function npLibBatchRestore(){
  const ids = npLibSelIds(); if(!ids.length) return;
  ids.forEach(id => { const n = npLibNote(id); n.deletedAt = ''; npLibTouch(n); });
  window.npLib.sel = {};
  npLibSay('↩ ' + ids.length + ' apunte(s) recuperados.');
  npLibSaveRefresh();
}
function npLibBatchPurge(){
  const ids = npLibSelIds(); if(!ids.length) return;
  if(!confirm('¿Borrar para siempre ' + ids.length + ' apunte(s) de la papelera?\n\nEsto NO se puede deshacer.')) return;
  ids.forEach(npLibPurgeOne);
  window.npLib.sel = {};
  npLibSay(ids.length + ' apunte(s) borrados para siempre.');
  npLibSaveRefresh();
}
function npLibBatchExport(fmt){
  const ids = npLibSelIds(); if(!ids.length) return;
  const notes = ids.map(npLibNote).filter(Boolean);
  if(fmt === 'md'){
    const md = notes.map(n => (typeof noteMarkdown === 'function') ? noteMarkdown(n) : ('# ' + n.name + '\n\n' + (n.body || ''))).join('\n\n---\n\n');
    npLibDownload(new Blob([md], {type:'text/markdown'}), 'apuntes-uniso.md');
  }else{
    const payload = {app:'UniSO', kind:'biblioteca', version:1, schema:6, exportedAt:new Date().toISOString(),
      notes:notes.map(n => JSON.parse(JSON.stringify(n)))};
    npLibDownload(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}), 'apuntes-uniso.uniso');
  }
  npLibSay('⇪ Exportados ' + notes.length + ' apunte(s) en un archivo .' + fmt + '.');
  npLibRefresh();
}

/* ---------- compartir / exportar ---------- */
function npLibFileName(name, ext){
  if(typeof noteExportFileName === 'function') return noteExportFileName(name, ext);
  const clean = String(name || 'apunte').trim().replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').slice(0,80) || 'apunte';
  return clean + '.' + ext;
}
function npLibDownload(blob, filename){
  if(typeof noteDownloadBlob === 'function'){ noteDownloadBlob(blob, filename); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function npLibUnisoPayload(n){
  return {app:'UniSO', kind:'apunte', version:1, schema:6, exportedAt:new Date().toISOString(),
    note:JSON.parse(JSON.stringify(n)),
    sheet:(typeof noteSheetPrefs === 'function') ? noteSheetPrefs(n.id) : undefined};
}
function npLibExportUniso(id){
  const n = npLibNote(id); if(!n) return;
  npLibCloseMenus(null);
  npLibDownload(new Blob([JSON.stringify(npLibUnisoPayload(n), null, 2)], {type:'application/json'}), npLibFileName(n.name, 'uniso'));
  npLibSay('⇪ «' + n.name + '» exportado como .uniso.'); npLibRefresh();
}
async function npLibShare(id){
  const n = npLibNote(id); if(!n) return;
  npLibCloseMenus(null);
  const filename = npLibFileName(n.name, 'uniso');
  const blob = new Blob([JSON.stringify(npLibUnisoPayload(n), null, 2)], {type:'application/json'});
  try{
    const file = new File([blob], filename, {type:'application/json'});
    if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({files:[file], title:n.name || 'Apunte UniSO'});
      npLibSay('↥ «' + n.name + '» compartido.'); npLibRefresh(); return;
    }
    if(navigator.share){
      const text = (typeof noteMarkdown === 'function') ? noteMarkdown(n) : (n.name + '\n\n' + (n.body || ''));
      await navigator.share({title:n.name || 'Apunte UniSO', text:text.slice(0, 8000)});
      npLibSay('↥ «' + n.name + '» compartido como texto.'); npLibRefresh(); return;
    }
    throw new Error('sin-share');
  }catch(e){
    if(e && e.name === 'AbortError') return; /* el usuario canceló */
    npLibDownload(blob, filename);
    npLibSay('Este navegador no permite compartir archivos: se descargó «' + filename + '» para que lo envíes tú.');
    npLibRefresh();
  }
}

/* ---------- importar ---------- */
function npLibImportClick(){
  npLibCloseMenus(null);
  const inp = document.getElementById('npLibFile');
  if(inp) inp.click();
}
function npLibCompressImage(file, maxSide){
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try{
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,c.width,c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      }catch(e){ resolve(''); }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(''); };
    img.src = url;
  });
}
function npLibCleanBlocks(blocks){
  const clamp = (v,a,b) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a; };
  return (Array.isArray(blocks) ? blocks : [])
    .filter(b => b && ['h2','text','code','callout','reveal','image'].includes(b.type))
    .slice(0, 500).map(b => {
      const out = {type:b.type, text:String(b.text || '').slice(0, 50000)};
      if(b.type === 'image'){
        const src = npLibSafeImg(b.src);
        if(!src) return null;
        out.src = src;
      }
      if(b.layout && typeof b.layout === 'object')
        out.layout = {x:clamp(b.layout.x,0,.97), y:clamp(b.layout.y,0,20000), w:clamp(b.layout.w,.04,1)};
      const o = b.obj;
      if(o && typeof o === 'object'){
        if(o.kind === 'sticker') out.obj = {kind:'sticker', emoji:String(o.emoji || '⭐').slice(0,8)};
        else if(o.kind === 'shape' && ['rect','square','circle','ellipse','line','arrow','star','check','triangle','polygon'].includes(o.shape))
          out.obj = {kind:'shape', shape:o.shape, color:npLibHex(o.color, '#111111'), fill:!!o.fill, dashed:!!o.dashed};
        else if(o.kind === 'textbox' || o.kind === 'sticky')
          out.obj = {kind:o.kind, text:String(o.text || '').slice(0,4000), color:npLibHex(o.color, '#fff3a3'), font:clamp(o.font || 16, 10, 48)};
        else if(o.kind === 'link' && typeof UniPure !== 'undefined' && UniPure.safeUrl(o.url))
          out.obj = {kind:'link', url:o.url, text:String(o.text || o.url).slice(0,200)};
        /* media (video/audio) no se importa: puede pesar demasiado */
      }
      if(b.ink && typeof b.ink === 'object' && Array.isArray(b.ink.strokes)){
        const strokes = b.ink.strokes.slice(-300).filter(s => s && Array.isArray(s.pts)).map(s => ({
          c:npLibHex(s.c, '#111111'), w:clamp(s.w,1,40), hl:!!s.hl,
          tool:['pen','ball','fountain','inkpen','pencil','graphite','colorpencil','marker','highlighter','brush'].includes(s.tool) ? s.tool : 'pen',
          op:clamp(s.op == null ? 1 : s.op, .05, 1), style:s.style === 'dashed' ? 'dashed' : 'solid',
          pts:s.pts.slice(0,2000).filter(pt => Array.isArray(pt) && pt.length >= 2)
            .map(pt => [clamp(pt[0],0,1), clamp(pt[1],0,20000), clamp(pt[2] == null ? .5 : pt[2],0,1)])
        })).filter(s => s.pts.length);
        if(strokes.length) out.ink = {strokes:strokes};
      }
      return out;
    }).filter(Boolean);
}
function npLibSanitizeImported(raw, sid, fallbackFolder){
  if(!raw || typeof raw !== 'object') return null;
  const now = new Date().toISOString();
  let name = String(raw.name || 'Apunte importado').trim().slice(0,200) || 'Apunte importado';
  if(typeof uniqueNoteName === 'function') name = uniqueNoteName(sid, name);
  const n = {id:uid(), name:name, subjectId:sid,
    body:String(raw.body || '').slice(0, 200000),
    pinned:false, fav:!!raw.fav, deletedAt:'',
    kind:NP_LIB_KINDS[raw.kind] ? raw.kind : 'documento',
    blocks:npLibCleanBlocks(raw.blocks),
    tags:(Array.isArray(raw.tags) ? raw.tags : []).map(t => String(t).slice(0,40)).slice(0,12),
    folder:npLibPathClean(raw.folder) || fallbackFolder || '',
    topicId:null, resourceIds:[], history:[],
    createdAt:(typeof raw.createdAt === 'string' && raw.createdAt) ? raw.createdAt : now,
    updatedAt:now};
  if(raw.cover && typeof raw.cover === 'object') n.cover = npLibCover({cover:raw.cover, kind:n.kind});
  if(Array.isArray(raw.pages) && raw.pages.length){
    n.pages = raw.pages.slice(0,200).map(pg => ({id:uid(),
      name:String((pg && pg.name) || 'Página').slice(0,80),
      paper:String((pg && pg.paper) || 'lineas').slice(0,30),
      tint:String((pg && pg.tint) || 'blanco').slice(0,30),
      body:String((pg && pg.body) || '').slice(0,200000),
      blocks:npLibCleanBlocks(pg && pg.blocks)}));
    n.pageIdx = Math.min(Math.max(0, Number(raw.pageIdx) || 0), n.pages.length - 1);
  }
  if(raw.pdf && typeof raw.pdf === 'object' && typeof raw.pdf.data === 'string'
     && raw.pdf.data.startsWith('data:application/pdf') && raw.pdf.data.length < 12000000){
    n.kind = 'pdf';
    n.pdf = {name:String(raw.pdf.name || 'documento.pdf').slice(0,160), data:raw.pdf.data,
      page:Math.max(1, Number(raw.pdf.page) || 1), annots:{},
      comments:(Array.isArray(raw.pdf.comments) ? raw.pdf.comments : []).slice(0,300)
        .map(c => ({page:Math.max(1, Number(c && c.page) || 1), text:String((c && c.text) || '').slice(0,2000), at:String((c && c.at) || '').slice(0,40)}))
        .filter(c => c.text)};
  }
  return n;
}
async function npLibImportFiles(el){
  const files = [...(el.files || [])];
  el.value = '';
  if(!files.length) return;
  const L = window.npLib, sid = L.subjectId;
  const folder = L.filter === 'all' ? L.folder : '';
  let added = 0, skippedPdf = 0;
  const errors = [];
  for(const file of files){
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try{
      if(ext === 'pdf' || file.type === 'application/pdf'){
        if(typeof window.npImportPdf === 'function'){
          const before = (db.notes || []).length;
          const res = await window.npImportPdf(file, sid);
          /* si el importador devuelve el apunte sin guardarlo, lo guardamos aquí */
          if(res && typeof res === 'object' && res.id && !(db.notes || []).some(n => n.id === res.id)){
            const clean = npLibSanitizeImported(res, sid, folder);
            if(clean){ if(res.pdf) clean.pdf = res.pdf; clean.kind = 'pdf'; db.notes.push(clean); }
          }
          added += Math.max(0, (db.notes || []).length - before);
        }else skippedPdf++;
      }else if(file.type.startsWith('image/') || ['png','jpg','jpeg','gif','webp'].includes(ext)){
        const dataUrl = await npLibCompressImage(file, 1400);
        if(!dataUrl){ errors.push(file.name); continue; }
        const base = file.name.replace(/\.[^.]+$/, '') || 'Imagen';
        const n = npLibSanitizeImported({name:base, kind:'documento', body:'',
          blocks:[{type:'image', src:dataUrl, text:''}],
          cover:{color:'#1f2937', pattern:'plain', font:'sans', image:dataUrl}}, sid, folder);
        db.notes.push(n); added++;
      }else if(['uniso','json','md','markdown','txt'].includes(ext) || file.type.startsWith('text/')){
        if(file.size > 8 * 1024 * 1024){ errors.push(file.name + ' (demasiado grande)'); continue; }
        const text = await file.text();
        if(ext === 'uniso' || ext === 'json'){
          const data = JSON.parse(text);
          const raws = Array.isArray(data && data.notes) ? data.notes
            : [data && data.note ? data.note : data];
          let ok = 0;
          raws.forEach(raw => {
            const n = npLibSanitizeImported(raw, sid, folder);
            if(n){ db.notes.push(n); ok++; added++;
              if(data && data.sheet && typeof NOTE_SHEET_KEY !== 'undefined'){
                try{ const all = JSON.parse(localStorage.getItem(NOTE_SHEET_KEY) || '{}');
                  all[n.id] = data.sheet; localStorage.setItem(NOTE_SHEET_KEY, JSON.stringify(all)); }catch(e){}
              }
            }
          });
          if(!ok) errors.push(file.name);
        }else{
          let body = text.slice(0, 200000);
          let name = file.name.replace(/\.[^.]+$/, '') || 'Apunte importado';
          const m = body.match(/^#\s+(.+)\n/);
          if(m){ name = m[1].trim().slice(0,200) || name; body = body.slice(m[0].length); }
          const n = npLibSanitizeImported({name:name, kind:'documento', body:body, blocks:[]}, sid, folder);
          db.notes.push(n); added++;
        }
      }else errors.push(file.name);
    }catch(e){ errors.push(file.name); }
  }
  if(folder) npLibEnsureFolder(folder);
  save();
  let msg = added ? '⬆ Importados ' + added + ' apunte(s)' + (folder ? ' en 📁 ' + folder : '') + '.' : '';
  if(skippedPdf) msg += (msg ? ' ' : '') + 'El PDF no se importó: la importación de PDF aún no está disponible en esta versión de UniSO.';
  if(errors.length) msg += (msg ? ' ' : '') + 'No se pudo importar: ' + errors.join(', ') + '.';
  npLibSay(msg || 'No se importó ningún archivo.');
  if(added && L.filter !== 'all') L.filter = 'all';
  render();
}

/* ---------- sustitución de la lista (solo pestaña Apuntes de la materia) ---------- */
renderNotesListHtml = function(list){
  const sid = (typeof view !== 'undefined') ? view.subjectId : null;
  const isLibrary = typeof view !== 'undefined' && view.tab === 'apuntes' && sid
    && Array.isArray(list) && list.every(n => n && n.subjectId === sid);
  if(!isLibrary){
    /* Resumen/Estudio (fijados) y demás contextos: lista original,
       sin mostrar lo que está en la papelera. */
    const clean = (Array.isArray(list) ? list : []).filter(npLibAlive);
    return npOrigNotesList ? npOrigNotesList(clean) : '';
  }
  return npLibHtml(sid);
};
