// ARK_MODEL_REQUEST_SYSTEM_V20
/* ARK Admin Activity V3: 4 distinct streams + historical usage/events, full legacy filters. */
(() => {
  'use strict';
  const root = document.getElementById('v-activity');
  if (!root || window.__ARKAdminActivityV3) return;
  window.__ARKAdminActivityV3 = true;
  // ARK_ACTIVITY_NULL_GUARD_V2
  const $ = id => root.querySelector('#'+id)||document.getElementById(id);
  const put=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
  const labels = {request_user:'Request người dùng',request_system:'Request hệ thống',log_user:'Nhật ký người dùng',log_system:'Nhật ký hệ thống'};
  const sourceLabels = {activity:'Activity mới',usage:'Request cũ (usage)',events:'Nhật ký cũ (events)'};
  const categoryNotes = {
    request_user:'Yêu cầu gốc do người dùng gửi (Chat, Code, Ảnh...) và Request lịch sử từ usage.',
    request_system:'Backend gọi model AI và Admin yêu cầu AI hỗ trợ; có trace_id để đối chiếu yêu cầu gốc.',
    log_user:'Thao tác của người dùng ngoài gọi model: tải/xóa file, liên kết, kết nối tài khoản riêng và hội thoại. Không gồm thao tác quản trị.',
    log_system:'Nhật ký quản trị (admin_view, thay đổi Agent/người dùng/cấu hình), lỗi, trạng thái vận hành và công cụ nền không gọi model.'
  };
  const fmt = n => Number(n || 0).toLocaleString('vi-VN');
  const date = ms => ms ? new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(Number(ms))) : '—';
  const token = () => {try{return sessionStorage.getItem('adm_gid')||'';}catch{return '';}};
  const n = v => String(v ?? '');
  const esc = v => String(v || '').slice(0,200);
  let category='request_user', page=0, rows=[], total=0, totalCost=0, warnings=[], loading=false;
  let controller=null, requestVersion=0, refreshFacetsVersion=0;
  let applied=null, cursors=new Map([[0,null]]), hasNext=false;
  function status(message){put('av3Info',message);}
  function cell(tr,value,attrs={}){
    const el=document.createElement('td');el.textContent=n(value);
    if(attrs.status)el.dataset.status=attrs.status;
    tr.append(el);return el;
  }
  function setSelect(id, list, placeholder){
    const el=$(id);if(!el)return;const prior=el.value;
    el.replaceChildren(new Option(placeholder,''));
    const seen=new Set();
    for(const o of list||[]){
      const v=String(o?.v||'').trim();if(!v||seen.has(v))continue;
      seen.add(v);el.add(new Option(v+(o?.n!=null?' ('+fmt(o.n)+')':''),v));
    }
    if(prior && !seen.has(prior)) el.add(new Option(prior,prior));
    el.value=prior;
  }
  function setView(cat){
    category=cat;
    for(const button of root.querySelectorAll('#av3Tabs button')){
      const active=button.dataset.av3===category;
      button.classList.toggle('on',active);
      button.setAttribute('aria-pressed',String(active));
    }
    $('av3Title').textContent=labels[category];
    $('av3SourceNote').textContent=categoryNotes[category];
    const isRequest=category.startsWith('request');
    root.querySelectorAll('.ark-av3-request').forEach(e=>e.hidden=!isRequest);
    root.querySelectorAll('.ark-av3-log').forEach(e=>e.hidden=isRequest);
    const source=$('av3Source');
    source.replaceChildren(new Option('Tất cả nguồn',''),new Option('Activity mới','activity'));
    if(category==='request_user') source.add(new Option('Request cũ (usage)','usage'));
    if(category==='log_user'||category==='log_system') source.add(new Option('Nhật ký cũ (events)','events'));
    source.value='';
    $('av3Status').value=''; $('av3Task').value=''; $('av3Kind').value=''; $('av3Model').value='';
    $('av3Stream').value=''; $('av3Ip').value='';
    applied=null;page=0;rows=[];total=0;totalCost=0;cursors=new Map([[0,null]]);hasNext=false;
    void fetchFacets();void load(0);
  }
  function getRange(){
    const v=$('av3Range').value,now=Date.now();
    let from=0,to=now;
    if(v==='custom'){
      from=$('av3From').value ? new Date($('av3From').value).getTime() : 0;
      to=$('av3To').value ? new Date($('av3To').value).getTime() : now;
      if(!Number.isFinite(from)||!Number.isFinite(to)||from>to) throw Error('Khoảng thời gian không hợp lệ.');
    } else if(v!=='all') from=now-Number(v)*86400000;
    return {from:Math.max(0,from),to};
  }
  function params(){
    const r=getRange();
    return {
      category,from:r.from,to:r.to,
      actor:esc($('av3Actor').value.trim()),q:esc($('av3Q').value.trim()),
      task:category.startsWith('request')?$('av3Task').value:'',
      model:category.startsWith('request')?$('av3Model').value:'',
      kind:category.startsWith('log')?$('av3Kind').value:'',
      status:$('av3Status').value,stream:category.startsWith('request')?$('av3Stream').value:'',
      ip:category.startsWith('request')?$('av3Ip').value.trim():'',
      source:$('av3Source').value,order:$('av3Order').value,
      limit:$('av3Limit').value
    };
  }
  async function api(qs, signal){
    const response=await fetch('/api/admin/activity-v3?'+new URLSearchParams(qs),{
      headers:{'x-google-id':token()},cache:'no-store',signal
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'HTTP '+response.status);
    return data;
  }
  async function fetchFacets(){
    const ver=++refreshFacetsVersion;
    try{
      const r=getRange();
      const d=await api({category,from:r.from,to:r.to,facets:1});
      if(ver!==refreshFacetsVersion)return;
      setSelect('av3Task',d.facets?.tasks,'Tất cả tác vụ');
      setSelect('av3Model',d.facets?.models,'Tất cả model');
      setSelect('av3Kind',d.facets?.kinds,'Tất cả loại');
    }catch(e){if(ver===refreshFacetsVersion) status('Không tải được bộ lọc: '+e.message);}
  }
  function render(){
    put('av3Counter',fmt(total)+' bản ghi');
    put('av3Totals',fmt(total)+' bản ghi'+(category==='request_user'?' · Chi phí Request: '+fmt(totalCost)+' đ':''));
    put('av3PageInfo','Trang '+fmt(page+1)+' / '+fmt(Math.max(1,Math.ceil(total/Number(applied?.limit||30)))));
    if($('av3Prev'))$('av3Prev').disabled=loading||page===0;
    if($('av3Next'))$('av3Next').disabled=loading||!hasNext;
    const tbody=$('av3Rows');if(!tbody)return;tbody.replaceChildren();
    if(!rows.length){const tr=document.createElement('tr'),td=cell(tr,'Không có bản ghi phù hợp.');td.colSpan=9;td.className='ark-av3-empty';tbody.append(tr);return;}
    for(const item of rows){
      const tr=document.createElement('tr');
      cell(tr,date(item.ts));
      cell(tr,sourceLabels[item.source]||item.source);
      cell(tr,item.actor||'—');
      cell(tr,item.action||'—');
      // ARK_ACTIVITY_MODEL_V17: fallback neu API cu chua tra model trong cot chuan.
      const detail = item.source === 'activity' && item.detail && typeof item.detail === 'object' ? item.detail : {};
      const actualModel = item.model || detail.model || '';
      const actualHttp = item.http != null ? item.http : detail.http;
      cell(tr,[actualModel,actualHttp!=null?'HTTP '+actualHttp:''].filter(Boolean).join(' · ')||'—');
      cell(tr,item.status||'—',{status:item.status});
      cell(tr,item.cost_vnd==null?'—':fmt(item.cost_vnd)+' đ');
      cell(tr,item.duration_ms!=null?item.duration_ms+' ms':'—');
      const detailCell=document.createElement('td');
      const details=document.createElement('details');
      const summary=document.createElement('summary');
      const id=item.trace_id?'Trace '+String(item.trace_id).slice(0,14):item.source+' #'+item.source_id;
      summary.textContent=id;
      const pre=document.createElement('pre');
      // Text-only: never interpret old events.detail as HTML.
      pre.textContent=JSON.stringify({source:item.source,source_id:item.source_id,trace_id:item.trace_id||null,
        action:item.action,status:item.status,task:item.task,model:item.model,http:item.http,stream:item.stream,
        ip:item.ip,tokens:item.tokens,cost_vnd:item.cost_vnd,detail:item.detail},null,2);
      details.append(summary,pre);detailCell.append(details);tr.append(detailCell);tbody.append(tr);
    }
  }
  async function load(target=0){
    const ver=++requestVersion;
    if(controller)controller.abort();
    controller=new AbortController();
    loading=true;status('Đang tải dữ liệu từ D1…');render();
    try{
      if(!applied) applied=params();
      if(!cursors.has(target))throw Error('Trang chưa có cursor. Tải lại bộ lọc.');
      const cursor=cursors.get(target);
      const d=await api({...applied,page:target,cursorMode:1,...(cursor?{cursor}:{})},controller.signal);
      if(ver!==requestVersion)return;
      page=target;rows=Array.isArray(d.rows)?d.rows:[];
      if(d.total!=null)total=Number(d.total);if(d.totalCost!=null)totalCost=Number(d.totalCost);warnings=Array.isArray(d?.warnings)?d.warnings:[];
      hasNext=!!d.nextCursor&&target<500;if(hasNext)cursors.set(target+1,d.nextCursor);else cursors.delete(target+1);
      status((warnings.length?warnings.join(' ')+' ':'')+'Đang xem '+fmt(rows.length)+' / '+fmt(total)+' bản ghi. Dữ liệu cũ được đọc trực tiếp, không di chuyển.');
    }catch(e){
      if(ver!==requestVersion||e.name==='AbortError')return;
      rows=[];hasNext=false;
      window.ARKUIV71?.notify?.('Không tải được giám sát hoạt động: '+(e?.message||e),'err',8000);
      status('Không tải được giám sát hoạt động: '+(e?.message||e));
    }finally{
      if(ver===requestVersion){loading=false;render();}
    }
  }
  function apply(){try{applied=params();page=0;cursors=new Map([[0,null]]);hasNext=false;void load(0);}catch(e){status(e.message);}}
  for(const b of root.querySelectorAll('#av3Tabs [data-av3]'))b.addEventListener('click',()=>{if(category!==b.dataset.av3)setView(b.dataset.av3);});
  $('av3Range').addEventListener('change',()=>{
    const custom=$('av3Range').value==='custom';
    root.querySelectorAll('.ark-av3-custom').forEach(el=>el.hidden=!custom);
    if(!custom)void fetchFacets();
  });
  $('av3Apply').onclick=apply;
  $('av3Reload').onclick=()=>{applied=null;apply();void fetchFacets();};
  $('av3Prev').onclick=()=>{if(page>0)void load(page-1);};
  $('av3Next').onclick=()=>{if(hasNext)void load(page+1);};
  $('av3Clear').onclick=()=>{
    for(const id of ['av3Actor','av3Q','av3Ip'])$(id).value='';
    for(const id of ['av3Task','av3Model','av3Kind','av3Status','av3Stream','av3Source'])$(id).value='';
    $('av3Order').value='desc';$('av3Range').value='7';$('av3Limit').value='30';
    root.querySelectorAll('.ark-av3-custom').forEach(el=>el.hidden=true);
    applied=null;apply();void fetchFacets();
  };
  for(const id of ['av3Actor','av3Q','av3Ip'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  $('av3Analyze').onclick=()=>{
    const freq=new Map();let errors=0;
    for(const row of rows){if(row.status==='error')errors++;freq.set(row.action,(freq.get(row.action)||0)+1);}
    const top=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,c])=>k+': '+c).join('\n');
    $('av3Report').textContent=[labels[category],`Bộ lọc: ${fmt(total)} bản ghi`, `Trang này: ${fmt(rows.length)} bản ghi`,
      `Lỗi trang này: ${errors}`,`Nguồn: ${[...new Set(rows.map(r=>r.source))].join(', ')||'chưa có'}`,top,
      'Dữ liệu Request cũ không có trace_id lịch sử; không suy diễn chuỗi tác vụ.'].join('\n');
  };
  $('av3Copy').onclick=async()=>{
    const actions=new Map();for(const r of rows)actions.set(r.action,(actions.get(r.action)||0)+1);
    const message=`Phân tích thống kê ARK AI (${labels[category]}). Tổng=${total}, dòng trang=${rows.length}, lỗi trang=${rows.filter(r=>r.status==='error').length}. Nhóm hành động=`+[...actions].map(([a,c])=>a+':'+c).join('; ')+'. Không có nội dung prompt, IP, email, token hay liên kết.';
    try{await navigator.clipboard.writeText(message);status('Đã sao chép thống kê ẩn danh; chưa gửi lên AI.');}
    catch{status('Trình duyệt chặn clipboard. Hãy dùng bản Phân tích nhanh.');}
  };
  let visited=false;
  window.ARKAdminActivity={activate:()=>{if(!visited){visited=true;setView(category);}else{applied=null;apply();}}};
  render();
})();
