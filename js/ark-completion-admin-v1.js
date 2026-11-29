/* ARK_COMPLETION_TOAST_FIX_V2_20261114 */
/* ARK_COMPLETION_ADMIN_V1 - aggregate metrics only; no private prompts or user identifiers. */
(() => {
  'use strict';
  if(window.ARKCompletionAdminV1)return;
  const $=id=>document.getElementById(id);
  function mount(){
    const analysis=$('v-analysis')||$('v-selfreview');if(!analysis||$('arkCompletionStatsV1'))return;
    const section=document.createElement('section');section.id='arkCompletionStatsV1';section.className='ark-completion-admin card';
    section.innerHTML=`<header><div><h3>Hiệu suất Agent Loop · Toàn hệ thống</h3><p>Số liệu job được lưu ở Cloudflare D1; chỉ thống kê trạng thái, không hiển thị prompt, file hay email người dùng.</p></div><button id="arkCompletionRefresh" type="button" class="ghost">Cập nhật</button></header>
      <div class="ark-ca-cards"><div><span>Đã qua cổng kiểm tra</span><strong id="arkCaPassed">—</strong></div><div><span>Cần kiểm thử thực tế</span><strong id="arkCaReview">—</strong></div><div><span>Đang chờ / chạy</span><strong id="arkCaBusy">—</strong></div><div><span>Bị chặn / dừng</span><strong id="arkCaBlocked">—</strong></div><div><span>Số lượt thử trung bình</span><strong id="arkCaAvg">—</strong></div><div><span>Qua kiểm tra sau retry</span><strong id="arkCaRecovered">—</strong></div><div><span>P95 lượt AI (500 gần nhất)</span><strong id="arkCaP95">—</strong></div></div>
      <p id="arkCaStatus" role="status">Chọn Cập nhật để xem thống kê.</p><div id="arkCaModes"></div>`;
    analysis.insertBefore(section,analysis.firstChild);
    $('arkCompletionRefresh').addEventListener('click',()=>load(true));
    load(false);
  }
  async function load(manual){
    const msg=$('arkCaStatus');if(!msg)return;msg.textContent='Đang tải số liệu…';
    const notice='ark-completion-admin-refresh';
    if(manual)window.ARKToastSyncV33?.begin?.(notice,'Đang tải lại thống kê Agent Loop…');
    try{
      const r=await fetch('/api/admin/completion-stats',{credentials:'same-origin',cache:'no-store'});
      const d=await r.json().catch(()=>({error:'Response không phải JSON'}));
      if(!r.ok)throw Error(`HTTP ${r.status}: ${String(d?.error || 'Response không hợp lệ')}`);
      const totals={passed:0,needs_review:0,queued:0,running:0,blocked:0,paused:0,cancelled:0,needs_external:0};let sum=0,count=0;
      for(const g of (Array.isArray(d?.groups)?d.groups:[])){const n=Number(g?.count)||0;totals[g.status]=(totals[g.status]||0)+n;sum+=(Number(g.avg_attempts)||0)*n;count+=n;}
      const txt=(id,n)=>{if($(id))$(id).textContent=String(n)};
      txt('arkCaPassed',totals.passed);txt('arkCaReview',totals.needs_review+totals.needs_external);
      txt('arkCaBusy',totals.queued+totals.running);txt('arkCaBlocked',totals.blocked+totals.paused+totals.cancelled);
      txt('arkCaAvg',count?(sum/count).toFixed(2):'0');txt('arkCaRecovered',d.passedAfterRetry||0);txt('arkCaP95',d.p95LatencyMs==null?'—':(d.p95LatencyMs/1000).toFixed(1)+'s');
      msg.textContent=`${count} job · Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN')} · Không bao gồm chi phí/token nếu chưa có liên kết usage theo job.`;
      const host=$('arkCaModes');if(!host)return;host.replaceChildren();
      const t=document.createElement('table');t.className='ark-ca-table';
      const h=document.createElement('thead');h.innerHTML='<tr><th>Chức năng</th><th>Trạng thái</th><th>Số job</th><th>Lượt TB</th></tr>';
      const b=document.createElement('tbody');
      for(const g of (d.groups||[]).sort((a,b)=>Number(b.count)-Number(a.count))){const row=document.createElement('tr');for(const v of [g.mode,g.status,g.count,Number(g.avg_attempts||0).toFixed(1)]){const td=document.createElement('td');td.textContent=String(v??'');row.append(td);}b.append(row);}
      t.append(h,b);host.append(t);
      if(manual)window.ARKToastSyncV33?.settle?.(notice,`Đã cập nhật ${count} job Agent Loop.`,'ok');
    }catch(e){msg.textContent='Không tải được thống kê: '+e.message+(manual?'':' (cần migration D1 và đăng nhập Admin hợp lệ)');if(manual)window.ARKToastSyncV33?.settle?.(notice,msg.textContent,'err');}
  }
  window.ARKCompletionAdminV1=Object.freeze({version:'ARK_COMPLETION_ADMIN_V1',refresh:()=>load(true)});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
