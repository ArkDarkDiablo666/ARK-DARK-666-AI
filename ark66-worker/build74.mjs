import {build} from 'esbuild';
import {mkdir,copyFile,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';

const dir=dirname(fileURLToPath(import.meta.url)),out=resolve(dir,'../vendor/ark74');
await mkdir(out,{recursive:true});
await build({entryPoints:[resolve(dir,'virtual-entry74.js')],outfile:resolve(out,'virtual-core.js'),
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'linked'});
const duck=resolve(dir,'node_modules/@duckdb/duckdb-wasm');
const fingerprint=b=>createHash('sha256').update(b).digest('hex');
for(const kind of ['mvp','eh']){
  const worker=`duckdb-browser-${kind}.worker.js`;
  await copyFile(resolve(duck,'dist',worker),resolve(out,worker));
  const wasm=await readFile(resolve(duck,'dist',`duckdb-${kind}.wasm`));
  const asset=resolve(out,`duckdb-${kind}.wasm.gz`),manifest=resolve(out,`.duckdb-${kind}-v97-cache.json`),input=fingerprint(wasm),codec='gzip9:'+process.versions.zlib;
  let compressed=null;
  try{const m=JSON.parse(await readFile(manifest,'utf8')),existing=await readFile(asset);if(m.input===input&&m.codec===codec&&m.output===fingerprint(existing))compressed=existing;}catch{/* cache miss */}
  if(compressed)console.log(`DuckDB ${kind}: cache HIT, ${compressed.byteLength} bytes; input/output verified`);
  else{compressed=gzipSync(wasm,{level:9});if(compressed.byteLength>25*1024*1024)throw Error('WASM nén vượt giới hạn Pages.');await writeFile(asset,compressed);await writeFile(manifest,JSON.stringify({input,codec,output:fingerprint(compressed)}));console.log(`DuckDB ${kind}: ${wasm.byteLength} -> ${compressed.byteLength} bytes`);}
  if(compressed.byteLength>25*1024*1024)throw Error('WASM nén vượt giới hạn Pages.');
}
for(const [pkg,name] of [['@duckdb/duckdb-wasm','DUCKDB_LICENSE.txt'],['@tanstack/virtual-core','TANSTACK_LICENSE.txt']]){
  const base=resolve(dir,'node_modules',pkg);
  for(const candidate of ['LICENSE','LICENSE.txt','LICENSE.md']){
    try{await copyFile(resolve(base,candidate),resolve(out,name));break;}catch(error){if(error.code!=='ENOENT')throw error;}
  }
}
for(const name of ['virtual-core.js','duckdb-browser-mvp.worker.js','duckdb-browser-eh.worker.js'])
  if((await stat(resolve(out,name))).size>25*1024*1024)throw Error('Asset vượt giới hạn Pages: '+name);
console.log('V74 assets đã sẵn sàng. Không đặt Content-Encoding cho các file .wasm.gz.');
