
/* ARK_SR_ISSUES_SCROLL_UNIFIED_V2_20261115 */
(()=>{
'use strict';
if(window.ARKSRIssuesScrollV2)return;

const $=id=>document.getElementById(id);
let only=true;
let pending=false;
let scheduled=false;
let observer=null;
const opened=new Map();
const decorated=new WeakSet();

const svg=up=>{
  const n=document.createElementNS(
    'http://www.w3.org/2000/svg','svg'
  );
  n.setAttribute('viewBox','0 0 24 24');
  n.setAttribute('aria-hidden','true');

  const p=document.createElementNS(
    'http://www.w3.org/2000/svg','path'
  );
  p.setAttribute(
    'd',
    up?'m18 15-6-6-6 6':'m6 9 6 6 6-6'
  );
  n.append(p);
  return n;
};

const pathOf=c=>
  c.dataset.arkSrPath||
  c.querySelector('h4')?.textContent?.split(' — ')[0]||
  c.id;

const items=c=>[...c.querySelectorAll('.sr-issue')];

const isPending=n=>
  n.dataset.arkSrKind==='pending'||
  (
    n.dataset.arkSrKind!=='candidate' &&
    /không kiểm tra được đoạn này|cần xác minh/i.test(
      n.querySelector('strong')?.textContent||''
    )
  );

function title(btn,expanded){
  btn.replaceChildren(
    svg(expanded),
    document.createTextNode(
      expanded?'Ẩn lỗi':'Hiện lỗi'
    )
  );
  btn.setAttribute('aria-expanded',String(expanded));
}

function decorate(card){
  if(decorated.has(card))return;

  const h=card.querySelector('h4');
  if(!h)return;

  const path=pathOf(card);
  const nodes=items(card);

  const head=document.createElement('div');
  head.className='ark-srf-head';

  const count=document.createElement('span');
  count.className='ark-srf-count';

  const body=document.createElement('div');
  body.className='ark-srf-details';
  body.id='ark-srf-detail-'+(
    card.id||String(Math.random()).slice(2)
  ).replace(/[^\w-]/g,'-');
  body.hidden=!opened.get(path);

  const btn=document.createElement('button');
  btn.type='button';
  btn.className='ghost ark-srf-toggle';
  btn.setAttribute('aria-controls',body.id);
  title(btn,!body.hidden);

  btn.addEventListener('click',()=>{
    body.hidden=!body.hidden;
    opened.set(path,!body.hidden);
    title(btn,!body.hidden);
  });

  h.replaceWith(head);
  head.append(h,count,btn);
  head.insertAdjacentElement('afterend',body);

  nodes.forEach(n=>body.append(n));
  decorated.add(card);
}

function checkbox(label,id,checked){
  const el=document.createElement('label');
  const box=document.createElement('input');

  box.type='checkbox';
  box.id=id;
  box.checked=checked;

  el.append(box,document.createTextNode(label));
  return [el,box];
}

function bar(host){
  if($('arkSrIssueFilter'))return;

  const node=document.createElement('div');
  node.id='arkSrIssueFilter';
  node.setAttribute('role','group');
  node.setAttribute(
    'aria-label','Bộ lọc kết quả Self-Review'
  );

  const [l1,c1]=checkbox(
    'Chỉ file có lỗi','arkSrOnlyIssues',true
  );
  const [l2,c2]=checkbox(
    'Hiện cả cần xác minh','arkSrShowPending',false
  );

  const open=document.createElement('button');
  const close=document.createElement('button');

  for(const [button,label,up] of [
    [open,'Hiện tất cả',false],
    [close,'Ẩn tất cả',true]
  ]){
    button.type='button';
    button.className='ghost';
    button.append(
      svg(up),
      document.createTextNode(label)
    );
  }

  const status=document.createElement('span');
  status.id='arkSrIssueCount';
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');

  node.append(l1,l2,open,close,status);
  host.before(node);

  c1.addEventListener('change',()=>{
    only=c1.checked;
    refresh();
  });

  c2.addEventListener('change',()=>{
    pending=c2.checked;
    refresh();
  });

  const setAll=value=>{
    for(const card of host.querySelectorAll('.sr-result')){
      if(card.hidden)continue;

      const d=card.querySelector('.ark-srf-details');
      const b=card.querySelector('.ark-srf-toggle');
      if(!d||!b||b.hidden)continue;

      d.hidden=!value;
      opened.set(pathOf(card),value);
      title(b,value);
    }
  };

  open.addEventListener('click',()=>setAll(true));
  close.addEventListener('click',()=>setAll(false));
}

function refresh(){
  const host=$('srResults');
  if(!host)return;

  host.classList.add('ark-srf-scroll');
  bar(host);

  let found=0;
  let waiting=0;
  let visible=0;

  for(const card of host.querySelectorAll('.sr-result')){
    decorate(card);

    const nodes=items(card);
    const c=nodes.filter(n=>!isPending(n)).length;
    const w=nodes.length-c;

    if(c)found++;
    else if(w)waiting++;

    for(const n of nodes){
      const hide=isPending(n)&&!pending;
      if(n.hidden!==hide)n.hidden=hide;
    }

    const hasPatch=!!card.querySelector(
      'textarea[readonly],.ark-srf-file-patch'
    );

    const show=
      !only||
      c>0||
      (pending&&w>0)||
      hasPatch;

    if(card.hidden===show)card.hidden=!show;
    if(show)visible++;

    const count=card.querySelector('.ark-srf-count');
    const btn=card.querySelector('.ark-srf-toggle');

    if(count){
      const s=[
        c?`${c} phát hiện AI`:'',
        pending&&w?`${w} cần xác minh`:''
      ].filter(Boolean).join(' · ');

      if(count.textContent!==s)count.textContent=s;
      count.hidden=!s;
    }

    if(btn){
      btn.hidden=!(c+(pending?w:0));
    }
  }

  const node=$('arkSrIssueCount');

  const msg=
    `${found} file có phát hiện · `+
    `${waiting} file chỉ cần xác minh · `+
    `đang hiện ${visible}`;

  if(node&&node.textContent!==msg){
    node.textContent=msg;
  }
}

function schedule(){
  if(scheduled)return;
  scheduled=true;

  requestAnimationFrame(()=>{
    scheduled=false;
    refresh();
  });
}

function init(){
  const host=$('srResults');
  if(!host)return;

  refresh();

  observer=new MutationObserver(schedule);
  observer.observe(host,{
    childList:true,
    subtree:true
  });
}

window.ARKSRIssuesScrollV2=Object.freeze({
  version:'ARK_SR_ISSUES_SCROLL_UNIFIED_V2',
  refresh,
  inspect:()=>({
    only,
    pending,
    observing:!!observer
  })
});

window.ARKSRIssuesOnlyV1=
  window.ARKSRIssuesScrollV2;

if(document.readyState==='loading'){
  document.addEventListener(
    'DOMContentLoaded',
    init,
    {once:true}
  );
}else{
  init();
}
})();
