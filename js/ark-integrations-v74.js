/* Trạng thái dùng cùng theme, quyền và toast với Workspace hiện có. */
(()=>{'use strict';
  const base=window.ARKWorkspaceV65,host=document.querySelector('[data-panel="cloud"]');
  if(!base||!host||document.getElementById('ark74Integrations'))return;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const box=el('article',undefined,'ark74-integrations');box.id='ark74Integrations';
  box.append(el('h2','Tích hợp hệ thống'),el('p','Kiểm tra các tính năng đã được cấu hình và những thành phần cần hoàn thiện.','muted'));
  const row=el('div',undefined,'actions'),button=el('button','Kiểm tra tích hợp','primary');button.type='button';
  const status=el('p','Chưa kiểm tra.','muted');status.setAttribute('role','status');
  const output=el('div',undefined,'ark74-integration-list');row.append(button);box.append(row,status,output);host.prepend(box);
  const labels={configured:'Đã cấu hình',ready:'Sẵn sàng',disabled:'Chưa bật',missing:'Cần cấu hình',pending:'Chờ khởi tạo',invalid:'Cấu hình chưa hợp lệ',unavailable:'Chưa sẵn sàng'};
  const assets=[
    ['yjs','Cộng tác Yjs','/js/ark-yjs-v67.js'],
    ['office','Soạn và xuất tài liệu Office','/vendor/ark69/office.js'],
    ['data','Phân tích dữ liệu trong Worker','/vendor/ark69/data-worker.js'],
    ['virtual','Bảng dữ liệu dài','/vendor/ark74/virtual-core.js'],
    ['duckdb','SQL DuckDB',['/vendor/ark74/duckdb-browser-mvp.worker.js','/vendor/ark74/duckdb-browser-eh.worker.js','/vendor/ark74/duckdb-mvp.wasm.gz','/vendor/ark74/duckdb-eh.wasm.gz']]
  ];
  async function checkAssets(){
    return Promise.all(assets.map(async([id,title,url])=>{
      let ready=false;
      try{const checks=await Promise.all((Array.isArray(url)?url:[url]).map(async path=>{
        const r=await fetch(path,{method:'HEAD',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
        return r.ok&&!/text\/html/i.test(r.headers.get('content-type')||'');}));ready=checks.every(Boolean);}catch{}
      return {id,title,state:ready?'ready':'unavailable',message:ready?'Đã có module trên bản triển khai.':'Chưa tìm thấy bản build. Chạy lại bước build và triển khai.'};
    }));
  }
  async function config(){
    const headers={'content-type':'application/json','x-ark-work-admin':'1'};
    const r=await fetch('/api/ark-integrations-v74',{method:'POST',headers,credentials:'same-origin',cache:'no-store',body:'{}',signal:AbortSignal.timeout(12000)});
    const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Error(data?.error||'Không tải được trạng thái.');return data;
  }
  function render(items,admin){
    output.replaceChildren();
    for(const item of items){
      const card=el('div',undefined,'entry'),top=el('div',undefined,'ark74-integration-title');
      top.append(el('strong',item.title));const badge=el('span',labels[item.state]||'Chưa kiểm tra','ark74-state');badge.dataset.state=item.state;top.append(badge);
      card.append(top,el('p',item.message,'muted'));
      if(admin&&item.missing?.length){const d=el('details'),s=el('summary','Cấu hình còn thiếu');d.append(s,el('pre',item.missing.join('\n')));card.append(d);}
      output.append(card);
    }
  }
  button.onclick=async()=>{
    if(button.disabled)return;button.disabled=true;box.setAttribute('aria-busy','true');
    const toast=base.toast('Đang kiểm tra tích hợp…','run',0);status.textContent='Đang kiểm tra…';
    try{
      const results=await Promise.allSettled([config(),checkAssets()]);
      const cfg=results[0].status==='fulfilled'?results[0].value:null;
      const front=results[1].status==='fulfilled'?results[1].value:[];
      const items=[...front,...(cfg?.items||[])];
      if(!cfg)items.push({title:'Cấu hình dịch vụ',state:'unavailable',message:String(results[0].reason?.message||'Chưa đọc được cấu hình.')});
      render(items,cfg?.admin===true);
      const pending=items.filter(x=>!['configured','ready'].includes(x.state)).length;
      status.textContent='Đã kiểm tra '+items.length+' thành phần'+(pending?' · '+pending+' thành phần cần hoàn thiện.':'.');
      toast.finish(status.textContent,pending?'warn':'ok');
    }catch(e){status.textContent=e.message||'Kiểm tra thất bại.';toast.finish(status.textContent,'err');}
    finally{button.disabled=false;box.removeAttribute('aria-busy');}
  };
})();
