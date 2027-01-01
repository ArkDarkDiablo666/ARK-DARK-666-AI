/* ARK_MOBILE_NAV_V6 — mobile-only proxy navigation; original router and policy own visibility. */
(()=>{'use strict';
if(window.ARKMobileV6)return;
const mq=matchMedia('(max-width: 900px)');const root=document.documentElement;
const items=[['mChat','Chat','chat'],['mImage','Ảnh','image'],['mVideo','Video','video'],['mCode','Code','code'],['mFilm','Phim','film'],['mDocuments','Tài liệu','documents'],['mData','Dữ liệu','data'],['mMarketing','Marketing','marketing'],['mAudio','Âm thanh','audio'],['mResearch','Research','research'],['mLibrary','Thư viện','library'],['mConnections','Kết nối','connections']];
let nav,bar,head,scheduled=false,last='',activeMode='';
function visible(b,key){if(!b||b.hidden||b.getAttribute('aria-hidden')==='true'||b.dataset.arkTabHiddenV2==='1')return false;
 const policy=window.ARKUserTabPolicyV2?.tabs;if(policy&&policy[key]===false)return false;
 const flag=root.dataset['ark'+key[0].toUpperCase()+key.slice(1)+'On'];if(flag==='0')return false;
 // Only inspect explicit hiding on the button; the parent is intentionally hidden.
 if(b.style.display==='none')return false;
 return true;}
function selected(key,b){return root.dataset.ark80Tab ? root.dataset.ark80Tab===key : (root.dataset.mode===key||b.classList.contains('active')&&(!root.dataset.mode));}
function sync(){scheduled=false;const mobile=mq.matches;root.classList.toggle('ark-mobile-v6-flow',mobile);
 if(!mobile){nav.hidden=true;last='';return;}nav.hidden=false;
 if(root.classList.contains('ark-layout-root-v5'))root.classList.remove('ark-layout-root-v5');if(head.classList.contains('menu-open'))head.classList.remove('menu-open');
 const list=items.map(([id,label,key])=>{const b=document.getElementById(id);return {id,label,key,b,allowed:visible(b,key)};}).filter(x=>x.b&&(x.key!=='connections'||x.allowed));
 const sig=JSON.stringify(list.map(x=>[x.id,x.allowed,selected(x.key,x.b),x.b.disabled,!!x.b.querySelector('svg')]));
 if(sig===last)return;last=sig;const prev=document.activeElement?.dataset.mobileTarget;
 const nodes=list.map(x=>{const b=document.createElement('button');b.type='button';b.dataset.mobileTarget=x.id;b.dataset.ark83Mode=x.key;b.disabled=!x.allowed||x.b.disabled;b.setAttribute('aria-pressed',String(x.allowed&&selected(x.key,x.b)));if(!x.allowed){b.dataset.ark83Locked='1';b.title=x.label+' — Admin chưa bật hoặc đang kiểm tra quyền';b.setAttribute('aria-label',x.label+' — Chưa được bật');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('aria-hidden','true');svg.innerHTML='<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>';b.append(svg);}else{const icon=x.b.querySelector('svg');if(icon)b.append(icon.cloneNode(true));}b.append(document.createTextNode(x.label));
 b.addEventListener('click',()=>{const real=document.getElementById(x.id);if(!visible(real,x.key)||real.disabled)return;real.click();schedule();});return b;});nav.replaceChildren(...nodes);
 if(prev){const el=nodes.find(b=>b.dataset.mobileTarget===prev);if(el)el.focus({preventScroll:true});}
}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(sync);}
function inspect(){const se=document.scrollingElement;const props=el=>{if(!el)return null;const s=getComputedStyle(el),r=el.getBoundingClientRect();return {height:r.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,overflowY:s.overflowY,position:s.position,touchAction:s.touchAction,display:s.display};};return {mobile:mq.matches,mode:root.dataset.mode,rootLocked:root.classList.contains('ark-layout-root-v5'),scrollY:window.scrollY,maxScroll:se?se.scrollHeight-se.clientHeight:0,html:props(root),body:props(document.body),shell:props(document.getElementById('shell')),nav:props(nav),tabs:[...nav.querySelectorAll('button')].map(b=>b.textContent)};}
function boot(){head=document.querySelector('body > header.top');bar=document.getElementById('modesBox');if(!head||!bar)return;nav=document.createElement('nav');nav.id='arkMobileNavV6';nav.setAttribute('aria-label','Chế độ ARK AI');nav.hidden=true;head.append(nav);
 const obs=new MutationObserver(schedule);obs.observe(bar,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-hidden','data-ark-tab-hidden-v2','disabled','style','class','aria-pressed']});obs.observe(root,{attributes:true,attributeFilter:['class','data-mode','data-ark80-tab','data-ark-documents-on','data-ark-data-on','data-ark-marketing-on','data-ark-audio-on','data-ark-research-on','data-ark-library-on','data-ark-chat-on','data-ark-image-on','data-ark-video-on','data-ark-code-on','data-ark-film-on','data-ark-connections-on']});document.addEventListener('ark-user-tabs-updated',schedule);mq.addEventListener('change',schedule);window.addEventListener('pageshow',schedule);window.ARKMobileV6={inspect,refresh:schedule};sync();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();})();
