// Junta los bloques conectados en index.html en el archivo único de la Mac.
// Uso: node construir.mjs   → genera dist/TecNm Luis.html
// index.html funciona directo en el navegador (link/script) y este script
// incrusta esos mismos CSS/JS, en el mismo orden, sin cambiar código.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const orden=JSON.parse(readFileSync(new URL('./orden.json',import.meta.url),'utf8'));
const leer=p=>readFileSync(new URL('./'+p,import.meta.url));
const css=Buffer.concat(orden.css.map(n=>leer('css/'+n)));
const js=Buffer.concat(orden.js.map(n=>leer('js/'+n)));
let html=leer('index.html').toString('utf8');
// Verifica que index.html referencia exactamente los bloques de orden.json, en orden.
const refsCss=[...html.matchAll(/<link rel="stylesheet" href="css\/([^"]+)">/g)].map(m=>m[1]);
const refsJs=[...html.matchAll(/<script src="js\/([^"]+)"><\/script>/g)].map(m=>m[1]);
if(JSON.stringify(refsCss)!==JSON.stringify(orden.css))throw new Error('index.html no referencia los CSS de orden.json en orden: '+refsCss.join(', '));
if(JSON.stringify(refsJs)!==JSON.stringify(orden.js))throw new Error('index.html no referencia los JS de orden.json en orden: '+refsJs.join(', '));
html=html.replace(/(?:<link rel="stylesheet" href="css\/[^"]+">\n?)+/,()=>'<style>\n'+css.toString('utf8')+'</style>\n');
html=html.replace(/(?:<script src="js\/[^"]+"><\/script>\n?)+/,()=>'<script>\n'+js.toString('utf8')+'</script>\n');
mkdirSync(new URL('./dist/',import.meta.url),{recursive:true});
writeFileSync(new URL('./dist/TecNm Luis.html',import.meta.url),html);
const hash=createHash('sha256').update(html).digest('hex');
console.log(`Generado dist/TecNm Luis.html · ${Buffer.byteLength(html)} bytes · sha256 ${hash}`);
console.log(hash===orden.sha256_v26?'Idéntico byte a byte a la v26 ✓':'Difiere de la v26 (hubo ediciones en los bloques)');
