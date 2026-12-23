import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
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
  assert.match(read('js/02-guardado-y-componentes.js'),/undoLast[\s\S]*setTimeout\(writeLinked,600\)/);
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
  assert.equal(existsSync(new URL('../dist',import.meta.url)),false);
});
console.log(`\n${n}/${n} pruebas Fase A OK`);
