import {spawnSync} from 'node:child_process';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
const worker=dirname(fileURLToPath(import.meta.url)),root=resolve(worker,'..'),dist=join(root,'.ark74-dist');
const marker=JSON.parse(await readFile(join(dist,'.ark74-build.json'),'utf8'));
if(marker.owner!=='ark-ai-build-v74'||marker.complete!==true)throw Error('Chạy build V74 trước.');
const result=spawnSync(process.execPath,[join(worker,'node_modules/wrangler/bin/wrangler.js'),'pages','deploy',dist,...process.argv.slice(2)],
  {cwd:root,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
if(result.error)throw result.error;process.exitCode=result.status||0;
