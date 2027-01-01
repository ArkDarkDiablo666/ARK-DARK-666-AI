
/* ARK_NOTEBOOK_V2: multi-project, multi-file, cells, bounded executor; no eval on Admin origin. */
(() => {
'use strict';
if (window.ARKNotebookV2) return;
const $ = id => document.getElementById(id);
const EXT={py:'python',js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',html:'html',htm:'html',json:'json',css:'css',c:'c',h:'c',cpp:'cpp',cc:'cpp',hpp:'cpp',java:'java',go:'go',rs:'rust',cs:'csharp',php:'php',rb:'ruby',kt:'kotlin',swift:'swift',sh:'bash',bash:'bash',lua:'lua',r:'rscript',sql:'sqlite3',md:'markdown',yml:'yaml',yaml:'yaml',xml:'xml',dart:'dart',pl:'perl',ex:'elixir',exs:'elixir',hs:'haskell',scala:'scala',jl:'julia'};
const kit94=window.ARKProjectRuntimeV94;
Object.assign(EXT,kit94.extra);
const LANGS=['python','javascript','typescript','html','json','css','c','cpp','java','go','rust','csharp','php','ruby','kotlin','swift','bash','lua','rscript','sqlite3','dart','perl','elixir','haskell','scala','julia','markdown','yaml','xml'];
const MIME={python:'text/x-python',javascript:'text/javascript',typescript:'application/typescript',html:'text/html',json:'application/json',css:'text/css',c:'text/x-csrc',cpp:'text/x-c++src',java:'text/x-java',go:'text/x-go',rust:'text/x-rustsrc',csharp:'text/x-csharp',php:'application/x-httpd-php',ruby:'text/x-ruby',kotlin:'text/x-kotlin',swift:'text/x-swift',bash:'text/x-sh',lua:'text/x-lua',rscript:'text/x-rsrc',sqlite3:'text/x-sql',dart:'application/dart',perl:'text/x-perl',elixir:'text/x-elixir',haskell:'text/x-haskell',scala:'text/x-scala',julia:'text/x-julia',markdown:'text/x-markdown',yaml:'text/x-yaml',xml:'application/xml'};
const MODE={python:'python',javascript:'javascript',typescript:'javascript',html:'htmlmixed',json:'javascript',css:'css',c:'clike',cpp:'clike',java:'clike',go:'go',rust:'rust',csharp:'clike',php:'php',ruby:'ruby',kotlin:'clike',swift:'swift',bash:'shell',lua:'lua',rscript:'r',sqlite3:'sql',dart:'dart',perl:'perl',elixir:'elixir',haskell:'haskell',scala:'clike',julia:'julia',markdown:'markdown',yaml:'yaml',xml:'xml'};
const FILE_EXT={python:'.py',javascript:'.js',typescript:'.ts',html:'.html',json:'.json',css:'.css',c:'.c',cpp:'.cpp',java:'.java',go:'.go',rust:'.rs',csharp:'.cs',php:'.php',ruby:'.rb',kotlin:'.kt',swift:'.swift',bash:'.sh',lua:'.lua',rscript:'.r',sqlite3:'.sql',dart:'.dart',perl:'.pl',elixir:'.exs',haskell:'.hs',scala:'.scala',julia:'.jl',markdown:'.md',yaml:'.yml',xml:'.xml'};
for(const [ext,lang] of Object.entries(kit94.extra))if(!FILE_EXT[lang]&&lang!=='text')FILE_EXT[lang]='.'+ext;
Object.assign(FILE_EXT,{'csharp.net':'.cs',nasm64:'.asm',coffeescript:'.coffee',llvm_ir:'.ll',text:'.txt'});Object.assign(EXT,{coffee:'coffeescript',ll:'llvm_ir'});
for(const l of kit94.known)if(!LANGS.includes(l))LANGS.push(l);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nid=()=>globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const notify=(message,kind='info')=>{if(window.ARKToastSyncV33?.notify)return window.ARKToastSyncV33.notify(message,kind);if(window.ARKUIV71?.notify)return window.ARKUIV71.notify(message,kind);return window.ARKAdminToast?.(message,kind);};
const langOf=p=>EXT[String(p).split('.').pop()?.toLowerCase()]||'text';
function pathOK(p){return typeof p==='string'&&!!p.trim()&&!p.startsWith('/')&&!p.includes('\\')&&!p.includes('\0')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!/^(?:\.env|\.dev\.vars)$/i.test(p.split('/').at(-1));}
const DEFAULT = () => ({id:nid(),name:'Dự án mới',folders:[],files:[{path:'main.py',content:'print("Xin chào từ ARK Notebook!")\n',binary:false}],cells:[{id:nid(),language:'python',code:'print("Cell 1 sẵn sàng")\n',output:''}],updated:Date.now(),revision:1,exportedRevision:0});
let db,projects=[],project=null,selection={type:'file',id:'main.py'},cm=null,editorReady=false,busy=false,seq=0,pending=null,saveTimer=null,loadToken=0;
let runtimeInfo={configured:false,languages:[],choices:{}};
let executionEpoch=0, runtimeBusy=false;
const binaryBytes94=f=>kit94.bytes(f);
const binaryBlob94=f=>f.blob instanceof Blob?f.blob:new Blob([Uint8Array.from(atob(String(f.data||'').split(',',2)[1]||''),c=>c.charCodeAt(0))],{type:f.mime||'application/octet-stream'});
const fileLang94=f=>f?.language&&LANGS.includes(f.language)?f.language:langOf(f?.path||'');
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
 for(const f of p.files||[]){if(!pathOK(f.path))continue;folder.file(f.path,f.binary?binaryBlob94(f):f.content);}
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


/* ARK_NOTEBOOK_AUTO_SCAFFOLD_V98: explicit language switch with a scoped, confirmed delete. */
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
Object.assign(ARK_TEMPLATES,{"csharp.net": {"entry": "Program.cs", "files": {"Program.cs": "using System;\nclass Program { static void Main() { Console.WriteLine(\"Hello ARK AI!\"); } }\n"}}, "dart": {"entry": "main.dart", "files": {"main.dart": "void main() { print(\"Hello ARK AI!\"); }\n"}}, "perl": {"entry": "main.pl", "files": {"main.pl": "print \"Hello ARK AI!\\n\";\n"}}, "elixir": {"entry": "main.exs", "files": {"main.exs": "IO.puts(\"Hello ARK AI!\")\n"}}, "haskell": {"entry": "Main.hs", "files": {"Main.hs": "main = putStrLn \"Hello ARK AI!\"\n"}}, "scala": {"entry": "Main.scala", "files": {"Main.scala": "object Main extends App { println(\"Hello ARK AI!\") }\n"}}, "julia": {"entry": "main.jl", "files": {"main.jl": "println(\"Hello ARK AI!\")\n"}}, "powershell": {"entry": "main.ps1", "files": {"main.ps1": "Write-Output \"Hello ARK AI!\"\n"}}, "fortran": {"entry": "main.f90", "files": {"main.f90": "program main\n print *, \"Hello ARK AI!\"\nend program main\n"}}, "fsharp.net": {"entry": "Program.fs", "files": {"Program.fs": "printfn \"Hello ARK AI!\"\n"}}, "fsi": {"entry": "main.fsx", "files": {"main.fsx": "printfn \"Hello ARK AI!\"\n"}}, "basic.net": {"entry": "Program.vb", "files": {"Program.vb": "Module Program\n Sub Main()\n  System.Console.WriteLine(\"Hello ARK AI!\")\n End Sub\nEnd Module\n"}}, "zig": {"entry": "main.zig", "files": {"main.zig": "const std = @import(\"std\");\npub fn main() void { std.debug.print(\"Hello ARK AI!\\n\", .{}); }\n"}}, "nim": {"entry": "main.nim", "files": {"main.nim": "echo \"Hello ARK AI!\"\n"}}, "crystal": {"entry": "main.cr", "files": {"main.cr": "puts \"Hello ARK AI!\"\n"}}, "d": {"entry": "main.d", "files": {"main.d": "import std.stdio; void main() { writeln(\"Hello ARK AI!\"); }\n"}}, "clojure": {"entry": "main.clj", "files": {"main.clj": "(println \"Hello ARK AI!\")\n"}}, "ocaml": {"entry": "main.ml", "files": {"main.ml": "let () = print_endline \"Hello ARK AI!\"\n"}}, "pascal": {"entry": "main.pas", "files": {"main.pas": "program Hello; begin writeln('Hello ARK AI!'); end.\n"}}, "groovy": {"entry": "main.groovy", "files": {"main.groovy": "println \"Hello ARK AI!\"\n"}}, "racket": {"entry": "main.rkt", "files": {"main.rkt": "#lang racket\n(displayln \"Hello ARK AI!\")\n"}}, "raku": {"entry": "main.raku", "files": {"main.raku": "say \"Hello ARK AI!\";\n"}}, "awk": {"entry": "main.awk", "files": {"main.awk": "BEGIN { print \"Hello ARK AI!\" }\n"}}, "octave": {"entry": "main.m", "files": {"main.m": "disp(\"Hello ARK AI!\");\n"}}, "vlang": {"entry": "main.v", "files": {"main.v": "fn main() { println(\"Hello ARK AI!\") }\n"}}, "coffeescript": {"entry": "main.coffee", "files": {"main.coffee": "console.log \"Hello ARK AI!\"\n"}}});
/* V98: explicit language reset and independent file creation. */
let switching98=false,creating98=false;
// V99: use the existing shared renderer; never infer success from a DOM or file-count change.
function askNotebook99(message,options){
 if(window.ARKUIV71?.ask)return window.ARKUIV71.ask(message,options);
 if(typeof window.ARKAdminAsk==='function')return window.ARKAdminAsk(message,options);
 throw Error('Chưa tải hộp thoại chung của ARK.');
}
function beginNotebook99(message){return window.ARKUIV71?.notify?.(message,'run',0)||null;}
function finishNotebook99(handle,message,kind){if(typeof handle?.finish==='function')handle.finish(message,kind);else{handle?.close?.();notify(message,kind);}}
function mutationControls99(){
 const locked=busy||switching98||creating98;
 for(const id of ['nbLang','nbNewFileLang98','nbNewFile','nbNewProject','nbRenameProject','nbDeleteProject','nbNewFolder','nbAddCell','ark41AddText','nbUpload','nbUploadDir','nbProject','nbRun','nbCheck','nbRunAll','nbRunProjectV94','nbEntryV94','nbRuntimeEngineV94','nbRuntimeVersionV94','nbRemove','nbSave','nbExportProject','nbExportAll','nbCloseWorkspace']){const el=$(id);if(el)el.disabled=locked;}
}
function family98_guard99(){return switching98||creating98;}

function family98(l){return l==='csharp.net'?'csharp':l==='nasm64'?'nasm':l;}
function sourceFiles98(p,language){
 // Shared/ambiguous headers, assets and configuration are not part of a destructive language switch.
 if(['text','json','xml','yaml','markdown'].includes(language))return [];
 return p.files.filter(f=>!f.binary&&kit94.safe(f.path)&&!/\.h$/i.test(f.path)&&family98(fileLang94(f))===family98(language));
}
function pathConflict98(p,path,files=p.files){
 if(!kit94.safe(path)||!pathOK(path))throw Error('Đường dẫn file không hợp lệ: '+path);
 if(p.folders.some(x=>x===path||x.startsWith(path+'/'))||files.some(f=>f.path===path||f.path.startsWith(path+'/')||path.startsWith(f.path+'/')))throw Error('Đường dẫn trùng file/thư mục: '+path);
}
function planLanguage98(p,source,language){
 const old=fileLang94(source);const remove=sourceFiles98(p,old);const kept=p.files.filter(f=>!remove.includes(f));
 const template=ARK_TEMPLATES[language];const entry=template?.entry||'main'+(FILE_EXT[language]||'.txt');
 const desired={...(template?.files||{})};if(!Object.hasOwn(desired,entry))desired[entry]='';
 const added=[];const existing=kept.find(f=>f.path===entry);if(existing&&(existing.binary||family98(fileLang94(existing))!==family98(language)))throw Error('Entrypoint đã tồn tại với định dạng khác: '+entry);
 for(const [path,content] of Object.entries(desired)){
  const occupied=kept.find(f=>f.path===path);if(occupied){if(occupied.binary)throw Error('File mẫu trùng tệp nhị phân: '+path);continue;}
  pathConflict98(p,path,[...kept,...added]);
  const item={path,content,binary:false};if(path===entry)item.language=language;added.push(item);
 }
 return {old,remove,kept,added,entry};
}
async function scaffoldLanguage(language){
 if(!project||!selection||busy||switching98||creating98||!LANGS.includes(language)){notify('Không thể đổi ngôn ngữ lúc này.','warn');return;}
 const p=project,previous={...selection},source=previous.type==='file'?p.files.find(x=>x.path===previous.id):p.cells.find(x=>x.id===previous.id);
 if(!source||source.binary){if(source&&previous.type==='file')selectLang(fileLang94(source));notify('Hãy chọn file mã nguồn văn bản hoặc cell.','warn');return;}
 const old=previous.type==='cell'?source.language:fileLang94(source);selectLang(old);
 if(old===language)return;
 switching98=true;mutationControls99();let progress=null,changed=false;
 try{
  saveEditor();
  if(previous.type==='cell'||family98(old)===family98(language)){
   progress=beginNotebook99('Đang lưu ngôn ngữ…');source.language=language;changed=true;markDirty();selectLang(language);modeFor(language);renderTree();await saveNow();finishNotebook99(progress,'Đã đổi sang '+kit94.labels(language)+'; không xóa file.','ok');return;
  }
  const plan=planLanguage98(p,source,language),revision=rev(p),snapshot=plan.remove.map(f=>[f,f.path,f.content]);
  if(plan.remove.length){
   const names=plan.remove.map(f=>f.path).join('\n');
   if(!await nbConfirm33('Đổi '+kit94.labels(old)+' sang '+kit94.labels(language)+'? Sẽ xóa '+plan.remove.length+' file mã nguồn sau, không thể hoàn tác. Các ngôn ngữ khác, tài nguyên, cấu hình và cell được giữ nguyên.\n\n'+names,'Xóa và đổi ngôn ngữ')){notify('Đã hủy đổi ngôn ngữ. Không xóa file.','info');return;}
  }
  if(project!==p||busy||selection?.type!==previous.type||selection?.id!==previous.id||rev(p)!==revision)throw Error('Dự án hoặc lựa chọn đã thay đổi. Hãy thử lại.');
  saveEditor();
  const latest=planLanguage98(p,source,language);
  if(latest.remove.length!==snapshot.length||snapshot.some(([f,path,content],i)=>latest.remove[i]!==f||f.path!==path||f.content!==content))throw Error('File đã thay đổi trong lúc xác nhận. Chưa xóa dữ liệu.');
  progress=beginNotebook99('Đang lưu thay đổi ngôn ngữ…');changed=true;p.files=[...latest.kept,...latest.added];
  for(const f of latest.added){const parts=f.path.split('/');for(let i=1;i<parts.length;i++){const folder=parts.slice(0,i).join('/');if(!p.folders.includes(folder))p.folders.push(folder);}}
  if(p.ark94Entry&&!p.files.some(f=>f.path===p.ark94Entry))p.ark94Entry='';
  selection=null;markDirty();editActive('file',latest.entry);await saveNow();document.dispatchEvent(new Event('ark-nb-v7-changed'));
  finishNotebook99(progress,'Đã chuyển sang '+kit94.labels(language)+': xóa '+latest.remove.length+' file cũ, tạo '+latest.added.length+' file mới; giữ các ngôn ngữ khác.','ok');
 }catch(e){finishNotebook99(progress,(changed?'Chưa xác nhận lưu thay đổi vào trình duyệt. Hãy kiểm tra và lưu lại. ':'')+String(e.message||e),'err');}
 finally{switching98=false;mutationControls99();if(project&&selection){const f=selection.type==='file'?project.files.find(x=>x.path===selection.id):project.cells.find(x=>x.id===selection.id);if(f)selectLang(selection.type==='file'?fileLang94(f):f.language);}}
}
function fillNewFileLang98(){const el=$('nbNewFileLang98');if(!el)return;const value=el.value;el.replaceChildren(new Option('Tự nhận ngôn ngữ',''),...LANGS.map(l=>option94(l)));el.value=LANGS.includes(value)?value:'';}
async function createFile98(parent=''){
 if(!project||busy||switching98||creating98){notify('Dừng tác vụ trước khi tạo file.','warn');return false;}
 const p=project,language=$('nbNewFileLang98')?.value||'',ext=FILE_EXT[language]||'.txt';creating98=true;mutationControls99();let progress=null,changed=false;
 try{
  if(parent&&!kit94.safe(parent))throw Error('Thư mục không hợp lệ');
  const raw=await askNotebook99('Tên hoặc đường dẫn tương đối của file mới (ví dụ app.js, style.css, Main.java). Phần mở rộng quyết định ngôn ngữ; không xóa file đang mở.',{input:true,def:'new-file'+ext,ok:'Tạo',label:'Tạo file mới'+(parent?' trong '+parent:'')});
  if(raw===null||raw===false||raw===undefined){notify('Đã hủy tạo file.','info');return false;}
  if(project!==p||busy||switching98)throw Error('Dự án đã thay đổi hoặc đang chạy.');
  let name=String(raw).trim();if(!name)throw Error('Tên file không được để trống');
  if(language&&!name.split('/').at(-1).includes('.'))name+=ext;
  const path=(parent?parent+'/':'')+name;pathConflict98(p,path);saveEditor();
  const f={path,content:'',binary:false};if((language==='csharp.net'&&/\.cs$/i.test(path))||(language==='nasm64'&&/\.asm$/i.test(path)))f.language=language;
  progress=beginNotebook99('Đang lưu '+path+'…');changed=true;p.files.push(f);const parts=path.split('/');for(let i=1;i<parts.length;i++){const folder=parts.slice(0,i).join('/');if(!p.folders.includes(folder))p.folders.push(folder);}
  markDirty();if(!selection)editActive('file',path);else renderTree();await saveNow();finishNotebook99(progress,'Đã tạo '+path+' ('+kit94.labels(fileLang94(f))+'). File đang mở không bị thay đổi.','ok');document.dispatchEvent(new Event('ark-nb-v7-changed'));return path;
 }catch(e){finishNotebook99(progress,(changed?'Chưa xác nhận lưu file vào trình duyệt. Hãy kiểm tra và lưu lại: ':'Tạo file thất bại: ')+String(e.message||e),'err');return false;}
 finally{creating98=false;mutationControls99();}
}

const IDB_NAME='ark-notebook-v2';
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(IDB_NAME,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('projects'))r.result.createObjectStore('projects',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function dbOp(mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction('projects',mode);const store=t.objectStore('projects');const req=fn(store);t.oncomplete=()=>resolve(req?.result);t.onerror=()=>reject(t.error||Error('Lưu trữ trình duyệt gặp lỗi'));t.onabort=()=>reject(t.error||Error('Giao dịch lưu trữ đã bị hủy'));});}
async function saveNow(){if(!project)return;project.updated=Date.now();await dbOp('readwrite',s=>s.put(project));}
function markDirty(){if(project)project.revision=rev(project)+1;setExportState();clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveNow().catch(e=>notify('Không lưu được dự án: '+e.message,'err')),550);}
function setStatus(t){$('nbStatus').textContent=t;if(busy&&jobActive)window.ARKToastSyncV33?.update?.('ark-notebook-task',t);}
function selectLang(v){const s=$('nbLang');const old=s.value;if(![...s.options].some(x=>x.value===v)){const o=option94(v);s.add(o);}s.value=v;if(old!==v)document.dispatchEvent(new Event('ark-nb-language-changed'));}
function saveEditor(){if(!project||!selection)return;if(selection.type==='cell'&&$('arkNotebookV2')?.classList.contains('ark41-cell-mode'))return;const val=cm?cm.getValue():$('nbCode').value;
 if(selection.type==='file'){const f=project.files.find(x=>x.path===selection.id);if(f&&!f.binary)f.content=val;}
 else {const c=project.cells.find(x=>x.id===selection.id);if(c)c.code=val;}
}
function resetOutput(text=''){ $('nbOutput').textContent=text; $('nbPreview').hidden=true; $('nbOutput').hidden=false; $('nbPreview').srcdoc='';}
function contentOf(){return cm?cm.getValue():$('nbCode').value;}
function editorValue(v){if(cm){suppressEditorChange=true;try{cm.setValue(v);requestAnimationFrame(()=>cm?.refresh());}finally{suppressEditorChange=false;}}else $('nbCode').value=v;}
function modeFor(v){if(!cm)return;const m=MODE[v]||'null';const mime=MIME[v]||'null';cm.setOption('mode',mime);try{window.CodeMirror.autoLoadMode(cm,m);}catch{}}
function editActive(type,id){if(busy){notify('Dừng tác vụ trước khi chuyển file.','warn');return;}saveEditor();selection={type,id};let obj=type==='file'?project.files.find(x=>x.path===id):project.cells.find(x=>x.id===id);if(!obj)return;
 if(type==='file'&&obj.binary){editorValue('');$('nbCode').readOnly=true;cm?.setOption('readOnly',true);resetOutput('Tệp nhị phân: '+id+' — được lưu trong dự án, có thể tải xuống hoặc dùng trong Python.');}
 else {$('nbCode').readOnly=false;cm?.setOption('readOnly',false);editorValue(type==='file'?obj.content:obj.code);resetOutput(type==='cell'?obj.output||'':'');}
 $('nbDocName').textContent=type==='file'?id:cellName41(obj,project.cells.findIndex(x=>x.id===id));
 const language=type==='file'?fileLang94(obj):obj.language;selectLang(language);modeFor(language);renderTree();setStatus('Đã mở '+(type==='file'?'file':'cell'));}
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
function renderTree(){buildTree();renderCells41();syncRunner94();}
function renderProjectOptions(){const s=$('nbProject');s.textContent='';for(const p of projects.slice().sort((a,b)=>b.updated-a.updated)){const opt=new Option(p.name,p.id);s.add(opt);}s.value=project?.id||'';}
async function loadProject(id){if(busy||family98_guard99()){notify('Hãy dừng tác vụ trước khi đổi dự án.','warn');$('nbProject').value=project?.id||'';return;}resetSandbox94();saveEditor();if(project)await saveNow();const p=projects.find(x=>x.id===id);if(!p)return;project=p;const nextFile=project.files.find(x=>!x.binary)?.path||project.files[0]?.path||'';selection={type:'file',id:''};renderProjectOptions();renderTree();if(nextFile)editActive('file',nextFile);else if(project.cells.length)editActive('cell',project.cells[0].id);else{editorValue('');renderCells41();}setStatus('Dự án: '+project.name);}
/* ARK_V33_SINGLE_DIALOG */
function ask(title,defaultValue='',fn){
 const p=project;
 Promise.resolve().then(()=>askNotebook99(title,{input:true,def:defaultValue,ok:'Lưu',label:title}))
 .then(async value=>{
  if(value===null||value===false||value===undefined){notify('Đã hủy thao tác.','info');return;}
  if(project!==p||busy||family98_guard99())throw Error('Dự án hoặc trạng thái tác vụ đã thay đổi.');
  const name=String(value).trim();if(!name){notify('Không được để trống tên hoặc đường dẫn.','warn');return;}
  await fn(name);
 }).catch(e=>notify(String(e?.message||e),'err'));
}

async function nbConfirm33(message,label='Xóa'){
 try{return (await askNotebook99(message,{ok:label,danger:true,label:'Xác nhận xóa'}))===true;}
 catch(e){notify(String(e.message||e),'err');return false;}
}

async function createProject(name,silent=false){if(busy)throw Error('Hãy dừng tác vụ trước');saveEditor();if(project)await saveNow();const p=DEFAULT();p.name=name;projects.push(p);await dbOp('readwrite',s=>s.put(p));await loadProject(p.id);if(!silent)notify('Đã tạo dự án '+name,'ok');}
async function removeProject(){if(busy){notify('Hãy dừng tác vụ trước.','warn');return;}if(!project||!await nbConfirm33('Xóa dự án '+project.name+'? Thao tác không thể hoàn tác.'))return;const id=project.id;await dbOp('readwrite',s=>s.delete(id));projects=projects.filter(x=>x.id!==id);project=null;if(!projects.length){await createProject('Dự án mới',true);}else await loadProject(projects[0].id);notify('Đã xóa dự án','ok');}
async function addFile(path){if(busy)throw Error('Đang chạy dự án');if(!pathOK(path))throw Error('Đường dẫn file không hợp lệ');if(project.files.some(x=>x.path===path))throw Error('File đã tồn tại');project.files.push({path,content:'',binary:false});markDirty();editActive('file',path);notify('Đã tạo '+path,'ok');}
async function addFolder(p){if(busy||family98_guard99())throw Error('Đang chạy dự án');if(!pathOK(p))throw Error('Tên thư mục không hợp lệ');if(project.folders.includes(p)||project.files.some(f=>f.path===p||p.startsWith(f.path+'/')))throw Error('Thư mục trùng đường dẫn: '+p);project.folders.push(p);project.currentFolder=p;markDirty();renderTree();await saveNow();notify('Đã tạo thư mục '+p,'ok');}
function addCell(evt){if(evt?.preventDefault)evt.preventDefault();addCell41('code');}
async function removeSelected(){if(busy){notify('Dừng tác vụ trước khi xóa.','warn');return;}if(selection?.type==='cell'){await deleteCell41(selection.id);return;}if(!selection||!await nbConfirm33('Xóa file đang mở?'))return;
 if(selection.type==='file'){project.files=project.files.filter(x=>x.path!==selection.id);}else project.cells=project.cells.filter(x=>x.id!==selection.id);
 markDirty();const f=project.files.find(x=>!x.binary);const c=project.cells[0];if(f)editActive('file',f.path);else if(c)editActive('cell',c.id);else{selection=null;editorValue('');renderTree();}notify('Đã xóa mục đã chọn.','ok');}
async function importFiles(files){if(!files.length)return;saveEditor();let n=0;for(const file of files){let path=(file.webkitRelativePath||file.name).replace(/^\/+/, '');if(!pathOK(path)){notify('Bỏ qua tên file không an toàn: '+file.name,'warn');continue;}
 const current=project.files.find(x=>x.path===path);if(current&&!await nbConfirm33('Ghi đè file '+path+'?', 'Ghi đè'))continue;
 const binary=/\.(png|jpe?g|gif|webp|pdf|zip|ico|svgz|wasm|mp3|mp4|wav|ttf|otf|woff2?|xlsx?|docx?|pptx?|dat|bin)$/i.test(path) || (file.type&& !/text|json|javascript|xml|svg|csv|yaml|python/.test(file.type)&&!Object.hasOwn(EXT,path.split('.').pop().toLowerCase()));
 const entry=binary?{path,binary:true,blob:file}:{path,binary:false,content:await file.text()};
 if(current)Object.assign(current,entry);else project.files.push(entry);n++;}
 if(n){await saveNow();renderTree();notify('Đã nhập '+n+' file vào dự án','ok');}}
async function exportSelected(){saveEditor();await saveNow();let entry=selection.type==='file'?project.files.find(x=>x.path===selection.id):null;if(!entry){notify('Chọn file trong danh sách để tải','warn');return;}const data=entry.binary?binaryBlob94(entry):new Blob([entry.content],{type:'text/plain;charset=utf-8'});downloadBlob(data,entry.path.split('/').at(-1));notify('Đã yêu cầu tải file '+entry.path+'.','ok');}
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
function resetPreview(){const f=$('nbPreview');f.srcdoc='';f.hidden=true;$('nbOutput').hidden=false;const media=$('nbV11Media');if(media){media.hidden=true;media.replaceChildren();}}
function appendOutput(t,error=false){resetPreview();$('nbOutput').textContent=String(t);$('nbOutput').classList.toggle('error',error);}
function setBusy(v,msg){busy=v;mutationControls99();$('nbStop').disabled=!v;setStatus(msg||'Sẵn sàng');}
let cancelLoad94=null;
function resetSandbox94(){cancelLoad94?.();const f=$('nbSandbox');if(f){f.src='about:blank';f.dataset.ready='';}}
function still94(epoch){if(epoch!==executionEpoch||!busy)throw Error('Đã dừng tác vụ');}
function localSandboxReady(){const f=$('nbSandbox');if(f.dataset.ready==='1'&&f.contentWindow)return Promise.resolve(f);return new Promise((resolve,reject)=>{let done=false;const token=nid();const finish=err=>{if(done)return;done=true;clearTimeout(timeout);window.removeEventListener('message',ready);cancelLoad94=null;err?reject(err):resolve(f);};const timeout=setTimeout(()=>finish(Error('Không tải được môi trường sandbox')),15000);function ready(e){if(e.source===f.contentWindow&&e.data?.type==='ARK_NOTEBOOK_READY_V94'&&e.data.token===token){f.dataset.ready='1';finish();}}cancelLoad94=()=>finish(Error('Đã dừng tải sandbox'));window.addEventListener('message',ready);f.src='/ark-notebook-sandbox-v2.html?v=94&token='+encodeURIComponent(token);});}
async function serializedFiles94(){const arr=[];for(const f of project.files){if(!kit94.safe(f.path))continue;const bytes=await binaryBytes94(f);arr.push({path:f.path,bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});}return arr;}
function resultListener(e){if(e.source!==$('nbSandbox').contentWindow||e.data?.type!=='ARK_NOTEBOOK_RESULT_V2'||e.data.id!==pending?.id)return;const d=e.data;if(d.step==='loading'){setStatus(d.text||d.message||'Đang tải runtime…');return;}if(d.step==='done'){const p=pending;pending=null;clearTimeout(p.timer);window.removeEventListener('message',resultListener);p.resolve(d);}}
async function localExec(lang,code,check,entry,epoch){const iframe=await localSandboxReady();still94(epoch);const files=await serializedFiles94();still94(epoch);const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{if(pending?.id!==id)return;pending=null;window.removeEventListener('message',resultListener);resetSandbox94();reject(Error('Runtime quá thời gian'));},lang==='python'?135000:35000);pending={id,resolve,reject,timer};window.addEventListener('message',resultListener);iframe.contentWindow.postMessage({type:'ARK_NOTEBOOK_RUN_V2',id,language:lang,code,check,files,entry,stdin:$('nbStdin').value},'*');});}
async function sqlExec94(job,check,epoch){const worker=new Worker('/ark-browser-assets-v9/sqlite/ark-sql-worker-v9.mjs',{type:'module'}),id=++seq;return new Promise((resolve,reject)=>{const done=(e,r)=>{clearTimeout(timer);worker.terminate();if(pending?.id===id)pending=null;e?reject(e):resolve(r);};const timer=setTimeout(()=>done(Error('SQLite quá thời gian')),30000);pending={id,reject:e=>done(e)};worker.onmessage=e=>{if(e.data?.id!==id)return;done(null,{text:e.data.ok?e.data.output:e.data.error,error:!e.data.ok});};worker.onerror=e=>done(Error(e.message||'SQLite lỗi'));worker.postMessage({id,files:{[job.entry]:job.code},entry:job.entry,check});});}
const local94=new Set(['html','css','json','xml','markdown','yaml','text','python','javascript','typescript','sqlite3']);
const runnable94=l=>!['css','markdown','yaml','text','xml','json'].includes(l);
function runtimeFor94(job,engine){if(['html','css','json','xml','markdown','yaml','text'].includes(job.lang))return 'browser';if(engine==='runner')return 'runner';if(local94.has(job.lang))return 'browser';return 'runner';}
function current94(){if(!project)return null;const f=selection?.type==='file'?project.files.find(x=>x.path===selection.id):null;return f&&!f.binary?f:null;}
function syncRunner94(){const el=$('nbEntryV94');if(!el||!project)return;const prior=project.ark94Entry||'';const entries=project.files.filter(f=>!f.binary&&kit94.safe(f.path)&&runnable94(fileLang94(f))&&!/\.(?:h|hpp|hh|hxx|mli)$/i.test(f.path));const key=entries.map(f=>f.path+'\0'+fileLang94(f)).join('\n');if(el.dataset.key!==key){el.dataset.key=key;el.replaceChildren(new Option('Tự chọn theo file đang mở',''),...entries.map(f=>new Option(f.path+' · '+kit94.labels(fileLang94(f)),f.path)));}el.value=entries.some(f=>f.path===prior)?prior:'';const lang=fileLang94(project.files.find(f=>f.path===(el.value||kit94.pickEntry(project.files,current94()?.path))))||'text';const ver=$('nbRuntimeVersionV94'),versions=runtimeInfo.choices?.[lang]||[];const vk=lang+'|'+versions.join(',');if(ver.dataset.key!==vk){ver.dataset.key=vk;ver.replaceChildren(new Option('Phiên bản tự động',''),...versions.map(v=>new Option(v,v)));}ver.value=versions.includes(project.ark94Versions?.[lang])?project.ark94Versions[lang]:'';if($('nbRuntimeEngineV94'))$('nbRuntimeEngineV94').value=project.ark94Engine||'auto';const info=$('nbRuntimeStateV94');if(info){const available=runtimeInfo.available||[];info.textContent=(runtimeInfo.configured?'Runner: '+(runtimeInfo.languages||[]).length+' runtime đã phát hiện':'Runner chưa cấu hình')+' · '+kit94.labels(lang)+': '+(local94.has(lang)?'có engine trình duyệt':available.includes(lang)?'runner đã cài':'chưa xác nhận runtime')+' · '+entries.length+' entrypoint';const manifests=kit94.inspectProject97(project.files).manifests;if(manifests.length)info.textContent+=' · Manifest: '+[...new Set(manifests.map(x=>x.kind))].join(', ')+' (cần build/dependency riêng nếu có; runner V94 không tự cài).';}}
function option94(l){return new Option(kit94.labels(l),l);}
function installRunnerUI94(){if($('nbProjectRunBarV94'))return;const host=document.createElement('div');host.id='nbProjectRunBarV94';host.innerHTML='<label>Entrypoint dự án<select id="nbEntryV94" aria-label="File khởi động dự án"></select></label><label>Engine<select id="nbRuntimeEngineV94"><option value="auto">Tự động</option><option value="browser">Trình duyệt</option><option value="runner">Runner cách ly</option></select></label><label>Phiên bản runner<select id="nbRuntimeVersionV94"><option value="">Tự động</option></select></label><button type="button" id="nbRunProjectV94">Chạy dự án</button><button type="button" id="nbRefreshRuntimesV94">Kiểm tra runtime</button><button type="button" id="nbClosePreviewV94">Đóng preview</button><div id="nbRuntimeStateV94" role="status" aria-live="polite"></div>';$('arkNotebookV2').querySelector('.nb-docbar').after(host);$('nbRunProjectV94').onclick=()=>execute({projectMode:true});$('nbRefreshRuntimesV94').onclick=()=>fetchRuntimes(true);$('nbClosePreviewV94').onclick=()=>{if(busy){notify('Dừng tác vụ trước khi đóng preview.','warn');return;}resetPreview();notify('Đã đóng preview.','info');};$('nbEntryV94').onchange=e=>{if(!project||busy)return;project.ark94Entry=e.target.value;markDirty();syncRunner94();notify(e.target.value?'Entrypoint: '+e.target.value:'Tự chọn entrypoint','ok');};$('nbRuntimeEngineV94').onchange=e=>{if(!project||busy)return;project.ark94Engine=e.target.value;markDirty();syncRunner94();};$('nbRuntimeVersionV94').onchange=e=>{if(!project||busy)return;const f=project.files.find(x=>x.path===($('nbEntryV94').value||current94()?.path));const lang=fileLang94(f);project.ark94Versions={...project.ark94Versions,[lang]:e.target.value};markDirty();};syncRunner94();}
async function remoteExec94(job,check,epoch,projectMode){if(check)throw Error('Piston chỉ hỗ trợ biên dịch rồi chạy. Kiểm tra thuần túy không thực thi chương trình.');const selectedVersion=project.ark94Versions?.[job.lang]||'';const allFiles=[];for(const f of project.files){if(!kit94.safe(f.path))continue;if(f.binary){allFiles.push({name:f.path,content:kit94.b64(await binaryBytes94(f)),encoding:'base64'});}else allFiles.push({name:f.path,content:String(f.content??'')});}still94(epoch);if(job.obj&&allFiles.some(f=>f.name===job.entry))throw Error('Trùng đường dẫn cell nội bộ');if(!allFiles.some(f=>f.name===job.entry)){allFiles.unshift({name:job.entry,content:job.code});}if(allFiles.length>150||JSON.stringify(allFiles).length>15*1024*1024)throw Error('Dữ liệu truyền runner vượt giới hạn kỹ thuật (150 file / 15 MiB)');const controller=new AbortController(),id=++seq;pending={id,abort:controller};const r=await fetch('/api/admin/notebook-run',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-ark-notebook':'1'},body:JSON.stringify({language:job.lang,version:selectedVersion,main:job.entry,files:allFiles,stdin:$('nbStdin').value,check:false,project:projectMode}),signal:controller.signal});const d=await r.json().catch(()=>({error:'Server không trả JSON'}));if(pending?.id===id)pending=null;if(!r.ok)throw Error(d.error||'HTTP '+r.status);const fail=x=>x&&(x.code!==0||!!x.signal||(x.status&&!['OK','success'].includes(x.status)));const error=!!(fail(d.compile)||fail(d.run)||!d.run);return {text:[d.language+' '+d.version,d.compile?'BIÊN DỊCH · Exit: '+(d.compile.code??d.compile.signal??'?')+'\n'+d.compile.output:'',d.run?'CHẠY · Exit: '+(d.run.code??d.run.signal??'?')+'\n'+d.run.output:''].filter(Boolean).join('\n\n'),error};}
async function runJob94(job,check,epoch,projectMode){const lang=job.lang,engine=runtimeFor94(job,project.ark94Engine||'auto');if(lang==='json'){JSON.parse(job.code);return {text:'JSON hợp lệ'};}if(lang==='xml'){const doc=new DOMParser().parseFromString(job.code,'application/xml');if(doc.querySelector('parsererror'))throw Error(doc.querySelector('parsererror').textContent.slice(0,1000));return {text:'XML hợp lệ'};}
 if(lang==='html'){const built=await kit94.buildWeb(project.files,job.entry);still94(epoch);if(check)return {text:'Đã resolve/bundle tài nguyên cục bộ. Chưa thực thi HTML.'};resetPreview();const frame=$('nbPreview');frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.removeAttribute('src');frame.srcdoc=built.html;frame.hidden=false;$('nbOutput').hidden=true;return {text:'Đã mở preview dự án HTML/CSS/JS'+(built.warnings.length?' · '+built.warnings.join(' '):''),preview:true};}
 if(['css','markdown','yaml','text'].includes(lang))return {text:'Tệp dữ liệu/markup; chọn entrypoint chương trình hoặc HTML để chạy.',info:true};
 if(engine==='runner'){if(project.ark94Engine==='browser')throw Error('Ngôn ngữ này cần runner cách ly.');return remoteExec94(job,check,epoch,projectMode);}
 if(lang==='sqlite3')return sqlExec94(job,check,epoch);
 if(lang==='javascript'||lang==='typescript'){let code=job.code;if(projectMode||lang==='typescript'||/\b(?:import|export|require\s*\()/.test(code)){const m=kit94.mapFiles(project.files);if(job.obj&&m.has(job.entry))throw Error('Trùng đường dẫn cell nội bộ');if(!m.has(job.entry))m.set(job.entry,{path:job.entry,content:code});const built=await kit94.bundle(m,job.entry,'iife');still94(epoch);const js=built.find(x=>x.path.endsWith('.js'));if(!js)throw Error('Không có kết quả JavaScript');if(built.some(x=>x.path.endsWith('.css')))throw Error('Module CSS cần chạy với entrypoint HTML.');code=js.text;if(check)return {text:'Đã bundle JavaScript/TypeScript, không thực thi.'};}return localExec('javascript',code,check,job.entry,epoch);}
 if(lang==='python')return localExec(lang,job.code,check,job.entry,epoch);throw Error('Chưa có engine cho '+lang);}
async function execute({check=false,runAll=false,projectMode=false}={}){if(busy||!project||family98_guard99())return;saveEditor();const epoch=++executionEpoch;const owner=project.id;const start=Date.now();setBusy(true,check?'Đang kiểm tra…':'Đang chạy…');jobBegin(check?'Đang kiểm tra code…':'Đang chuẩn bị chạy…');try{let jobs=[];if(runAll){jobs=project.cells.filter(c=>c.language!=='markdown').map((c,i)=>({obj:c,name:c.name||'Cell '+(i+1),lang:c.language,code:c.code,entry:'__ark94_cell_'+i+(FILE_EXT[c.language]||'.txt')}));}else if(!projectMode&&selection?.type==='cell'){const c=project.cells.find(x=>x.id===selection.id);jobs=c?[{obj:c,name:'Cell',lang:c.language,code:c.code,entry:'__ark94_cell_'+String(c.id).replace(/[^a-z0-9]/gi,'').slice(0,24)+(FILE_EXT[c.language]||'.txt')}]:[];}else{let f=current94();if(projectMode){const entry=$('nbEntryV94').value||kit94.pickEntry(project.files,f?.path);f=project.files.find(x=>x.path===entry);}if(!f||f.binary)throw Error('Chọn file mã nguồn để chạy.');jobs=[{name:f.path,lang:fileLang94(f),code:f.content,entry:f.path}];}
 if(!jobs.length)throw Error('Không có mục để chạy.');const remote=jobs.filter(j=>runtimeFor94(j,project.ark94Engine||'auto')==='runner');if(remote.length&&!check){if(project.ark94Engine==='browser')throw Error('Chế độ trình duyệt không hỗ trợ ngôn ngữ này.');if(!runtimeInfo.configured)throw Error('Chưa cấu hình ARK_CODE_RUNNER_URL. Dùng Kiểm tra runtime sau khi cài Piston.');if(!await window.ARKUIV71?.ask('Gửi các tệp dự án hợp lệ đến runner cách ly đã cấu hình để biên dịch/chạy? Không gửi .env, khóa riêng hoặc thư mục hệ thống.',{ok:'Chạy'})){still94(epoch);jobEnd('Đã hủy, chưa gửi mã nguồn.','info');setStatus('Đã hủy');return;}still94(epoch);}
 resetPreview();if(projectMode)resetSandbox94();let report=[];let informational=false;for(const job of jobs){still94(epoch);if(project.id!==owner)throw Error('Dự án đã thay đổi');setStatus((check?'Kiểm tra ':'Chạy ')+job.name);const result=await runJob94(job,check,epoch,projectMode||(!job.obj&&['c','cpp','csharp','csharp.net','java','go','kotlin','swift'].includes(job.lang)));still94(epoch);const msg=String(result.text??'');if(job.obj){job.obj.output=msg;markDirty();}report.push(job.name+'\n'+msg);if(result.error){appendOutput(report.join('\n\n'),true);throw Error(job.name+' gặp lỗi; xem đầu ra');}informational=informational||!!result.info;if(!result.preview)appendOutput(report.join('\n\n'));}
 still94(epoch);setStatus('Hoàn tất · '+((Date.now()-start)/1000).toFixed(1)+'s');jobEnd(informational?'Đã hiển thị thông tin tệp.':'Đã hoàn thành '+jobs.length+' mục.',informational?'info':'ok');
 }catch(e){if(epoch===executionEpoch&&busy){appendOutput(($('nbOutput').textContent||'')+'\n'+String(e.message||e),true);setStatus('Có lỗi');jobEnd('Không hoàn thành: '+String(e.message||e),'err');}}
 finally{if(epoch===executionEpoch){pending=null;setBusy(false,$('nbStatus').textContent);refreshCellOutputs41();syncRunner94();}}}
function stop(){if(!busy){if(!$('nbPreview').hidden){resetPreview();notify('Đã đóng xem trước.','info');}return;}++executionEpoch;const p=pending;pending=null;if(p?.timer)clearTimeout(p.timer);if(p?.abort)p.abort.abort();if(p?.reject)p.reject(Error('Đã dừng'));window.removeEventListener('message',resultListener);resetSandbox94();resetPreview();setBusy(false,'Đã dừng');jobEnd('Đã dừng phía trình duyệt; runner từ xa sẽ tự hết thời gian nếu chưa ngắt.','info');}
function initEditor(){const txt=$('nbCode');txt.addEventListener('input',()=>{saveEditor();markDirty();});if(!window.CodeMirror){notify('Không tải được CodeMirror: vẫn soạn thảo được bằng textarea, nhưng chưa có màu cú pháp.','warn');return;}
 cm=window.CodeMirror.fromTextArea(txt,{lineNumbers:true,mode:'text/x-python',theme:'default',indentUnit:4,tabSize:4,indentWithTabs:false,lineWrapping:false,viewportMargin:10,extraKeys:{'Ctrl-Enter':()=>execute(),'Cmd-Enter':()=>execute(),'Ctrl-S':()=>{saveEditor();saveNow();notify('Đã lưu dự án','ok');}}});cm.setSize('100%','100%');cm.on('change',()=>{if(suppressEditorChange)return;saveEditor();markDirty();});window.CodeMirror.modeURL='https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.21/mode/%N/%N.min.js';cm.setOption('maxHighlightLength',10000);}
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
 if(!project||busy||family98_guard99())return;
 saveEditor();
 const language=kind==='markdown'?'markdown':codeLang41();
 const c={id:nid(),name:kind==='markdown'?'Văn bản mới':'Code mới',language,code:'',output:''};
 const index=afterId ? cellIndex41(afterId) : selection?.type==='cell'?cellIndex41(selection.id):-1;
 if(index>=0)project.cells.splice(index+1,0,c);else project.cells.push(c);
 markDirty();editActive('cell',c.id);
 saveNow().then(()=>notify('Đã tạo '+(kind==='markdown'?'cell văn bản':'cell code')+'.','ok')).catch(e=>notify('Chưa lưu được cell mới: '+String(e.message||e),'err'));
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
  for(const l of ['markdown',...LANGS.filter(x=>x!=='markdown')])lang.add(new Option(l==='markdown'?'Văn bản (Markdown)':kit94.labels(l),l));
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
 $('nbNewFile').onclick=()=>void createFile98(project?.currentFolder||'');
 $('nbNewFolder').onclick=()=>ask('Đường dẫn thư mục','src',addFolder);
 $('nbAddCell').onclick=addCell;$('nbRemove').onclick=removeSelected;
 $('nbUpload').onclick=()=>$('nbUploadFiles').click();$('nbUploadDir').onclick=()=>$('nbUploadFolder').click();
 $('nbUploadFiles').onchange=async e=>{const files=[...e.target.files];e.target.value='';try{const zip=files.filter(f=>/\.zip$/i.test(f.name));const notebooks=files.filter(f=>/\.ipynb$/i.test(f.name));const rest=files.filter(f=>!/\.(?:zip|ipynb)$/i.test(f.name));if(rest.length)await importFiles(rest);for(const f of zip)await importZip(f);for(const f of notebooks)await importIpynb(f);}catch(er){notify(er.message,'err');}};
 $('nbUploadFolder').onchange=async e=>{const files=[...e.target.files];e.target.value='';try{await importFiles(files);}catch(er){notify(er.message,'err');}};
 $('nbDownloadFile').onclick=()=>exportSelected().catch(e=>notify(e.message,'err'));$('nbExportProject').onclick=()=>exportProject().catch(e=>notify(e.message,'err'));$('nbExportIpynb').onclick=()=>exportIpynb().catch(e=>notify(e.message,'err'));
 $('nbLang').onchange=e=>void scaffoldLanguage(e.target.value);
 $('nbRun').onclick=()=>execute();$('nbCheck').onclick=()=>execute({check:true});$('nbRunAll').onclick=()=>execute({runAll:true});$('nbStop').onclick=stop;
 $('nbSave').onclick=async()=>{try{saveEditor();await saveNow();notify('Đã lưu dự án vào trình duyệt','ok');}catch(e){notify('Lưu thất bại: '+e.message,'err');}};
 $('nbModalInput').onkeydown=e=>{if(e.key==='Escape')$('nbDialog').hidden=true;};bindExitActions();
}
async function fetchRuntimes(manual=false){if(runtimeBusy)return;runtimeBusy=true;const btn=$('nbRefreshRuntimesV94');if(btn)btn.disabled=true;if(manual)notify('Đang kiểm tra runtime…','info');try{const r=await fetch('/api/admin/notebook-run',{credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'HTTP '+r.status);runtimeInfo=d;for(const rt of d.languages||[]){if(/^[a-z0-9_.+\-]{1,64}$/i.test(rt.language)&&![...$('nbLang').options].some(o=>o.value===rt.language)&&!Object.values(kit94.extra).includes(rt.language)&&!['c++','sql','node','js','ts'].includes(rt.language)){LANGS.push(rt.language);$('nbLang').add(option94(rt.language));}}for(const l of d.expected||[])if(!LANGS.includes(l)){LANGS.push(l);$('nbLang').add(option94(l));}for(const o of $('nbLang').options)o.textContent=kit94.labels(o.value);fillNewFileLang98(); $('nbRunnerInfo').textContent=d.configured?'Runner cách ly: '+d.languages.length+' runtime.':'Chưa cấu hình runner; HTML/JS/TS/Python/SQL chạy cục bộ.';syncRunner94();if(manual)notify(d.configured?'Đã kiểm tra '+d.languages.length+' runtime.':'Chưa cấu hình runner cách ly.','info');}catch(e){runtimeInfo={configured:false,languages:[],choices:{}};syncRunner94();$('nbRunnerInfo').textContent='Không truy cập được API runner: '+e.message;if(manual)notify(e.message,'err');}finally{runtimeBusy=false;if(btn)btn.disabled=false;}}
async function boot(){if(!$('arkNotebookV2'))return;try{db=await openDB();projects=await dbOp('readonly',s=>s.getAll());if(!projects.length){const p=DEFAULT();p.name='Dự án đầu tiên';projects=[p];await dbOp('readwrite',s=>s.put(p));}
 for(const p of projects){if(!Number.isFinite(Number(p.revision))||Number(p.revision)<1)p.revision=1;if(!Number.isFinite(Number(p.exportedRevision)))p.exportedRevision=0;}for(const l of LANGS)$('nbLang').add(option94(l));fillNewFileLang98();initEditor();bind();initCells41();installRunnerUI94();await loadProject(projects.slice().sort((a,b)=>b.updated-a.updated)[0].id);fetchRuntimes();}catch(e){console.error(e);notify('Không khởi tạo được workspace: '+e.message,'err');}}
window.ARKNotebookV2=Object.freeze({activate:()=>{requestAnimationFrame(()=>cm?.refresh());},execute,stop,version:'ARK_NOTEBOOK_V94'});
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
 function rename(path,folder,name){if(busy)throw Error('Đang chạy dự án');flush();const p=state();if(!safe(path)||!safe(name)||name.includes('/'))throw Error('Tên file không hợp lệ');const dir=path.split('/');dir[dir.length-1]=name;const target=dir.join('/');if(target===path)return;
   const selectedBefore=selection?.type==='file'?selection.id:null;
   const affected=p.files.filter(f=>folder?f.path.startsWith(path+'/'):f.path===path);
   if(!folder&&!affected.length)throw Error('File không tồn tại');
   const newFiles=affected.map(f=>target+f.path.slice(path.length));
   if(newFiles.some((newPath,i)=>p.files.some(f=>!affected.includes(f)&&f.path===newPath)||newFiles.indexOf(newPath)!==i))throw Error('Trùng tên file');
   affected.forEach((f,i)=>f.path=newFiles[i]);
   if(folder)p.folders=(p.folders||[]).map(x=>x===path?target:x.startsWith(path+'/')?target+x.slice(path.length):x);
   notifyChange();if(selectedBefore && (folder?selectedBefore.startsWith(path+'/'):selectedBefore===path))editActive('file',folder?target+selectedBefore.slice(path.length):target);
 }
 function remove(path,folder){if(busy)throw Error('Đang chạy dự án');flush();const p=state();if(!safe(path))throw Error('Đường dẫn không hợp lệ');
   p.files=p.files.filter(f=>folder?!f.path.startsWith(path+'/'):f.path!==path);
   p.folders=(p.folders||[]).filter(f=>folder?f!==path&&!f.startsWith(path+'/'):true);
   if(!p.files.length)p.files.push({path:'main.py',content:'',binary:false});
   notifyChange();editActive('file',p.files[0].path);
 }
 async function add(upload,dir='') {if(busy)throw Error('Đang chạy dự án');flush();const p=state();if(dir&&!safe(dir))throw Error('Thư mục không hợp lệ');let files=[];const occupied=new Set(p.files.map(f=>f.path));
   for(const file of upload){const path=(dir?dir+'/':'')+String(file.webkitRelativePath||file.name||'').replace(/\\/g,'/');if(!safe(path)||occupied.has(path))throw Error('File trùng hoặc tên không hợp lệ: '+path);occupied.add(path);
     const ending=path.split('.').pop().toLowerCase();const text=/^(text\/|application\/(json|xml))/.test(file.type)||Object.hasOwn(EXT,ending)||'txt csv tsv toml svg'.split(' ').includes(ending);
     if(text)files.push({path,content:await file.text(),binary:false});
     else {const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Không thể đọc file'));r.readAsDataURL(file);});files.push({path,binary:true,content:'',blob:file,data,mime:file.type||'application/octet-stream'});}
   }
   if(busy||p!==project)throw Error('Dự án đã thay đổi hoặc đang chạy');p.files.push(...files);if(!Array.isArray(p.folders))p.folders=[];
   for(const item of files){const bits=item.path.split('/');for(let i=1;i<bits.length;i++){const path=bits.slice(0,i).join('/');if(!p.folders.includes(path))p.folders.push(path);}}
   if(files.length)notifyChange();return files.length;
 }
 async function resetForLanguage(language){
   if(busy)throw Error('Dừng tác vụ trước khi đổi ngôn ngữ.');
   const p=state(),before=p.files.length;
   await scaffoldLanguage(language);
   return {entry:selection?.id,count:p.files.length-before};
 }

 window.ARKNotebookBridgeV7=Object.freeze({
   get,open,rename,remove,add,resetForLanguage,createFile98
 });
})();

})();

