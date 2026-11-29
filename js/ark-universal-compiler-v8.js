/* ARK UNIVERSAL COMPILER V8 - same-origin Admin Notebook integration. */
(()=>{
'use strict';if(window.ARKUniversalCompilerV8)return;
const $=id=>document.getElementById(id);
const notify=(message,kind='info')=>{try{
  if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(message,kind);
  else if(window.ARKAdminToast)window.ARKAdminToast(message,kind);
  else console.info('[Compiler]',message);
}catch(e){console.warn(message,e);}};
let ready=false,busy=false,controller=null,runtimes=[],runtimeSelect=null,enabled=null,status=null;
const norm=v=>String(v||'').toLowerCase();
function getNotebook(){return window.ARKNotebookBridgeV7||null;}
function currentFiles(){
  const bridge=getNotebook();if(!bridge)throw Error('Thiếu ARKNotebookBridgeV7, cần cài Notebook V7 trước');
  const s=bridge.get();if(!Array.isArray(s.files)||!s.files.length)throw Error('Dự án không có file');
  const files=s.files.map(f=>{
    if(f.binary){const raw=String(f.data||f.content||'');const b64=raw.includes(',')?raw.slice(raw.indexOf(',')+1):raw;
      if(!b64)throw Error('Chưa đọc được nội dung của '+f.path);
      return {name:f.path,encoding:'base64',content:b64};
    }
    return {name:f.path,content:String(f.content||''),encoding:'utf8'};
  });
  return {files,entry:s.selection?.type==='file'?s.selection.id:undefined};
}
function inferLanguage(entry){
  const ext=String(entry||'').split('.').pop().toLowerCase();
  return runtimes.find(r=>r.extensions?.some(x=>x.toLowerCase()===ext))?.language||
    norm($('nbLang')?.value||'python');
}
function setStatus(message,error=false){if(status){status.textContent=message;status.dataset.error=error?'1':'0';}}
async function refresh(){
  if(!status)return;
  setStatus('Đang kiểm tra Cloudflare Container…');
  try{
    const r=await fetch('/api/admin/compiler-v2',{cache:'no-store',credentials:'same-origin',
      headers:{'x-google-id':sessionStorage.getItem('adm_gid')||''}});
    const j=await r.json().catch(()=>({error:'API không trả JSON'}));
    if(!r.ok||!j.ready)throw Error(j.error||'Compiler chưa sẵn sàng');
    runtimes=Array.isArray(j.runtimes)?j.runtimes:[];
    runtimeSelect.replaceChildren(new Option('Tự nhận diện theo file','auto'));
    for(const rt of runtimes){runtimeSelect.add(new Option(rt.name||rt.language,rt.language));}
    ready=true;setStatus('Cloudflare Container: '+runtimes.length+' ngôn ngữ đã khai báo');
  }catch(err){ready=false;setStatus('Chưa cấu hình: '+String(err.message||err),true);}
}
async function run(check){
  if(busy)return;
  if(!ready){notify('Chưa kết nối Cloudflare Container. Kiểm tra Service Binding và secret.','warn');return;}
  const out=$('nbOutput');if(!out){notify('Không tìm thấy bảng kết quả Notebook','err');return;}
  let state;try{state=currentFiles();}catch(e){notify(String(e.message||e),'err');return;}
  const language=runtimeSelect.value==='auto'?inferLanguage(state.entry||state.files[0].name):runtimeSelect.value;
  if(!runtimes.some(r=>r.language===language)){
    notify('Ngôn ngữ '+language+' chưa có trong registry. Bổ sung runtime trong compiler/worker.','warn');return;
  }
  busy=true;controller=new AbortController();
  out.hidden=false;out.textContent=check?'Đang kiểm tra cú pháp…':'Đang biên dịch/chạy trong Cloudflare Container…';
  setStatus(check?'Đang kiểm tra…':'Đang chạy…');
  notify(check?'Đang kiểm tra mã trong Container…':'Đang chạy dự án trên Cloudflare…','info');
  try{
    const response=await fetch('/api/admin/compiler-v2',{
      method:'POST',credentials:'same-origin',signal:controller.signal,
      headers:{'content-type':'application/json','X-ARK-Code-Run':'1','x-google-id':sessionStorage.getItem('adm_gid')||''},
      body:JSON.stringify({language,files:state.files,entry:state.entry,check,
        stdin:String($('nbStdin')?.value||'')})
    });
    const data=await response.json().catch(()=>({error:'Server trả dữ liệu không hợp lệ'}));
    if(!response.ok)throw Error(data.error||'HTTP '+response.status);
    const compile=data.compile,run=data.run;
    const lines=[];
    if(compile){lines.push('=== BIÊN DỊCH / KIỂM TRA ===',compile.output||'(Không có thông báo)', 'Exit code: '+compile.code);}
    if(run){lines.push('=== CHẠY ===',run.output||'(Chương trình không có đầu ra)', 'Exit code: '+run.code);}
    out.textContent=lines.join('\n')||'Không có kết quả';
    const ok=(!compile||compile.code===0)&&(!run||run.code===0);
    setStatus(ok?'Đã chạy/kiểm tra xong':'Có lỗi biên dịch hoặc thực thi',!ok);
    notify(ok?(check?'Kiểm tra cú pháp đạt':'Chạy xong trên Cloudflare'):'Chương trình có lỗi, xem bảng đầu ra',ok?'ok':'err');
  }catch(e){if(e.name==='AbortError'){
    setStatus('Đã ngắt chờ; job sẽ tự kết thúc theo giới hạn thời gian',true);
    notify('Đã ngắt chờ ở trình duyệt; lệnh trong Container có thể vẫn đang kết thúc','warn');
  }else{out.textContent='Lỗi Compiler: '+String(e.message||e);setStatus('Không thực thi được',true);notify(String(e.message||e),'err');}}
  finally{busy=false;controller=null;}
}
function build(){
  if($('arkUniversalPanel'))return;
  const notebook=$('arkNotebookV2');if(!notebook)return;
  const attach=$('nbRunnerInfo')?.parentElement||$('nbDocName')?.parentElement||notebook;
  const bar=document.createElement('div');bar.id='arkUniversalPanel';bar.setAttribute('role','group');bar.setAttribute('aria-label','Cloudflare Universal Compiler');
  const label=document.createElement('label');label.textContent='Ngôn ngữ';label.htmlFor='arkUniversalRuntime';
  runtimeSelect=document.createElement('select');runtimeSelect.id='arkUniversalRuntime';
  runtimeSelect.append(new Option('Tự nhận diện','auto'));
  enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=true;enabled.id='arkUcEnabled';
  const toggle=document.createElement('label');toggle.htmlFor=enabled.id;toggle.append(enabled,document.createTextNode('Dùng Cloudflare'));
  const runBtn=document.createElement('button');runBtn.type='button';runBtn.textContent='Chạy Cloudflare';runBtn.onclick=()=>void run(false);
  const checkBtn=document.createElement('button');checkBtn.type='button';checkBtn.textContent='Kiểm tra';checkBtn.onclick=()=>void run(true);
  const reload=document.createElement('button');reload.type='button';reload.textContent='↻ Runtime';reload.onclick=()=>void refresh();
  status=document.createElement('span');status.id='arkUcStatus';status.setAttribute('aria-live','polite');
  bar.append(label,runtimeSelect,toggle,runBtn,checkBtn,reload,status);
  attach.after(bar);
  // Capture first, before earlier notebook handlers; only when Cloudflare mode is explicitly enabled.
  document.addEventListener('click',e=>{
    if(window.ARKBrowserLocalV10||!enabled.checked||!e.isTrusted)return;
    const btn=e.target.closest?.('#nbRun,#nbCheck');
    if(!btn)return;
    // HTML preview is handled by the existing sandboxed preview renderer.
    if(btn.id==='nbRun'&&String(stateEntryExtension()).match(/^(html|htm)$/))return;
    e.preventDefault();e.stopImmediatePropagation();void run(btn.id==='nbCheck');
  },true);
  const stop=$('nbStop');
  if(stop)stop.addEventListener('click',()=>{if(controller)controller.abort();});
  void refresh();
}
function stateEntryExtension(){try{return getNotebook()?.get(false)?.selection?.id?.split('.').pop().toLowerCase()||'';}catch{return '';}}
let bootAttempts=0;
function boot(){if(!getNotebook()){if(bootAttempts++<50)setTimeout(boot,300);else console.warn('[ARK Universal] Chưa tải Notebook V7');return;}build();}
window.ARKUniversalCompilerV8={refresh:()=>refresh(),run,version:'V8'};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
