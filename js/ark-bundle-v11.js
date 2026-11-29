/* ARK_WEBVIEW_BUNDLE_V11 */
(()=>{
'use strict';
if(window.ARKBundleV11)return;window.ARKBundleV11=true;
const role=(navigator.userAgent.match(/ARKWebViewV(\d+)\/(admin|user)/)||[])[2];
if(!role)return;
const version=(navigator.userAgent.match(/ARKWebViewV(\d+)\//)||[])[1];
const start='/ark-app-start-v'+version;
const $=id=>document.getElementById(id);
// Capture the site's original Google button, preserve its SVG and all styling.
document.addEventListener('click',e=>{
 const b=e.target.closest('button,a,[role="button"]');if(!b)return;
 const t=(b.innerText||b.getAttribute('aria-label')||'').trim();
 if(b.closest('#gBtn,#gLoginBtn')||b.matches('#acct .gwrap')||/^(đăng nhập(?: bằng google)?|sign in with google)$/i.test(t)){
   e.preventDefault();e.stopImmediatePropagation();location.assign(start);
 }
},true);
function setup(){
 if(role!=='admin')return;
 const menu=$('tabs');if(!menu||!menu.querySelector('button[data-v]')||menu.dataset.arkBundleMenu)return;
 menu.dataset.arkBundleMenu='1';menu.classList.add('ark-bundle-menu');
 const toggle=document.createElement('button');toggle.type='button';toggle.className='ark-bundle-toggle';
 toggle.innerHTML='<svg class="ark-nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu quản trị</span><svg class="ark-bundle-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
 toggle.setAttribute('aria-controls','tabs');menu.before(toggle);
 function setOpen(v){menu.classList.toggle('ark-bundle-open',v);toggle.setAttribute('aria-expanded',String(v));}
 setOpen(false);toggle.addEventListener('click',()=>setOpen(!menu.classList.contains('ark-bundle-open')));
 menu.addEventListener('click',e=>{if(e.target.closest('button[data-v],a,[role=tab]'))setOpen(false);});
}
function boot(){document.documentElement.classList.add('ark-bundle-app');if(role==='admin')document.documentElement.classList.add('ark-bundle-admin');setup();new MutationObserver(setup).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();