/* ARK BROWSER LOCAL COMPILER V39: single editor, same-page results. No tab, no visible second workspace. */
(() => {
  'use strict';
  if (window.ARKBrowserLocalV10) return;
  const $=id=>document.getElementById(id);
  const ROOT='/ark-browser-compiler-v9.html';
  const SUPPORTED=/^(ts|tsx|sql)$/;
  let pending=null;
  const notify=(message,kind='info')=>{
    try { if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(message,kind);
      else if(typeof window.ARKAdminToast==='function')window.ARKAdminToast(message,kind);
      else console[kind==='err'?'error':'info']('[ARK Browser V39]',message);
    } catch (_) {}
  };
  const status=s=>{const el=$('arkLocalCompilerStatus');if(el)el.textContent=s;const state=$('nbStatus');if(state)state.textContent=s;};
  function snapshot(){
    const api=window.ARKNotebookBridgeV7;
    if(!api?.get)throw Error('Notebook chưa sẵn sàng.');
    const data=api.get();
    if(!Array.isArray(data.files))throw Error('Không lấy được dữ liệu dự án.');
    const files=data.files.filter(f=>!f.binary).map(f=>({path:String(f.path||''),content:String(f.content||'')}));
    let entry=data.selection?.type==='file'?data.selection.id:null;
    if(data.selection?.type==='cell'){
      const language=$('nbLang')?.value||'python';
      const ext={python:'py',javascript:'js',typescript:'ts',sqlite3:'sql',sql:'sql',cpp:'cpp',c:'c',java:'java',go:'go',rust:'rs'}[language]||'txt';
      entry='__ark_cell_in_memory__.'+ext;
      const code=$('arkNotebookV2')?.querySelector('.CodeMirror')?.CodeMirror?.getValue?.()??$('nbCode')?.value??'';
      files.push({path:entry,content:String(code)});
    }
    if(!entry)entry=files[0]?.path;
    if(!files.length||!entry)throw Error('Chọn file hoặc cell mã nguồn để chạy.');
    if(files.length>150||JSON.stringify(files).length>3_000_000)throw Error('Dự án vượt 150 file hoặc 3 MB truyền runtime.');
    return {files,entry,folders:data.folders||[]};
  }
  function result(text,isError){
    const pre=$('nbOutput'),preview=$('nbPreview');
    if(preview){preview.hidden=true;try{preview.srcdoc='';}catch(_){}}
    if(pre){pre.hidden=false;pre.textContent=String(text||'(Không có đầu ra)');pre.classList.toggle('error',Boolean(isError));}
  }
  function markBusy(on){for(const id of ['nbRun','nbCheck','arkLocalCompilerBtn']){const button=$(id);if(button)button.disabled=on;}
    const stop=$('nbStop');if(stop)stop.disabled=!on;
  }
  function abort(){
    if(!pending)return;
    const task=pending;pending=null;try{task.channel.close();}catch(_){}
    try{task.frame.remove();}catch(_){}
    clearTimeout(task.timer);markBusy(false);status('Đã dừng chạy Browser WASM');result('Đã dừng tác vụ.',false);
  }
  function launch(check=false){
    if(pending){status('Đang chạy, hãy dừng trước khi chạy lại.');return;}
    if(!('BroadcastChannel' in window)){result('Trình duyệt không hỗ trợ BroadcastChannel.',true);return;}
    let data;
    try{data=snapshot();}catch(e){result(String(e.message||e),true);status('Không thể chạy');return;}
    const id=crypto.randomUUID(),channel=new BroadcastChannel('ark-v9-'+id),frame=document.createElement('iframe');
    frame.id='ark39HiddenCompiler';frame.title='ARK hidden execution runtime';frame.hidden=true;
    frame.setAttribute('aria-hidden','true');frame.style.cssText='display:none!important;width:0;height:0;border:0;';
    let sent=false;
    const task={channel,frame,timer:null};pending=task;
    const finish=(text,error)=>{
      if(pending!==task)return;
      pending=null;clearTimeout(task.timer);try{channel.close();}catch(_){}
      frame.remove();markBusy(false);
      const message=error?'Biên dịch/chạy lỗi':'Hoàn tất trong Workspace';
      result(text,error);status(message);
      if(error)notify('Không hoàn thành tác vụ; xem Kết quả / Xem trước bên dưới.','err');
    };
    channel.onmessage=e=>{
      const msg=e.data||{};
      if(msg.type==='ready'&&!sent){sent=true;channel.postMessage({type:'project',data,check:!!check,inlineV39:true,stdin:$('nbStdin')?.value||''});status('Đã gửi mã nguồn tới runtime ẩn…');}
      else if(msg.type==='ack')status('Đang '+(check?'kiểm tra':'chạy')+' trong Browser WASM…');
      else if(msg.type==='result-v39')finish(msg.text||msg.error||'(Không có đầu ra)',!msg.ok);
    };
    channel.onmessageerror=()=>finish('Lỗi kênh truyền runtime.',true);
    task.timer=setTimeout(()=>finish('Runtime không trả kết quả trong thời gian cho phép.',true),100000);
    markBusy(true);result('Đang '+(check?'kiểm tra':'chạy')+' mã nguồn…',false);
    status('Khởi tạo Browser WASM trong cùng workspace…');
    frame.src=ROOT+'?ark_unified=39#session='+encodeURIComponent(id);
    // Add only an invisible runtime iframe: no second editor, panel or tab.
    document.body.append(frame);
  }
  function selectedExtension(){
    try{const s=window.ARKNotebookBridgeV7?.get(false);if(s?.selection?.type==='file')return String(s.selection.id||'').split('.').pop().toLowerCase();
      if(s?.selection?.type==='cell'){const l=$('nbLang')?.value||'';return ({typescript:'ts',sqlite3:'sql',cpp:'cpp',rust:'rs'})[l]||l;}
    }catch(_){ }return '';
  }
  // Run normal Python/JavaScript/HTML/JSON in Notebook. Route only engines Notebook
  // does not execute locally to Browser V9, without showing the Browser interface.
  function intercept(event){
    const target=event.target instanceof Element?event.target.closest('#nbRun,#nbCheck,#nbStop'):null;
    if(!target||!$('arkNotebookV2')?.contains(target))return;
    if(target.id==='nbStop'&&pending){event.preventDefault();event.stopImmediatePropagation();abort();return;}
    if(!SUPPORTED.test(selectedExtension()))return;
    event.preventDefault();event.stopImmediatePropagation();launch(target.id==='nbCheck');
  }
  function boot(){
    const notebook=$('arkNotebookV2');if(!notebook)return false;
    if(window.ARKProjectRuntimeV94)return true;
    $('arkUniversalPanel')?.remove();$('nbV7Diag')?.remove();
    $('arkBrowserV9Button')?.remove();$('arkBrowserV9Use')?.closest('label')?.remove();
    let btn=$('arkLocalCompilerBtn');
    if(!btn){
      btn=document.createElement('button');btn.id='arkLocalCompilerBtn';btn.type='button';
      ($('nbCheck')?.parentElement||notebook).append(btn);
    }
    btn.textContent='▶ Chạy bằng Browser WASM';
    btn.title='Chạy file/cell đang chọn; kết quả hiển thị phía dưới code, không mở tab';
    if(btn.dataset.ark39!=='1'){btn.dataset.ark39='1';btn.addEventListener('click',()=>launch(false));}
    let label=$('arkLocalCompilerStatus');if(!label){label=document.createElement('span');label.id='arkLocalCompilerStatus';label.setAttribute('role','status');label.setAttribute('aria-live','polite');btn.after(label);}
    if(!label.textContent)label.textContent='Runtime ẩn · Kết quả phía dưới';
    const info=$('nbRunnerInfo');if(info)info.textContent='Notebook chạy trực tiếp Python/JavaScript; các runtime khác tùy assets được cài.';
    return true;
  }
  if(!window.ARKProjectRuntimeV94)window.addEventListener('click',intercept,true);
  // Set early to disable older popup bridge capture logic.
  window.ARKBrowserLocalV10=Object.freeze({launch,abort,version:'V39-single-workspace'});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
