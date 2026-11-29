/* ARK NOTEBOOK PREVIEW V13: large result, full-screen toggle and persisted height. */
(()=>{'use strict';if(window.ARKNotebookPreviewV13)return;
const root=document.getElementById('arkNotebookV2');if(!root)return;
const $=id=>document.getElementById(id), STORE='ark_v13_preview_height';
const notify=(msg,kind='info',key='')=>{if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(msg,kind,key||('v13-'+msg));else if(window.ARKAdminToast)window.ARKAdminToast(msg,kind);else console.info('[ARK Preview]',msg);};
const audit=(action)=>{try{window.dispatchEvent(new CustomEvent('ark:workspace-audit',{detail:{action,detail:{mode:'notebook',source:'preview'}}}));}catch(_){}};
const val=n=>Math.max(400,Math.min(1100,Math.round(Number(n)||650)));
function boot(){if($('arkPreviewControlsV13'))return;const results=root.querySelector('.nb-results');const frame=$('nbPreview');if(!results||!frame)return;
  root.classList.add('ark-v13');
  const bar=document.createElement('div');bar.id='arkPreviewControlsV13';bar.setAttribute('role','group');bar.setAttribute('aria-label','Tùy chọn kích thước vùng xem trước');
  const title=document.createElement('span');title.className='ark-v13-result-title';title.textContent='Kết quả / Xem trước';
  const slider=document.createElement('input');slider.type='range';slider.min='400';slider.max='1100';slider.step='50';slider.setAttribute('aria-label','Chiều cao khung kết quả');
  const size=document.createElement('span');size.className='ark-v13-result-size';
  const expand=document.createElement('button');expand.type='button';expand.textContent='Phóng to';expand.setAttribute('aria-pressed','false');expand.id='arkPreviewExpandV13';
  const close=document.createElement('button');close.type='button';close.textContent='Thu gọn';close.hidden=true;close.id='arkPreviewCloseV13';
  bar.append(title,slider,size,expand,close);results.prepend(bar);
  let initial=650;try{initial=val(localStorage.getItem(STORE)||initial);}catch(_){initial=650;}
  slider.value=String(initial);function update(n){const h=val(n);root.style.setProperty('--ark-v13-preview-height',h+'px');size.textContent=h+'px';}
  update(initial);slider.addEventListener('input',()=>update(slider.value));
  slider.addEventListener('change',()=>{try{localStorage.setItem(STORE,slider.value);}catch(_){}notify('Đã điều chỉnh chiều cao vùng kết quả.','info','ark-preview-height-v13');audit('notebook.preview_resize');});
  function sync(on){results.classList.toggle('ark-v13-result-max',on);expand.hidden=on;close.hidden=!on;expand.setAttribute('aria-pressed',String(on));}
  expand.onclick=()=>{sync(true);notify('Đã phóng to vùng kết quả. Bấm Thu gọn hoặc Esc để quay lại.','info','ark-preview-max-v13');audit('notebook.preview_expand');};
  close.onclick=()=>{sync(false);notify('Đã thu gọn vùng kết quả.','info','ark-preview-close-v13');audit('notebook.preview_collapse');};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&results.classList.contains('ark-v13-result-max')){e.preventDefault();sync(false);}});
  // Keep the result pane expanded when HTML preview becomes visible; no extra toast when only switching tabs.
  const previewObserver=new MutationObserver(()=>{const visible=!frame.hidden;results.classList.toggle('ark-v13-has-preview',visible);});
  previewObserver.observe(frame,{attributes:true,attributeFilter:['hidden','srcdoc']});
  results.classList.toggle('ark-v13-has-preview',!frame.hidden);
  window.ARKNotebookPreviewV13=Object.freeze({version:'V13',expand:()=>sync(true),collapse:()=>sync(false)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
