/* ARK_USERS_UNIFIED_LOCKS_TOAST_V2_20261115 */
(() => {
  'use strict';
  if (window.ARKUsersUnifiedV2) return;
  const $ = id => document.getElementById(id);
  const root = $('arkUsersUnifiedPanel');
  if (!root) return;
  const tbl=$('tUsers'),info=$('arkUnifiedInfo'),count=$('arkUnifiedCount'),
        statusSelect=$('arkUnifiedStatus'),emailInput=$('arkUnifiedNewEmail'),
        reload=$('arkUnifiedReload'),lockNew=$('arkUnifiedLockNew');
  const headers=['Email','Tên','Trạng thái','Lần đầu','Lần cuối','Request','Token','Chi phí','Lỗi','Thao tác'];
  let stats=[],accounts=new Map(),accountReady=false,accountComplete=false,
      pending=false,seq=0,runId=0,notifiedError='',lastRender=0,started=false;
  const safeText=x=>String(x??'');
  const normalizeEmail=s=>safeText(s).trim().toLowerCase();
  const validEmail=e=>e.length<=254&&/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,63}$/.test(e);
  const nfmt=n=>new Intl.NumberFormat('vi-VN').format(Number(n)||0);
  const dt=t=>t&&Number.isFinite(Number(t))&&Number(t)>0?new Date(Number(t)).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
  const price=n=>new Intl.NumberFormat('vi-VN').format(Number(n)||0)+' ₫';
  function toast(text,kind='info'){
    text=safeText(text).slice(0,260);
    const hub=window.ARKToastSyncV33;
    if(hub?.notify)return hub.notify(text,kind,'unified-users|'+kind+'|'+text);
    if(typeof window.ARKAdminToast==='function')return window.ARKAdminToast(text,kind,kind==='err'?8000:4500);
    info.textContent=text;
    console[kind==='err'?'error':'log']('[ARK Users]',text);
  }
  function start(message){
    const id='ark-users-unified-'+(++runId),hub=window.ARKToastSyncV33;
    if(hub?.begin?.(id,message))return (m,k)=>hub.settle(id,m,k);
    if(typeof window.ARKAdminToast==='function'){
      const closer=window.ARKAdminToast(message,'run',0);
      if(typeof closer?.finish==='function')return (m,k)=>closer.finish(m,k);
    }
    info.textContent=message;
    return (m,k)=>toast(m,k);
  }
  async function request(path='',opts={}){
    let token='';try{token=sessionStorage.getItem('adm_gid')||'';}catch{}
    const r=await fetch('/api/admin/account-locks'+path,{
      credentials:'same-origin',cache:'no-store',
      headers:{'accept':'application/json','content-type':'application/json',...(token?{'x-google-id':token}:{})},
      ...opts
    });
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw Error(safeText(data.error||('HTTP '+r.status)));
    return data;
  }
  function uiDialog(message,options={}){
    const doInput=Boolean(options.input);
    return new Promise(resolve=>{
      const previous=document.activeElement,shade=document.createElement('div');
      shade.style.cssText='position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(0,0,0,.65);padding:16px';
      shade.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="arkUuDlgTitle" style="width:min(100%,480px);border:1px solid var(--line,#444);border-radius:12px;background:var(--raise,#202025);color:var(--ink,#fff);padding:20px;box-shadow:0 20px 50px #0008"><h3 id="arkUuDlgTitle" style="margin:0 0 10px">Xác nhận tài khoản</h3><p class="ark-uu-question" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 12px"></p><input class="ark-uu-dialog-reason" type="text" maxlength="300" style="box-sizing:border-box;width:100%;height:40px;background:var(--bg,#111);color:inherit;border:1px solid var(--line,#444);border-radius:8px;padding:9px;margin-bottom:14px"><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="ghost ark-uu-cancel">Hủy</button><button type="button" class="primary ark-uu-confirm">Đồng ý</button></div></div>';
      shade.querySelector('.ark-uu-question').textContent=message;
      const input=shade.querySelector('input');input.hidden=!doInput;input.value=safeText(options.def||'');
      shade.querySelector('.ark-uu-confirm').textContent=options.ok||'Đồng ý';
      const close=v=>{document.removeEventListener('keydown',keys,true);shade.remove();try{previous?.focus?.();}catch{}resolve(v)};
      const keys=e=>{if(e.key==='Escape'){e.preventDefault();close(doInput?null:false)}else if(e.key==='Enter'&&document.activeElement!==shade.querySelector('.ark-uu-cancel')){e.preventDefault();close(doInput?input.value:true)}};
      document.addEventListener('keydown',keys,true);
      shade.querySelector('.ark-uu-cancel').onclick=()=>close(doInput?null:false);
      shade.querySelector('.ark-uu-confirm').onclick=()=>close(doInput?input.value:true);
      shade.addEventListener('click',e=>{if(e.target===shade)close(doInput?null:false)});
      document.body.append(shade);(doInput?input:shade.querySelector('.ark-uu-confirm')).focus();
    });
  }
  const ask=(text,opts)=>typeof window.ARKAdminAsk==='function' ? window.ARKAdminAsk(text,opts) : uiDialog(text,opts);
  function escapeRegex(x){return safeText(x).toLowerCase()}
  function collect(){
    const union=new Map();
    for(const row of stats){
      if(!row||typeof row!=='object')continue;
      const email=normalizeEmail(row.email);
      if(!validEmail(email))continue;
      union.set(email,{...row,email,hasStats:true,account:null});
    }
    for(const [email,account] of accounts){
      const prior=union.get(email);
      union.set(email,{...prior,email,account:account,hasStats:!!prior?.hasStats,name:prior?.name||account.name||''});
    }
    const keyword=escapeRegex($('fSearch')?.value||'');
    const only=Boolean($('fActive')?.checked);
    const status=statusSelect.value;
    const sort=$('fSort')?.value||'cost';
    let rows=[...union.values()].filter(row=>{
      const locked=Number(row.account?.locked||0)===1;
      if(keyword&&!row.email.includes(keyword)&&!safeText(row.name).toLowerCase().includes(keyword))return false;
      if(only&&!(Number(row.n)>0))return false;
      if(status==='locked'&&!locked)return false;
      if(status==='unlocked'&&locked)return false;
      return true;
    });
    const key={cost:x=>-Number(x.cost||0),n:x=>-Number(x.n||0),errors:x=>-Number(x.errors||0),last:x=>-Number(x.last_seen||0),first:x=>-Number(x.first_seen||0),email:x=>x.email}[sort]|| (x=>-Number(x.cost||0));
    rows.sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:a.email.localeCompare(b.email));
    return rows;
  }
  const cell=(tr,text,klass='')=>{
    const td=document.createElement('td');td.textContent=safeText(text);if(klass)td.className=klass;tr.append(td);return td;
  };
  function render(input){
    if(Array.isArray(input)){stats=input.slice();ensureLoaded();}
    const rows=collect();const head=document.createElement('thead'),hrow=document.createElement('tr');
    for(const label of headers){const th=document.createElement('th');th.textContent=label;hrow.append(th)}head.append(hrow);
    const body=document.createElement('tbody');
    if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,accountReady?'Không tìm thấy người dùng phù hợp.':'Đang tải trạng thái tài khoản…');td.colSpan=headers.length;body.append(tr)}
    for(const row of rows){
      const tr=document.createElement('tr');
      cell(tr,row.email);cell(tr,row.name||'—');
      const hasKnownStatus=accountReady&&(accountComplete||accounts.has(row.email));
      const locked=Number(row.account?.locked||0)===1;
      const label=!hasKnownStatus?'Chưa xác minh':locked?'Đã khóa':'Đang hoạt động';
      cell(tr,label,'ark-uu-status '+(!hasKnownStatus?'ark-uu-unknown':locked?'ark-uu-locked':'ark-uu-unlocked'));
      cell(tr,row.hasStats?dt(row.first_seen):'—');cell(tr,row.hasStats?dt(row.last_seen):'—');
      cell(tr,row.hasStats?nfmt(row.n):'0');cell(tr,row.hasStats?nfmt(row.tok):'0');
      cell(tr,row.hasStats?price(row.cost):'0 ₫');cell(tr,row.hasStats?nfmt(row.errors):'0');
      const td=document.createElement('td'),actions=document.createElement('div');actions.className='ark-uu-actions';
      const actionButton=(text,fn,css='')=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.className=css;b.onclick=e=>{e.stopPropagation();fn()};actions.append(b);return b};
      const canChange=hasKnownStatus&&!row.account?.is_self&&!pending;
      const lockBtn=actionButton(locked?'Mở khóa':'Khóa',()=>change(row.email,!locked),'ark-uu-lock');
      lockBtn.disabled=!canChange;lockBtn.title=!hasKnownStatus?'Chưa xác minh được trạng thái':row.account?.is_self?'Không khóa tài khoản Admin đang sử dụng':'';
      actionButton('Lịch sử',()=>history(row.email));
      actionButton('Xem hoạt động',()=>activity(row.email));
      td.append(actions);tr.append(td);body.append(tr);
    }
    tbl.replaceChildren(head,body);
    count.textContent=`${rows.length} người dùng hiển thị · ${accountReady?(accountComplete?'Đã đồng bộ trạng thái khóa':'Trạng thái khóa chưa đầy đủ'):'Chưa tải trạng thái khóa'}`;
    if(!accountReady)info.textContent='Không thực hiện Khóa/Mở khóa cho đến khi xác minh được trạng thái tài khoản.';
    else if(!accountComplete)info.textContent='Chỉ một phần danh sách được tải; tài khoản chưa xác minh sẽ không có nút khóa.';
    else info.textContent='';
    lockNew.disabled=!accountReady||!accountComplete||pending;
    lastRender++;
    return true;
  }
  async function refresh({notifySuccess=false}={}){
    if(pending)return;
    const version=++seq;
    reload.disabled=true;
    const data=new Map();let page=0,complete=false;
    try{
      while(page<30){
        const d=await request('?'+new URLSearchParams({page:String(page),status:'all'}));
        if(version!==seq)return;
        if(!Array.isArray(d.users))throw Error('API không trả mảng users');
        for(const row of d.users){
          const email=normalizeEmail(row?.email);
          if(validEmail(email))data.set(email,row);
        }
        if(d.nextPage==null){complete=true;break;}
        const next=Number(d.nextPage);
        if(!Number.isInteger(next)||next<=page)throw Error('Phân trang tài khoản không hợp lệ');
        page=next;
      }
      accounts=data;accountReady=true;accountComplete=complete;
      notifiedError='';render();
      if(notifySuccess)toast('Đã cập nhật danh sách và trạng thái tài khoản.','ok');
    }catch(e){
      if(version!==seq)return;
      accountReady=false;accountComplete=false;accounts.clear();render();
      if(notifiedError!==e.message){notifiedError=e.message;toast('Không tải được trạng thái tài khoản: '+e.message,'err')}
    }finally{if(version===seq)reload.disabled=false}
  }
  async function change(email,lock){
    if(pending||!accountReady||!accountComplete){toast('Chưa tải đủ trạng thái tài khoản; hãy thử Tải lại.','warn');return false;}
    email=normalizeEmail(email);
    if(!validEmail(email)){toast('Email không hợp lệ.','warn');return false}
    let reason='';
    if(lock){
      const answer=await ask('Nhập lý do khóa tài khoản '+email,{input:true,ok:'Khóa tài khoản',danger:true,label:'Xác nhận khóa'});
      if(answer===null||answer===false)return false;
      reason=safeText(answer).trim();
      if(!reason){toast('Cần nhập lý do trước khi khóa tài khoản.','warn');return false}
    }else{
      const yes=await ask('Mở khóa tài khoản '+email+'?',{ok:'Mở khóa tài khoản',label:'Xác nhận mở khóa'});
      if(!yes)return false;
    }
    pending=true;lockNew.disabled=true;reload.disabled=true;
    let success=false;
    const done=start((lock?'Đang khóa ':'Đang mở khóa ')+email+'…');
    try{
      const d=await request('',{method:'POST',body:JSON.stringify({email,locked:lock,reason})});
      if(!d.ok)throw Error('Phản hồi không xác nhận thao tác thành công');
      done(d.unchanged?'Trạng thái tài khoản không thay đổi.':(lock?'Đã khóa ':'Đã mở khóa ')+email,'ok');success=true;
    }catch(e){done('Không thể '+(lock?'khóa ':'mở khóa ')+email+': '+e.message,'err');}
    finally{pending=false;reload.disabled=false;await refresh()}
    return success;
  }
  async function history(email){
    if(pending)return;
    try{
      const d=await request('?history='+encodeURIComponent(email));
      const tr=[...tbl.tBodies[0]?.rows||[]].find(r=>r.cells?.[0]?.textContent===email);
      if(!tr)return;
      const after=tr.nextElementSibling;
      if(after?.classList.contains('ark-uu-history')){after.remove();return}
      tbl.querySelectorAll('.ark-uu-history').forEach(x=>x.remove());
      const detail=document.createElement('tr');detail.className='ark-uu-history';
      const td=document.createElement('td');td.colSpan=headers.length;
      const pre=document.createElement('pre');pre.textContent=(Array.isArray(d.history)&&d.history.length)
        ?'Lịch sử '+email+'\n'+d.history.slice(0,40).map(x=>`${dt(x.ts)} · ${x.action==='lock'?'Khóa':'Mở khóa'} · ${x.actor||'—'} · ${x.reason||'Không ghi lý do'}`).join('\n')
        :'Tài khoản '+email+' chưa có lịch sử khóa/mở khóa.';
      td.append(pre);detail.append(td);tr.after(detail);
    }catch(e){toast('Không tải được lịch sử: '+e.message,'err')}
  }
  function activity(email){
    const actor=$('av3Actor');
    if(actor){actor.value=email;actor.dispatchEvent(new Event('input',{bubbles:true}))}
    const tab=document.querySelector('#tabs [data-v="activity"]');
    if(tab)tab.click();
    else toast('Không tìm thấy tab Giám sát hoạt động.','warn');
  }
  lockNew.onclick=()=>{
    const email=normalizeEmail(emailInput.value);
    if(!validEmail(email)){toast('Hãy nhập email hợp lệ.','warn');return}
    // Server decides actual state, including existing users and whether it is an Admin.
    change(email,true).then(ok=>{if(ok)emailInput.value=''});
  };
  reload.onclick=()=>refresh({notifySuccess:true});
  statusSelect.onchange=()=>render();
  for(const id of ['fSearch','fActive','fSort']){
    const el=$(id);if(el)el.addEventListener(id==='fSearch'?'input':'change',()=>render());
  }
  // Existing Admin renderUsers() calls render(stats) whenever its filters or
  // date range change; account list refresh is separate and does not reset stats.
  function ensureLoaded(){if(started)return;started=true;void refresh();}
  const userView=$('v-users');
  if(userView){
    new MutationObserver(()=>{if(!userView.hidden)ensureLoaded()}).observe(userView,{attributes:true,attributeFilter:['hidden']});
    if(!userView.hidden)ensureLoaded();
  }
  window.ARKUsersUnifiedV2=Object.freeze({render,refresh,inspect:()=>({stats:stats.length,accounts:accounts.size,ready:accountReady,complete:accountComplete,renders:lastRender,started})});
})();
