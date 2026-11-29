/* ARK_TOAST_COVERAGE_V1 - no second toast system, no toast on tab navigation.
   Last-resort error reporting for user-initiated API mutations; never claims HTTP 200 means job success.
   Task modules should dispatch ark:job/ark:toast or use ARKToastSyncV33.begin/settle. */
(() => {
'use strict';
if (window.ARKToastCoverageV1) return;
let lastAction=0, lastActionLabel='', toastSerial=0;
const navSelector='nav, #tabs, #arkUsTabs, .modes, [role="tablist"], [data-v], [data-us-mode]';
const noToast = /^(?:chuyển|xem|tìm kiếm|lọc|sắp xếp|tiếp|trước|theme|đổi giao diện)$/i;
function tell(msg,kind='err',key='') {
  if (window.ARKToastSyncV33?.notify) return window.ARKToastSyncV33.notify(msg,kind,key);
  if (typeof window.ARKAdminToast==='function') return window.ARKAdminToast(msg,kind,7000);
  try { if (typeof Toast!=='undefined' && Toast.notify) return Toast.notify(msg,kind); } catch {}
  console.warn('[ARK toast coverage]',msg);return false;
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('button,[role="button"],input[type="submit"]');
 if (!b || b.closest(navSelector) || b.disabled) return;
 const label=String(b.getAttribute('aria-label')||b.title||b.textContent||b.value||'').trim().slice(0,90);
 if (!label||noToast.test(label)) return;
 lastAction=Date.now();lastActionLabel=label;
},true);
document.addEventListener('submit',e=>{if(!e.target.closest('nav')){lastAction=Date.now();lastActionLabel='Gửi biểu mẫu';}},true);
function toastFingerprint(){
 const root=document.getElementById('toasts')||document.querySelector('[data-toast-container]');
 if(!root)return '';
 return Array.from(root.querySelectorAll('.toast,[role="status"],[role="alert"]')).slice(-5)
   .map(x=>String(x.textContent||'').trim().slice(0,100)).join('|');
}
function requestInfo(input,init){
 let method='GET',url='';
 try{method=String(init?.method||input?.method||'GET').toUpperCase();url=String(typeof input==='string'?input:input?.url||'');}catch{return null;}
 if(!['POST','PUT','PATCH','DELETE'].includes(method))return null;
 try{const u=new URL(url,location.href);if(u.origin!==location.origin||!u.pathname.startsWith('/api/'))return null;
 if(/(?:\/activity|\/log(?:s)?|\/usage|\/metrics|\/telemetry|\/ping|\/heartbeat)(?:\/|$)/i.test(u.pathname))return null;
 return {method,path:u.pathname};}catch{return null;}
}
const rawFetch=window.fetch;
if(typeof rawFetch==='function'){
 window.fetch=function(input,init){
  const info=requestInfo(input,init);
  const eligible=!!info && Date.now()-lastAction<1600 && document.visibilityState==='visible';
  if(!eligible)return rawFetch.apply(this,arguments);
  const before=toastFingerprint(),started=toastSerial;
  return rawFetch.apply(this,arguments).then(resp=>{
    if(!resp.ok){setTimeout(()=>{
      if(started!==toastSerial||toastFingerprint()!==before)return;
      tell('Thao tác "'+lastActionLabel+'" chưa hoàn tất (HTTP '+resp.status+'). Xem chi tiết tại chức năng đang dùng.','err','ark-http-fallback-'+resp.status);
    },1000);}
    return resp;
  },error=>{
    setTimeout(()=>{
      if(started!==toastSerial||toastFingerprint()!==before)return;
      tell('Không kết nối được máy chủ cho thao tác vừa thực hiện.','err','ark-http-network-fallback');
    },600);
    throw error;
  });
 };
}
function initWatch(){const root=document.getElementById('toasts');if(root&&typeof MutationObserver!=='undefined'){
 const observer=new MutationObserver(()=>{toastSerial++;});observer.observe(root,{childList:true,subtree:true,characterData:true});
}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initWatch,{once:true});else initWatch();
window.addEventListener('unhandledrejection',()=>{
 if(Date.now()-lastAction<10000&&document.visibilityState==='visible')tell('Có lỗi xử lý chưa được bắt ở thao tác vừa thực hiện. Hãy xem Console.','err','ark-unhandled-promise');
});
window.ARKToastCoverageV1=Object.freeze({version:'ARK_TOAST_COVERAGE_V1',inspect:()=>({native:!!window.ARKToastSyncV33,activeAction:lastActionLabel})});
})();
