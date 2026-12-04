// ARK_UI_SYNC_V57
(()=>{'use strict';
const root=document.documentElement;
const $=id=>document.getElementById(id);
const live=e=>!!e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
const set=(e,k,v)=>{if(e&&e.getAttribute(k)!==v)e.setAttribute(k,v);};
const setVar=(e,k,v)=>{if(e.style.getPropertyValue(k)!==v)e.style.setProperty(k,v);};
let frameType='';try{if(parent!==window&&parent.location.origin===location.origin){const id=window.frameElement?.id;if(id==='arkUsFrame')frameType='suite';else if(id==='arkConnectionsFrame')frameType='connections';}}catch(_){}
if(frameType)set(root,'data-ark57-embedded',frameType);
let queued=false,previous=false;
function schedule(){if(!queued){queued=true;requestAnimationFrame(sync);}}
function theme(){
  const t=root.dataset.theme;if(t!=='dark'&&t!=='light')return;
  for(const id of ['arkUsFrame','arkConnectionsFrame']){
    const f=$(id);if(!f)continue;
    try{const d=f.contentDocument;if(!d||f.contentWindow.location.origin!==location.origin)continue;set(d.documentElement,'data-theme',t);}catch(_){}
  }
}
function fit(){
  const app=$('app'),sec=$('v-user-suite'),f=$('arkUsFrame'),runner=$('arkUsRunner');
  const active=live(app)&&live(sec)&&live(f)&&!live(runner);
  set(root,'data-ark57-suite',active?'1':'0');
  if(!active){previous=false;return;}
  // Root page only. Keep notebook on its natural scrolling layout.
  if(!previous&&scrollY>0)window.scrollTo(0,0);previous=true;
  const vv=window.visualViewport;
  const bottom=vv?vv.offsetTop+vv.height:window.innerHeight;
  const top=sec.getBoundingClientRect().top;
  const dpr=window.devicePixelRatio||1;
  const usable=Math.max(0,Math.floor((bottom-top)*dpr)/dpr);
  // If a very tall header/soft keyboard leaves too little room, keep it usable by allowing page scroll.
  const height=Math.max(180,usable);
  setVar(sec,'--ark57-suite-height',height+'px');
}
const topPattern=/scroll[\s_-]*(?:to[\s_-]*)?top|back[\s_-]*to[\s_-]*top|về\s+đầu\s+trang|lên\s+đầu\s+trang|cuộn\s+lên|đẩy\s+trang\s+lên/i;
function topControls(){
  // Restrict to fixed/sticky page-top buttons, never editor navigation buttons.
  const items=[...document.querySelectorAll('button,a,[role="button"]')].filter(e=>{
    if(e.closest('.CodeMirror,.monaco-editor,.cm-editor,.ace_editor,#arkNotebookV2'))return false;
    const signature=[e.id,typeof e.className==='string'?e.className:'',e.getAttribute('title'),e.getAttribute('aria-label')].join(' ');
    if(!topPattern.test(signature))return false;
    const position=getComputedStyle(e).position;
    return position==='fixed'||position==='sticky'||e.getAttribute('data-ark57-hide-top')==='1';
  });
  // Keep the existing V33 page control; embedded suite uses the parent control.
  const keep=items.find(e=>/33/.test(e.id+' '+e.className))||items.find(live)||items[0];
  for(const e of items)set(e,'data-ark57-hide-top',frameType==='suite'||e!==keep?'1':'0');
}
function sync(){queued=false;fit();theme();topControls();}
function inspect(){
 const rect=e=>e?(()=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width,height:r.height};})():null;
 const f=$('arkUsFrame'),sec=$('v-user-suite'),shell=$('shell');
 let child=null;try{if(f?.contentDocument){child=rect(f.contentDocument.getElementById('shell'));}}catch(_){}
 const bottom=visualViewport?visualViewport.offsetTop+visualViewport.height:innerHeight;
 const ids=new Map();for(const e of document.querySelectorAll('[id]'))ids.set(e.id,(ids.get(e.id)||0)+1);
 const duplicates=[...ids].filter(x=>x[1]>1).map(x=>x[0]);
 return {version:'V57',theme:root.dataset.theme,embedded:frameType,suiteActive:root.getAttribute('data-ark57-suite')==='1',viewportBottom:bottom,section:rect(sec),frame:rect(f),shell:rect(shell),childShell:child,bottomGap:f&&live(f)?Math.round((bottom-f.getBoundingClientRect().bottom)*100)/100:null,bodyPaddingBottom:document.body?getComputedStyle(document.body).paddingBottom:null,horizontalOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),duplicateIds:duplicates,visibleTopButtons:[...document.querySelectorAll('button,a')].filter(e=>topPattern.test([e.id,e.className,e.title,e.getAttribute('aria-label')].join(' '))&&live(e)).length};
}
function boot(){
  if(!document.body)return;
  // Observe geometry and actual visibility, not style writes from fit().
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  for(const e of [document.querySelector('header.top'),$('arkUsTabs'),document.querySelector('#v-user-suite .ark-us-title')])if(e)ro?.observe(e);
  for(const e of [$('app'),$('v-user-suite'),$('arkUsFrame'),$('arkUsRunner')])if(e)new MutationObserver(schedule).observe(e,{attributes:true,attributeFilter:['hidden','class','src']});
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-theme']});
  // Only schedule a new scan when nodes are added/removed; no feedback on style attributes.
  // ARK_PERF_V58: no full DOM scan on chat streaming, charts or table updates.
  const topCandidate = 'button,a,[role="button"]';
  const isCandidate = e => e.nodeType===1 && e.matches(topCandidate) && topPattern.test([e.id,typeof e.className==='string'?e.className:'',e.title,e.getAttribute('aria-label')].join(' '));
  const containsCandidate = e => e.nodeType===1 && (isCandidate(e) || Array.from(e.querySelectorAll(topCandidate)).some(isCandidate));
  new MutationObserver(records=>{
    if(records.some(r=>Array.from(r.addedNodes).some(containsCandidate)||Array.from(r.removedNodes).some(containsCandidate)))schedule();
  }).observe(document.body,{childList:true,subtree:true});
  for(const id of ['arkUsFrame','arkConnectionsFrame'])$(id)?.addEventListener('load',schedule);
  $('arkUsTabs')?.addEventListener('click',schedule);
  window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);
  window.addEventListener('pageshow',schedule);window.addEventListener('storage',e=>{if(e.key==='ptv_theme'&&['light','dark'].includes(e.newValue))set(root,'data-theme',e.newValue);schedule();});
  document.fonts?.ready?.then(schedule);schedule();
  window.ARKUISyncV57=Object.freeze({refresh:schedule,inspect(){const x=inspect();console.log('[ARK UI V57]',x);return x;}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
