/* ARK V28 — Admin only: hand off current Code workspace to App Packaging via IndexedDB. */
(()=>{'use strict';if(window.ARKCodeToStudioV28)return;
const $=id=>document.getElementById(id);
function openDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('ARK_ADMIN_BUILD_HANDOFF_V28',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('jobs'))q.result.createObjectStore('jobs')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function store(bundle){const db=await openDB();try{await new Promise((ok,no)=>{const tx=db.transaction('jobs','readwrite');tx.objectStore('jobs').put(bundle,'latest');tx.oncomplete=ok;tx.onerror=()=>no(tx.error)})}finally{db.close()}}
async function approved(){const key=localStorage.getItem('ptv_gid')||'';if(!key)return false;try{const r=await fetch('/api/admin/ark-studio',{headers:{'x-google-id':key},cache:'no-store'});return r.ok}catch{return false}}
let busy=false;
function install(){const anchor=$('dlZip');if(!anchor||$('arkCodeBuildNowV28'))return;
 const btn=document.createElement('button');btn.id='arkCodeBuildNowV28';btn.type='button';btn.className='ghost';btn.textContent='Đóng gói ứng dụng';btn.title='Chỉ Admin — gửi dự án Code hiện tại sang Admin Studio';btn.hidden=true;anchor.insertAdjacentElement('afterend',btn);
 btn.addEventListener('click',async()=>{if(busy)return;busy=true;btn.disabled=true;try{
  if(!await approved())throw Error('Không có quyền Admin hoặc phiên hết hạn');
  const raw=window.ARKCodeBundleV28?.();if(!raw||!raw.blob)throw Error('Khung Code chưa có file để đóng gói');
  const blob=raw.blob instanceof Blob?raw.blob:new Blob([raw.blob],{type:'application/zip'});
  if(blob.size>35*1024*1024)throw Error('ZIP quá 35 MiB; tải về và chia nhỏ dự án');
  await store({blob,name:raw.name||'ark-code.zip',at:Date.now()});
  window.open('/admin?studio=1','_blank','noopener');
 }catch(e){const message='Không thể chuyển sang Đóng gói: '+e.message; if(typeof Toast!=='undefined' && Toast && typeof Toast.notify==='function'){Toast.notify(message,'err');}else{btn.title=message;btn.setAttribute('aria-label',message);const note=document.getElementById('arkBuildHandoffErrorV29')||document.createElement('span');note.id='arkBuildHandoffErrorV29';note.setAttribute('role','alert');note.style.color='var(--bad,#ff6b6b)';note.style.fontSize='12px';note.textContent=message;if(!note.isConnected)btn.insertAdjacentElement('afterend',note);}}finally{busy=false;btn.disabled=false}});
 let requested=false;async function reveal(){if(requested)return;requested=true;btn.hidden=!await approved();requested=false}
 reveal();window.addEventListener('storage',e=>{if(e.key==='ptv_gid')reveal()});const acct=$('acct');if(acct){let timer;new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(reveal,250)}).observe(acct,{childList:true,subtree:true})}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
window.ARKCodeToStudioV28={version:28};
})();
