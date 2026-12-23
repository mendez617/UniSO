/* Settings, Backup & Sync */


function exportData(){
  db.meta.lastBackup=new Date().toISOString();save();
  const backed=pushBackup('exportación manual');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(UniPure.stripSecrets(db),null,2)],{type:'application/json'}));
  a.download='respaldo-uniso-luis.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  v25Toast(backed?'Respaldo JSON descargado (sin secretos).':'Respaldo JSON descargado (sin secretos). Ojo: la copia local no cupo; guarda bien el archivo.');
  if(typeof renderStorageInfo==='function')renderStorageInfo();
}
function importData(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  if(f.size>UniPure.LIMITS.bytes){v25Toast('El archivo supera el tamaño máximo de 16 MB; no se importó nada.');return}
  f.text().then(async t=>{
    let parsed;
    try{parsed=JSON.parse(t)}catch(e){v25Toast('El archivo no es JSON válido; tus datos no se modificaron.');return}
    if(parsed&&parsed.unisoSync===1){await importSyncParsed(parsed,f.size);return}
    let d;
    try{d=validateImport(parsed,true,f.size)}
    catch(e){v25Toast('Importación rechazada: '+e.message+' Tus datos no se modificaron.');return}
    const counts=d.subjects.length+' materias, '+d.tasks.length+' tareas, '+d.exams.length+' exámenes, '+d.notes.length+' apuntes, '+(d.topics||[]).length+' temas, '+(d.flashcards||[]).length+' flashcards, '+(d.projects||[]).length+' proyectos, '+(d.concepts||[]).length+' conceptos';
    const ok=await v25Confirm('Importar respaldo','Importar este respaldo SOBRESCRIBIRÁ tus datos actuales ('+counts+'). Antes guardaré una copia de lo actual para poder restaurar.','Importar');
    if(!ok)return;
    const backed=await pushBackupAsync('antes de importar');
    if(!backed){v25Toast('No se importó: no pude guardar la copia previa de tus datos (sin espacio). Descarga un respaldo y libera espacio en Ajustes.');return}
    db=d;
    lastSaved=JSON.stringify(db);save();goHome();
    renderBackupHistory();renderStorageInfo();renderIntegrityInfo();
    v25Toast('Respaldo importado. La IA externa quedó apagada; enciéndela en Ajustes solo si tú quieres.');
  });
}

function idbHandle(mode,val){
  return new Promise(res=>{
    try{
      const rq=indexedDB.open('tecnm-luis',1);
      rq.onupgradeneeded=()=>rq.result.createObjectStore('kv');
      rq.onsuccess=()=>{
        const tx=rq.result.transaction('kv',mode==='get'?'readonly':'readwrite');
        const st=tx.objectStore('kv');
        const r=mode==='get'?st.get('fileHandle'):st.put(val,'fileHandle');
        r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null);
      };
      rq.onerror=()=>res(null);
    }catch(e){res(null)}
  });
}
/* ===== v26 Fase 4 · Sincronización por archivo (iCloud/Drive) =====
   Nunca sobrescribir en silencio: antes de escribir se lee el archivo y
   se compara revisión/huella contra la base de ESTE dispositivo
   (localStorage, no viaja en los datos). Sin backend ni cuentas. */
