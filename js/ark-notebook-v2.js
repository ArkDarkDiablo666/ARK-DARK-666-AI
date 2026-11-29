
/* ARK_NOTEBOOK_V2: multi-project, multi-file, cells, bounded executor; no eval on Admin origin. */
(() => {
'use strict';
if (window.ARKNotebookV2) return;
const $ = id => document.getElementById(id);
const EXT={py:'python',js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',html:'html',htm:'html',json:'json',css:'css',c:'c',h:'c',cpp:'cpp',cc:'cpp',hpp:'cpp',java:'java',go:'go',rs:'rust',cs:'csharp',php:'php',rb:'ruby',kt:'kotlin',swift:'swift',sh:'bash',bash:'bash',lua:'lua',r:'rscript',sql:'sqlite3',md:'markdown',yml:'yaml',yaml:'yaml',xml:'xml',dart:'dart',pl:'perl',ex:'elixir',exs:'elixir',hs:'haskell',scala:'scala',jl:'julia'};
const LANGS=['python','javascript','typescript','html','json','css','c','cpp','java','go','rust','csharp','php','ruby','kotlin','swift','bash','lua','rscript','sqlite3','dart','perl','elixir','haskell','scala','julia','markdown','yaml','xml'];
const MIME={python:'text/x-python',javascript:'text/javascript',typescript:'application/typescript',html:'text/html',json:'application/json',css:'text/css',c:'text/x-csrc',cpp:'text/x-c++src',java:'text/x-java',go:'text/x-go',rust:'text/x-rustsrc',csharp:'text/x-csharp',php:'application/x-httpd-php',ruby:'text/x-ruby',kotlin:'text/x-kotlin',swift:'text/x-swift',bash:'text/x-sh',lua:'text/x-lua',rscript:'text/x-rsrc',sqlite3:'text/x-sql',dart:'application/dart',perl:'text/x-perl',elixir:'text/x-elixir',haskell:'text/x-haskell',scala:'text/x-scala',julia:'text/x-julia',markdown:'text/x-markdown',yaml:'text/x-yaml',xml:'application/xml'};
const MODE={python:'python',javascript:'javascript',typescript:'javascript',html:'htmlmixed',json:'javascript',css:'css',c:'clike',cpp:'clike',java:'clike',go:'go',rust:'rust',csharp:'clike',php:'php',ruby:'ruby',kotlin:'clike',swift:'swift',bash:'shell',lua:'lua',rscript:'r',sqlite3:'sql',dart:'dart',perl:'perl',elixir:'elixir',haskell:'haskell',scala:'clike',julia:'julia',markdown:'markdown',yaml:'yaml',xml:'xml'};
const FILE_EXT={python:'.py',javascript:'.js',typescript:'.ts',html:'.html',json:'.json',css:'.css',c:'.c',cpp:'.cpp',java:'.java',go:'.go',rust:'.rs',csharp:'.cs',php:'.php',ruby:'.rb',kotlin:'.kt',swift:'.swift',bash:'.sh',lua:'.lua',rscript:'.r',sqlite3:'.sql',dart:'.dart',perl:'.pl',elixir:'.exs',haskell:'.hs',scala:'.scala',julia:'.jl',markdown:'.md',yaml:'.yml',xml:'.xml'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nid=()=>globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const notify=(message,kind='info')=>{ if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(message,kind);else window.ARKAdminToast?.(message,kind); };
const langOf=p=>EXT[String(p).split('.').pop()?.toLowerCase()]||'text';
function pathOK(p){return typeof p==='string'&&!!p.trim()&&!p.startsWith('/')&&!p.includes('\\')&&!p.includes('\0')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!/^(?:\.env|\.dev\.vars)$/i.test(p.split('/').at(-1));}
const DEFAULT = () => ({id:nid(),name:'Dự án mới',folders:[],files:[{path:'main.py',content:'print("Xin chào từ ARK Notebook!")\n',binary:false}],cells:[{id:nid(),language:'python',code:'print("Cell 1 sẵn sàng")\n',output:''}],updated:Date.now(),revision:1,exportedRevision:0});
let db,projects=[],project=null,selection={type:'file',id:'main.py'},cm=null,editorReady=false,busy=false,seq=0,pending=null,saveTimer=null,loadToken=0;
let runtimeInfo={configured:false,languages:[]};
const readonlyActions=new Set(['save']);
/* ARK_NOTEBOOK_EXIT_TOAST_V3 - ZIP before deliberate exit; browser-close uses native prompt only. */
const EXPORT_PREF='ark-notebook-remind-zip-v3';
let suppressEditorChange=false, leavingWorkspace=false, exitBusy=false, jobActive=false;
let warnBeforeExit=true;
try { warnBeforeExit=localStorage.getItem(EXPORT_PREF)!=='0'; } catch {}
const rev = p => Number(p?.revision||0);
const needsZIP = p => !!p && rev(p)>Number(p.exportedRevision||0);
function dirtyProjects(){return projects.filter(needsZIP);}
function setExportState(){
 const el=$('nbExportState');if(!el)return;
 const n=dirtyProjects().length;
 el.textContent=n ? n+' dự án chưa xuất ZIP mới · Đã tự lưu nội bộ' : 'Đã xuất bản ZIP tương ứng · Dữ liệu vẫn được tự lưu';
}
function jobBegin(message){
 jobActive=!!window.ARKToastSyncV33?.begin?.('ark-notebook-task',message);
 if(!jobActive)notify(message,'info');
}
function jobEnd(message,kind='ok'){
 if(jobActive){window.ARKToastSyncV33?.settle?.('ark-notebook-task',message,kind);jobActive=false;}
 else notify(message,kind);
}
function projectZipName(p){
 return String(p?.name||'project').replace(/[\\/:*?"<>|]/g,'_').slice(0,100)||'project';
}
function appendProjectToZip(zip,p,prefix=''){
 const folder=prefix ? zip.folder(prefix) : zip;
 for(const f of p.files||[]){if(!pathOK(f.path))continue;folder.file(f.path,f.binary?f.blob:f.content);}
 folder.file('notebook.json',JSON.stringify({name:p.name,cells:p.cells,version:'ARK_NOTEBOOK_V3'},null,2));
 for(const f of p.folders||[])if(pathOK(f))folder.folder(f);
}
async function zipTask(startMessage,successMessage,work){
 const toast=window.ARKToastSyncV33;
 const active=!!toast?.begin?.('ark-notebook-zip',startMessage);
 if(!active)notify(startMessage,'info');
 const progress=m=>{if(active&&Number.isFinite(m?.percent))toast.update?.('ark-notebook-zip','Đang nén ZIP: '+Math.round(m.percent)+'%');};
 try{const value=await work(progress);if(active)toast.settle?.('ark-notebook-zip',successMessage,'ok');else notify(successMessage,'ok');return value;}
 catch(e){const text='Không đóng gói được ZIP: '+String(e?.message||e);if(active)toast.settle?.('ark-notebook-zip',text,'err');else notify(text,'err');return false;}
}
async function exportAllProjects(){
 saveEditor();await saveNow();
 if(!window.JSZip){notify('Không tải được JSZip. Dữ liệu vẫn còn trong trình duyệt.','err');return false;}
 if(!projects.length){notify('Chưa có dự án để xuất.','warn');return false;}
 const zip=new JSZip();const now=new Date().toISOString().replace(/[:.]/g,'-');
 for(const p of projects)appendProjectToZip(zip,p,projectZipName(p)+'_'+String(p.id).slice(0,8));
 return await zipTask('Đang đóng gói '+projects.length+' dự án…','Đã yêu cầu tải ZIP '+projects.length+' dự án. Kiểm tra mục tải xuống.',async progress=>{
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',streamFiles:true},progress);
  downloadBlob(blob,'ARK_AI_projects_'+now+'.zip');
  for(const p of projects){p.exportedRevision=rev(p);await dbOp('readwrite',s=>s.put(p));}
  setExportState();return true;
 });
}
function closeToOverview(){
 $('nbExitDialog').hidden=true;
 const target=document.querySelector('#tabs [data-v="overview"]');
 if(target){target.click();notify('Đã đóng workspace Notebook; các dự án vẫn lưu trong trình duyệt.','info');return true;}
 notify('Không tìm thấy tab Tổng quan. Workspace vẫn đang mở.','warn');return false;
}
function showExitDialog(){
 if(busy){notify('Đang chạy code. Hãy dừng hoặc hoàn tất trước khi đóng.','warn');return;}
 const n=dirtyProjects().length;
 $('nbExitPending').textContent=n ? 'Có '+n+' dự án có thay đổi chưa xuất ZIP mới. Hãy chọn tải dự án hiện tại hoặc tất cả dự án.' : 'Không còn thay đổi chưa xuất ZIP. Bạn vẫn có thể tải thêm một bản sao trước khi đóng.';
 $('nbExitDialog').hidden=false;
 $('nbExitStay').focus();
}
async function exitWithExport(all){
 if(exitBusy)return;exitBusy=true;
 for(const id of ['nbExitCurrent','nbExitAll','nbExitStay','nbExitNoZip'])$(id).disabled=true;
 try{
  const ok=all?await exportAllProjects():await exportProject();
  if(ok)closeToOverview();
 }catch(e){notify('Không thể tạo ZIP: '+String(e?.message||e),'err');}
 finally{exitBusy=false;for(const id of ['nbExitCurrent','nbExitAll','nbExitStay','nbExitNoZip'])$(id).disabled=false;}
}
function bindExitActions(){
 $('nbWarnOnExit').checked=warnBeforeExit;
 $('nbWarnOnExit').onchange=e=>{
  warnBeforeExit=!!e.target.checked;
  try{localStorage.setItem(EXPORT_PREF,warnBeforeExit?'1':'0');}catch{}
  notify(warnBeforeExit?'Đã bật nhắc xuất ZIP khi rời trang.':'Đã tắt cảnh báo rời trang; dữ liệu vẫn tự lưu vào trình duyệt.','info');
 };
 $('nbCloseWorkspace').onclick=showExitDialog;
 $('nbExportAll').onclick=()=>exportAllProjects().catch(e=>notify('Xuất ZIP lỗi: '+String(e.message||e),'err'));
 $('nbExitStay').onclick=()=>$('nbExitDialog').hidden=true;
 $('nbExitNoZip').onclick=closeToOverview;
 $('nbExitCurrent').onclick=()=>exitWithExport(false);
 $('nbExitAll').onclick=()=>exitWithExport(true);
 $('nbExitDialog').addEventListener('keydown',e=>{if(e.key==='Escape'&&!exitBusy){e.preventDefault();$('nbExitDialog').hidden=true;}});
 setExportState();
 window.addEventListener('beforeunload',e=>{
  saveEditor();
  if(warnBeforeExit&&dirtyProjects().length&&!leavingWorkspace){e.preventDefault();e.returnValue='';}
 });
 const persist=()=>{if(!db)return;try{saveEditor();saveNow().catch(()=>{});}catch{}};
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')persist();});
 window.addEventListener('pagehide',persist);
}


/* ARK_NOTEBOOK_AUTO_SCAFFOLD_V1: Switch file language without erasing old source. */
const ARK_TEMPLATES = {
 python:{entry:'main.py',files:{'main.py':'print("Hello ARK AI!")\n','requirements.txt':''}},
 javascript:{entry:'src/index.js',files:{'src/index.js':'console.log("Hello ARK AI!");\n','package.json':'{"name":"ark-project","private":true,"type":"module","scripts":{"start":"node src/index.js"}}\n'}},
 typescript:{entry:'src/index.ts',files:{'src/index.ts':'const message: string = "Hello ARK AI!";\nconsole.log(message);\n','tsconfig.json':'{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","strict":true}}\n'}},
 html:{entry:'index.html',files:{'index.html':'<!doctype html>\n<html lang="vi"><head><meta charset="utf-8"><link rel="stylesheet" href="css/style.css"></head><body><h1>ARK AI</h1><script src="js/app.js"></script></body></html>\n','css/style.css':'body { font-family: system-ui; }\n','js/app.js':'console.log("Hello ARK AI!");\n'}},
 css:{entry:'css/style.css',files:{'css/style.css':'body { font-family: system-ui; }\n'}},
 json:{entry:'data.json',files:{'data.json':'{\n  "name": "ARK AI"\n}\n'}},
 c:{entry:'src/main.c',files:{'src/main.c':'#include <stdio.h>\nint main(void) { puts("Hello ARK AI!"); return 0; }\n'}},
 cpp:{entry:'src/main.cpp',files:{'src/main.cpp':'#include <iostream>\nint main() { std::cout << "Hello ARK AI!\\n"; }\n','CMakeLists.txt':'cmake_minimum_required(VERSION 3.16)\nproject(ark_app LANGUAGES CXX)\nadd_executable(ark_app src/main.cpp)\n'}},
 java:{entry:'src/Main.java',files:{'src/Main.java':'public class Main { public static void main(String[] args) { System.out.println("Hello ARK AI!"); } }\n'}},
 go:{entry:'main.go',files:{'main.go':'package main\nimport "fmt"\nfunc main() { fmt.Println("Hello ARK AI!") }\n','go.mod':'module example.com/arkapp\n\ngo 1.21\n'}},
 rust:{entry:'src/main.rs',files:{'src/main.rs':'fn main() { println!("Hello ARK AI!"); }\n','Cargo.toml':'[package]\nname = "ark_app"\nversion = "0.1.0"\nedition = "2021"\n'}},
 csharp:{entry:'Program.cs',files:{'Program.cs':'using System;\nclass Program { static void Main() { Console.WriteLine("Hello ARK AI!"); } }\n'}},
 php:{entry:'index.php',files:{'index.php':'<?php\necho "Hello ARK AI!\\n";\n'}},
 ruby:{entry:'main.rb',files:{'main.rb':'puts "Hello ARK AI!"\n'}},
 kotlin:{entry:'src/Main.kt',files:{'src/Main.kt':'fun main() { println("Hello ARK AI!") }\n'}},
 swift:{entry:'main.swift',files:{'main.swift':'print("Hello ARK AI!")\n'}},
 bash:{entry:'main.sh',files:{'main.sh':'#!/usr/bin/env bash\necho "Hello ARK AI!"\n'}},
 lua:{entry:'main.lua',files:{'main.lua':'print("Hello ARK AI!")\n'}},
 rscript:{entry:'main.R',files:{'main.R':'print("Hello ARK AI!")\n'}},
 sqlite3:{entry:'main.sql',files:{'main.sql':'SELECT "Hello ARK AI!";\n'}},
 markdown:{entry:'README.md',files:{'README.md':'# ARK AI project\n'}},
 yaml:{entry:'config.yaml',files:{'config.yaml':'name: ARK AI\n'}},
 xml:{entry:'data.xml',files:{'data.xml':'<?xml version="1.0" encoding="UTF-8"?>\n<project name="ARK AI"/>\n'}}};
function scaffoldLanguage(language){
 if(!project || !selection || busy){notify('Không thể đổi ngôn ngữ khi đang chạy hoặc chưa mở dự án.','warn');return;}
 const previous=selection;
 if(previous.type === 'cell'){
   const c=project.cells.find(x=>x.id===previous.id);
   if(c){c.language=language;modeFor(language);markDirty();renderTree();notify('Cell đã đổi sang '+language,'ok');}
   return;
 }
 const source=project.files.find(x=>x.path===previous.id);
 if(!source || source.binary){notify('Hãy chọn một file mã nguồn văn bản.','warn');return;}
 if(langOf(source.path)===language){modeFor(language);return;}
 // Save edited content before switching. Existing files are never renamed, erased or overwritten.
 saveEditor();
 const spec=ARK_TEMPLATES[language]||{entry:'main'+(FILE_EXT[language]||'.txt'),files:{}};
 if(!Object.prototype.hasOwnProperty.call(spec.files,spec.entry))spec.files[spec.entry]='';
 let created=0;
 for(const [path,content] of Object.entries(spec.files)){
   if(!pathOK(path)){notify('Bỏ qua cấu trúc không an toàn: '+path,'warn');continue;}
   if(!project.files.some(f=>f.path===path)){
     project.files.push({path,content,binary:false});created++;
   }
   const parts=path.split('/');
   for(let i=1;i<parts.length;i++){
     const folder=parts.slice(0,i).join('/');
     if(!project.folders.includes(folder))project.folders.push(folder);
   }
 }
 if(created)markDirty();
 editActive('file',spec.entry);
 notify(created?'Đã tạo '+created+' file cho '+language+'; file cũ được giữ nguyên.':'Đã mở cấu trúc '+language+' có sẵn.','ok');
}

const IDB_NAME='ark-notebook-v2';
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(IDB_NAME,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('projects'))r.result.createObjectStore('projects',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function dbOp(mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction('projects',mode);const store=t.objectStore('projects');const req=fn(store);t.oncomplete=()=>resolve(req?.result);t.onerror=()=>reject(t.error);});}
async function saveNow(){if(!project)return;project.updated=Date.now();await dbOp('readwrite',s=>s.put(project));}
function markDirty(){if(project)project.revision=rev(project)+1;setExportState();clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveNow().catch(e=>notify('Không lưu được dự án: '+e.message,'err')),550);}
function setStatus(t){$('nbStatus').textContent=t;if(busy&&jobActive)window.ARKToastSyncV33?.update?.('ark-notebook-task',t);}
function selectLang(v){const s=$('nbLang');if(![...s.options].some(x=>x.value===v)){const o=new Option(v,v);s.add(o);}s.value=v;}
function saveEditor(){if(!project||!selection)return;if(selection.type==='cell'&&$('arkNotebookV2')?.classList.contains('ark41-cell-mode'))return;const val=cm?cm.getValue():$('nbCode').value;
 if(selection.type==='file'){const f=project.files.find(x=>x.path===selection.id);if(f&&!f.binary)f.content=val;}
 else {const c=project.cells.find(x=>x.id===selection.id);if(c)c.code=val;}
}
function resetOutput(text=''){ $('nbOutput').textContent=text; $('nbPreview').hidden=true; $('nbOutput').hidden=false; $('nbPreview').srcdoc='';}
function contentOf(){return cm?cm.getValue():$('nbCode').value;}
function editorValue(v){if(cm){suppressEditorChange=true;try{cm.setValue(v);requestAnimationFrame(()=>cm?.refresh());}finally{suppressEditorChange=false;}}else $('nbCode').value=v;}
function modeFor(v){if(!cm)return;const m=MODE[v]||'null';const mime=MIME[v]||'null';cm.setOption('mode',mime);try{window.CodeMirror.autoLoadMode(cm,m);}catch{}}
function editActive(type,id){saveEditor();selection={type,id};let obj=type==='file'?project.files.find(x=>x.path===id):project.cells.find(x=>x.id===id);if(!obj)return;
 if(type==='file'&&obj.binary){editorValue('');$('nbCode').readOnly=true;cm?.setOption('readOnly',true);resetOutput('Tệp nhị phân: '+id+' — được lưu trong dự án, có thể tải xuống hoặc dùng trong Python.');}
 else {$('nbCode').readOnly=false;cm?.setOption('readOnly',false);editorValue(type==='file'?obj.content:obj.code);resetOutput(type==='cell'?obj.output||'':'');}
 $('nbDocName').textContent=type==='file'?id:cellName41(obj,project.cells.findIndex(x=>x.id===id));
 const language=type==='file'?langOf(id):obj.language;selectLang(language);modeFor(language);renderTree();setStatus('Đã mở '+(type==='file'?'file':'cell'));}
function buildTree(){const tree=$('nbTree');tree.textContent='';
 const folders=new Set(project.folders);
 for(const f of project.files) {const p=f.path.split('/');for(let i=1;i<p.length;i++)folders.add(p.slice(0,i).join('/'));}
 const folderSorted=[...folders].sort((a,b)=>a.localeCompare(b));
 folderSorted.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='nb-tree-row nb-folder';b.style.paddingLeft=String(9+Math.min(p.split('/').length-1,6)*13)+'px';b.textContent='▸ '+p.split('/').at(-1)+'/';b.title=p;b.onclick=()=>{project.currentFolder=p;setStatus('Thư mục: '+p);};tree.append(b);});
 project.files.slice().sort((a,b)=>a.path.localeCompare(b.path)).forEach(f=>{const b=document.createElement('button');b.type='button';b.className='nb-tree-row'+(selection.type==='file'&&selection.id===f.path?' selected':'');b.style.paddingLeft=String(13+Math.min(f.path.split('/').length-1,6)*13)+'px';b.title=f.path;b.textContent=(f.binary?'▣ ':'◇ ')+f.path.split('/').at(-1);b.onclick=()=>editActive('file',f.path);tree.append(b);});
 const cells=$('nbCells');cells.textContent='';project.cells.forEach((c,i)=>{
 const row=document.createElement('div');row.className='ark41-tree-cell';row.dataset.cellId=c.id;
 const b=document.createElement('button');b.type='button';b.className='nb-tree-row'+(selection?.type==='cell'&&selection.id===c.id?' selected':'');b.dataset.cellId=c.id;
 b.title=cellName41(c,i);b.textContent=(c.language==='markdown'?'▤ ':'◇ ')+cellName41(c,i)+' · '+(c.language==='markdown'?'Văn bản':c.language);
 b.onclick=()=>editActive('cell',c.id);
 const menu=cellButton41('⋯','Thao tác cell',e=>{const r=e.currentTarget.getBoundingClientRect();menuCell41(c.id,r.left,r.bottom);});
 row.append(b,menu);cells.append(row);
});
 $('nbCount').textContent=project.files.length+' file · '+project.cells.length+' cell';
}
function renderTree(){buildTree();renderCells41();}
function renderProjectOptions(){const s=$('nbProject');s.textContent='';for(const p of projects.slice().sort((a,b)=>b.updated-a.updated)){const opt=new Option(p.name,p.id);s.add(opt);}s.value=project?.id||'';}
async function loadProject(id){saveEditor();if(project)await saveNow();const p=projects.find(x=>x.id===id);if(!p)return;project=p;selection={type:'file',id:project.files.find(x=>!x.binary)?.path||project.files[0]?.path||''};renderProjectOptions();renderTree();if(selection.id)editActive('file',selection.id);else if(project.cells.length)editActive('cell',project.cells[0].id);else{editorValue('');renderCells41();}setStatus('Dự án: '+project.name);}
/* ARK_V33_SINGLE_DIALOG */
function ask(title,defaultValue='',fn){
 if(typeof window.ARKAdminAsk==='function'){
  Promise.resolve(window.ARKAdminAsk(title,{
    input:true,
    def:defaultValue,
    ok:'Lưu',
    label:title
  }))
  .then(async value=>{
    if(value===null||value===false)return;
    const name=String(value).trim();
    if(!name){
      notify('Không được để trống tên hoặc đường dẫn.','warn');
      return;
    }
    await fn(name);
  })
  .catch(e=>notify(String(e?.message||e),'err'));
  return;
 }

 const m=$('nbDialog');
 $('nbModalTitle').textContent=title;
 $('nbModalInput').value=defaultValue;
 m.hidden=false;
 $('nbModalInput').focus();
 $('nbModalInput').select();

 const commit=async()=>{
   const val=$('nbModalInput').value.trim();
   m.hidden=true;
   if(val)try{
     await fn(val);
   }catch(e){
     notify(e.message,'err');
   }
 };

 $('nbModalOk').onclick=commit;
 $('nbModalCancel').onclick=()=>m.hidden=true;
 $('nbModalInput').onkeydown=e=>{
   if(e.key==='Enter')commit();
   if(e.key==='Escape')m.hidden=true;
 };
}

async function nbConfirm33(message,label='Xóa'){
 if(typeof window.ARKAdminAsk==='function'){
   return (await window.ARKAdminAsk(message,{
     ok:label,
     danger:true,
     label:'Xác nhận xóa'
   }))===true;
 }
 return window.confirm(message);
}

async function createProject(name,silent=false){saveEditor();if(project)await saveNow();const p=DEFAULT();p.name=name;projects.push(p);await dbOp('readwrite',s=>s.put(p));await loadProject(p.id);if(!silent)notify('Đã tạo dự án '+name,'ok');}
async function removeProject(){if(!project||!await nbConfirm33('Xóa dự án '+project.name+'? Thao tác không thể hoàn tác.'))return;const id=project.id;await dbOp('readwrite',s=>s.delete(id));projects=projects.filter(x=>x.id!==id);project=null;if(!projects.length){await createProject('Dự án mới',true);}else await loadProject(projects[0].id);notify('Đã xóa dự án','ok');}
async function addFile(path){if(!pathOK(path))throw Error('Đường dẫn file không hợp lệ');if(project.files.some(x=>x.path===path))throw Error('File đã tồn tại');project.files.push({path,content:'',binary:false});markDirty();editActive('file',path);notify('Đã tạo '+path,'ok');}
async function addFolder(p){if(!pathOK(p))throw Error('Tên thư mục không hợp lệ');if(!project.folders.includes(p))project.folders.push(p);project.currentFolder=p;markDirty();renderTree();notify('Đã tạo thư mục '+p,'ok');}
function addCell(evt){if(evt?.preventDefault)evt.preventDefault();addCell41('code');}
async function removeSelected(){if(selection?.type==='cell'){await deleteCell41(selection.id);return;}if(!selection||!await nbConfirm33('Xóa file đang mở?'))return;
 if(selection.type==='file'){project.files=project.files.filter(x=>x.path!==selection.id);}else project.cells=project.cells.filter(x=>x.id!==selection.id);
 markDirty();const f=project.files.find(x=>!x.binary);const c=project.cells[0];if(f)editActive('file',f.path);else if(c)editActive('cell',c.id);else{selection=null;editorValue('');renderTree();}notify('Đã xóa mục đã chọn.','ok');}
async function importFiles(files){if(!files.length)return;saveEditor();let n=0;for(const file of files){let path=(file.webkitRelativePath||file.name).replace(/^\/+/, '');if(!pathOK(path)){notify('Bỏ qua tên file không an toàn: '+file.name,'warn');continue;}
 const current=project.files.find(x=>x.path===path);if(current&&!await nbConfirm33('Ghi đè file '+path+'?', 'Ghi đè'))continue;
 const binary=/\.(png|jpe?g|gif|webp|pdf|zip|ico|svgz|wasm|mp3|mp4|wav|ttf|otf|woff2?|xlsx?|docx?|pptx?|dat|bin)$/i.test(path) || (file.type&& !/text|json|javascript|xml|svg|csv|yaml|python/.test(file.type)&&!Object.hasOwn(EXT,path.split('.').pop().toLowerCase()));
 const entry=binary?{path,binary:true,blob:file}:{path,binary:false,content:await file.text()};
 if(current)Object.assign(current,entry);else project.files.push(entry);n++;}
 if(n){await saveNow();renderTree();notify('Đã nhập '+n+' file vào dự án','ok');}}
async function exportSelected(){saveEditor();await saveNow();let entry=selection.type==='file'?project.files.find(x=>x.path===selection.id):null;if(!entry){notify('Chọn file trong danh sách để tải','warn');return;}const data=entry.binary?entry.blob:new Blob([entry.content],{type:'text/plain;charset=utf-8'});downloadBlob(data,entry.path.split('/').at(-1));notify('Đã yêu cầu tải file '+entry.path+'.','ok');}
function downloadBlob(blob,name){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
async function exportProject(){saveEditor();await saveNow();if(!window.JSZip){notify('Không tải được JSZip để xuất ZIP. Dự án vẫn được tự lưu trong trình duyệt.','err');return false;}const zip=new JSZip();appendProjectToZip(zip,project);return await zipTask('Đang đóng gói '+project.name+'…','Đã yêu cầu tải ZIP của '+project.name+'. Kiểm tra mục tải xuống.',async progress=>{const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',streamFiles:true},progress);downloadBlob(blob,projectZipName(project)+'.zip');project.exportedRevision=rev(project);await saveNow();setExportState();return true;});}
async function importIpynb(file){
 const raw=JSON.parse(await file.text());if(!raw||!Array.isArray(raw.cells))throw Error('Notebook .ipynb không hợp lệ');
 saveEditor();const p=DEFAULT();p.name=file.name.replace(/\.ipynb$/i,'');p.files=[];p.cells=raw.cells.filter(x=>x&&['code','markdown'].includes(x.cell_type)).map(x=>({id:nid(),name:String(x.metadata?.ark_cell_name||'').slice(0,120),language:x.cell_type==='markdown'?'markdown':String(x.metadata?.language||raw.metadata?.kernelspec?.language||'python'),code:Array.isArray(x.source)?x.source.join(''):String(x.source||''),output:''}));
 projects.push(p);await dbOp('readwrite',s=>s.put(p));await loadProject(p.id);notify('Đã nhập '+p.cells.length+' cell từ notebook','ok');
}
async function exportIpynb(){saveEditor();await saveNow();const cells=project.cells.map(c=>({cell_type:c.language==='markdown'?'markdown':'code',metadata:{language:c.language,ark_cell_name:c.name||''},source:c.code.split(/(?<=\n)/),...(c.language==='markdown'?{}:{execution_count:null,outputs:[]})}));const data={nbformat:4,nbformat_minor:5,metadata:{kernelspec:{display_name:'ARK Notebook',language:project.cells[0]?.language||'python',name:'ark'}},cells};downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),project.name.replace(/[\\/:*?"<>|]/g,'_')+'.ipynb');notify('Đã xuất notebook .ipynb','ok');}
async function importZip(file){if(!window.JSZip){notify('Chưa tải được thư viện đọc ZIP','err');return;}const z=await JSZip.loadAsync(file);const received=[];let notebook=null;for(const [path,entry]of Object.entries(z.files)){if(entry.dir)continue;if(!pathOK(path))continue;if(path==='notebook.json'){try{notebook=JSON.parse(await entry.async('string'));}catch{}continue;}
 const binary=/\.(png|jpe?g|gif|webp|pdf|zip|wasm|mp3|mp4|wav|xlsx?|docx?|pptx?)$/i.test(path);
 received.push(binary?{path,binary:true,blob:new Blob([await entry.async('uint8array')])}:{path,binary:false,content:await entry.async('string')});}
 saveEditor();const p=DEFAULT();p.name=String(notebook?.name||file.name.replace(/\.zip$/i,''));p.files=received;p.cells=Array.isArray(notebook?.cells)?notebook.cells.filter(c=>c&&typeof c.code==='string'&&typeof c.language==='string').map(c=>({id:nid(),name:String(c.name||'').slice(0,120),code:c.code,language:c.language,output:''})):[];
 projects.push(p);await dbOp('readwrite',s=>s.put(p));await loadProject(p.id);notify('Đã nhập ZIP '+p.name,'ok');}
function resetPreview(){const f=$('nbPreview');f.srcdoc='';f.hidden=true;$('nbOutput').hidden=false;}
function appendOutput(t,error=false){resetPreview();$('nbOutput').textContent=String(t);$('nbOutput').classList.toggle('error',error);}
function setBusy(v,msg){busy=v;for(const n of ['nbRun','nbCheck','nbRunAll'])$(n).disabled=v;$('nbStop').disabled=!v;setStatus(msg||'Sẵn sàng');}
function isLocal(l){return l==='python'||l==='javascript';}
function localSandboxReady(){const f=$('nbSandbox');if(f.dataset.ready==='1'&&f.contentWindow)return Promise.resolve(f);return new Promise((resolve,reject)=>{let done=false;const timeout=setTimeout(()=>{if(!done){done=true;reject(Error('Không tải được môi trường sandbox'))}},15000);function loaded(){if(done)return;done=true;clearTimeout(timeout);f.dataset.ready='1';resolve(f);} f.addEventListener('load',loaded,{once:true});f.src='/ark-notebook-sandbox-v2.html?v=20261116';});}
async function serializedFiles(){const arr=[];for(const f of project.files){const bytes=f.binary?await f.blob.arrayBuffer():new TextEncoder().encode(f.content).buffer;arr.push({path:f.path,bytes});}return arr;}
function resultListener(e){if(e.source!==$('nbSandbox').contentWindow||e.data?.type!=='ARK_NOTEBOOK_RESULT_V2'||e.data.id!==pending?.id)return;
 const d=e.data;if(d.step==='loading'){setStatus(d.message||'Đang tải runtime…');return;}
 if(d.step==='done'){const p=pending;pending=null;window.removeEventListener('message',resultListener);p.resolve(d);}}
async function localExec(lang,code,check=false){const id=++seq;const iframe=await localSandboxReady();const files=await serializedFiles();return new Promise((resolve,reject)=>{pending={id,resolve,reject};window.addEventListener('message',resultListener);iframe.contentWindow.postMessage({type:'ARK_NOTEBOOK_RUN_V2',id,language:lang,code,check,files,stdin:$('nbStdin').value},'*');});}
async function remoteExec(language,code,check){const controller=new AbortController();pending={id:++seq,abort:controller};const allFiles=project.files.filter(f=>!f.binary).map(f=>({name:f.path,content:f.content}));const bFiles=project.files.filter(f=>f.binary);for(const f of bFiles){const bytes=new Uint8Array(await f.blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.slice(i,i+0x8000));allFiles.push({name:f.path,content:btoa(binary),encoding:'base64'});}
 let main=selection.type==='file'?selection.id:'__ark_cell__'+(FILE_EXT[language]||'.txt');if(selection.type==='cell')allFiles.unshift({name:main,content:code});const i=allFiles.findIndex(x=>x.name===main);if(i>0){const m=allFiles.splice(i,1)[0];allFiles.unshift(m);}if(i<0)allFiles.unshift({name:main,content:code});
 const r=await fetch('/api/admin/notebook-run',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-ark-notebook':'1'},body:JSON.stringify({language,main,files:allFiles,stdin:$('nbStdin').value,check}),signal:controller.signal});const d=await r.json().catch(()=>({error:'Server không trả JSON'}));if(!r.ok)throw Error(d.error||'HTTP '+r.status);return {text:[d.compile?.output?'BIÊN DỊCH:\n'+d.compile.output:'',d.run?.output?'CHẠY:\n'+d.run.output:'',d.run?.code!==undefined?'Exit: '+d.run.code:''].filter(Boolean).join('\n\n')||'(Không có đầu ra)',error:!!(d.compile?.code||d.run?.code)};}
function htmlPreview(code){resetPreview();$('nbPreview').hidden=false;$('nbOutput').hidden=true;const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; form-action \'none\'; base-uri \'none\';">';$('nbPreview').srcdoc=csp+code;return {text:'Đã mở xem trước HTML (sandbox).',error:false,preview:true};}
async function execute({check=false,runAll=false}={}){if(busy)return;saveEditor();markDirty();setBusy(true,check?'Đang kiểm tra…':runAll?'Đang chạy các cell…':'Đang chạy…');jobBegin(check?'Đang kiểm tra code…':runAll?'Đang chạy các cell…':'Đang chạy code…');const start=Date.now();const signalId=++seq;
 try{let jobs=[];if(runAll){jobs=project.cells.filter(c=>c.language!=='markdown').map((c,i)=>({obj:c,name:c.name||'Cell '+(i+1),lang:c.language,code:c.code}));if(!jobs.length)throw Error('Dự án chưa có cell nào');}
 else if(selection.type==='cell'){const c=project.cells.find(x=>x.id===selection.id);jobs=[{obj:c,name:'Cell',lang:c.language,code:c.code}];}
 else{const f=project.files.find(x=>x.path===selection.id);if(!f||f.binary)throw Error('Chọn một file mã nguồn để chạy');jobs=[{obj:null,name:f.path,lang:langOf(f.path),code:f.content}];}
 let report=[];for(let i=0;i<jobs.length;i++){if(!busy)break;const job=jobs[i];setStatus((check?'Kiểm tra ':'Chạy ')+job.name+' ('+(i+1)+'/'+jobs.length+')');let result;
 if(job.lang==='json'){try{JSON.parse(job.code);result={text:'JSON hợp lệ',error:false};}catch(e){result={text:'Lỗi JSON: '+e.message,error:true};}}
 else if(job.lang==='html'){result=check?{text:'HTML được trình duyệt phân tích; cần kiểm tra thêm bằng trình duyệt.',error:false}:htmlPreview(job.code);}
 else if(job.lang==='css'||job.lang==='markdown'||job.lang==='yaml'||job.lang==='xml'){result={text:'Ngôn ngữ này là dữ liệu/markup, không phải chương trình thực thi. Hãy dùng xem trước hoặc công cụ lint chuyên biệt.',error:false};}
 else if(job.lang==='javascript'&&/(?:^|\n)\s*(?:import\s|export\s|const\s+\w+\s*=\s*require\()/m.test(job.code))result=await remoteExec(job.lang,job.code,check);
 else if(isLocal(job.lang))result=await localExec(job.lang,job.code,check);
 else result=await remoteExec(job.lang,job.code,check);
 const msg=String(result.text??'');if(job.obj){job.obj.output=msg;markDirty();}report.push(job.name+'\n'+msg);if(result.error){appendOutput(report.join('\n\n'),true);throw Error(job.name+' gặp lỗi; xem đầu ra');}
 if(!result.preview)appendOutput(report.join('\n\n'));}
 if(busy){setStatus('Hoàn tất · '+((Date.now()-start)/1000).toFixed(1)+'s');jobEnd('Đã hoàn thành '+jobs.length+' mục.','ok');}
 }catch(e){if(busy){appendOutput(($('nbOutput').textContent||'')+'\n'+String(e.message||e),true);setStatus('Có lỗi');jobEnd('Không hoàn thành: '+String(e.message||e),'err');}}
 finally{busy=false;pending=null;setBusy(false,$('nbStatus').textContent);refreshCellOutputs41();}}
function stop(){if(!busy)return;const p=pending;if(p?.abort)p.abort.abort();if(p?.reject)p.reject(Error('Đã dừng'));pending=null;window.removeEventListener('message',resultListener);const f=$('nbSandbox');f.src='about:blank';f.dataset.ready='';busy=false;setBusy(false,'Đã dừng');jobEnd('Đã dừng chương trình.','info');}
function initEditor(){const txt=$('nbCode');txt.addEventListener('input',()=>{saveEditor();markDirty();});if(!window.CodeMirror){notify('Không tải được CodeMirror: vẫn soạn thảo được bằng textarea, nhưng chưa có màu cú pháp.','warn');return;}
 cm=window.CodeMirror.fromTextArea(txt,{lineNumbers:true,mode:'text/x-python',theme:'default',indentUnit:4,tabSize:4,indentWithTabs:false,lineWrapping:false,viewportMargin:10,extraKeys:{'Ctrl-Enter':()=>execute(),'Cmd-Enter':()=>execute(),'Ctrl-S':()=>{saveEditor();saveNow();notify('Đã lưu dự án','ok');}}});cm.setSize('100%','100%');cm.on('change',()=>{if(suppressEditorChange)return;saveEditor();markDirty();});window.CodeMirror.modeURL='https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.21/mode/%N/%N.min.js';cm.setOption('maxHighlightLength',Infinity);}
/* ARK_COLAB_CELLS_V41: inline code/markdown cells, names and actions. */
let cellDeck41 = null;
let cellEditors41 = new Map();
let cellMenu41 = null;
let cellMenuId41 = null;
const cellIndex41 = id => project?.cells?.findIndex(c => c.id === id) ?? -1;
const cellById41 = id => project?.cells?.find(c => c.id === id);
const cellName41 = (c, i) => String(c.name || '').trim() || `Cell ${i+1}`;
function cellButton41(text, title, fn, cls = '') {
 const b = document.createElement('button'); b.type='button';b.textContent=text; b.title=title||text;
 if(cls)b.className=cls;b.addEventListener('click', e=>{e.preventDefault();e.stopPropagation();fn(e);});return b;
}
function codeLang41(){
 if(selection?.type==='cell'){
  const l=cellById41(selection.id)?.language;
  return l && l!=='markdown'?l:'python';
 }
 if(selection?.type==='file'){
  const l=langOf(selection.id);return l!=='text'&&l!=='markdown'?l:'python';
 }
 return 'python';
}
function addCell41(kind='code', afterId=null){
 if(!project)return;
 saveEditor();
 const language=kind==='markdown'?'markdown':codeLang41();
 const c={id:nid(),name:kind==='markdown'?'Văn bản mới':'Code mới',language,code:'',output:''};
 const index=afterId ? cellIndex41(afterId) : selection?.type==='cell'?cellIndex41(selection.id):-1;
 if(index>=0)project.cells.splice(index+1,0,c);else project.cells.push(c);
 markDirty();editActive('cell',c.id);
 requestAnimationFrame(()=>{
  const card=cellDeck41?.querySelector(`[data-cell-id="${CSS.escape(c.id)}"]`);
  card?.scrollIntoView({block:'nearest'});
  card?.querySelector('textarea')?.focus();
 });
}
function renameCell41(id){
 const c=cellById41(id);if(!c)return;
 const i=cellIndex41(id);
 ask('Đổi tên cell',cellName41(c,i), value=>{
  const name=String(value||'').trim();if(!name)return;
  c.name=name.slice(0,120);markDirty();renderTree();
 });
}
async function deleteCell41(id){
 const c=cellById41(id);if(!c)return;
 if(!await nbConfirm33('Xóa cell “'+cellName41(c,cellIndex41(id))+'”?'))return;
 const i=cellIndex41(id);project.cells.splice(i,1);
 markDirty();
 if(selection.type==='cell'&&selection.id===id){
  const next=project.cells[Math.min(i,project.cells.length-1)];
  if(next)editActive('cell',next.id);
  else{const file=project.files.find(f=>!f.binary);if(file)editActive('file',file.path);else{selection=null;renderTree();}}
 }else renderTree();
}
function moveCell41(id, step){
 const i=cellIndex41(id),dest=i+step;
 if(i<0||dest<0||dest>=project.cells.length)return;
 const [c]=project.cells.splice(i,1);project.cells.splice(dest,0,c);
 markDirty();renderTree();
}
function duplicateCell41(id){
 const c=cellById41(id);if(!c)return;
 const clone={...c,id:nid(),name:cellName41(c,cellIndex41(id))+' (bản sao)',output:''};
 project.cells.splice(cellIndex41(id)+1,0,clone);markDirty();editActive('cell',clone.id);
}
function setActiveCell41(id){
 if(!cellById41(id))return;
 selection={type:'cell',id};
 const c=cellById41(id),i=cellIndex41(id);
 $('nbDocName').textContent=cellName41(c,i);
 selectLang(c.language);
 document.querySelectorAll('#nbCells [data-cell-id]').forEach(el=>el.classList.toggle('selected',el.dataset.cellId===id));
 cellDeck41?.querySelectorAll('.ark41-cell').forEach(el=>el.classList.toggle('active',el.dataset.cellId===id));
}
function menuCell41(id,x,y){
 cellMenuId41=id;if(!cellMenu41)return;
 cellMenu41.replaceChildren();
 const c=cellById41(id);if(!c)return;
 const items=[
  ['Đổi tên',()=>renameCell41(id)],
  ['Thêm code bên dưới',()=>addCell41('code',id)],
  ['Thêm văn bản bên dưới',()=>addCell41('markdown',id)],
  ['Nhân bản',()=>duplicateCell41(id)],
  ['Di chuyển lên',()=>moveCell41(id,-1)],
  ['Di chuyển xuống',()=>moveCell41(id,1)],
  ['Xóa cell',()=>void deleteCell41(id)],
 ];
 for(const [name,action]of items){const b=cellButton41(name,name,()=>{cellMenu41.hidden=true;action();});if(name==='Xóa cell')b.classList.add('danger');cellMenu41.append(b);}
 cellMenu41.hidden=false;
 cellMenu41.style.left=Math.max(6,Math.min(x,innerWidth-235))+'px';
 cellMenu41.style.top=Math.max(6,Math.min(y,innerHeight-315))+'px';
}
function htmlIn41(raw){return esc(raw);}
function inlineMarkdown41(src){
 let s=htmlIn41(src);
 const spans=[];
 s=s.replace(/`([^`]+)`/g,(_,code)=>{const p='ARK41CODE'+spans.length+'TOKEN';spans.push('<code>'+code+'</code>');return p;});
 s=s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,label,url)=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+label+'</a>');
 s=s.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_\n]+)__/g,'<strong>$1</strong>');
 s=s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<em>$1</em>');
 for(let i=0;i<spans.length;i++)s=s.replace('ARK41CODE'+i+'TOKEN',spans[i]);
 return s;
}
function renderMarkdown41(src){
 const lines=String(src||'').replace(/\r\n?/g,'\n').split('\n');
 const out=[];let inCode=false,code=[],list=null;
 const endList=()=>{if(list){out.push('</'+list+'>');list=null;}};
 const endCode=()=>{if(inCode){out.push('<pre><code>'+esc(code.join('\n'))+'</code></pre>');inCode=false;code=[];}};
 for(const line of lines){
  if(/^\s*```/.test(line)){endList();if(inCode)endCode();else {inCode=true;code=[];}continue;}
  if(inCode){code.push(line);continue;}
  if(!line.trim()){endList();continue;}
  const heading=line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
  if(heading){endList();const n=heading[1].length;out.push('<h'+n+'>'+inlineMarkdown41(heading[2])+'</h'+n+'>');continue;}
  if(/^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)){endList();out.push('<hr>');continue;}
  const bullet=line.match(/^\s*[-*+]\s+(.+)$/),number=line.match(/^\s*\d+[.)]\s+(.+)$/);
  if(bullet||number){const type=bullet?'ul':'ol';if(list!==type){endList();out.push('<'+type+'>');list=type;}
   out.push('<li>'+inlineMarkdown41((bullet||number)[1])+'</li>');continue;}
  endList();if(/^\s*>\s?/.test(line))out.push('<blockquote>'+inlineMarkdown41(line.replace(/^\s*>\s?/,''))+'</blockquote>');
  else out.push('<p>'+inlineMarkdown41(line)+'</p>');
 }
 endList();endCode();return out.join('')||'<p class="muted">Văn bản trống</p>';
}
function changeCellLang41(c,id,language){
 if(language===c.language)return;
 c.language=language;c.output='';markDirty();renderTree();
}
function refreshCellOutputs41(){
 if(!cellDeck41||cellDeck41.hidden)return;
 for(const c of project.cells){
  const el=cellDeck41.querySelector(`[data-cell-id="${CSS.escape(c.id)}"]`);
  const out=el?.querySelector('.ark41-output');
  if(out){out.textContent=c.output||'';out.hidden=!String(c.output||'').trim();}
 }
}
function renderCells41(){
 const root=$('arkNotebookV2');if(!cellDeck41||!root||!project)return;
 const on=selection?.type==='cell';root.classList.toggle('ark41-cell-mode',on);cellDeck41.hidden=!on;
 if(!on)return;
 // Cell content is synchronized on every input; changing the view cannot discard edits.
 cellEditors41.clear();cellDeck41.replaceChildren();
 for(const [i,c]of project.cells.entries()){
  const card=document.createElement('section');card.className='ark41-cell'+(selection.id===c.id?' active':'');card.dataset.cellId=c.id;
  card.addEventListener('click',()=>setActiveCell41(c.id));
  card.addEventListener('contextmenu',e=>{e.preventDefault();menuCell41(c.id,e.clientX,e.clientY);});
  const head=document.createElement('div');head.className='ark41-cell-head';
  const title=cellButton41(cellName41(c,i), 'Đổi tên cell',()=>renameCell41(c.id),'ark41-cell-title');
  const lang=document.createElement('select');lang.setAttribute('aria-label','Ngôn ngữ hoặc loại cell');
  for(const l of ['markdown',...LANGS.filter(x=>x!=='markdown')])lang.add(new Option(l==='markdown'?'Văn bản (Markdown)':l,l));
  lang.value=c.language;lang.onchange=()=>changeCellLang41(c,c.id,lang.value);
  const run=cellButton41(c.language==='markdown'?'Xem':'▶ Chạy', 'Thực hiện cell này',()=>{
   if(c.language==='markdown'){toggleMarkdownPreview41(c.id,true);return;}
   setActiveCell41(c.id);void execute();
  },'ark41-run');
  const edit=cellButton41('Đổi tên','Đổi tên cell',()=>renameCell41(c.id));
  const up=cellButton41('↑','Lên',()=>moveCell41(c.id,-1));up.disabled=i===0;
  const down=cellButton41('↓','Xuống',()=>moveCell41(c.id,1));down.disabled=i===project.cells.length-1;
  const dots=cellButton41('⋯','Thao tác với cell',e=>{const r=e.currentTarget?.getBoundingClientRect?.()||card.getBoundingClientRect();menuCell41(c.id,r.left,r.bottom);});
  head.append(title,lang,run,edit,up,down,dots);card.append(head);
  const body=document.createElement('div');body.className='ark41-cell-body';
  const area=document.createElement('textarea');area.spellcheck=false;area.value=String(c.code||'');area.setAttribute('aria-label',c.language==='markdown'?'Nội dung văn bản':'Mã nguồn cell');
  area.className=c.language==='markdown'?'ark41-textarea':'ark41-codearea';
  body.append(area);
  if(c.language==='markdown'){
   const preview=document.createElement('div');preview.className='ark41-markdown-preview';preview.innerHTML=renderMarkdown41(c.code);
   body.append(preview);
   const showPreview=!!String(c.code||'').trim();
   area.hidden=showPreview;preview.hidden=!showPreview;
   preview.ondblclick=()=>toggleMarkdownPreview41(c.id,false);
   const switcher=cellButton41(showPreview?'Sửa văn bản':'Xem trước','Chuyển giữa văn bản và xem trước',()=>toggleMarkdownPreview41(c.id), 'ark41-preview-toggle');
   head.insertBefore(switcher,dots);
   area.addEventListener('input',()=>{c.code=area.value;markDirty();sizeCellArea41(area);});
   area.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();toggleMarkdownPreview41(c.id,true);}});
  }else{
   const out=document.createElement('pre');out.className='ark41-output';out.textContent=c.output||'';out.hidden=!String(c.output||'').trim();
   area.addEventListener('input',()=>{c.code=area.value;markDirty();sizeCellArea41(area);});
   area.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();setActiveCell41(c.id);void execute();}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const a=area.selectionStart,b=area.selectionEnd;area.setRangeText('    ',a,b,'end');area.dispatchEvent(new Event('input',{bubbles:true}));}
   });
   body.append(out);
  }
  card.append(body);
  const insertion=document.createElement('div');insertion.className='ark41-add-below';
  insertion.append(cellButton41('+ Code','Thêm cell Code bên dưới',()=>addCell41('code',c.id)),cellButton41('+ Văn bản','Thêm cell Markdown bên dưới',()=>addCell41('markdown',c.id)));
  card.append(insertion);cellDeck41.append(card);
  if(c.language!=='markdown' && window.CodeMirror){
   const ed=window.CodeMirror.fromTextArea(area,{
    lineNumbers:true,lineWrapping:true,mode:MIME[c.language]||'null',theme:'default',
    indentUnit:4,tabSize:4,indentWithTabs:false,viewportMargin:Infinity,
    extraKeys:{'Ctrl-Enter':()=>{setActiveCell41(c.id);void execute();},
      'Cmd-Enter':()=>{setActiveCell41(c.id);void execute();}}
   });
   ed.setSize('100%','auto');
   ed.on('change',()=>{c.code=ed.getValue();markDirty();});
   try{window.CodeMirror.autoLoadMode(ed,MODE[c.language]||'null');}catch(_){}
   cellEditors41.set(c.id,ed);
   requestAnimationFrame(()=>ed.refresh());
  }else sizeCellArea41(area);
 }
 if(!project.cells.length){const empty=document.createElement('div');empty.className='ark41-empty';empty.append(cellButton41('+ Code','Tạo cell Code',()=>addCell41('code')),cellButton41('+ Văn bản','Tạo cell Văn bản',()=>addCell41('markdown')));cellDeck41.append(empty);}
}
function sizeCellArea41(area){
 if(!area||area.hidden)return;
 area.style.height='auto';area.style.height=Math.min(Math.max(area.scrollHeight+4,92),1200)+'px';
}
function toggleMarkdownPreview41(id,force){
 const c=cellById41(id),card=cellDeck41?.querySelector(`[data-cell-id="${CSS.escape(id)}"]`);
 if(!c||!card||c.language!=='markdown')return;
 const area=card.querySelector('.ark41-textarea'),preview=card.querySelector('.ark41-markdown-preview');
 const show=typeof force==='boolean'?force:preview.hidden;
 if(show){c.code=area.value;preview.innerHTML=renderMarkdown41(c.code);area.hidden=true;preview.hidden=false;}
 else{area.hidden=false;preview.hidden=true;sizeCellArea41(area);area.focus();}
 const toggle=card.querySelector('.ark41-preview-toggle');if(toggle)toggle.textContent=show?'Sửa văn bản':'Xem trước';
}
function initCells41(){
 const root=$('arkNotebookV2'),work=root?.querySelector('.nb-workbench');if(!root||!work||cellDeck41)return;
 cellDeck41=document.createElement('div');cellDeck41.id='ark41Cells';cellDeck41.className='ark41-cell-deck';cellDeck41.hidden=true;
 const anchor=work.querySelector('.ark20-panes')||work.querySelector('.nb-editor-host');anchor?.before(cellDeck41);
 const top=$('nbAddCell');top.textContent='+ Code';
 const txt=cellButton41('+ Văn bản','Tạo cell Văn bản Markdown',()=>addCell41('markdown'));txt.id='ark41AddText';top.after(txt);
 const open=cellButton41('Notebook','Hiển thị tất cả cell',()=>{
  if(project?.cells?.length)editActive('cell',project.cells[0].id);
  else addCell41('code');
 });open.id='ark41OpenNotebook';top.before(open);
 cellMenu41=document.createElement('div');cellMenu41.id='ark41CellMenu';cellMenu41.className='ark41-menu';cellMenu41.setAttribute('role','menu');cellMenu41.hidden=true;document.body.append(cellMenu41);
 document.addEventListener('pointerdown',e=>{if(cellMenu41&&!cellMenu41.contains(e.target))cellMenu41.hidden=true;},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cellMenu41)cellMenu41.hidden=true;},true);
 $('nbCells')?.addEventListener('contextmenu',e=>{const row=e.target.closest('[data-cell-id]');if(row){e.preventDefault();menuCell41(row.dataset.cellId,e.clientX,e.clientY);}});
 renderCells41();
}

