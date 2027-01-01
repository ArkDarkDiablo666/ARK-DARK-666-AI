/* ARK_COMPLETION_TOAST_FIX_V2_20261114 */
/* ARK_COMPLETION_UI_V1 - optional Agent Loop for current ARK mode. Existing tabs remain unchanged. */
(() => {
  'use strict';
  if(window.ARKCompletionV1)return;
  const $=id=>document.getElementById(id);
  const modes={chat:'Chat',code:'Code',image:'Ảnh',ui:'UI / Figma',website:'Website',research:'Research',video:'Video (kế hoạch)',film:'Phim (kịch bản)',agent:'Agent (cần adapter)',voice:'Voice (cần adapter)',connections:'Kết nối (cần adapter)'};
  let job=null,history=[],driving=false,stopRequested=false,queuedContext=[];
  const auth=()=>{try{return localStorage.getItem('ptv_gid')||sessionStorage.getItem('adm_gid')||'';}catch{return '';}};
  const fmt=n=>new Intl.NumberFormat('vi-VN').format(Number(n)||0);
  const tell=(s,kind='info')=>{if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(s,kind);else if(typeof Toast!=='undefined'&&Toast?.notify)Toast.notify(s,kind==='err'?'err':kind);else console.info('[ARK Completion]',s);};
  const txt=(id,value)=>{const el=$(id);if(el)el.textContent=String(value??'');};
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const statusName={queued:'Chờ xử lý',running:'Đang chạy',passed:'Đã đạt kiểm tra có sẵn',needs_review:'Chờ kiểm thử thực tế',needs_external:'Cần xử lý chuyên biệt',blocked:'Dừng do giới hạn/lỗi',paused:'Tạm dừng xác thực',cancelled:'Đã hủy'};
  function modeFromTab(){
    const m=String(document.documentElement.dataset.mode||'').toLowerCase();
    if(Object.prototype.hasOwnProperty.call(modes,m))return m;
    const active=document.querySelector('#modesBox .mode.active')?.id||'';
    return ({mChat:'chat',mImage:'image',mVideo:'video',mCode:'code',mFilm:'film'})[active]||'chat';
  }
  const tpl=`<button id="arkClOpen" type="button" class="ark-cl-fab" aria-label="Mở Agent Loop"> <span aria-hidden="true">↻</span> Agent Loop</button>
    <section id="arkClPanel" class="ark-cl-panel" role="dialog" aria-modal="false" aria-labelledby="arkClTitle" hidden>
      <header class="ark-cl-head"><div><strong id="arkClTitle">ARK AI · Agent Loop</strong><p>Thực thi → đánh giá → sửa lại; giữ checkpoint trên D1 và không báo đạt khi chưa kiểm chứng.</p></div><button id="arkClClose" type="button" aria-label="Đóng bảng">×</button></header>
      <div class="ark-cl-form">
        <label>Chức năng<select id="arkClMode"></select></label>
        <label>Yêu cầu / tác vụ<textarea id="arkClPrompt" rows="4" placeholder="Mô tả đầu ra cụ thể, các chức năng bắt buộc…"></textarea></label>
        <label>Tiêu chí cần có (mỗi dòng một tiêu chí)<textarea id="arkClCriteria" rows="2" placeholder="README.md\nindex.html"></textarea></label>
        <div class="ark-cl-inline"><label>Lượt tối đa<input id="arkClLimit" type="number" min="1" max="12" value="5"></label>
        <label>Ngữ cảnh file (có lọc bí mật)<input type="file" multiple id="arkClDocs" accept=".txt,.md,.js,.ts,.jsx,.tsx,.html,.css,.json,.py,.sql"></label></div>
      </div>
      <div class="ark-cl-buttons"><button id="arkClStart" type="button" class="ark-cl-primary">Bắt đầu Agent Loop</button><button id="arkClContinue" type="button">Tiếp tục</button><button id="arkClCancel" type="button">Dừng</button><button id="arkClList" type="button">Lịch sử</button></div>
      <div class="ark-cl-status" role="status"><strong id="arkClState">Chưa có tác vụ</strong><span id="arkClCount"></span><div class="ark-cl-track"><div id="arkClBar"></div></div><p id="arkClFeedback"></p></div>
      <details class="ark-cl-more"><summary>Kết quả, lịch sử và tài liệu bàn giao</summary><pre id="arkClResults">Chưa có kết quả.</pre><div id="arkClHistory"></div></details>
      <div class="ark-cl-review"><label>Phản hồi hoặc bằng chứng kiểm thử<textarea id="arkClEvidence" rows="2" placeholder="Ghi rõ test PASS hoặc lỗi cần sửa…"></textarea></label>
      <div class="ark-cl-buttons"><button id="arkClRetry" type="button">Thử sửa tiếp với phản hồi</button><button id="arkClApprove" type="button">Xác nhận đã kiểm thử đạt</button><button id="arkClDownload" type="button">Tải ZIP + README</button></div></div>
      <small>Đang chạy trong tab trình duyệt; đóng trang sẽ dừng gửi request mới. Mở lại và bấm Tiếp tục để nối từ checkpoint D1. Không tự triển khai hoặc tự ghi DB.</small>
    </section>`;
  function mount(){
    if($('arkClPanel'))return;
    const wrapper=document.createElement('div');wrapper.id='arkCompletionV1';wrapper.innerHTML=tpl;
    document.body.append(wrapper);
    $('arkClMode').replaceChildren(...Object.entries(modes).map(([key,label])=>{const opt=document.createElement('option');opt.value=key;opt.textContent=label;return opt;}));
    $('arkClMode').value=modeFromTab();
    $('arkClOpen').addEventListener('click',()=>open());
    $('arkClClose').addEventListener('click',()=>{$('arkClPanel').hidden=true;});
    $('arkClStart').addEventListener('click',start);
    $('arkClContinue').addEventListener('click',continueJob);
    $('arkClCancel').addEventListener('click',cancel);
    $('arkClList').addEventListener('click',list);
    $('arkClDocs').addEventListener('change',readDocs);
    $('arkClRetry').addEventListener('click',retry);
    $('arkClApprove').addEventListener('click',approve);
    $('arkClDownload').addEventListener('click',downloadZip);
    const last=(()=>{try{return localStorage.getItem('ark_completion_last_v1')||'';}catch{return '';}})();
    if(last && auth())api({action:'status',id:last}).then(d=>{job=d.job;history=d.history||[];render();}).catch(()=>{});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('arkClPanel').hidden)$('arkClPanel').hidden=true;});
  }
  function open(){
    mount();$('arkClPanel').hidden=false;
    const mode=modeFromTab();
    if(!job)$('arkClMode').value=mode;
    if(!$('arkClPrompt').value.trim()){
      const current=mode==='film'?($('fScriptText')?.value||$('fIdea')?.value||''):
        mode==='image'?($('prompt')?.value||$('fPicIdea')?.value||''):
        $('prompt')?.value||'';
      $('arkClPrompt').value=String(current||'').slice(0,11000);
    }
    $('arkClPrompt').focus();
  }
  async function api(payload){
    const bearer=auth();if(!bearer)throw new Error('Bạn cần đăng nhập Google ở trang người dùng để sử dụng job D1.');
    const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),145000);
    try{
      const r=await fetch('/api/ark-completion',{method:'POST',headers:{'content-type':'application/json','x-google-id':bearer},body:JSON.stringify(payload),credentials:'same-origin',signal:ctrl.signal,cache:'no-store'});
      const j=await r.json().catch(()=>({error:'Response không phải JSON'}));
      if(!r.ok){const e=new Error(j.error||'HTTP '+r.status);e.status=r.status;throw e;}
      return j;
    } finally {clearTimeout(timeout);}
  }
  function finishProgressToast(id,message,kind){if(!window.ARKToastSyncV33?.settle?.(id,message,kind))tell(message,kind);}
  function render(){
    if(!$('arkClPanel'))return;
    const j=job;
    txt('arkClState',j?statusName[j.status]||j.status:'Chưa có tác vụ');
    txt('arkClCount',j?`Lượt ${fmt(j.attempts)}/${fmt(j.maxAttempts)} · ${modes[j.mode]||j.mode}`:'');
    $('arkClBar').style.width=j?`${Math.min(100,100*j.attempts/Math.max(j.maxAttempts,1))}%`:'0%';
    txt('arkClFeedback',j?.lastFeedback||'');
    const result=j?.result;
    txt('arkClResults',result?JSON.stringify(result,null,2).slice(0,65000):'Chưa có kết quả.');
    const h=$('arkClHistory');h.replaceChildren();
    for(const a of history.slice(0,15)) {const d=document.createElement('div');d.className='ark-cl-historyrow';d.textContent=`Lượt ${a.number}: ${a.status} · ${a.used_model||'model không rõ'} · ${a.duration_ms||0}ms · ${a.feedback||''}`;h.append(d);}
    const active=!!j&&['queued','running'].includes(j.status);
    $('arkClContinue').disabled=driving||!active;
    $('arkClCancel').disabled=!j||['passed','cancelled'].includes(j.status);
    $('arkClRetry').disabled=driving||!j||!['needs_review','paused','blocked','needs_external'].includes(j.status);
    $('arkClApprove').disabled=!j||j.status!=='needs_review'||!j.result;
    $('arkClDownload').disabled=!j||!j.result;
    $('arkClStart').disabled=driving;
  }
  function remember(id){try{localStorage.setItem('ark_completion_last_v1',id);}catch{}}
  async function readDocs(){
    try {
    queuedContext=[];
    const files=[...$('arkClDocs').files].slice(0,20);let bytes=0;
    for(const f of files){if(f.size>50000)continue;bytes+=f.size;if(bytes>160000)break;
      if(!/\.(txt|md|js|ts|jsx|tsx|html|css|json|py|sql)$/i.test(f.name))continue;
      const content=await f.text();if(/-----BEGIN .*PRIVATE KEY-----|\b(?:sk-proj-|sk_live_|ghp_|github_pat_)[A-Za-z0-9_-]{12,}/.test(content)) {tell(`Đã bỏ qua file có dấu hiệu bí mật: ${f.name}`,'warn');continue;}
      queuedContext.push({path:f.name,content});
    }
    tell(`Đã chọn ${queuedContext.length} file làm ngữ cảnh (chỉ lấy đoạn liên quan).`,'info');
    } catch(e) { queuedContext=[]; tell('Không đọc được file ngữ cảnh: '+(e?.message||e),'err'); }
  }
  async function start(){if(driving)return;
    tell('Đang khởi tạo job Agent Loop và lưu checkpoint…','info');
    try{
    const mode=$('arkClMode').value,prompt=$('arkClPrompt').value.trim();
    const requirements=$('arkClCriteria').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,15);
    const ret=await api({action:'start',mode,prompt,requirements,contextFiles:queuedContext,maxAttempts:Number($('arkClLimit').value)});
    job=ret.job;history=[];remember(job.id);render();
    tell('Đã tạo job '+job.mode+' · tối đa '+job.maxAttempts+' lượt.','ok');
    if(job.status==='needs_external'){tell('Chế độ cần adapter/ quyền riêng; không giả lập kết quả thành công.','warn');return;}
    await drive();
  }catch(e){tell('Không tạo được job: '+e.message,'err');} }
  async function continueJob(){if(!job)return;stopRequested=false;await drive();}
  async function drive(){if(driving||!job)return;driving=true;stopRequested=false;
    const taskId=`ark-completion-${job.id}`;
    let interrupted='';
    window.ARKToastSyncV33?.begin(taskId,`Agent Loop ${job.mode}: lượt ${job.attempts}/${job.maxAttempts} · đang chạy`);
    try {
      let polling=0;
      while(!stopRequested&&['queued','running'].includes(job?.status)){
        if(job.status==='running' && job.leaseUntil>Date.now()){
          await sleep(2000);
          try{await refreshJob();}catch(e){interrupted='Không đồng bộ được trạng thái: '+e.message;break;}
          if(++polling>=90){interrupted='Request chạy lâu. Job vẫn lưu trên D1; dùng Tiếp tục để kiểm tra lại.';break;}
          continue;
        }
        polling=0;
        txt('arkClFeedback',`Đang gọi AI lần ${job.attempts+1}/${job.maxAttempts}…`);
        try{const ret=await api({action:'step',id:job.id});job=ret.job;remember(job.id);}
        catch(e){if(e.status===409){await refreshJob();if(job?.status==='running'){await sleep(1500);continue;}}else if(e.status===401||e.status===403){interrupted='Phiên đăng nhập không hợp lệ. Đăng nhập lại rồi tiếp tục từ checkpoint.';break;}else{interrupted='API gặp lỗi: '+e.message;break;}}
        render();
        window.ARKToastSyncV33?.update?.(taskId,`Agent Loop ${job.mode}: lượt ${job.attempts}/${job.maxAttempts} · ${statusName[job.status]||job.status}`);
        if(job.status==='queued')await sleep(Math.min(10000,800+job.attempts*1200));
      }
      if(job?.status==='running') {try{await refreshJob();}catch{}}
      const s=job?.status||'blocked';
      finishProgressToast(taskId,interrupted || (stopRequested?'Đã yêu cầu dừng Agent Loop, tiến độ đã lưu.':`Agent Loop: ${statusName[s]||s} · ${job?.attempts||0}/${job?.maxAttempts||0} lượt`),interrupted||stopRequested?'warn':s==='passed'?'ok':s==='blocked'?'err':'warn');
    }catch(e){const message='Agent Loop gặp lỗi: '+(e?.message||e);txt('arkClFeedback',message);finishProgressToast(taskId,message,'err');
    }finally{driving=false;render();}
  }
  async function refreshJob(){if(!job)return;const ret=await api({action:'status',id:job.id});job=ret.job;history=ret.history||[];render();}
  async function cancel(){if(!job)return;stopRequested=true;try{const ret=await api({action:'cancel',id:job.id});job=ret.job;render();tell('Đã gửi yêu cầu hủy, lượt API đang xử lý có thể kết thúc trước.','info');}catch(e){tell(e.message,'err');}}
  async function retry(){if(!job)return;try{
    const feedback=$('arkClEvidence').value.trim();
    const r=await api({action:'resume',id:job.id,feedback});job=r.job;render();await drive();
  }catch(e){tell('Chưa tiếp tục được: '+e.message,'warn');}}
  async function approve(){if(!job)return;const evidence=$('arkClEvidence').value.trim();if(evidence.length<10){tell('Hãy ghi kết quả kiểm thử cụ thể (ít nhất 10 ký tự).','warn');return;}
    const question='Bạn xác nhận đã tự chạy kiểm thử thực tế và kiểm tra sản phẩm?';
    const accepted=(typeof Toast!=='undefined' && typeof Toast.ask==='function') ? await Toast.ask(question,{ok:'Xác nhận'}) : (window.ARKUIV71 ? await window.ARKUIV71.ask(question,{ok:'Xác nhận'}) : false);
    if(!accepted)return;
    try{const r=await api({action:'approve',id:job.id,confirmed:true,evidence});job=r.job;render();tell('Đã ghi nhận bằng chứng nghiệm thu của người dùng.','ok');}catch(e){tell(e.message,'err');}
  }
  async function list(){try{
    const data=await api({action:'list'});const jobs=data.jobs||[];
    const h=$('arkClHistory');h.replaceChildren();
    for(const j of jobs){const b=document.createElement('button');b.type='button';b.className='ark-cl-job';b.textContent=`${new Date(j.createdAt).toLocaleString('vi-VN')}: ${j.mode} · ${j.status} · ${j.attempts}/${j.maxAttempts}`;
      b.addEventListener('click',async()=>{try{job=j;remember(j.id);await refreshJob();tell('Đã tải checkpoint job '+j.mode+'.','ok');}catch(e){tell('Không tải được checkpoint: '+(e?.message||e),'err');}});h.append(b);}
    if(!jobs.length)txt('arkClHistory','Chưa có job nào trong tài khoản.');$('arkClPanel').hidden=false;
    tell(jobs.length?`Đã tải lịch sử ${jobs.length} job.`:'Chưa có job nào trong tài khoản.','info');
  }catch(e){tell(e.message,'err');}}
  // Minimal ZIP STORE encoder; no scripts execute while exporting.
  const enc=new TextEncoder(); const tab=(()=>{const a=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;a[i]=c>>>0;}return a;})();
  const crc=bytes=>{let c=0xffffffff;for(const b of bytes)c=tab[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  function zip(items){const local=[],central=[];let at=0;for(const i of items){const name=enc.encode(i.path),data=enc.encode(String(i.text));
      if(name.length>65535||data.length>4000000||at>0xffffffff)throw new Error('ZIP vượt giới hạn');
      const a=new Uint8Array(30+name.length),av=new DataView(a.buffer),b=new Uint8Array(46+name.length),bv=new DataView(b.buffer),sum=crc(data);
      av.setUint32(0,0x04034b50,true);av.setUint16(4,20,true);av.setUint16(6,0x800,true);av.setUint32(14,sum,true);av.setUint32(18,data.length,true);av.setUint32(22,data.length,true);av.setUint16(26,name.length,true);a.set(name,30);
      bv.setUint32(0,0x02014b50,true);bv.setUint16(4,20,true);bv.setUint16(6,20,true);bv.setUint16(8,0x800,true);bv.setUint32(16,sum,true);bv.setUint32(20,data.length,true);bv.setUint32(24,data.length,true);bv.setUint16(28,name.length,true);bv.setUint32(42,at,true);b.set(name,46);
      local.push(a,data);central.push(b);at+=a.length+data.length;}
    const size=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),ed=new DataView(end.buffer);
    ed.setUint32(0,0x06054b50,true);if(items.length>65535)throw Error("ZIP có quá nhiều mục (cần ZIP64).");ed.setUint16(8,items.length,true);ed.setUint16(10,items.length,true);ed.setUint32(12,size,true);ed.setUint32(16,at,true);
    return new Blob([...local,...central,end],{type:'application/zip'});
  }
  function safePath(p){const path=String(p||'').replace(/\\/g,'/');return /^[\w\p{L}.\-()/ ]+(?:\/[\w\p{L}.\-()/ ]+)*$/u.test(path)&&!path.startsWith('/')&&!path.split('/').includes('..')&&!/(^|\/)(?:\.env|secrets?|credentials?|node_modules|\.git)(\/|$)/i.test(path);}
  function downloadZip(){if(!job||!job.result)return;
    try{const items=[];const r=job.result;
      const readme=`# ARK AI - gói kết quả Agent Loop\n\nJob: ${job.id}\nChế độ: ${job.mode}\nTrạng thái: ${job.status}\nSố lần gọi: ${job.attempts}\n\n## Lưu ý chất lượng\n- PASSED: chỉ đánh giá được những tiêu chí máy có thể kiểm tra.\n- NEEDS_REVIEW: chưa có bằng chứng build/E2E. Chạy test thực tế trước khi sử dụng.\n- Không tự deploy hoặc tự sửa database.\n- File SQL nếu có phải duyệt rồi chạy thủ công trên DB đúng.\n- Kết quả AI có thể sai; kiểm tra nguồn, bảo mật, quyền tác giả và dữ liệu nhạy cảm.\n\n## Tiêu chí đầu ra\n${(job.requirements||[]).map(x=>'- '+x).join('\n')||'Chưa khai báo.'}\n\n## Kiểm tra\n${JSON.stringify(job.quality||{},null,2)}\n`;
      items.push({path:'README.md',text:readme},{path:'result.json',text:JSON.stringify(r,null,2)});
      const files=Array.isArray(r.files)?r.files:[];for(const f of files.slice(0,100)){if(!safePath(f.path)||typeof f.content!=='string')continue;
        items.push({path:(/\.sql$/i.test(f.path)?'manual_sql/':'generated/')+f.path,text:f.content});}
      if(files.some(f=>/\.sql$/i.test(String(f.path||''))))items.push({path:'DATABASE_README.md',text:'# Database migration (manual only)\n\n1. Kiểm tra DB/binding và sao lưu trước khi chạy.\n2. Rà soát toàn bộ SQL và ảnh hưởng tới dữ liệu.\n3. Chạy migration bằng quy trình kiểm soát phiên bản trên môi trường thử nghiệm.\n4. KHÔNG tự áp dụng file trong manual_sql lên production.\n'});
      const blob=zip(items);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`ARK_${job.mode}_${job.id.slice(0,8)}.zip`;try{document.body.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}tell(`Đã tạo gói ZIP gồm ${items.length} file (kèm README và kết quả).`,'ok');
    }catch(e){tell('Không đóng gói được: '+e.message,'err');}
  }
  window.ARKCompletionV1=Object.freeze({version:'ARK_COMPLETION_V1_20261114',open,inspect:()=>({job,history,driving}),start:()=>open()});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
