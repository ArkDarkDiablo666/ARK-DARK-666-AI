// ARK_MEMORY_IDENTITY_V13: isolate browser chat cache by signed-in Google account.
(() => {
 'use strict';
 const k='ark_mem_browser_owner';
 const user=()=>{try{if(!localStorage.getItem('ptv_gid')||!(Number.isFinite(Number(localStorage.getItem('ptv_gexp')))&&Number(localStorage.getItem('ptv_gexp'))>Date.now()))return 'guest';return JSON.parse(localStorage.getItem('ptv_guser')||'{}').email?.toLowerCase()||'guest';}catch{return 'guest';}};
 const cacheKey=(id,suffix)=>'ark_mem_browser_'+encodeURIComponent(id)+'_'+suffix;
 function switchOwner(){
  const next=user();const prior=localStorage.getItem(k);
  if(!prior){localStorage.setItem(k,next);return false;}
  if(prior===next)return false;
  localStorage.setItem(cacheKey(prior,'convs'),localStorage.getItem('ptv_convs')||'[]');
  localStorage.setItem(cacheKey(prior,'current'),localStorage.getItem('ptv_cur')||'');
  localStorage.setItem('ptv_convs',localStorage.getItem(cacheKey(next,'convs'))||'[]');
  localStorage.setItem('ptv_cur',localStorage.getItem(cacheKey(next,'current'))||'');
  localStorage.setItem(k,next);
  return true;
 }
 switchOwner();
 for(const name of ['ark:login','ark:logout'])window.addEventListener(name,()=>{if(switchOwner())location.reload();});
 window.ARKMemoryIdentity={current:user};
})();
