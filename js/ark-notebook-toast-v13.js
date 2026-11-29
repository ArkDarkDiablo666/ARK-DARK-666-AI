/* ARK NOTEBOOK TOAST COVERAGE V13: state-verifiable changes only, no false success. */
(()=>{'use strict';if(window.ARKNotebookToastsV13)return;
const root=document.getElementById('arkNotebookV2');if(!root)return;
const bridge=()=>window.ARKNotebookBridgeV7;
const specs={nbNewFile:{label:'file mới',key:'files',delta:1},nbNewFolder:{label:'thư mục mới',key:'folders',delta:1},nbAddCell:{label:'cell mới',key:'cells',delta:1}};
const nativeToasts=()=>new Set([...document.querySelectorAll('#toasts .toast:not(.ask)')]);
const notify=(message,kind,key)=>{if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(message,kind,key);else if(window.ARKAdminToast)window.ARKAdminToast(message,kind);else console.info('[ARK toast]',message);};
function state(){try{const d=bridge()?.get(false);if(!d)return null;return {files:new Set((d.files||[]).map(x=>x.path)),folders:new Set(d.folders||[]),cells:Array.isArray(d.cells)?d.cells.length:undefined};}catch(_){return null;}}
const count=(snap,key)=>key==='cells'?snap.cells:snap[key]?.size;
let active=null;
function compare(){if(!active)return;const now=state();if(!now)return;const n0=count(active.before,active.key),n1=count(now,active.key);if(typeof n0!=='number'||typeof n1!=='number'||n1<=n0)return;
 const info=active;active=null;clearTimeout(info.timer);
 // Avoid duplicate notifications when Notebook itself already generated a toast.
 if([...nativeToasts()].some(node=>!info.toasts.has(node)))return;
 // The persisted Notebook state actually changed; don't claim success just on click.
 notify('Đã tạo '+(n1-n0)+' '+info.label+'.','ok','ark-nb-created-v13-'+info.id);
}
function boot(){if(window.ARKNotebookToastsV13)return;
  for(const [id,spec] of Object.entries(specs))document.getElementById(id)?.addEventListener('click',()=>{
    const before=state();if(!before)return;
    if(active)clearTimeout(active.timer);
    active={...spec,id,before,toasts:nativeToasts(),timer:setTimeout(()=>{active=null;},90000)};
    // Existing Notebook code may fire an event or update synchronously.
    for(const ms of [100,400,1200])setTimeout(compare,ms);
  },true);
  document.addEventListener('ark-nb-v7-changed',compare);
  window.ARKNotebookToastsV13=Object.freeze({version:'V13',checkedButtons:Object.keys(specs)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
