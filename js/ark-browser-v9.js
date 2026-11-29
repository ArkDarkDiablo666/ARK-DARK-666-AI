/* ARK_BROWSER_STUDIO_V9 - local multi-engine compiler, source never sent to a compiler API. */
const $=id=>document.getElementById(id);
const ASSET='/ark-browser-assets-v9/';
const view={files:new Map(),dirs:new Set(),selected:null,manifest:{},busy:false,task:null,engine:null,vm:null};
const EXTS={py:'python',js:'javascript',mjs:'javascript',cjs:'javascript',jsx:'javascript',ts:'typescript',tsx:'typescript',sql:'sql',c:'c',cpp:'cpp',cc:'cpp',cxx:'cpp',rs:'rust',go:'go',java:'java'};
const validate=p=>typeof p==='string'&&p.length<=380&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&x.length<140);
function normalize(path){return String(path||'').replace(/\\/g,'/').replace(/^\/+/, '');}
const names=()=>[...view.files.keys()].sort((a,b)=>a.localeCompare(b,'vi'));
function note(text,error=false){const n=$('v9Notice');n.textContent=String(text);n.className=error?'on err':'on';}
function state(text){$('v9State').textContent=text;}

/* ARK32_DIALOG: shared visual language with the ARK Admin modal. */
function ark32Dialog(title,initial,confirmMode=false){return new Promise(resolve=>{
 const overlay=document.createElement('div');overlay.className='ark32-dialog-overlay';
 const card=document.createElement('section');card.className='ark32-dialog';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
 const heading=document.createElement('h3');heading.textContent=title;
 const input=document.createElement('input');input.value=initial||'';input.type='text';input.hidden=!!confirmMode;
 const buttons=document.createElement('div');buttons.className='ark32-dialog-buttons';
 const no=document.createElement('button');no.type='button';no.textContent='Hủy';
 const yes=document.createElement('button');yes.type='button';yes.className='primary';yes.textContent=confirmMode?'Xác nhận':'Lưu';
 buttons.append(no,yes);card.append(heading,input,buttons);overlay.append(card);document.body.append(overlay);
 const previous=document.activeElement;let done=false;
 function finish(v){if(done)return;done=true;document.removeEventListener('keydown',key,true);overlay.remove();try{previous?.focus?.();}catch{}resolve(v);}
 function key(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(null);}else if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();finish(confirmMode?true:input.value);}}
 document.addEventListener('keydown',key,true);
 overlay.addEventListener('click',e=>{if(e.target===overlay)finish(null);});
 no.onclick=()=>finish(null);yes.onclick=()=>finish(confirmMode?true:input.value);
 if(confirmMode)yes.focus();else{input.focus();input.select();}
});}
const ark32Ask=(title,initial)=>ark32Dialog(title,initial,false);
const ark32Confirm=(title)=>ark32Dialog(title,'',true);

function selected(){syncEditor();return view.files.get(view.selected)||'';}
function syncEditor(){if(view.selected&&view.files.has(view.selected))view.files.set(view.selected,$('v9Editor').value);}
function select(path){syncEditor();view.selected=path;const content=view.files.get(path);$('v9Current').textContent=path||'Chưa chọn file';$('v9Editor').value=typeof content==='string'?content:'';const kind=EXTS[path?.split('.').pop()?.toLowerCase()]||'auto';$('v9Language').value=kind;render();}
function folderList(){const dirs=new Set(view.dirs);for(const p of view.files.keys()){const a=p.split('/');for(let i=1;i<a.length;i++)dirs.add(a.slice(0,i).join('/'));}return [...dirs].sort();}
function render(){const parent=$('v9Tree'),frag=document.createDocumentFragment();const entries=[...folderList().map(path=>({path,dir:true})),...names().map(path=>({path,dir:false}))].sort((a,b)=>a.path.localeCompare(b.path,'vi'));
 for(const item of entries){const btn=document.createElement('button');btn.type='button';btn.className='treeItem'+(view.selected===item.path?' on':'');btn.style.paddingLeft=(10+(item.path.split('/').length-1)*15)+'px';btn.textContent=(item.dir?'▸ ':'◈ ')+item.path.split('/').pop();btn.title=item.path;
 if(item.dir){btn.onclick=()=>{const first=names().find(p=>p.startsWith(item.path+'/'));if(first)select(first);};}
 else btn.onclick=()=>select(item.path);
 btn.oncontextmenu=e=>{e.preventDefault();const r=btn.getBoundingClientRect();menu(r.right+10,r.top,item);};frag.append(btn);}
 parent.replaceChildren(frag);$('v9FilesCount').textContent=view.files.size+' file · '+folderList().length+' thư mục';}