const SYNC_STATE_KEY=KEY+'-sync-state',SYNC_DEVICE_KEY=KEY+'-sync-device';
let syncState={status:'sin-vincular',revision:0,hash:'',device:'',savedAt:'',fileName:'',pending:false};
try{const s=JSON.parse(localStorage.getItem(SYNC_STATE_KEY));if(s&&typeof s==='object')syncState=Object.assign(syncState,s)}catch(e){}
let _syncBusy=false,_syncDlgOpen=false,_syncDismissedHash='',_syncLastCheck=0,_syncToastAt=0;
const syncDeviceLabel=()=>{try{return (localStorage.getItem(SYNC_DEVICE_KEY)||'Mi dispositivo').slice(0,40)}catch(e){return 'Mi dispositivo'}};
function setSyncDevice(v){try{localStorage.setItem(SYNC_DEVICE_KEY,String(v||'').trim().slice(0,40)||'Mi dispositivo')}catch(e){}renderSyncState()}
const syncLocalHash=()=>UniPure.syncDataHash(db);
const syncSupported=()=>!!(window.showSaveFilePicker&&window.showOpenFilePicker);
function persistSyncState(){try{localStorage.setItem(SYNC_STATE_KEY,JSON.stringify(syncState))}catch(e){}}
function syncTime(iso){try{return new Date(iso).toLocaleTimeString(appLocale(),{hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function renderSyncState(){
  const info=$('syncInfo'),badge=$('syncBadge'),relink=$('syncRelinkBtn'),dev=$('setSyncDevice'),steps=$('syncManualSteps');
  if(dev&&document.activeElement!==dev)dev.value=syncDeviceLabel();
  const dirty=!!syncState.hash&&syncLocalHash()!==syncState.hash;
  let txt='',short='';
  if(!linkedHandle&&syncState.status==='sin-vincular'){txt='Sin vincular. Vincula un archivo en tu carpeta de iCloud Drive o Google Drive (Chrome), o usa exportar/importar abajo.'}
  else if(syncState.status==='conflicto'){txt='⚠ Conflicto: el archivo y esta Mac cambiaron. Nada se sobrescribió; elige qué versión manda en «Sincronizar ahora».';short='⚠ Conflicto de sincronización'}
  else if(syncState.status==='permiso'){txt='⚠ Sin permiso para el archivo vinculado. Toca «Volver a vincular» para dar acceso otra vez.';short='⚠ Sincronización sin permiso'}
  else if(syncState.status==='exportado-pendiente'){txt='Exportado, pendiente de colocar/verificar: guarda el archivo descargado en iCloud Drive o Google Drive y luego impórtalo/confírmalo en el otro equipo. UniSO no puede confirmar que Drive ya lo subió.';short='Exportado, pendiente de verificar'}
  else if(syncState.status==='error'){txt='⚠ No se pudo sincronizar con el archivo; tus cambios siguen guardados en esta Mac y pendientes de subir.';short='⚠ Cambios sin subir'}
  else if(dirty||syncState.pending){txt='Cambios sin subir al archivo'+(linkedName?' «'+linkedName+'»':'')+'. Se sincronizan al volver el archivo/la conexión o con «Sincronizar ahora».';short='Cambios sin subir'}
  else if(syncState.hash){txt='Sincronizado en archivo'+(syncState.fileName?' «'+syncState.fileName+'»':'')+' · revisión '+syncState.revision+(syncState.savedAt?' · '+syncTime(syncState.savedAt):'')+(syncState.device?' · última versión de '+syncState.device:'')+'.';short='Sincronizado '+syncTime(syncState.savedAt)}
  else txt='Archivo vinculado'+(linkedName?' «'+linkedName+'»':'')+'; aún sin primera sincronización.';
  if(info)info.textContent=txt;
  if(badge){badge.hidden=!short;badge.textContent=short;badge.className=(syncState.status==='conflicto'||syncState.status==='permiso'||syncState.status==='error')?'err':'';badge.title=txt}
  if(relink)relink.hidden=syncState.status!=='permiso';
  if(steps&&!steps.dataset.done){steps.dataset.done='1';
    steps.innerHTML=syncSupported()
      ?'<p class="meta">En Chrome la vinculación es automática con protección de conflictos: si el archivo cambió en otro lado, UniSO pregunta antes de sobrescribir.</p>'
      :'<p class="meta"><strong>En Safari no hay vinculación automática</strong> (el navegador no lo permite). Flujo manual:</p><ol class="sync-steps meta"><li>Toca «Exportar archivo de sincronización» y guárdalo en tu carpeta de iCloud Drive o Google Drive.</li><li>En el otro equipo, importa ese mismo archivo con «Importar archivo de sincronización».</li><li>Si el archivo es más viejo que tus datos, UniSO te avisa antes de reemplazar.</li></ol>';
  }
}
function setSyncStatus(status,extra){
  syncState=Object.assign({},syncState,{status},extra||{});
  persistSyncState();renderSyncState();
}
function syncToast(msg){const now=Date.now();if(now-_syncToastAt<60000)return;_syncToastAt=now;v25Toast(msg)}
function syncCounts(d){d=d||{};return (d.subjects||[]).length+' materias, '+(d.tasks||[]).length+' tareas, '+(d.exams||[]).length+' exámenes, '+(d.notes||[]).length+' apuntes, '+(d.classes||[]).length+' clases, '+(d.grades||[]).length+' calificaciones'}
function syncChoice(title,body){
  return new Promise(res=>{
    const dlg=$('syncDlg');
    if(!dlg||typeof dlg.showModal!=='function'||_syncDlgOpen){res('cancel');return}
    _syncDlgOpen=true;
    $('syncDlgTitle').textContent=title;$('syncDlgBody').textContent=body;
    const done=v=>{_syncDlgOpen=false;if(dlg.open)dlg.close();res(v)};
    $('syncKeepLocal').onclick=()=>done('local');
    $('syncUseFile').onclick=()=>done('file');
    $('syncCancel').onclick=()=>done('cancel');
    dlg.oncancel=()=>done('cancel');
    dlg.showModal();
  });
}
async function syncPermission(request){
  if(!linkedHandle)return false;
  try{
    if(typeof linkedHandle.queryPermission!=='function')return true;
    let p=await linkedHandle.queryPermission({mode:'readwrite'});
    if(p==='granted')return true;
    if(request&&typeof linkedHandle.requestPermission==='function')
      p=await linkedHandle.requestPermission({mode:'readwrite'});
    return p==='granted';
  }catch(e){return false}
}
async function readSyncFile(){
  const f=await linkedHandle.getFile();
  if(f.size>UniPure.LIMITS.bytes)throw new Error('El archivo supera el tamaño máximo de 16 MB.');
  const text=await f.text();
  if(!text.trim())return{empty:true,file:f};
  let parsed;try{parsed=JSON.parse(text)}catch(e){throw new Error('El archivo no es JSON válido.')}
  const env=UniPure.parseSyncFile(parsed);
  if(!env)throw new Error('El archivo no contiene datos de UniSO.');
  if(!env.hashOk)throw new Error('La huella del archivo no coincide: puede estar dañado o a medio subir. No se tocó nada.');
  env.data=validateImport(env.data,true,f.size);
  env.hash=UniPure.syncDataHash(env.data);
  return env;
}
async function writeSyncEnvelope(revision){
  const env=UniPure.makeSyncEnvelope(db,{revision,device:syncDeviceLabel()});
  const w=await linkedHandle.createWritable();
  await w.write(JSON.stringify(env,null,2));await w.close();
  /* Guardado verificado: leer de vuelta y comparar huella/revisión. */
  const back=await readSyncFile();
  if(back.empty||back.hash!==env.hash||back.revision!==env.revision)
    throw new Error('La escritura no se pudo verificar (la nube puede seguir subiendo el archivo).');
  setSyncStatus('sincronizado',{revision:env.revision,hash:env.hash,device:env.device,
    savedAt:env.savedAt,fileName:linkedName,pending:false});
  _syncDismissedHash='';
  return env;
}
async function applySyncFile(env,reason){
  const backed=await pushBackupAsync(reason||'antes de usar el archivo sincronizado');
  if(!backed){v25Toast('No se cargó el archivo: no pude guardar la copia previa de tus datos. Libera espacio en Ajustes.');return false}
  db=env.data;
  lastSaved=JSON.stringify(db);rawSave();render();
  setSyncStatus('sincronizado',{revision:env.revision,hash:env.hash,device:env.device,
    savedAt:env.savedAt||new Date().toISOString(),fileName:linkedName||syncState.fileName,pending:false});
  _syncDismissedHash='';
  v25Toast('Datos cargados desde el archivo (revisión '+env.revision+', '+env.device+'). Tu versión anterior quedó en el historial de respaldos.');
  return true;
}
async function resolveSyncConflict(env,title){
  if(_syncDlgOpen)return 'cancel';
  const body='Esta Mac: '+syncCounts(db)+' · guardado local '+(db.meta&&db.meta.updatedAt?new Date(db.meta.updatedAt).toLocaleString(appLocale()):'—')+
    '\nArchivo «'+(linkedName||syncState.fileName||'sincronización')+'»: '+syncCounts(env.data)+' · revisión '+env.revision+' · '+(env.savedAt?new Date(env.savedAt).toLocaleString(appLocale()):'sin fecha')+' · '+env.device+
    '\n\nAntes de aplicar tu elección, la versión descartada se guarda en el historial de respaldos. Nada se pierde sin que tú elijas.';
  const choice=await syncChoice(title||'Conflicto de sincronización',body);
  if(choice==='file')return (await applySyncFile(env))?'file':'cancel';
  if(choice==='local'){
    const backed=await pushBackupAsync('versión descartada del archivo sincronizado',env.data);
    if(!backed){v25Toast('No se sobrescribió el archivo: no pude respaldar su versión. Libera espacio en Ajustes.');setSyncStatus('conflicto',{pending:true});return 'cancel'}
    try{await writeSyncEnvelope(Math.max(env.revision,syncState.revision)+1);
      v25Toast('Se quedó lo de esta Mac. La versión del archivo quedó en el historial de respaldos.');return 'local'}
    catch(e){setSyncStatus('error',{pending:true});syncToast('No se pudo escribir en el archivo; tus cambios siguen en esta Mac.');return 'cancel'}
  }
  _syncDismissedHash=env.hash;
  setSyncStatus('conflicto',{pending:true});
  return 'cancel';
}
async function syncNow(manual,firstLink){
  if(!_bootReady){_bootPendingSync=true;return} /* A.1: sync espera al arranque seguro */
  if(!linkedHandle){if(manual)v25Toast('Primero vincula un archivo de iCloud Drive o Google Drive.');return}
  if(_syncBusy)return;_syncBusy=true;
  try{
    if(!navigator.onLine){setSyncStatus('error',{pending:true});
      if(manual)syncToast('Sin conexión: trabajas local y lo pendiente se sincroniza al volver.');return}
    if(!(await syncPermission(!!manual))){
      setSyncStatus('permiso',{pending:true});
      if(manual)syncToast('Sin permiso para el archivo. Toca «Volver a vincular».');return}
    let env;
    try{env=await readSyncFile()}
    catch(e){setSyncStatus('error',{pending:true});
      if(manual)v25Toast('No se pudo leer el archivo vinculado: '+e.message+' Tus datos no se modificaron.');return}
    if(env.empty){
      await writeSyncEnvelope((syncState.revision||0)+1);
      v25Toast('Archivo vinculado y sincronizado (revisión '+syncState.revision+').');return;
    }
    const decision=firstLink&&env.hash!==syncLocalHash()?'first-link'
      :UniPure.syncDecision({baseHash:syncState.hash,localHash:syncLocalHash(),fileHash:env.hash});
    if(decision==='uptodate'){
      setSyncStatus('sincronizado',{revision:Math.max(env.revision,syncState.revision),hash:env.hash,
        device:env.device,savedAt:env.savedAt||syncState.savedAt,fileName:linkedName,pending:false});
      if(manual)v25Toast('Ya estás sincronizado con el archivo.');return;
    }
    if(decision==='write'){
      await writeSyncEnvelope(Math.max(env.revision,syncState.revision)+1);
      if(manual)v25Toast('Sincronizado en archivo · revisión '+syncState.revision+'.');return;
    }
    if(decision==='load'){
      if(env.hash===_syncDismissedHash&&!manual){setSyncStatus('conflicto',{pending:true});return}
      const ok=await v25Confirm('Hay una versión más nueva en el archivo',
        'El archivo «'+linkedName+'» cambió en '+env.device+' ('+(env.savedAt?new Date(env.savedAt).toLocaleString(appLocale()):'sin fecha')+', revisión '+env.revision+': '+syncCounts(env.data)+'). No tienes cambios locales sin sincronizar. ¿Cargar lo nuevo? Antes guardaré una copia de lo actual.','Cargar lo nuevo');
      if(ok)await applySyncFile(env);
      else{_syncDismissedHash=env.hash;setSyncStatus('conflicto',{pending:true})}
      return;
    }
    /* conflict / first-link: nunca pisar en silencio */
    if(env.hash===_syncDismissedHash&&!manual){setSyncStatus('conflicto',{pending:true});return}
    await resolveSyncConflict(env,decision==='first-link'?'Primera vinculación: elige qué versión manda':'Conflicto de sincronización');
  }catch(e){
    setSyncStatus('error',{pending:true});
    if(manual)v25Toast('No se pudo sincronizar: '+(e&&e.message?e.message:'error de archivo')+'. Tus cambios siguen guardados en esta Mac.');
  }finally{_syncBusy=false;renderSyncState()}
}
async function writeLinked(){return syncNow(false)}
async function readLinked(){return syncNow(true)}
async function checkLinked(){
  if(!_bootReady){_bootPendingSync=true;return} /* A.1 */
  const now=Date.now();
  if(now-_syncLastCheck<30000)return;_syncLastCheck=now;
  if(!linkedHandle||_syncBusy||_syncDlgOpen)return;
  if(syncState.hash&&syncLocalHash()!==syncState.hash){renderSyncState();return} /* hay cambios locales: el guardado decide */
  await syncNow(false);
}
async function linkFile(){
  if(!syncSupported()){v25Toast('Safari no permite vincular archivos. Usa «Exportar archivo de sincronización» y guárdalo en iCloud Drive o Google Drive.');return}
  try{
    const h=await showSaveFilePicker({suggestedName:'uniso-sincronizacion.json',types:[{description:'JSON',accept:{'application/json':['.json']}}]});
    linkedHandle=h;linkedName=h.name;await idbHandle('put',h);
    _syncDismissedHash='';await syncNow(true,true);
  }catch(e){/* cancelado por el usuario: sin ruido */}
}
async function openLinked(){
  if(!syncSupported()){v25Toast('Safari no permite vincular archivos. Usa «Importar archivo de sincronización».');return}
  try{
    const[h]=await showOpenFilePicker({types:[{description:'JSON',accept:{'application/json':['.json']}}]});
    linkedHandle=h;linkedName=h.name;await idbHandle('put',h);
    _syncDismissedHash='';await syncNow(true,true);
  }catch(e){/* cancelado */}
}
async function relinkFile(){
  if(await syncPermission(true)){setSyncStatus(syncState.hash?'sincronizado':'sin-vincular',{pending:!!syncState.pending});await syncNow(true)}
  else if(linkedHandle){await openLinked()}
  else v25Toast('Primero vincula un archivo.');
}
async function unlinkFile(){
  linkedHandle=null;linkedName='';
  try{await idbHandle('put',null)}catch(e){}
  setSyncStatus('sin-vincular',{revision:0,hash:'',device:'',savedAt:'',fileName:'',pending:false});
  v25Toast('Archivo desvinculado. Tus datos siguen en esta Mac.');
}
function exportSyncFile(){
  const env=UniPure.makeSyncEnvelope(db,{revision:(syncState.revision||0)+1,device:syncDeviceLabel()});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(env,null,2)],{type:'application/json'}));
  a.download='uniso-sincronizacion.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  /* Fase A: exportar NO sincroniza ni avanza la base revisión/hash. */
  setSyncStatus('exportado-pendiente',{pending:true,exportedRevision:env.revision,exportedHash:env.hash,exportedAt:env.savedAt});
  v25Toast('Archivo exportado (revisión propuesta '+env.revision+', sin secretos), pendiente de colocar/verificar. Guárdalo en iCloud Drive o Google Drive; UniSO no puede confirmar que Drive ya lo subió.');
}
async function importSyncParsed(parsed,byteLength){
  const env=UniPure.parseSyncFile(parsed);
  if(!env){v25Toast('El archivo no contiene datos de UniSO; no se modificó nada.');return}
  if(!env.hashOk){v25Toast('La huella del archivo no coincide: puede estar dañado o a medio subir. No se modificó nada.');return}
  try{env.data=validateImport(env.data,true,byteLength)}catch(e){
    v25Toast('Importación rechazada: '+e.message+' Tus datos no se modificaron.');return}
  env.hash=UniPure.syncDataHash(env.data);
  if(env.hash===syncLocalHash()){v25Toast('Ese archivo ya es igual a tus datos actuales.');return}
  const older=env.kind==='envelope'&&syncState.revision&&env.revision<syncState.revision;
  const localDirty=!!syncState.hash&&syncLocalHash()!==syncState.hash;
  if(older||localDirty||(env.kind==='envelope'&&syncState.hash&&env.hash!==syncState.hash&&env.revision<=syncState.revision)){
    await resolveSyncConflict(env,older?'Ese archivo es más viejo que tus datos':'Conflicto de sincronización');
    return;
  }
  const ok=await v25Confirm('Importar archivo de sincronización',
    'Importar la revisión '+env.revision+' de '+env.device+' ('+syncCounts(env.data)+') reemplazará tus datos actuales. Antes guardaré una copia de lo actual.','Importar');
  if(ok)await applySyncFile(env,'antes de importar archivo de sincronización');
}
function importSyncFile(inp){
  const f=inp.files[0];inp.value='';if(!f)return;
  if(f.size>UniPure.LIMITS.bytes){v25Toast('El archivo supera el tamaño máximo de 16 MB; no se importó nada.');return}
  f.text().then(async t=>{
    let parsed;try{parsed=JSON.parse(t)}catch(e){v25Toast('El archivo no es JSON válido; tus datos no se modificaron.');return}
    await importSyncParsed(parsed,f.size);
  });
}
idbHandle('get').then(async h=>{
  if(h){linkedHandle=h;linkedName=h.name;renderSyncState();
    if(!_bootReady)_bootPendingSync=true; /* A.1: se comprueba al terminar el boot */
    else if(await syncPermission(false))checkLinked();
    else setSyncStatus('permiso',{pending:!!syncState.pending});
  }else renderSyncState();
});
window.addEventListener('focus',()=>checkLinked());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkLinked()});
window.addEventListener('online',()=>{if(linkedHandle)syncNow(false)});
window.addEventListener('offline',()=>{if(linkedHandle)setSyncStatus('error',{pending:true})});

