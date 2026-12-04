import {build} from 'esbuild';
import {mkdir,copyFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const out=resolve('../vendor/ark69');await mkdir(out,{recursive:true});
await build({entryPoints:{'data-worker':'data-entry69.js',office:'office-entry69.js'},outdir:out,bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'linked'});
for(const name of await readdir('node_modules/sql.js/dist'))if(/^sql-wasm.*\.wasm$/.test(name))await copyFile('node_modules/sql.js/dist/'+name,out+'/'+name);
console.log('V69 assets ready in vendor/ark69. Include them in Pages deploy.');
