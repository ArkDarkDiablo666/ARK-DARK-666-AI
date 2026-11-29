/* ARK NOTEBOOK DIRECT ACTIONS V12: reuse the actual V11 action functions. */
(()=>{'use strict';if(window.ARKNotebookControlsV12)return;
const $=id=>document.getElementById(id);
const root=$('arkNotebookV2');if(!root)return;
let ready=false;
const getStudio=()=>window.ARKCompilerStudioV11;
const textSelected=()=>{const x=getStudio()?.getSelected?.();if(x?.path)return x;const el=$('nbV11Tree')?.querySelector('.nb-v11-item.on');return el?{path:el.title,folder:el.classList.contains('folder')}:null;};
function boot(){if(ready)return;const tree=$('nbV11Tree'),aside=root.querySelector('.nb-explorer'),studio=getStudio();if(!tree||!aside||!studio?.doAction)return;
  ready=true;root.classList.add('ark-v12');
  const bar=document.createElement('div');bar.id='arkNbSelectedActionsV12';bar.setAttribute('aria-label','Thao tác trên file và thư mục đã chọn');
  const summary=document.createElement('span');summary.className='ark-nb-v12-selection';summary.textContent='Chọn file hoặc thư mục';
  const rename=document.createElement('button');rename.type='button';rename.textContent='Đổi tên';rename.title='Đổi tên file/thư mục đang chọn';rename.id='arkNbRenameV12';
  const remove=document.createElement('button');remove.type='button';remove.textContent='Xóa';remove.title='Xóa file/thư mục đang chọn';remove.id='arkNbDeleteV12';
  bar.append(summary,rename,remove);tree.before(bar);
  function update(){const x=textSelected();summary.textContent=x?.path?x.path:'Chọn file hoặc thư mục';rename.disabled=remove.disabled=!x?.path;}
  rename.addEventListener('click',()=>{const x=textSelected();if(x){studio.doAction('rename',x);setTimeout(update,100);}});
  remove.addEventListener('click',()=>{const x=textSelected();if(x){studio.doAction('delete',x);setTimeout(update,100);}});
  tree.addEventListener('click',()=>requestAnimationFrame(update));tree.addEventListener('contextmenu',()=>requestAnimationFrame(update));
  new MutationObserver(update).observe(tree,{childList:true,subtree:false});update();
  const main=root.querySelector('.nb-main');
  if(main){const drag=document.createElement('div');drag.id='arkNbSplitterV12';drag.setAttribute('role','separator');drag.setAttribute('aria-label','Kéo để thay đổi độ rộng khung file');drag.tabIndex=0;aside.after(drag);
    let saved=0;try{saved=Number(localStorage.getItem('ark_nb_side_width_v12'));}catch(_){}
    if(saved>=230&&saved<=720)root.style.setProperty('--ark-side-width',saved+'px');
    const setWidth=val=>{const w=Math.max(230,Math.min(720,val));root.style.setProperty('--ark-side-width',w+'px');try{localStorage.setItem('ark_nb_side_width_v12',String(w));}catch(_){} };
    drag.addEventListener('pointerdown',e=>{if(e.button!==0)return;const start=e.clientX,w=aside.getBoundingClientRect().width;drag.setPointerCapture(e.pointerId);const move=ev=>setWidth(w+ev.clientX-start);const end=()=>{drag.removeEventListener('pointermove',move);drag.removeEventListener('pointerup',end);drag.removeEventListener('pointercancel',end);};drag.addEventListener('pointermove',move);drag.addEventListener('pointerup',end);drag.addEventListener('pointercancel',end);});
    drag.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setWidth(aside.getBoundingClientRect().width+(e.key==='ArrowLeft'?-25:25));}});
  }
  const docbar=root.querySelector('.nb-docbar');if(docbar&&!$('arkNbFullV12')){
    const full=document.createElement('button');full.type='button';full.id='arkNbFullV12';full.textContent='Toàn màn hình';full.setAttribute('aria-pressed','false');
    const sync=()=>{const on=root.classList.contains('ark-nb-v12-full');full.textContent=on?'Thu nhỏ':'Toàn màn hình';full.setAttribute('aria-pressed',String(on));};
    full.onclick=()=>{root.classList.toggle('ark-nb-v12-full');sync();};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root.classList.contains('ark-nb-v12-full')){root.classList.remove('ark-nb-v12-full');sync();}});docbar.append(full);
  }
  window.ARKNotebookControlsV12=Object.freeze({refresh:update,version:'V12'});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
window.addEventListener('load',boot,{once:true});
const observer=new MutationObserver(()=>{if(ready){observer.disconnect();return;}boot();if(ready)observer.disconnect();});observer.observe(root,{childList:true,subtree:true});
})();
