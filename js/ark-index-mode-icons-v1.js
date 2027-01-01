/* ARK_INDEX_MODE_ICONS_V1 - icon enhancement + admin embedding only */
(() => {
'use strict';
const paths={
  mChat:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 8.7 3.9 8.4 8.4 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8.5Z"/>',
  mImage:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  mVideo:'<rect x="3" y="5" width="15" height="14" rx="2"/><path d="m18 10 4-3v10l-4-3"/>',
  mCode:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-14-2 20"/>',
  mFilm:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/>',
  mDocuments:'<path d="M6 2h8l4 4v16H6zM14 2v5h5M9 12h6M9 16h6"/>',
  mData:'<path d="M3 3v18h18M7 17v-5M12 17V7M17 17v-9"/>',
  mMarketing:'<path d="M3 11v4h4l3 5h3l-2-5 8 3V6L7 10H3zM19 10h2M19 14h2"/>',
  mAudio:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
  mResearch:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  mLibrary:'<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l3-1 4 15-3 1z"/>',
  mConnections:'<path d="M9 7V3m6 4V3M7 7h10v5a5 5 0 0 1-10 0zM12 17v4"/>'
};
function boot(){Object.entries(paths).forEach(([id,shape])=>{const button=document.getElementById(id);if(!button||button.querySelector('.ark-index-mode-icon'))return;const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ark-index-mode-icon');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.innerHTML=shape;button.prepend(s);});

  // V81: all Index modes, same iframe; the URL alone never grants privilege.
  let embedded=false;
  try{embedded=window.parent!==window&&window.frameElement?.id==='arkUsFrame'&&window.parent.location.origin===location.origin&&/^\/admin(?:\.html)?\/?$/.test(window.parent.location.pathname)&&new URLSearchParams(location.search).get('ark_admin_embed')==='1';}catch{}
  if(!embedded)return;
  const root=document.documentElement;
  root.classList.add('ark-index-admin-embed');
  const ids={chat:'mChat',image:'mImage',video:'mVideo',code:'mCode',film:'mFilm',documents:'mDocuments',data:'mData',marketing:'mMarketing',audio:'mAudio',research:'mResearch',library:'mLibrary'};
  const valid=Object.keys(ids),tools=valid.slice(5);
  let desired={mode:new URLSearchParams(location.search).get('ark_mode')||'chat',seq:0};
  if(!valid.includes(desired.mode))desired.mode='chat';
  let authorization='pending',attempt=0,timer=null,pending=false,lastReported='',syncFrame=0;
  function visible(id){const el=document.getElementById(id);return !!el&&!el.hidden&&el.getClientRects().length>0&&getComputedStyle(el).display!=='none';}
  function actual(){
    const t=root.dataset.ark80Tab;
    if(tools.includes(t)&&visible('ark80Suite')&&visible('ark80-'+t))return t;
    if(!visible('shell'))return '';
    const m=root.dataset.mode;
    if(valid.slice(0,5).includes(m)&&visible(m+'Pane'))return m;
    for(const k of valid.slice(0,5))if(visible(k+'Pane'))return k;
    return '';
  }
  function ack(d,ok,reason=''){
    pending=false;lastReported=actual();
    window.parent.postMessage({type:'ARK_ADMIN_USER_MODE_ACK_V2',requested:d.mode,seq:d.seq,actual:lastReported,ok,reason},location.origin);
  }
  function scheduleSync(){
    if(syncFrame)return;
    syncFrame=requestAnimationFrame(()=>{
      syncFrame=0;if(authorization!=='granted'||pending||root.dataset.arkAdminSessionVerified!=='1')return;
      const m=actual();if(!valid.includes(m)||m===lastReported)return;
      lastReported=m;desired={mode:m,seq:desired.seq};
      window.parent.postMessage({type:'ARK_ADMIN_USER_MODE_CHANGED_V81',actual:m,seq:desired.seq},location.origin);
    });
  }
  function choose(m,seq=0){
    if(!valid.includes(m))return;
    desired={mode:m,seq};const d=desired,my=++attempt;pending=true;
    if(timer){clearTimeout(timer);timer=null;}
    if(authorization==='pending')return;
    if(authorization==='denied'){ack(d,false,'Phiên Admin không hợp lệ hoặc đã hết hạn.');return;}
    const policy=window.ARKUserTabPolicyV2;
    if(root.dataset.arkAdminSessionVerified!=='1'||!policy?.loaded||policy.tabs?.[m]!==true){ack(d,false,'Chưa xác minh được quyền Admin.');return;}
    const b=document.getElementById(ids[m]);
    if(!b||b.hidden||b.disabled){ack(d,false,'Chế độ này chưa sẵn sàng trong Index.');return;}
    if(actual()!==m)b.click();
    const poll=left=>{
      if(my!==attempt)return;
      if(actual()===m){ack(d,true);return;}
      if(left>0)timer=setTimeout(()=>poll(left-1),100);
      else ack(d,false,'Index chưa mở được chế độ '+m+'.');
    };
    timer=setTimeout(()=>poll(25),40);
  }
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||e.origin!==location.origin||e.data?.type!=='ARK_ADMIN_USER_MODE_V1')return;
    if(!Number.isSafeInteger(e.data.seq)||e.data.seq<0||e.data.seq<desired.seq)return;
    choose(e.data.mode,e.data.seq);
  });
  new MutationObserver(scheduleSync).observe(root,{attributes:true,attributeFilter:['data-mode','data-ark80-tab']});
  document.addEventListener('ark-admin-embed-ready',()=>{authorization='granted';choose(desired.mode,desired.seq);});
  document.addEventListener('ark-admin-embed-denied',()=>{
    authorization='denied';attempt++;if(timer)clearTimeout(timer);ack(desired,false,'Phiên Admin không hợp lệ hoặc đã hết hạn.');
  });
  if(root.dataset.arkAdminSessionVerified==='1'&&window.ARKUserTabPolicyV2?.loaded){authorization='granted';choose(desired.mode,desired.seq);}

}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