function ensure(path){const p=normalize(path);if(!validate(p))throw Error('Tên file/thư mục không hợp lệ: '+path);return p;}
function addFile(path,content='',overwrite=false){path=ensure(path);if(view.files.has(path)&&!overwrite)throw Error('Đã tồn tại: '+path);view.files.set(path,String(content));}
async function renameItem(item){const part=await ark32Ask('Đổi tên file hoặc thư mục',item.path.split('/').pop());if(part===null)return;const parent=item.path.split('/').slice(0,-1).join('/'),dest=ensure((parent?parent+'/':'')+part.trim());
 if(item.dir){if(dest===item.path||dest.startsWith(item.path+'/'))throw Error('Không thể di chuyển thư mục vào chính nó');const affected=[...view.files.keys()].filter(p=>p.startsWith(item.path+'/'));const remap=affected.map(p=>[p,dest+p.slice(item.path.length)]);if(remap.some(([a,b])=>view.files.has(b)&&!affected.includes(b)))throw Error('Trùng file đích');for(const [a] of remap)view.files.delete(a);for(const [a,b] of remap)view.files.set(b,viewRenameCache.get(a)||''); // replaced below
 const d=folderList();for(const p of d)if(p===item.path||p.startsWith(item.path+'/'))view.dirs.delete(p);
 for(const p of d)if(p===item.path||p.startsWith(item.path+'/'))view.dirs.add(dest+p.slice(item.path.length));
 if(view.selected?.startsWith(item.path+'/'))view.selected=dest+view.selected.slice(item.path.length);
 }else{if(view.files.has(dest)&&dest!==item.path)throw Error('File đích đã tồn tại');const content=view.files.get(item.path);view.files.delete(item.path);view.files.set(dest,content);if(view.selected===item.path)view.selected=dest;}
 select(view.selected||names()[0]);}
const viewRenameCache=new Map();
async function renameSafe(item){syncEditor();viewRenameCache.clear();for(const [p,v] of view.files)viewRenameCache.set(p,v);try{await renameItem(item);}finally{viewRenameCache.clear();}}
async function remove(item){syncEditor();if(!await ark32Confirm('Xóa '+item.path+' khỏi phiên hiện tại?'))return;
 if(item.dir){for(const p of [...view.files.keys()])if(p.startsWith(item.path+'/'))view.files.delete(p);for(const p of [...view.dirs])if(p===item.path||p.startsWith(item.path+'/'))view.dirs.delete(p);}else view.files.delete(item.path);
 if(!view.files.has(view.selected))view.selected=names()[0]||null;select(view.selected);}
function save(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),8000);}
async function download(item){syncEditor();if(!item.dir){save(new Blob([view.files.get(item.path)||''],{type:'text/plain;charset=utf-8'}),item.path.split('/').pop());return;}
 await exportZip(item.path+'/');}