async function portableCopy(){
  try{
    db.meta.updatedAt=new Date().toISOString();rawSave();
    const clone=document.documentElement.cloneNode(true);
    /* Fase A.1: clon limpio. Nada de estado visual/personal fuera del
       estado exportado: sin booting, diálogos abiertos, mensajes del
       asistente, toasts, estado de sync ni valores escritos en campos. */
    const cb=clone.querySelector('body');if(cb)cb.classList.remove('booting');
    ['#view','#aiMsgs','#resBody','#v22Toast','#saved','#syncInfo','#v25SettingsStatus',
     '#mascotBubble','#mascotTip','#drawerSemesters','#gSearchResults','#palList',
     '#backupHistory','#storageInfo','#integrityInfo','#focusHistory','#syncDlgBody',
     '#dInboxCount','#dKbCount','#dProjCount','#v23BadgeInbox','#semBadge','#aiStatus']
     .forEach(sel=>{const el=clone.querySelector(sel);if(el)el.innerHTML=''});
    clone.querySelectorAll('dialog[open]').forEach(d=>d.removeAttribute('open'));
    clone.querySelectorAll('.open').forEach(el=>el.classList.remove('open'));
    const badge=clone.querySelector('#syncBadge');if(badge){badge.hidden=true;badge.textContent=''}
    const bootTxt=clone.querySelector('#bootRecoveryText');if(bootTxt)bootTxt.textContent='Recuperando tus datos…';
    const bootLbl=clone.querySelector('#bootImportLabel');if(bootLbl)bootLbl.hidden=true;
    clone.querySelectorAll('input,textarea').forEach(el=>{el.removeAttribute('value');if(el.tagName==='TEXTAREA')el.textContent=''});
    clone.querySelectorAll('link[rel="manifest"],link[rel="icon"],link[rel="apple-touch-icon"]').forEach(el=>el.remove());
    const inline=async(el,attr,tag)=>{
      const href=el.getAttribute(attr);if(!href)return;
      let res;
      try{res=await fetch(href,{cache:'no-store'})}
      catch(e){throw new Error('El navegador bloqueó leer '+href+' desde file://. Flujo que sí funciona: abre UniSO desde Live Server en VS Code (o desde el archivo único) y toca «Guardar copia portátil» ahí.')}
      if(!res.ok)throw new Error('No se pudo leer '+href);
      const code=await res.text();
      const node=document.createElement(tag);node.textContent=code;el.replaceWith(node);
    };
    for(const el of [...clone.querySelectorAll('link[rel="stylesheet"][href]')])await inline(el,'href','style');
    for(const el of [...clone.querySelectorAll('script[src]')])await inline(el,'src','script');
    let html='<!doctype html>\n'+clone.outerHTML;
    const payload='window.__PORTABLE_STATE__='+JSON.stringify(UniPure.stripSecrets(db)).replace(/</g,'\\u003c')+';';
    if(!/\/\*__PORTABLE_STATE__\*\/[\s\S]*?\/\*__PORTABLE_END__\*\//.test(html))throw new Error('No se encontró el marcador de estado portátil.');
    html=html.replace(/\/\*__PORTABLE_STATE__\*\/[\s\S]*?\/\*__PORTABLE_END__\*\//,
      '/*__PORTABLE_STATE__*/'+payload+'/*__PORTABLE_END__*/');
    if(/(?:href|src)=["'](?:css\/|js\/|manifest\.webmanifest|icons\/)/.test(html))throw new Error('La copia seguiría dependiendo de archivos del proyecto.');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));
    a.download='UniSO_portatil.html';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    v25Toast('Copia portátil autónoma descargada (sin secretos).');
  }catch(e){
    v25Toast('No se generó la copia portátil: '+(e&&e.message?e.message:'error desconocido')+'. No se descargó ningún archivo roto.');
  }
}

function summaryText(){
  const pend=db.tasks.filter(inSem).filter(x=>!x.done);
  const exams=db.exams.filter(inSem).filter(x=>isUpcoming(x)).sort((a,b)=>a.date.localeCompare(b.date));
  return db.settings.title+' — '+curSemObj().name
    +'\nMaterias: '+subs().map(s=>s.name).join(', ')
    +'\nPendientes: '+(pend.length?pend.map(t=>t.name+' ('+subName(t.subjectId)+')').join(', '):'ninguna')
    +'\nExámenes: '+(exams.length?exams.map(e=>e.name+' ('+when(e.date)+')').join(', '):'ninguno');
}
async function shareApp(){
  const text=summaryText();
  if(navigator.share){try{await navigator.share({title:db.settings.title,text});return}catch(e){}}
  try{await navigator.clipboard.writeText(text);alert('Resumen copiado al portapapeles.')}
  catch(e){prompt('Copia tu resumen:',text)}
}

/* Pomodoro por timestamps: iniciar / pausar / reanudar / reiniciar / finalizar.
   Al terminar NO reabre el diálogo: registra la sesión y avisa en el estado. */
let focusTimer=null,focusLabel='';
let pomo=(()=>{try{return JSON.parse(localStorage.getItem(POMO_KEY))||null}catch(e){return null}})()
  ||{status:'idle',plannedMin:25,remainingMs:25*60000,endsAt:null,startedAt:null,label:'',logged:false};
function pomoPersist(){try{localStorage.setItem(POMO_KEY,JSON.stringify(pomo))}catch(e){}}
function pomoDraw(){
  const left=Math.ceil(UniPure.pomoRemaining(pomo,Date.now())/1000);
  const el=$('fClock');if(el)el.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
  const startBtn=$('fStartBtn'),pauseBtn=$('fPauseBtn');
  if(startBtn)startBtn.textContent=pomo.status==='paused'?'Reanudar':pomo.status==='running'?'En curso…':'Iniciar';
  if(pauseBtn)pauseBtn.disabled=pomo.status!=='running';
  if(startBtn)startBtn.disabled=pomo.status==='running';
}
function pomoHistoryHtml(){
  const log=(db.meta.focusLog||[]).slice(-8).reverse();
  const tot=(db.meta.focusLog||[]).reduce((a,x)=>a+Number(x.minutes||0),0);
  const todayIso=new Date().toISOString().slice(0,10);
  const today=(db.meta.focusLog||[]).filter(x=>String(x.date||'').slice(0,10)===todayIso)
    .reduce((a,x)=>a+Number(x.minutes||0),0);
  const info=$('focusInfo');
  if(info)info.textContent=(db.meta.focusLog||[]).length+' sesión(es) · '+tot+' min en total · '+today+' min hoy.'
    +(pomo.status==='running'?' Sesión en curso.':pomo.status==='paused'?' Sesión en pausa.':'');
  const hist=$('focusHistory');
  if(hist)hist.innerHTML=log.length?'<strong style="font-size:13px">Historial reciente</strong>'+log.map(x=>
    `<div class="backup-row"><span>${esc(x.label||'Estudio')}</span><span class="meta">${esc(x.minutes)} min · ${esc(new Date(x.date).toLocaleString(appLocale()))}</span></div>`).join('')
    :'<p class="meta">Sin sesiones registradas todavía.</p>';
}

/* Pomodoro flotante: no bloquea la app; se arrastra y se reduce a cronómetro. */
function pomoShowPill(){$('pomoPill').hidden=!(pomo.status==='running'||pomo.status==='paused')}
function focusExpand(){$('focusDlg').hidden=false;$('pomoPill').hidden=true;pomoRestorePos()}
function focusMinimize(){$('focusDlg').hidden=true;pomoShowPill();if($('pomoPill').hidden)$('pomoPill').hidden=false;pomoRestorePos()}
function focusClose(){$('focusDlg').hidden=true;pomoShowPill()}
function pomoRestorePos(){
  try{const pos=JSON.parse(localStorage.getItem('uniso-pomo-pos')||'null');if(!pos)return;
    [$('focusDlg'),$('pomoPill')].forEach(el=>{if(!el)return;
      el.style.left=Math.min(Math.max(6,pos.x),Math.max(6,innerWidth-el.offsetWidth-6))+'px';
      el.style.top=Math.min(Math.max(6,pos.y),Math.max(6,innerHeight-el.offsetHeight-6))+'px';
      el.style.right='auto';el.style.bottom='auto';});
  }catch(e){}
}
function pomoDraggable(el,handle){
  if(!el||!handle)return;
  handle.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')&&el.id==='focusDlg')return;
    const r=el.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;let moved=false;
    const move=ev=>{moved=true;
      el.style.left=Math.min(Math.max(6,ev.clientX-dx),Math.max(6,innerWidth-el.offsetWidth-6))+'px';
      el.style.top=Math.min(Math.max(6,ev.clientY-dy),Math.max(6,innerHeight-el.offsetHeight-6))+'px';
      el.style.right='auto';el.style.bottom='auto';};
    const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);
      if(moved){try{localStorage.setItem('uniso-pomo-pos',JSON.stringify({x:el.getBoundingClientRect().left,y:el.getBoundingClientRect().top}))}catch(err){}
        if(el.id==='pomoPill'){el.dataset.dragged='1';setTimeout(()=>delete el.dataset.dragged,250)}}};
    addEventListener('pointermove',move);addEventListener('pointerup',up);
  });
}
document.addEventListener('DOMContentLoaded',()=>{
  pomoDraggable($('focusDlg'),$('pomoHead'));
  const pill=$('pomoPill');pomoDraggable(pill,pill);
  pill.addEventListener('click',e=>{if(pill.dataset.dragged){e.stopImmediatePropagation();e.preventDefault()}},true);
  pomoDraw();pomoShowPill();pomoRestorePos();
});
function openFocus(label){
  if(label!=null&&label!=='')focusLabel=String(label).slice(0,80);
  $('fLabel').textContent=focusLabel?'Enfoque · '+focusLabel:'Sesión de estudio';
  if(pomo.status==='idle'){$('fMin').value=pomo.plannedMin||25}
  pomoDraw();pomoHistoryHtml();
  focusExpand();
}
function pomoTick(){
  pomoDraw();
  if(UniPure.pomoFinishDue(pomo,Date.now()))focusFinish(false);
}
function focusStart(){
  const now=Date.now();
  if(pomo.status==='paused'){
    pomo.endsAt=now+Math.max(0,pomo.remainingMs);pomo.status='running';
  }else if(pomo.status!=='running'){
    const min=Math.min(180,Math.max(1,Number($('fMin').value)||25));
    $('fMin').value=min;
    pomo={status:'running',plannedMin:min,remainingMs:min*60000,endsAt:now+min*60000,
      startedAt:new Date(now).toISOString(),label:focusLabel||'Estudio',logged:false};
  }
  pomoPersist();clearInterval(focusTimer);focusTimer=setInterval(pomoTick,250);pomoDraw();pomoHistoryHtml();
}
function focusPause(){
  if(pomo.status!=='running')return;
  pomo.remainingMs=UniPure.pomoRemaining(pomo,Date.now());
  pomo.endsAt=null;pomo.status='paused';
  clearInterval(focusTimer);pomoPersist();pomoDraw();pomoHistoryHtml();
}
function focusReset(){
  clearInterval(focusTimer);
  const min=Math.min(180,Math.max(1,Number($('fMin').value)||25));
  pomo={status:'idle',plannedMin:min,remainingMs:min*60000,endsAt:null,startedAt:null,label:focusLabel||'',logged:false};
  pomoPersist();pomoDraw();pomoHistoryHtml();
}
function focusFinish(manual){
  if(pomo.status==='idle'||pomo.logged){if(manual)alert('No hay una sesión en curso para finalizar.');return}
  clearInterval(focusTimer);
  const elapsedMs=UniPure.pomoElapsed(pomo,Date.now());
  const minutes=Math.max(1,Math.round(elapsedMs/60000));
  db.meta.focusLog=db.meta.focusLog||[];
  db.meta.focusLog.push({date:new Date().toISOString(),minutes,sem:db.sem,
    plannedMin:pomo.plannedMin,completed:!manual||elapsedMs>=pomo.plannedMin*60000-1000,
    label:pomo.label||focusLabel||'Estudio'});
  pomo={status:'idle',plannedMin:pomo.plannedMin,remainingMs:pomo.plannedMin*60000,endsAt:null,startedAt:null,label:'',logged:true};
  pomoPersist();save();pomoDraw();pomoHistoryHtml();pomoShowPill();
  if(!$('focusDlg').hidden){
    const info=$('focusInfo');
    if(info)info.textContent='✅ Sesión registrada: '+minutes+' min. Descansa 5 minutos.';
  }else if(db.settings.novaEnabled!==false&&!db.settings.novaMuted){
    const tip=$('mascotTip'),bubble=$('mascotBubble');
    if(tip&&bubble){tip.textContent='⏱ Pomodoro completado: '+minutes+' min registrados. Descansa 5 minutos, te lo ganaste.';bubble.classList.add('open');
      clearTimeout(mascotTimer);mascotTimer=setTimeout(mascotHide,15000)}
  }
  /* Nunca se reabre el diálogo al terminar. */
}
function logFocus(){focusFinish(true)}
if(pomo.status==='running'){focusTimer=setInterval(pomoTick,250)}

