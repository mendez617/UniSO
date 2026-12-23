// Construye el archivo único temporal de UniSO v27 Beta — Fase A.
// Uso: node construir.mjs --out /tmp/UniSO-v27.html
// El código separado (index.html + css/ + js/) es la fuente de verdad;
// no se deja dist/ permanente compitiendo con él.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {createHash} from 'node:crypto';
const orden=JSON.parse(readFileSync(new URL('./orden.json',import.meta.url),'utf8'));
const leer=p=>readFileSync(new URL('./'+p,import.meta.url));
const css=Buffer.concat(orden.css.map(n=>leer('css/'+n)));
const js=Buffer.concat(orden.js.map(n=>leer('js/'+n)));
let html=leer('index.html').toString('utf8');
const refsCss=[...html.matchAll(/<link rel="stylesheet" href="css\/([^"]+)">/g)].map(m=>m[1]);
const refsJs=[...html.matchAll(/<script src="js\/([^"]+)"><\/script>/g)].map(m=>m[1]);
if(JSON.stringify(refsCss)!==JSON.stringify(orden.css))throw new Error('index.html no referencia los CSS de orden.json en orden: '+refsCss.join(', '));
if(JSON.stringify(refsJs)!==JSON.stringify(orden.js))throw new Error('index.html no referencia los JS de orden.json en orden: '+refsJs.join(', '));
html=html.replace(/(?:<link rel="stylesheet" href="css\/[^"]+">\n?)+/,()=>'<style>\n'+css.toString('utf8')+'</style>\n');
html=html.replace(/(?:<script src="js\/[^"]+"><\/script>\n?)+/,()=>'<script>\n'+js.toString('utf8')+'</script>\n');
html=html.replace(/<link rel="manifest"[^>]*>\n?/,'').replace(/<link rel="icon"[^>]*>\n?/g,'').replace(/<link rel="apple-touch-icon"[^>]*>\n?/g,'');
const outIdx=process.argv.indexOf('--out');
const out=resolve(outIdx>=0&&process.argv[outIdx+1]?process.argv[outIdx+1]:'/tmp/UniSO-v27-beta.html');
mkdirSync(dirname(out),{recursive:true});
writeFileSync(out,html);
const hash=createHash('sha256').update(html).digest('hex');
console.log(`Generado ${out} · ${orden.version} · esquema ${orden.schemaVersion} · ${Buffer.byteLength(html)} bytes · sha256 ${hash}`);