/* ARK_PROJECT_PATHS_V18_20261117: paths for the standalone/embedded browser engines. */
function arkV18Virtual(item){return '/project/'+ensure(item.path);}
function arkV18Relative(current,target){
 const from=String(current||'').split('/').slice(0,-1),to=ensure(target).split('/');
 while(from.length&&to.length&&from[0]===to[0]){from.shift();to.shift();}
 return './'+[...from.map(()=> '..'),...to].join('/');
}
function arkV18PythonCode(item){
 const kit=window.ARKPathSnippetsV34;
 if(!kit)
   throw Error('Chưa nạp bộ lệnh đọc file V34');

 const mode=kit.lang(
   $('v9Language')?.value||language(),
   view.selected||item.path
 );

 return kit.code(mode,item.path,item.dir);
}
async function arkV18Clipboard(text){
 if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);return;}catch(_){}}
 const field=document.createElement('textarea');field.value=text;field.style.cssText='position:fixed;left:-9999px';document.body.append(field);field.select();
 const ok=document.execCommand('copy');field.remove();if(!ok)throw Error('Clipboard bị chặn. Hãy cấp quyền sao chép.');
}
function arkV18PathAction(kind,item){
 Promise.resolve().then(async()=>{
  const full=arkV18Virtual(item);
  if(kind==='copy'){await arkV18Clipboard(full);note('Đã sao chép đường dẫn '+full);return;}
  if(kind==='relative'){await arkV18Clipboard(item.path);note('Đã sao chép đường dẫn tương đối');return;}
  if(kind==='python'){await arkV18Clipboard(arkV18PythonCode(item));note('Đã sao chép lệnh đọc theo ngôn ngữ đang chọn');return;}
  if(kind==='insert'){
    const field=$('v9Editor');if(!field)throw Error('Không tìm thấy editor');
    const kit=window.ARKPathSnippetsV34;if(!kit)throw Error('Chưa nạp bộ lệnh đọc file V34');const value=kit.literal($('v9Language')?.value||language(),item.path,view.selected);
    field.focus();field.setRangeText(value,field.selectionStart,field.selectionEnd,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));note('Đã chèn đường dẫn vào code.');return;
  }
 }).catch(e=>note(String(e.message||e),true));
}

function menu(x,y,item){const m=$('v9Menu');m.replaceChildren();for(const [label,action] of [['Mở',()=>item.dir?select(names().find(p=>p.startsWith(item.path+'/'))):select(item.path)],['Đổi tên',()=>renameSafe(item)],['Xóa',()=>remove(item)],['Sao chép đường dẫn /project',()=>arkV18PathAction('copy',item)],
 ['Sao chép đường dẫn tương đối',()=>arkV18PathAction('relative',item)],
 ['Chèn đường dẫn vào code',()=>arkV18PathAction('insert',item)],
 [window.ARKPathSnippetsV34?.menuLabel(window.ARKPathSnippetsV34.lang($('v9Language')?.value||language(),view.selected||item.path),item.path)||'Sao chép lệnh đọc file',()=>arkV18PathAction('python',item)],
 ['Tải xuống',()=>download(item)]]){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>{m.hidden=true;try{action();}catch(e){note(e.message,true);}};m.append(b);}
 m.hidden=false;m.style.left=Math.max(0,Math.min(x,innerWidth-200))+'px';m.style.top=Math.max(0,Math.min(y,innerHeight-180))+'px';}
