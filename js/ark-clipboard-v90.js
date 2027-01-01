/* ARK V90: clipboard files only, shared by User and Admin. No clipboard read
   permission, no network, no global event listener, no source mutation. */
(()=>{'use strict';
function files(data){
 if(!data)return [];
 const direct=Array.from(data.files||[]).filter(f=>f&&typeof f.arrayBuffer==='function');
 if(direct.length)return direct;
 return Array.from(data.items||[]).filter(i=>i.kind==='file').map(i=>{try{return i.getAsFile()}catch{return null}}).filter(f=>f&&typeof f.arrayBuffer==='function');
}
function visible(e){return !!e&&!e.closest('[hidden],[aria-hidden="true"]')&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';}
function inScope(e,root,loose=false){
 if(!visible(root)||e.defaultPrevented)return false;
 // A modal owns its own input. Do not turn clipboard input there into a Chat attachment.
 if([...document.querySelectorAll('[role="dialog"][aria-modal="true"],#toasts .toast.ask')].some(x=>visible(x)&&!root.contains(x)))return false;
 if(root.contains(e.target))return true;
 if(!loose)return false;
 // The user may have clicked a tab or the result background, rather than an input.
 // Only claim files when the actual legacy content shell is active, and no outside
 // text field/dialog owns the paste. Text-only clipboard input is never canceled.
 const el=e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
 return !el;
}
let seq=0;
function named(f,i=0){if(!/^image\//i.test(f.type))return f;const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/bmp':'bmp','image/tiff':'tiff'})[f.type]||'png';return new File([f],`anh-chup-${Date.now()}-${++seq}-${i}.${ext}`,{type:f.type,lastModified:f.lastModified});}
window.ARKClipboardV90=Object.freeze({files,visible,inScope,named});
})();
