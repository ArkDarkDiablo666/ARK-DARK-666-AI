/* ARK_DIRECT_5IN1_20261115 */
(()=>{
'use strict';

const $=id=>document.getElementById(id);
if(window.ARKDirectConn)return;

function init(){
 const list=$('platforms');
 if(!list||$('arkCatalogHealth'))return;

 const box=document.createElement('div');
 box.id='arkCatalogHealth';

 const msg=document.createElement('span');
 msg.textContent=
  'Nếu danh sách nền tảng trống: kiểm tra đăng nhập, bộ lọc và API catalog.';

 const clear=document.createElement('button');
 clear.type='button';
 clear.className='ghost';
 clear.textContent='Hiện tất cả nền tảng';

 clear.onclick=()=>{
  for(const id of ['search','category','filter']){
   const e=$(id);
   if(e){
    e.value='';
    e.dispatchEvent(new Event('input',{bubbles:true}));
    e.dispatchEvent(new Event('change',{bubbles:true}));
   }
  }
 };

 const reload=document.createElement('button');
 reload.textContent='Tải lại';
 reload.className='ghost';

 reload.onclick=()=>{
  const el=$('reload');
  if(el)el.click();
  else location.reload();
 };

 box.append(msg,clear,reload);
 list.before(box);
}

window.ARKDirectConn={init};

if(document.readyState==='loading')
 document.addEventListener(
  'DOMContentLoaded',init,{once:true}
 );
else init();
})();