function bind(){ $('nbProject').onchange=e=>loadProject(e.target.value).then(()=>notify('Đã mở dự án '+project.name,'info')).catch(err=>notify(err.message,'err'));
 $('nbNewProject').onclick=()=>ask('Tên dự án mới','Dự án mới',createProject);
 $('nbRenameProject').onclick=()=>ask('Đổi tên dự án',project.name,async v=>{project.name=v;await saveNow();renderProjectOptions();notify('Đã đổi tên','ok');});
 $('nbDeleteProject').onclick=removeProject;
 $('nbNewFile').onclick=()=>{const language=$('nbLang').value||'python',ext=FILE_EXT[language]||'.txt',folder=project.currentFolder?project.currentFolder+'/':'';ask('Đường dẫn file '+language+' (ví dụ '+folder+'new_file'+ext+')',folder+'new_file'+ext,addFile);};
 $('nbNewFolder').onclick=()=>ask('Đường dẫn thư mục','src',addFolder);
 $('nbAddCell').onclick=addCell;$('nbRemove').onclick=removeSelected;
 $('nbUpload').onclick=()=>$('nbUploadFiles').click();$('nbUploadDir').onclick=()=>$('nbUploadFolder').click();
 $('nbUploadFiles').onchange=async e=>{const files=[...e.target.files];e.target.value='';try{const zip=files.filter(f=>/\.zip$/i.test(f.name));const notebooks=files.filter(f=>/\.ipynb$/i.test(f.name));const rest=files.filter(f=>!/\.(?:zip|ipynb)$/i.test(f.name));if(rest.length)await importFiles(rest);for(const f of zip)await importZip(f);for(const f of notebooks)await importIpynb(f);}catch(er){notify(er.message,'err');}};
 $('nbUploadFolder').onchange=async e=>{const files=[...e.target.files];e.target.value='';try{await importFiles(files);}catch(er){notify(er.message,'err');}};
 $('nbDownloadFile').onclick=()=>exportSelected().catch(e=>notify(e.message,'err'));$('nbExportProject').onclick=()=>exportProject().catch(e=>notify(e.message,'err'));$('nbExportIpynb').onclick=()=>exportIpynb().catch(e=>notify(e.message,'err'));
 $('nbLang').onchange=e=>scaffoldLanguage(e.target.value);
 $('nbRun').onclick=()=>execute();$('nbCheck').onclick=()=>execute({check:true});$('nbRunAll').onclick=()=>execute({runAll:true});$('nbStop').onclick=stop;
 $('nbSave').onclick=async()=>{try{saveEditor();await saveNow();notify('Đã lưu dự án vào trình duyệt','ok');}catch(e){notify('Lưu thất bại: '+e.message,'err');}};
 $('nbModalInput').onkeydown=e=>{if(e.key==='Escape')$('nbDialog').hidden=true;};bindExitActions();
}
async function fetchRuntimes(){try{const r=await fetch('/api/admin/notebook-run',{credentials:'same-origin'});if(!r.ok)throw Error('HTTP '+r.status);runtimeInfo=await r.json();for(const rt of runtimeInfo.languages||[]){if(![...$('nbLang').options].some(o=>o.value===rt.language))$('nbLang').add(new Option(rt.language+' ('+rt.version+')',rt.language));}$('nbRunnerInfo').textContent=runtimeInfo.configured?'Runner cách ly: '+runtimeInfo.languages.length+' runtime':'Chưa cấu hình runner: C/C++, Java, Go, Rust… chưa chạy được';}catch{$('nbRunnerInfo').textContent='Không truy cập được API runner';}}
async function boot(){if(!$('arkNotebookV2'))return;try{db=await openDB();projects=await dbOp('readonly',s=>s.getAll());if(!projects.length){const p=DEFAULT();p.name='Dự án đầu tiên';projects=[p];await dbOp('readwrite',s=>s.put(p));}
 for(const p of projects){if(!Number.isFinite(Number(p.revision))||Number(p.revision)<1)p.revision=1;if(!Number.isFinite(Number(p.exportedRevision)))p.exportedRevision=0;}for(const l of LANGS)$('nbLang').add(new Option(l,l));initEditor();bind();initCells41();await loadProject(projects.slice().sort((a,b)=>b.updated-a.updated)[0].id);fetchRuntimes();}catch(e){console.error(e);notify('Không khởi tạo được workspace: '+e.message,'err');}}