/* Command Palette */
function paletteActions(){
  const acts=[
    {label:'Ir a Inicio',fn:goHome},
    {label:'Ir a Materias',fn:goSubjects},
    {label:'Ir a Calendario',fn:goCalendar},
    {label:'Ir a Bandeja de entrada',fn:goInbox},
    {label:'Centro de estudio (flashcards y simulacros)',fn:()=>goStudy()},
    {label:'Proyectos',fn:()=>goProjects()},
    {label:'Analíticas',fn:goAnalytics},
    {label:'Base de conocimiento',fn:()=>goKnowledge()},
    {label:'Nueva flashcard',fn:()=>f4Open('flashcard')},
    {label:'Nuevo proyecto',fn:()=>f4Open('project')},
    {label:'Nuevo concepto',fn:()=>f4Open('concept')},
    {label:'Búsqueda global',fn:openSearchDlg},
    {label:'Nuevo evento o recordatorio',fn:()=>openEventDlg()},
    {label:'Nueva materia',fn:()=>openSubjectDlg()},
    {label:'Nuevo semestre',fn:addSemester},
    {label:'Temporizador Pomodoro',fn:()=>openFocus()},
    {label:'Cambiar tema claro / oscuro',fn:toggleThemeQuick},
    {label:'Ajustes y respaldos',fn:openSettings},
    {label:'Deshacer último cambio',fn:undoLast}
  ];
  subs().forEach(s=>acts.push({label:'Abrir: '+s.name,fn:()=>openSubjectPage(s.id)}));
  return acts;
}
function openPalette(){$('palInput').value='';palRender('');$('paletteDlg').showModal();setTimeout(()=>$('palInput').focus(),40)}
function palRender(q){
  const list=paletteActions().filter(a=>norm(a.label).includes(norm(q)));
  $('palList').innerHTML=list.map((a,i)=>`<div class="item" style="cursor:pointer;padding:10px 12px" onclick="palRun(${i})">${esc(a.label)}</div>`).join('')||'<p class="meta">Sin resultados.</p>';
  window._palList=list;
}
function palRun(i){$('paletteDlg').close();const a=(window._palList||[])[i];if(a)a.fn()}

document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette()}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();undoLast()}
});

