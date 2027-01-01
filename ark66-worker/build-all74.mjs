import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,relative,extname,join} from 'node:path';
import {readdir,mkdir,lstat,readFile,writeFile,copyFile,rm} from 'node:fs/promises';

const worker=dirname(fileURLToPath(import.meta.url)),root=resolve(worker,'..'),dist=resolve(root,'.ark74-dist');
const marker=join(dist,'.ark74-build.json'),env={...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'};
function run(args,cwd=worker){
  const r=spawnSync(process.execPath,args,{cwd,env,stdio:'inherit'});
  if(r.error)throw r.error;if(r.status!==0)throw Error('Build thất bại: '+args[0]);
}
await build({entryPoints:[join(worker,'yjs-entry67.js')],outfile:join(root,'js/ark-yjs-v67.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'linked'});
run(['build69.mjs']);
run(['build74.mjs']);

// Thư mục này chỉ chứa tài nguyên công khai và Worker đã biên dịch, không phải backup.
try{
  const info=await lstat(dist);if(info.isSymbolicLink()||!info.isDirectory())throw Error('Đích build không hợp lệ.');
  const files=await readdir(dist);
  if(files.length){
    let own=false;try{own=JSON.parse(await readFile(marker,'utf8')).owner==='ark-ai-build-v74';}catch{}
    if(!own)throw Error('Thư mục .ark74-dist có dữ liệu không thuộc build V74; chưa xóa gì.');
    await rm(dist,{recursive:true});
  }
}catch(error){if(error.code!=='ENOENT')throw error;}
await mkdir(dist,{recursive:true});
await writeFile(marker,JSON.stringify({owner:'ark-ai-build-v74',version:74,complete:false})+'\n');
const allowed=new Set(['.html','.js','.mjs','.css','.json','.svg','.png','.jpg','.jpeg','.gif','.webp','.ico','.woff','.woff2','.ttf','.wasm','.gz','.zip','.map','.txt','.webmanifest','.webm','.mp4','.ogg','.mp3']);
const blocked=new Set(['node_modules','.git','.wrangler','__pycache__','.venv','venv']);
async function copyPublic(source,destination){
  let info;try{info=await lstat(source);}catch(error){if(error.code==='ENOENT')return;throw error;}
  if(info.isSymbolicLink())throw Error('Không đưa symlink vào asset: '+relative(root,source));
  if(info.isDirectory()){
    await mkdir(destination,{recursive:true});
    for(const entry of await readdir(source,{withFileTypes:true})){
      if(entry.name.startsWith('.')||blocked.has(entry.name)||/\.(?:bak|backup)(?:[._-]|$)/i.test(entry.name))continue;
      await copyPublic(join(source,entry.name),join(destination,entry.name));
    }
  }else if(allowed.has(extname(source).toLowerCase())){
    if(info.size>25*1024*1024)throw Error('Asset vượt 25 MiB: '+relative(root,source));
    await mkdir(dirname(destination),{recursive:true});await copyFile(source,destination);
  }
}
for(const directory of ['js','css','assets','vendor','ark-browser-assets-v9','compiler','data','figma-plugin','figma-plugin-live','wasm','fonts'])
  await copyPublic(join(root,directory),join(dist,directory));
for(const file of await readdir(root,{withFileTypes:true}))
  if(file.isFile()&&(['.html','.png','.jpg','.jpeg','.gif','.webp','.svg','.ico','.woff','.woff2','.ttf'].includes(extname(file.name).toLowerCase())||/^(?:favicon\.[\w]+|manifest\.webmanifest|robots\.txt|sitemap\.xml)$/.test(file.name)))
    await copyFile(join(root,file.name),join(dist,file.name));
for(const name of ['_headers','_redirects','_routes.json'])try{await copyFile(join(root,name),join(dist,name));}catch(error){if(error.code!=='ENOENT')throw error;}
await copyPublic(join(root,'lib/gen/deliverable-intent.js'),join(dist,'lib/gen/deliverable-intent.js'));
run([join(worker,'node_modules/wrangler/bin/wrangler.js'),'pages','functions','build',join(root,'functions'),
  '--outdir',join(dist,'_worker.js'),'--output-routes-path',join(dist,'_routes.json'),
  '--project-directory',root,'--build-output-directory',dist,'--compatibility-date','2026-11-16','--minify'],root);

// Kiểm tra dependency của Cloud Worker mà không gọi tài khoản Cloudflare.
const cloudOut=resolve(worker,'.ark74-build');await mkdir(cloudOut,{recursive:true});
await build({entryPoints:[join(worker,'worker.js')],outfile:join(cloudOut,'worker.mjs'),bundle:true,
  format:'esm',platform:'browser',target:'es2022',conditions:['workerd','worker','browser'],
  external:['cloudflare:workers','node:*'],mainFields:['browser','module','main'],minify:true,legalComments:'linked'});
await writeFile(marker,JSON.stringify({owner:'ark-ai-build-v74',version:74,complete:true})+'\n');
console.log('Build hoàn tất: .ark74-dist (Pages) và ark66-worker/.ark74-build (kiểm tra Cloud Worker). Chưa deploy.');
