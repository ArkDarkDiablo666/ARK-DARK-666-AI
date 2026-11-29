/* ARK_INDEX_MODE_ICONS_V1 - icon enhancement + admin embedding only */
(() => {
'use strict';
const paths={
  mChat:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 8.7 3.9 8.4 8.4 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8.5Z"/>',
  mImage:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  mVideo:'<rect x="3" y="5" width="15" height="14" rx="2"/><path d="m18 10 4-3v10l-4-3"/>',
  mCode:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-14-2 20"/>',
  mFilm:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/>',
  mConnections:'<path d="M9 7V3m6 4V3M7 7h10v5a5 5 0 0 1-10 0zM12 17v4"/>'
};
function boot(){Object.entries(paths).forEach(([id,shape])=>{const button=document.getElementById(id);if(!button||button.querySelector('.ark-index-mode-icon'))return;const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ark-index-mode-icon');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.innerHTML=shape;button.prepend(s);});

  // ARK_ADMIN_REAL_MODE_V3_20261117: only trust server-verified sessions.
  if(new URLSearchParams(location.search).get('ark_admin_embed')!=='1')return;
  document.documentElement.classList.add('ark-index-admin-embed');
  const valid=['chat','image','video','code','film'];
  const ids={chat:'mChat',image:'mImage',video:'mVideo',code:'mCode',film:'mFilm'};
  let desired={mode:new URLSearchParams(location.search).get('ark_mode')||'chat',seq:0};
  let authorized=false,attempt=0,timer=null;
  function actual(){
    const visible=id=>{
      const el=document.getElementById(id);
      return !!el && !el.hidden && getComputedStyle(el).display!=='none';
    };
    if(visible('filmPane'))return 'film';
    if(visible('chatPane'))return 'chat';
    if(visible('imagePane'))return 'image';
    if(visible('codePane'))return 'code';
    if(visible('videoPane'))return 'video';
    return document.documentElement.dataset.mode||'';
  }
  function ack(d,ok,reason=''){
    if(window.parent===window)return;
    window.parent.postMessage({type:'ARK_ADMIN_USER_MODE_ACK_V2',
      requested:d.mode,seq:d.seq,actual:actual(),ok,reason},location.origin);
  }
  function choose(m,seq=0){
    if(!valid.includes(m))return;
    desired={mode:m,seq};
    const d=desired,my=++attempt;
    document.documentElement.dataset.arkEmbedWanted=m;
    if(timer){clearTimeout(timer);timer=null;}
    if(!authorized)return; // wait for /api/admin/session success
    const policy=window.ARKUserTabPolicyV2;
    if(document.documentElement.dataset.arkAdminSessionVerified!=='1' ||
       !policy?.loaded || policy.tabs?.[m]!==true){
      ack(d,false,'Chưa xác minh được quyền Admin cho chế độ '+m);return;
    }
    const b=document.getElementById(ids[m]);
    if(!b){ack(d,false,'Không tìm thấy nút '+m+' trong Index.');return;}
    b.click();
    const poll=left=>{
      if(my!==attempt)return;
      if(actual()===m){ack(d,true);return;}
      if(left>0)timer=setTimeout(()=>poll(left-1),120);
      else ack(d,false,'Index vẫn đang hiển thị '+actual()+', không phải '+m);
    };
    timer=setTimeout(()=>poll(20),60);
  }
  window.addEventListener('message',e=>{
    if(e.source!==window.parent || e.origin!==location.origin ||
       e.data?.type!=='ARK_ADMIN_USER_MODE_V1')return;
    choose(e.data.mode,Number(e.data.seq)||0);
  });
  document.addEventListener('ark-admin-embed-ready',()=>{
    authorized=true;choose(desired.mode,desired.seq);
  });
  document.addEventListener('ark-admin-embed-denied',()=>{
    authorized=false;attempt++;
    if(timer)clearTimeout(timer);
    ack(desired,false,'Phiên Admin không hợp lệ hoặc đã hết hạn.');
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