async function exportZip(prefix=''){syncEditor();let pkg;try{pkg=await import(ASSET+'modules/fflate.mjs');}catch(e){note('Thiếu fflate: '+e.message,true);return;}
 const items={};for(const [path,code] of view.files)if(!prefix||path.startsWith(prefix))items[path]=new TextEncoder().encode(code);
 if(!Object.keys(items).length){note('Không có file phù hợp để xuất ZIP',true);return;}
 const result=pkg.zipSync(items,{level:3});save(new Blob([result],{type:'application/zip'}),prefix?prefix.slice(0,-1).replace(/\//g,'_')+'.zip':'ark-browser-project.zip');note('Đã xuất ZIP với '+Object.keys(items).length+' file');}
async function importInput(files){syncEditor();let total=0;for(const file of files){if(file.size>2_000_000){note('Bỏ qua file quá lớn: '+file.name,true);continue;}const path=ensure(file.webkitRelativePath||file.name);if(view.files.has(path)){note('Bỏ qua file trùng: '+path,true);continue;}view.files.set(path,await file.text());total++;}
 if(total){select(view.selected||names()[0]);note('Đã nhập '+total+' file');}}
async function capabilities(){try{const r=await fetch(ASSET+'manifest.json',{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);view.manifest=await r.json();}catch(e){note('Không tải được manifest runtime: '+e.message,true);view.manifest={};}
 const panel=$('v9Caps'),caps=view.manifest.engines||{};panel.replaceChildren();for(const [k,label] of [['javascript','JavaScript / TypeScript'],['python','Python · Pyodide'],['sql','SQLite WASM'],['wasmoj','C/C++ · Rust · Go · Java'],['v86','Linux x86 · v86']]){
 const div=document.createElement('div');div.className='cap'+(caps[k]?'':' off');const b=document.createElement('b');b.textContent=label;const sub=document.createElement('small');sub.textContent=caps[k]?'Đã đóng gói local (chưa kiểm thử runtime trên máy này)':'Chưa khả dụng / cần cài assets';div.append(b,sub);panel.append(div);}
 if(!crossOriginIsolated&&caps.wasmoj)note('Trang chưa cross-origin isolated; WASM-OJ có thể không chạy. Kiểm tra _headers khi deploy.',true);
}
function infer(){const selectedExt=view.selected?.split('.').pop()?.toLowerCase();return EXTS[selectedExt]||'javascript';}
function language(){const s=$('v9Language').value;return s==='auto'?infer():s;}
let runner=null;
function stop(){if(runner){try{runner.terminate?.();runner.remove?.();}catch{}runner=null;}view.task=null;view.busy=false;state('Đã dừng');note('Đã dừng phiên ở phía trình duyệt; tác vụ WASM-OJ đang chạy có thể chưa được hủy hoàn toàn');}
async function workerRun(url,payload,module=false){const worker=new Worker(url,module?{type:'module'}:undefined);runner=worker;
 return await new Promise((resolve,reject)=>{const id=crypto.randomUUID();let finished=false;const timer=setTimeout(()=>{if(finished)return;finished=true;worker.terminate();reject(Error('Quá thời gian thực thi (25 giây)'));},25000);
 worker.onmessage=e=>{if(e.data?.id!==id||finished)return;finished=true;clearTimeout(timer);worker.terminate();resolve(e.data);};worker.onerror=e=>{if(finished)return;finished=true;clearTimeout(timer);worker.terminate();reject(Error(e.message||'Worker lỗi'));};worker.postMessage({...payload,id});});}
async function pyRun(check){const res=await workerRun(ASSET+'pyodide/ark-python-worker-v9.js',{files:Object.fromEntries(view.files),entry:view.selected,check,stdin:$('v9Stdin').value});if(!res.ok)throw Error(res.error||'Python lỗi');if(!check)ark32MergeFiles(res.updated);return res.output||'(Không có đầu ra)';}
async function sqlRun(check){const res=await workerRun(ASSET+'sqlite/ark-sql-worker-v9.mjs',{files:Object.fromEntries(view.files),entry:view.selected,check},true);if(!res.ok)throw Error(res.error||'SQL lỗi');return res.output||'(Truy vấn hoàn tất, không có dòng dữ liệu)';}
function ark32MergeFiles(updated){if(!updated||typeof updated!=='object')return;let changed=0;for(const [path,content] of Object.entries(updated)){if(!validate(path)||typeof content!=='string')continue;if(view.files.get(path)!==content){view.files.set(path,content);changed++;if(view.selected===path)$('v9Editor').value=content;}}if(changed){render();note('Đã đồng bộ '+changed+' file văn bản từ runtime. Hãy Xuất ZIP để lưu về máy.');}}
let buildInit=null;async function compileJS(check){if(!window.esbuild)throw Error('Thiếu esbuild-wasm. Chạy lại script cài V9');if(!buildInit)buildInit=window.esbuild.initialize({wasmURL:ASSET+'esbuild/esbuild.wasm',worker:true});await buildInit;
 const entry=view.selected;if(!entry)throw Error('Chưa chọn file');const codes=new Map(view.files);const posix=(base,req)=>{const joined=req.startsWith('/')?req.slice(1):[base,req].filter(Boolean).join('/');const result=[];for(const part of joined.split('/')){if(part==='..')result.pop();else if(part&&part!=='.')result.push(part);}return result.join('/');};
 const result=await window.esbuild.build({entryPoints:['/'+entry],bundle:true,write:false,platform:'browser',format:'iife',target:'es2020',logLevel:'silent',plugins:[{name:'ark-project',setup(build){build.onResolve({filter:/.*/},args=>{let path=posix(args.resolveDir.replace(/^\//,''),args.path);if(!codes.has(path))throw Error('Không tìm thấy module '+args.path+' (từ '+args.importer+')');return {path:'/'+path,namespace:'ark'};});build.onLoad({filter:/.*/,namespace:'ark'},args=>{const path=args.path.slice(1),ext=path.split('.').pop();return {contents:codes.get(path),resolveDir:'/'+path.split('/').slice(0,-1).join('/'),loader:({ts:'ts',tsx:'tsx',jsx:'jsx',json:'json',css:'css'})[ext]||'js'};});}}]});
 const output=result.outputFiles?.[0]?.text;if(!output)throw Error('esbuild không trả mã JS');if(check)return 'Cú pháp/đường dẫn module hợp lệ (esbuild). Không thực thi.';return executeJS(output);}
async function executeJS(source){const frame=document.createElement('iframe');frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');document.body.append(frame);runner=frame;
 // Both the frame and its nested worker have an opaque origin (no allow-same-origin).
 const workerSrc=String.raw`self.onmessage=async(e)=>{
 const lines=[],files=new Map(Object.entries(e.data.files||{}));
 const path=(p)=>{p=String(p||'').replace(/\\/g,'/').replace(/^\/project\//,'').replace(/^\.\//,'');if(!p||p.startsWith('/')||p.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('Đường dẫn dự án không hợp lệ: '+p);return p;};
 const arkFS=Object.freeze({
  readText(p){p=path(p);if(!files.has(p))throw Error('Không tìm thấy file: '+p);return files.get(p);},
  writeText(p,text){files.set(path(p),String(text));},
  readJSON(p){return JSON.parse(this.readText(p));},
  writeJSON(p,data){this.writeText(p,JSON.stringify(data,null,2));},
  exists(p){return files.has(path(p));},
  list(prefix=''){const q=prefix?path(prefix):'';return [...files.keys()].filter(p=>!q||p===q||p.startsWith(q+'/'));}
 });
 for(const level of ['log','warn','error','info'])console[level]=(...a)=>lines.push(a.map(x=>{try{return typeof x==='string'?x:JSON.stringify(x)}catch{return String(x)}}).join(' '));
 try{
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const value=await new AsyncFunction('arkFS',e.data.code)(arkFS);
  if(value!==undefined)lines.push(String(value));
  const updated={};for(const [p,v] of files)if(!Object.prototype.hasOwnProperty.call(e.data.files||{},p)||(e.data.files[p]!==v))updated[p]=v;
  self.postMessage({id:e.data.id,ok:true,output:lines.join('\n'),updated});
 }catch(err){self.postMessage({id:e.data.id,ok:false,error:String(err?.stack||err),output:lines.join('\n')});}
};`;
 const bootstrap='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\' blob:; worker-src blob:; connect-src \'none\'; img-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">'+
 '<script>const workerCode='+JSON.stringify(workerSrc)+';addEventListener("message",e=>{if(e.source!==parent||e.data?.type!=="exec")return;const w=new Worker(URL.createObjectURL(new Blob([workerCode],{type:"text/javascript"})));w.onmessage=x=>parent.postMessage({type:"ark-v9-result",...x.data},"*");w.postMessage(e.data);parent.postMessage({type:"ark-v9-ready",id:e.data.id},"*");});<\/script>';
 frame.srcdoc=bootstrap;const id=crypto.randomUUID();return await new Promise((resolve,reject)=>{let finished=false;
 const clean=()=>{window.removeEventListener('message',handler);clearTimeout(timer);frame.remove();if(runner===frame)runner=null;};
 const handler=e=>{if(e.source!==frame.contentWindow||e.data?.id!==id)return;if(e.data.type==='ark-v9-ready')return;if(e.data.type==='ark-v9-result'&&!finished){finished=true;clean();if(e.data.ok){ark32MergeFiles(e.data.updated);resolve(e.data.output||'(Không có đầu ra)');}else reject(Error((e.data.output||'')+'\n'+(e.data.error||'Lỗi JS')));}};
 const timer=setTimeout(()=>{if(finished)return;finished=true;clean();reject(Error('JavaScript quá thời gian (8 giây)'));},8000);window.addEventListener('message',handler);
 frame.addEventListener('load',()=>frame.contentWindow.postMessage({type:'exec',id,code:source,files:Object.fromEntries(view.files)},'*'),{once:true});});}
let ojEngine=null;async function ojRun(lang,check){if(!view.manifest.engines?.wasmoj)throw Error('WASM-OJ chưa khả dụng: toolchain lớn hoặc chưa build được.');if(!crossOriginIsolated)throw Error('WASM-OJ yêu cầu COOP/COEP. Trang phải mở trực tiếp và có _headers chính xác.');
 if(!ojEngine){const mod=await import(ASSET+'modules/wasm-oj.mjs');ojEngine=await mod.openEngine(ASSET+'toolchains/');}const files=Object.fromEntries(view.files);const entry=view.selected;if(!files[entry])throw Error('Chọn file nguồn trước khi biên dịch');
 const build=await ojEngine.compile({language:lang,target:'wasip1',optimization:'debug',entry,files});if(!build.artifact){throw Error('Biên dịch thất bại: '+JSON.stringify(build.diagnostics||build,null,2).slice(0,12000));}
 if(check)return 'Biên dịch hoàn tất.\n'+JSON.stringify(build.diagnostics||[],null,2);const res=await ojEngine.run(build.artifact,{stdin:$('v9Stdin').value||''});return [res.stdout||'',res.stderr||'','Exit: '+String(res.exitCode??res.code??'?')].filter(Boolean).join('\n');}
async function run(check=false){if(view.busy)return;syncEditor();if(!view.selected){note('Chưa chọn file','warn');return;}const lang=language(),engines=view.manifest.engines||{};
 if(['python','sql'].includes(lang)&&!engines[lang]){note('Runtime '+lang+' chưa được đóng gói',true);state('Chưa có runtime');return;}
 if(['javascript','typescript'].includes(lang)&&!engines.javascript){
   note('Runtime JS/TS chưa được đóng gói',true);
   state('Chưa có runtime');
   return;
 }
 if(['c','cpp','rust','go','java'].includes(lang)&&!engines.wasmoj){
   note('Chưa có compiler '+lang+'. Cần runner cách ly ARK_CODE_RUNNER_URL.',true);
   state('Chưa hỗ trợ');
   return;
 }
 const c=++view.taskId||1;view.task=c;view.busy=true;$('v9Out').textContent=check?'Đang kiểm tra…':'Đang chạy…';state('Đang chạy '+lang+'…');
 try{let result;if(lang==='python')result=await pyRun(check);else if(lang==='sql')result=await sqlRun(check);else if(['javascript','typescript'].includes(lang))result=await compileJS(check);else if(['c','cpp','rust','go','java'].includes(lang))result=await ojRun(lang,check);else throw Error('Không có engine thực thi cho '+lang);
 if(view.task!==c)return;$('v9Out').textContent=String(result);state('Hoàn tất');note('Đã '+(check?'kiểm tra':'chạy')+' thực tế qua '+lang);
 }catch(e){if(view.task===c){$('v9Out').textContent=String(e.stack||e);state('Lỗi');note(String(e.message||e),true);}}finally{if(view.task===c){view.busy=false;view.task=null;}}
}
async function bootVM(){if(!view.manifest.engines?.v86){note('v86 chưa được đóng gói',true);return;}const [bios,vga,iso]=[$('v9Bios').files[0],$('v9Vga').files[0],$('v9Iso').files[0]];if(!bios||!vga||!iso){note('Hãy chọn BIOS, VGA BIOS và ISO trước khi khởi động',true);return;}
 if(!window.V86){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=ASSET+'v86/libv86.js';s.onload=resolve;s.onerror=()=>reject(Error('Không tải được v86'));document.head.append(s);});}
 if(view.vm){try{view.vm.stop();}catch{}}
 view.vm=new window.V86({wasm_path:ASSET+'v86/v86.wasm',bios:{buffer:await bios.arrayBuffer()},vga_bios:{buffer:await vga.arrayBuffer()},cdrom:{buffer:await iso.arrayBuffer()},screen_container:$('v9V86Screen'),memory_size:128*1024*1024,vga_memory_size:8*1024*1024,autostart:true});note('Đã yêu cầu khởi động Linux giả lập (x86 32-bit)');}
function initUI(){
 $('v9Run').onclick=()=>run(false);$('v9Check').onclick=()=>run(true);$('v9Stop').onclick=stop;$('v9Save').onclick=()=>{syncEditor();note('Đã lưu trong phiên hiện tại. Dùng Xuất ZIP để lưu về máy.');};
 $('v9Import').onclick=()=>$('v9UploadFiles').click();$('v9ImportFolder').onclick=()=>$('v9UploadFolder').click();
 for(const id of ['v9UploadFiles','v9UploadFolder'])$(id).onchange=e=>{importInput(e.target.files).catch(e=>note(e.message,true));e.target.value='';};
 $('v9New').onclick=async()=>{const lng=language(),x=({python:'.py',javascript:'.js',typescript:'.ts',sql:'.sql',c:'.c',cpp:'.cpp',rust:'.rs',go:'.go',java:'.java'})[lng]||'.txt';const p=await ark32Ask('Tạo file '+lng+' (ví dụ main'+x+')','main'+x);if(p===null)return;try{addFile(p,'');select(ensure(p));}catch(e){note(e.message,true);}};
 $('v9NewDir').onclick=async()=>{const p=await ark32Ask('Tạo thư mục mới','src');if(p===null)return;try{view.dirs.add(ensure(p));render();}catch(e){note(e.message,true);}};
 $('v9Export').onclick=()=>exportZip();$('v9Reset').onclick=async()=>{if(!await ark32Confirm('Xóa file trong phiên Browser Compiler này? Không ảnh hưởng dữ liệu Admin.'))return;view.files.clear();view.dirs.clear();select(null);};
 $('v9ShowVM').onclick=()=>$('v9V86').hidden=!$('v9V86').hidden;$('v9Boot').onclick=()=>bootVM().catch(e=>note(e.message,true));
 $('v9Editor').addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();$('v9Editor').setRangeText('  ',$('v9Editor').selectionStart,$('v9Editor').selectionEnd,'end');}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run();}});
 document.addEventListener('click',e=>{if(!$('v9Menu').contains(e.target))$('v9Menu').hidden=true;});
 view.files.set('main.py','print("ARK AI Browser Compiler")\nprint(sum(range(1, 101)))\n');view.selected=null;select('main.py');}
function initChannel(){
 const session=new URLSearchParams(location.hash.slice(1)).get('session');
 if(!session||!/^[a-f\d-]{30,40}$/.test(session))return;
 const channel=new BroadcastChannel('ark-v9-'+session);
 let got=false;
 channel.onmessage=async e=>{
  if(e.data?.type!=='project'||got)return;
  got=true;
  const message=e.data;
  const data=message.data||{};
  try{
   // IMPORTANT: select() calls syncEditor() first. Without resetting selected,
   // the V9 default 'ARK AI Browser Compiler' code overwrites imported main.py.
   view.selected=null;
   view.files.clear();view.dirs.clear();
   for(const f of data.files||[])addFile(f.path,f.content);
   for(const p of data.folders||[])if(validate(p))view.dirs.add(p);
   const entry=view.files.has(data.entry)?data.entry:names()[0];
   select(entry);
   if(typeof message.stdin==='string')$('v9Stdin').value=message.stdin;
   channel.postMessage({type:'ack'});
   note('Đã nhận '+view.files.size+' file từ Notebook của Admin');
   if(message.inlineV39===true){
    // Invisible runner returns its real terminal output to the SAME Notebook.
    // Await manifest; otherwise V9 can falsely declare Python/SQL unavailable.
    await capabilities();
    await run(Boolean(message.check));
    const stateText=$('v9State')?.textContent||'';
    const output=$('v9Out')?.textContent||'';
    const notice=$('v9Notice')?.textContent||'';
    const ok=stateText==='Hoàn tất';
    const unsupported=stateText==='Chưa hỗ trợ'||stateText==='Chưa có runtime'||stateText==='Chưa có engine';
    channel.postMessage({type:'result-v39',ok,text:unsupported?(notice||stateText):(output||(ok?'(Không có đầu ra)':notice||stateText))});
    channel.close();
   }else{
    if(message.check!==undefined)setTimeout(()=>run(Boolean(message.check)),250);
    setTimeout(()=>channel.close(),1200);
   }
  }catch(err){
   note(String(err?.message||err),true);
   if(message.inlineV39===true){
    channel.postMessage({type:'result-v39',ok:false,text:String(err?.stack||err)});
    channel.close();
   }else setTimeout(()=>channel.close(),1000);
  }
 };
 const timer=setInterval(()=>{if(!got)channel.postMessage({type:'ready'});else clearInterval(timer);},400);
 setTimeout(()=>{clearInterval(timer);if(!got){channel.close();note('Không nhận được dự án từ Admin; có thể nhập file thủ công.');}},12000);
}
view.taskId=0;initUI();void capabilities();initChannel();

/* ARK_PATH_LANG_MENU_V34 */
