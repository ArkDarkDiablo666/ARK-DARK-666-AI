/* ARK_DIRECT_5IN1_20261115 */
(()=>{
'use strict';
if(window.ARKDirect5in1)return;

const $=id=>document.getElementById(id);

const toast=(m,k='info')=>{
 if(window.ARKToastSyncV33?.notify)
  window.ARKToastSyncV33.notify(m,k,'ark5|'+k+'|'+m);
 else if(typeof window.ARKAdminToast==='function')
  window.ARKAdminToast(m,k,5000);
 else console.info(m);
};

// V33: Account management uses ark-users-unified-v2.js.

function agent(){
 const root=$('v-agents');
 if(!root)return;

 const sub=$('agSub');
 if(sub){
  sub.setAttribute('role','tablist');
  for(const b of sub.querySelectorAll('button'))
   b.setAttribute(
    'aria-selected',
    String(b.classList.contains('on'))
   );
 }

 for(const id of ['tAgents','tSkills']){
  const t=$(id);

  if(t&&!t.parentElement.classList.contains(
   'ark-agent-scroll'
  )){
   const d=document.createElement('div');
   d.className='ark-agent-scroll';
   t.before(d);
   d.append(t);
  }
 }
}

function arrows(){
 for(const b of
  $('arkSrIssueFilter')?.querySelectorAll('button')||[]
 ){
  const p=b.querySelector('svg path');
  if(!p)continue;

  if(b.textContent.includes('Ẩn tất cả'))
   p.setAttribute('d','m18 15-6-6-6 6');

  if(b.textContent.includes('Hiện tất cả'))
   p.setAttribute('d','m6 9 6 6 6-6');
 }
}

function tabs(){
 for(const b of
  $('tabs')?.querySelectorAll(
   '[data-v="rows"],[data-v="events"]'
  )||[]
 )b.remove();
}

function refresh(){
 $('arkAccountPanel')?.remove();
 agent();
 arrows();
 tabs();
}

window.ARKDirect5in1={
 version:'ARK_DIRECT_5IN1_20261115',
 refresh
};

if(document.readyState==='loading')
 document.addEventListener(
  'DOMContentLoaded',refresh,{once:true}
 );
else refresh();
})();