window.ARKNotebookV2=Object.freeze({activate:()=>{requestAnimationFrame(()=>cm?.refresh());},version:'ARK_NOTEBOOK_V2'});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
/* ARK_NOTEBOOK_BRIDGE_V7: add within existing notebook IIFE; preserves IndexedDB. */
(function(){
 if(window.ARKNotebookBridgeV7)return;
 const notifyChange=()=>{markDirty();renderTree();document.dispatchEvent(new Event('ark-nb-v7-changed'));};
 const safe=p=>typeof p==='string'&&p.length<400&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(s=>s&&s!=='.'&&s!=='..');
 const flush=()=>{try{saveEditor();}catch{}};
 const state=()=>{if(!project||!Array.isArray(project.files))throw Error('Dự án chưa sẵn sàng');return project;};
 function get(sync=true){if(sync)flush();const p=state();return {files:p.files.map(f=>({...f})),folders:[...(p.folders||[])],selection:selection?{...selection}:null};}
 function open(p){flush();if(!safe(p)||!state().files.some(f=>f.path===p))throw Error('Không tìm thấy file');editActive('file',p);}
 function rename(path,folder,name){flush();const p=state();if(!safe(path)||!safe(name)||name.includes('/'))throw Error('Tên file không hợp lệ');const dir=path.split('/');dir[dir.length-1]=name;const target=dir.join('/');if(target===path)return;
   const selectedBefore=selection?.type==='file'?selection.id:null;
   const affected=p.files.filter(f=>folder?f.path.startsWith(path+'/'):f.path===path);
   if(!folder&&!affected.length)throw Error('File không tồn tại');
   const newFiles=affected.map(f=>target+f.path.slice(path.length));
   if(newFiles.some((newPath,i)=>p.files.some(f=>!affected.includes(f)&&f.path===newPath)||newFiles.indexOf(newPath)!==i))throw Error('Trùng tên file');
   affected.forEach((f,i)=>f.path=newFiles[i]);
   if(folder)p.folders=(p.folders||[]).map(x=>x===path?target:x.startsWith(path+'/')?target+x.slice(path.length):x);
   notifyChange();if(selectedBefore && (folder?selectedBefore.startsWith(path+'/'):selectedBefore===path))editActive('file',folder?target+selectedBefore.slice(path.length):target);
 }
 function remove(path,folder){flush();const p=state();if(!safe(path))throw Error('Đường dẫn không hợp lệ');
   p.files=p.files.filter(f=>folder?!f.path.startsWith(path+'/'):f.path!==path);
   p.folders=(p.folders||[]).filter(f=>folder?f!==path&&!f.startsWith(path+'/'):true);
   if(!p.files.length)p.files.push({path:'main.py',content:'',binary:false});
   notifyChange();editActive('file',p.files[0].path);
 }
 async function add(upload,dir='') {flush();const p=state();if(dir&&!safe(dir))throw Error('Thư mục không hợp lệ');let files=[];const occupied=new Set(p.files.map(f=>f.path));
   for(const file of upload){const path=(dir?dir+'/':'')+String(file.webkitRelativePath||file.name||'').replace(/\\/g,'/');if(!safe(path)||occupied.has(path))throw Error('File trùng hoặc tên không hợp lệ: '+path);occupied.add(path);
     const ending=path.split('.').pop().toLowerCase();const text=/^(text\/|application\/(json|xml))/.test(file.type)||'py js jsx ts tsx mjs cjs html htm css json txt md csv tsv xml yaml yml c h cpp hpp cs java go rs php rb sh r sql toml svg'.split(' ').includes(ending);
     if(text)files.push({path,content:await file.text(),binary:false});
     else {const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Không thể đọc file'));r.readAsDataURL(file);});files.push({path,binary:true,content:'',data,mime:file.type||'application/octet-stream'});}
   }
   p.files.push(...files);if(!Array.isArray(p.folders))p.folders=[];
   for(const item of files){const bits=item.path.split('/');for(let i=1;i<bits.length;i++){const path=bits.slice(0,i).join('/');if(!p.folders.includes(path))p.folders.push(path);}}
   if(files.length)notifyChange();return files.length;
 }
 function resetForLanguage(language){
   flush();
   const p=state();

   if(busy){
     throw Error('Không thể đổi dự án khi đang chạy code.');
   }

   const template=ARK_TEMPLATES[language] || {
     entry:'main'+(FILE_EXT[language]||'.txt'),
     files:{}
   };

   const entry=template.entry;
   const source={...template.files};

   if(!Object.prototype.hasOwnProperty.call(source,entry)){
     source[entry]='';
   }

   const entries=Object.entries(source);

   if(!entries.length||
      entries.some(([path])=>!pathOK(path))){
     throw Error('Mẫu file không hợp lệ.');
   }

   const files=entries.map(([path,content])=>({
     path,
     content:String(content),
     binary:false
   }));

   const folders=new Set();

   for(const file of files){
     const bits=file.path.split('/');
     for(let i=1;i<bits.length;i++){
       folders.add(bits.slice(0,i).join('/'));
     }
   }

   p.files=files;
   p.folders=[...folders];
   p.currentFolder='';
   selection=null;

   markDirty();
   editActive('file',entry);
   notifyChange();

   return {entry,count:files.length};
 }

 window.ARKNotebookBridgeV7=Object.freeze({
   get,open,rename,remove,add,resetForLanguage
 });
})();

})();

