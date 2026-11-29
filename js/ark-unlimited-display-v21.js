/* ARK_DISPLAY_V21_20261118: full-content display and optional full-text inspector. */
(()=>{
 'use strict';
 if(window.ARKDisplayV21)return;
 document.documentElement.classList.add('ark-display-v21');
 const codeEditorName=/^(nbCode|codeEditor|arkCodeEditor|sourceEditor)$/i;
 function normalizeCodeEditor(el){
   if(!(el instanceof HTMLTextAreaElement))return;
   if(!codeEditorName.test(el.id||''))return;
   if(el.hasAttribute('maxlength'))el.removeAttribute('maxlength');
   // Removing maxlength makes the textarea unlimited; assigning -1 throws in browsers.
   el.spellcheck=false;
 }
 function normalizeKnown(){for(const el of document.querySelectorAll('textarea[id]'))normalizeCodeEditor(el);}
 document.addEventListener('focusin',e=>normalizeCodeEditor(e.target),true);
 function installInspector(){
   if(document.getElementById('ark21FullOverlay'))return;
   const overlay=document.createElement('div');overlay.id='ark21FullOverlay';overlay.hidden=true;
   overlay.setAttribute('role','presentation');
   const dialog=document.createElement('section');dialog.id='ark21FullDialog';
   dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
   dialog.setAttribute('aria-label','Xem toàn bộ nội dung');
   const header=document.createElement('div');header.id='ark21FullHeader';
   const title=document.createElement('h3');title.textContent='Xem toàn bộ nội dung';
   const actions=document.createElement('div');actions.id='ark21FullActions';
   const copy=document.createElement('button');copy.type='button';copy.textContent='Sao chép toàn bộ';
   const close=document.createElement('button');close.type='button';close.textContent='Đóng';
   const text=document.createElement('pre');text.id='ark21FullText';text.tabIndex=0;
   actions.append(copy,close);header.append(title,actions);dialog.append(header,text);overlay.append(dialog);
   document.body.append(overlay);
   let prevFocus=null;
   function shut(){overlay.hidden=true;text.textContent='';(prevFocus?.isConnected?prevFocus:null)?.focus?.();}
   close.addEventListener('click',shut);
   overlay.addEventListener('click',e=>{if(e.target===overlay)shut();});
   document.addEventListener('keydown',e=>{if(!overlay.hidden&&e.key==='Escape'){e.preventDefault();shut();}});
   copy.addEventListener('click',async()=>{
     try{await navigator.clipboard.writeText(text.textContent||'');copy.textContent='Đã sao chép';}
     catch{copy.textContent='Không thể sao chép';}
   });
   window.ARKDisplayV21={
     version:'V21',
     showFull(value,name){prevFocus=document.activeElement;title.textContent=name||'Xem toàn bộ nội dung';
       text.textContent=String(value??'');copy.textContent='Sao chép toàn bộ';overlay.hidden=false;
       text.scrollTop=0;text.scrollLeft=0;close.focus();},
     normalize:normalizeKnown
   };
 }
 function addKnownButtons(){
   const targets=[
     {id:'nbOutput',name:'Kết quả biên dịch',selector:'.nb-results-head'},
     {id:'codeText',name:'Mã nguồn',selector:'.code-output-head'},
     {id:'ark21Report',name:'Báo cáo',selector:'.report-head'}
   ];
   for(const t of targets){const el=document.getElementById(t.id);if(!el||el.dataset.ark21Full)return;
     const host=el.closest('.nb-results,.code-output,.ark-report')||el.parentElement;
     const bar=host?.querySelector(t.selector);
     if(!bar)continue;
     const btn=document.createElement('button');btn.type='button';btn.className='ark21-full-trigger';
     btn.textContent='Xem đầy đủ';btn.title='Mở toàn bộ nội dung trong khung có cuộn, không cắt theo số dòng';
     btn.addEventListener('click',()=>window.ARKDisplayV21.showFull(el.value??el.textContent,t.name));
     bar.append(btn);el.dataset.ark21Full='1';
   }
 }
 function boot(){normalizeKnown();installInspector();addKnownButtons();
   // The tab can be mounted lazily. Rechecking on real user interaction avoids
   // a document-wide MutationObserver on large output (e.g. 100k lines).
   document.addEventListener('pointerdown',e=>{
     if(e.target?.closest?.('#arkNotebookV2,.nb-results,.code-output,.ark-report'))addKnownButtons();
   },true);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
