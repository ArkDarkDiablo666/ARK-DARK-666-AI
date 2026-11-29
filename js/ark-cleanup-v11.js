/* ARK_WEBVIEW_BUNDLE_V11 */
(()=>{
'use strict';if(window.ARKCleanupV11)return;window.ARKCleanupV11=true;
const $=id=>document.getElementById(id);
const hide=(el,v)=>{if(!el)return;const n=v?'1':'0';if(el.dataset.arkBundleHide!==n)el.dataset.arkBundleHide=n;};
let filesShown=false,wasCell=false;
function notebook(){
 const root=$('arkNotebookV2'),cells=$('nbCells');if(!root||!cells)return;
 // V41 explicitly distinguishes an actual file selection from a notebook cell selection.
 const on=root.classList.contains('ark41-cell-mode');
 if(on!==wasCell){filesShown=false;wasCell=on;}
 const ch=cells.previousElementSibling;
 hide(cells,!on);if(ch&&/NOTEBOOK CELLS/i.test(ch.textContent))hide(ch,!on);
 hide($('nbRunAll'),!on);hide($('nbExportIpynb'),!on);
 // Keep all saved files/cells. Only change visibility, never edit project state.
 const tree=$('nbTree'),head=tree?.previousElementSibling;
 if(!tree)return;
 let toggle=$('arkBundleFilesToggle');
 if(!toggle&&$('ark41OpenNotebook')){
   toggle=document.createElement('button');toggle.id='arkBundleFilesToggle';toggle.type='button';toggle.className='ark-bundle-files-toggle';
   toggle.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3z"/></svg> Tệp dự án';
   (head||tree).before(toggle);toggle.onclick=()=>{filesShown=!filesShown;notebook();};
 }
 if(toggle){hide(toggle,!on);toggle.setAttribute('aria-expanded',String(filesShown));
   // The newer explorer may render into a separate tree: don't hide it unless it is identified.
   hide(tree,on&&!filesShown);if(head&&/FILE DỰ ÁN|TỆP DỰ ÁN/i.test(head.textContent))hide(head,on&&!filesShown);
 }
}
const topPattern=/scroll[\s_-]*(?:to[\s_-]*)?top|back[\s_-]*to[\s_-]*top|ark[\s_-]*v\d+[\s_-]*top|về\s+đầu\s+trang|lên\s+đầu\s+trang|cuộn\s+lên|đẩy\s+trang\s+lên|scroll\s+to\s+top/i;
function isTop(el){return topPattern.test([el.id,el.getAttribute('class'),el.getAttribute('title'),el.getAttribute('aria-label')].join(' '));}
function tops(doc,embedded){
 const bs=[...doc.querySelectorAll('button,a,[role="button"]')].filter(isTop);
 // Prefer the site's existing V33 control, if recognized. No fake duplicate is created.
 const keep=bs.find(x=>/33/i.test(x.id+' '+x.className))||bs[0];
 bs.forEach(x=>{const v=embedded||x!==keep?'1':'0';if(x.dataset.arkBundleTopHide!==v)x.dataset.arkBundleTopHide=v;});
}
const observed=new WeakSet();
function frames(){
 const frame=$('arkUsFrame');if(!frame)return;
 try{const d=frame.contentDocument;if(!d?.head||!d.body)return;
 if(!d.getElementById('arkBundleFrameStyle')){const st=d.createElement('style');st.id='arkBundleFrameStyle';st.textContent='[data-ark-bundle-top-hide="1"]{display:none!important}';d.head.append(st);}
 tops(d,true);
 if(!observed.has(d)){observed.add(d);new MutationObserver(()=>tops(d,true)).observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','title','aria-label']});}
 }catch(_){/* same-origin only */}
}
let embedded=false;try{embedded=window.frameElement?.id==='arkUsFrame';}catch(_){}
function sync(){notebook();tops(document,embedded);frames();}
function boot(){sync();let queued=false;new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;sync();});}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','title','aria-label']});
 document.addEventListener('load',e=>{if(e.target.id==='arkUsFrame')frames();},true);window.addEventListener('pageshow',sync);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();