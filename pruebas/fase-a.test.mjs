import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js01=read('js/01-logica-pura-y-datos.js');
const pure=js01.slice(js01.indexOf('/*PURE-START*/'),js01.indexOf('/*PURE-END*/'));
const UniPure=eval(pure+';UniPure');
let n=0;const ok=(name,fn)=>{fn();n++;console.log('ok -',name)};
// Arranque: IndexedDB válido gana a local vacío; vacío no pisa válido.
ok('arranque elige IndexedDB válido sobre local vacío',()=>{
  const c=UniPure.chooseBootCandidate([
    {source:'local',valid:true,data:{},updatedAt:'',hasData:false},
    {source:'indexeddb',valid:true,data:{subjects:[1]},updatedAt:'',hasData:true}]);
  assert.equal(c.source,'indexeddb');
});
ok('arranque elige updatedAt más reciente y empate determinista',()=>{
  assert.equal(UniPure.chooseBootCandidate([
    {source:'local',valid:true,data:{},updatedAt:'2026-01-02',hasData:true},
    {source:'indexeddb',valid:true,data:{},updatedAt:'2026-01-01',hasData:true}]).source,'local');
  assert.equal(UniPure.chooseBootCandidate([
    {source:'indexeddb',valid:true,data:{},updatedAt:'2026-01-01',hasData:true},
    {source:'portable',valid:true,data:{},updatedAt:'2026-01-01',hasData:true}]).source,'portable');
});
// Importación válida/inválida (lógica pura existente).
const base={schemaVersion:6,sem:1,settings:{title:'UniSO'},semesters:[{n:1,name:'Primero'}],subjects:[],tasks:[],exams:[],notes:[],classes:[],grades:[],meta:{}};
ok('importación válida esquema 6',()=>assert.equal(UniPure.validateImportData(base).ok,true));
ok('importación inválida rechazada',()=>assert.equal(UniPure.validateImportData({schemaVersion:99}).ok,false));
// Conflicto sync no sobrescribe: decisión pura conflict.
ok('conflicto de sincronización no sobrescribe en silencio',()=>{
  assert.equal(UniPure.syncDecision({baseHash:'a',localHash:'b',fileHash:'c'}),'conflict');
  assert.equal(UniPure.syncDecision({baseHash:'a',localHash:'b',fileHash:'a'}),'write');
});
// Secretos fuera de portátil/sync.
ok('stripSecrets quita tokens y apaga IA externa',()=>{
  const c=UniPure.stripSecrets({...base,settings:{aiExternal:true,endpointToken:'x'},meta:{apiKey:'y'}});
  assert.equal(c.settings.aiExternal,false);assert.equal('endpointToken' in c.settings,false);assert.equal('apiKey' in c.meta,false);
});
// Export sync / undo / boot: aserciones de código (DOM real = prueba manual).
const js05=read('js/05-ajustes-sincronizacion-y-pomodoro.js');
ok('exportSyncFile no avanza base ni marca sincronizado',()=>{
  const body=js05.slice(js05.indexOf('function exportSyncFile'),js05.indexOf('async function importSyncParsed'));
  assert.match(body,/exportado-pendiente/);assert.doesNotMatch(body,/setSyncStatus\([^)]*revision:env\.revision/);
  assert.doesNotMatch(body,/pending:false/);
});
ok('undoLast programa escritura vinculada',()=>{
  const js02=read('js/02-guardado-y-componentes.js');
  assert.match(js02.slice(js02.indexOf('function undoLast')),/scheduleLinkedWrite\(\)/);
});
ok('arranque bloquea hasta IndexedDB y tiene recuperación',()=>{
  assert.match(read('index.html'),/body class="light booting"/);
  assert.match(read('js/11-fase-2-movil-y-arranque.js'),/await idbState\('get'\)/);
  assert.match(read('js/11-fase-2-movil-y-arranque.js'),/bootShowRecovery/);
});
ok('portátil incrusta y valida dependencias',()=>{
  assert.match(js05,/fetch\(href/);assert.match(js05,/No se descargó ningún archivo roto/);
  assert.match(js05,/link\[rel="manifest"\]/);
});
// Construcción temporal autónoma + payload portátil simulado.
ok('construcción reporta v27/hash y no depende de css/js/manifest/icons',()=>{
  const out='/tmp/UniSO-fase-a-test.html';
  const log=execFileSync('node',['construir.mjs','--out',out],{cwd:new URL('..',import.meta.url).pathname,encoding:'utf8'});
  assert.match(log,/UniSO v27 Beta/);assert.match(log,/sha256 [0-9a-f]{64}/);
  let html=readFileSync(out,'utf8');
  assert.doesNotMatch(html,/(?:href|src)="(?:css\/|js\/|manifest\.webmanifest|icons\/)/);
  const payload='window.__PORTABLE_STATE__='+JSON.stringify(UniPure.stripSecrets(base)).replace(/</g,'\\u003c')+';';
  html=html.replace(/\/\*__PORTABLE_STATE__\*\/[\s\S]*?\/\*__PORTABLE_END__\*\//,'/*__PORTABLE_STATE__*/'+payload+'/*__PORTABLE_END__*/');
  assert.match(html,/__PORTABLE_STATE__=\{"schemaVersion":6/);
  // A.1: una carpeta dist/ ajena no hace fallar; el constructor no la crea ni la usa.
  const distUrl=new URL('../dist',import.meta.url);
  const distBefore=existsSync(distUrl)?statSync(distUrl).mtimeMs:null;
  execFileSync('node',['construir.mjs','--out',out],{cwd:new URL('..',import.meta.url).pathname,encoding:'utf8'});
  assert.equal(existsSync(distUrl)?statSync(distUrl).mtimeMs:null,distBefore);
});
// --- Fase A.1 ---
ok('A.1 vacío nuevo no gana a IndexedDB con datos viejo',()=>{
  const c=UniPure.chooseBootCandidate([
    {source:'local',valid:true,data:{subjects:[]},updatedAt:'2026-12-22T23:00:00Z',hasData:false},
    {source:'indexeddb',valid:true,data:{subjects:[{id:'s1'}]},updatedAt:'2026-12-01T00:00:00Z',hasData:true}]);
  assert.equal(c.source,'indexeddb');
  assert.equal(UniPure.bootHasData({subjects:[],tasks:[],meta:{updatedAt:'2026-12-22'},settings:{name:''},semesters:[{n:1,name:'Primer Semestre'}]}),false);
  assert.equal(UniPure.bootHasData({subjects:[{id:'s1'}]}),true);
});
{
  // Comportamiento real del gate de js/02 con writeLinked simulado.
  const js02=read('js/02-guardado-y-componentes.js');
  const gate=js02.slice(js02.indexOf('let _bootReady'),js02.indexOf('function idbOpen'));
  let writes=0;const writeLinked=()=>{writes++};
  const run=new Function('writeLinked','checkLinked','let saveTimer=null;'+gate+';return{schedule:()=>scheduleLinkedWrite(),ready:()=>setBootReady(),isReady:()=>_bootReady}');
  const g=run(writeLinked,()=>{});
  g.schedule();g.schedule();
  assert.equal(g.isReady(),false);
  await new Promise(r=>setTimeout(r,700));
  assert.equal(writes,0); // nada se escribió antes del boot
  g.ready();
  await new Promise(r=>setTimeout(r,700));
  assert.equal(writes,1); // lo pendiente se ejecuta una vez tras el boot
  n++;console.log('ok - A.1 gate ejecuta pendiente solo tras boot');
}
ok('A.1 syncNow/checkLinked guardados por boot y portátil limpia clon',()=>{
  const js05b=read('js/05-ajustes-sincronizacion-y-pomodoro.js');
  assert.match(js05b,/async function syncNow[\s\S]{0,120}!_bootReady/);
  assert.match(js05b,/async function checkLinked[\s\S]{0,120}!_bootReady/);
  const port=js05b.slice(js05b.indexOf('async function portableCopy'));
  assert.match(port,/classList\.remove\('booting'\)/);
  assert.match(port,/#aiMsgs/);assert.match(port,/#syncBadge/);assert.match(port,/dialog\[open\]/);
  assert.match(port,/Live Server/); // ruta real si file:// bloquea fetch
});
ok('A.1 bootImport verifica huella y finishBoot único',()=>{
  const js11=read('js/11-fase-2-movil-y-arranque.js');
  const imp=js11.slice(js11.indexOf('async function bootImportBackup'),js11.indexOf('async function bootUniSO'));
  assert.match(imp,/parseSyncFile/);assert.match(imp,/hashOk/);assert.match(imp,/finishBoot\(\)/);
  assert.match(js11,/function finishBoot[\s\S]*setBootReady\(\)/);
  assert.match(js11,/bootWired/);
});
ok('A.1 SW no enmascara esenciales',()=>{
  const sw=read('sw.js');
  assert.match(sw,/Promise\.all\(SHELL\.filter\(u => !u\.startsWith\('\/\.\/icons\/'\)\)|Promise\.all\(SHELL\.filter/);
  assert.doesNotMatch(sw,/allSettled\(SHELL\.map/);
});
console.log(`\n${n}/${n} pruebas Fase A + A.1 OK`);
