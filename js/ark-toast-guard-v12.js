/* ARK TOAST GUARD V12 - error-only fallback; never claim action success. */
(()=>{'use strict';if(window.__ARKToastGuardV12)return;window.__ARKToastGuardV12=true;
let lastClick=0,lastToast=0;const ignore=e=>{const el=e.target instanceof Element?e.target:null;return !!el?.closest('[data-v],#tabs,.tab,.tabs,[role="tab"],.nb-v11-item');};
document.addEventListener('click',e=>{if(e.isTrusted&&!ignore(e))lastClick=Date.now();},true);
function notify(){const now=Date.now();if(now-lastClick>10000||now-lastToast<15000)return;lastToast=now;
  const msg='Thao tác vừa xảy ra lỗi JavaScript. Hãy kiểm tra Console và nhật ký hệ thống.';
  if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(msg,'err','ark-uncaught-v12');
  else if(typeof window.ARKAdminToast==='function')window.ARKAdminToast(msg,'err');
  if(window.ARKAuditV12?.record)void window.ARKAuditV12.record('ui.unhandled_error',{source:'ui'},'error');
}
window.addEventListener('error',e=>{if(e instanceof ErrorEvent)notify();});window.addEventListener('unhandledrejection',notify);
})();
