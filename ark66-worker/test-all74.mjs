import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join,extname} from 'node:path';
import {mkdtemp,rm,readdir,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';

const worker=dirname(fileURLToPath(import.meta.url)),root=resolve(worker,'..');
const temp=await mkdtemp(join(tmpdir(),'ark74-check-'));
function run(args){
  const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
  if(result.error)throw result.error;if(result.status!==0)throw Error('Kiểm thử thất bại: '+args[0]);
}
try{
  const tests=[
    ['scripts/test-upgrade-v105.mjs'],
    ['scripts/test-operations-v104.mjs'],
    ['scripts/test-platform-v103.mjs'],
    ['scripts/test-autonomy-v102.mjs'],
    ['scripts/test-evolution-v101.mjs'],
    ['scripts/test-compiler-v98.mjs'],
    ['scripts/test-performance-v97.mjs'],
    ['scripts/test-user-policy-v88.mjs'],
    ['scripts/test-agent-profile-v91.mjs'],
    ['scripts/test-improvements-v92.mjs'],
    ['scripts/test-skills-v93.mjs'],
    ['scripts/test-compiler-v94.mjs'],
    ['scripts/test-system-v87.mjs','--output',join(temp,'v87')],
    ['scripts/test-evolution-v86.mjs'],
    ['scripts/ark_v3_memory_test.cjs'],
    ['scripts/test-user-v80.mjs'],
    ['scripts/test-admin-user-suite-v81.mjs'],
    ['scripts/test-user-tabs-v83.mjs'],
    ['scripts/test-chat-orchestration-v73.mjs'],
    ['scripts/test-chat-intent-v75.mjs'],
    ['scripts/chat_media_source_v75_test.mjs'],
    ['scripts/test-chat-inline-v75.mjs'],
    ['scripts/test-chat-pipeline-v75.mjs'],
    ['scripts/chat_scroll_state_test.mjs'],
    ['scripts/chat_artifacts_test.mjs','--output',join(temp,'artifacts')],
    ['scripts/test-workspace-v77.mjs'],
    ['scripts/test_collab_v74.mjs'],
    ['scripts/test_workspace_ui_v74.mjs'],
    ['scripts/test-automation-delete-v74.mjs'],
    ['scripts/test-windows-imports-v76.mjs'],
    ['scripts/data_v74_test.mjs'],
    ['scripts/test_integrations_v74.mjs'],
    ['scripts/test-integrations-v74.mjs']
  ];
  for(const args of tests)run(args);
  const ignored=new Set(['node_modules','.git','.wrangler','.ark74-dist','.ark74-build','.ark74-tools','vendor','ark-browser-assets-v9','__pycache__']);
  let checked=0;
  async function syntax(directory){
    for(const entry of await readdir(directory,{withFileTypes:true})){
      if(ignored.has(entry.name)||entry.isSymbolicLink())continue;
      const path=join(directory,entry.name);
      if(entry.isDirectory())await syntax(path);
      else if(['.js','.mjs','.cjs'].includes(extname(entry.name))){
        const result=spawnSync(process.execPath,['--check',path],{cwd:root,encoding:'utf8'});
        if(result.status!==0)throw Error('Cú pháp lỗi: '+path+'\n'+result.stderr);checked++;
      }
    }
  }
  await syntax(root);
  for(const page of ['index.html','admin.html','ark-workspace-v65.html']){
    const html=await readFile(join(root,page),'utf8');
    for(const match of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)=["']([^"']+)["'][^>]*>/g)){
      const url=match[1];if(/^(?:https?:|data:|\/\/)/i.test(url))continue;
      const file=join(root,url.replace(/^\//,'').split(/[?#]/)[0]);
      try{await stat(file);}catch{throw Error(page+' thiếu asset: '+url);}
    }
  }
  console.log(`PASS: ${checked} file JavaScript đúng cú pháp; các asset trang chính tồn tại. Đây là kiểm thử logic/DOM mô phỏng, không phải browser E2E hoặc kiểm tra provider live.`);
}finally{await rm(temp,{recursive:true,force:true});}
