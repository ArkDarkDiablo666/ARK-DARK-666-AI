
/* ARK_SCROLL_TOP_V33 */

(()=>{
  'use strict';

  if(window.ARKScrollTopV33)return;

  let last=null;
  let lastAt=0;

  const scrollRoot=()=>
    document.scrollingElement||document.documentElement;

  const scrolled=el=>
    el && el.scrollTop>0 &&
    el.scrollHeight>el.clientHeight+8;

  function boot(){
    if(document.getElementById('ark33ScrollTop'))return;

    const btn=document.createElement('button');

    btn.id='ark33ScrollTop';
    btn.type='button';
    btn.title='Trở lên đầu trang hoặc đầu khung đang xem';

    btn.setAttribute(
      'aria-label',
      'Lên đầu trang hoặc đầu khung đang xem'
    );

    btn.innerHTML=`
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7"/>
      </svg>
    `;

    document.body.appendChild(btn);

    document.addEventListener('scroll',event=>{
      const t=event.target;

      if(t instanceof Element &&
         t!==scrollRoot() &&
         scrolled(t)){
        last=t;
        lastAt=Date.now();
      }
    },true);

    btn.addEventListener('click',()=>{
      const active=document.activeElement;
      let p=active instanceof Element?active:null;
      let target=null;

      for(let i=0;p&&i<12;i++,p=p.parentElement){
        if(scrolled(p)){
          target=p;
          break;
        }
      }

      if(
        !target &&
        last &&
        document.contains(last) &&
        scrolled(last) &&
        Date.now()-lastAt<12000
      ){
        target=last;
      }

      const opts={
        top:0,
        behavior:window.matchMedia?.(
          '(prefers-reduced-motion: reduce)'
        ).matches?'instant':'smooth'
      };

      if(target){
        target.scrollTo(opts);
      }else{
        scrollRoot().scrollTo(opts);
        window.scrollTo(opts);
      }
    });
  }

  window.ARKScrollTopV33=Object.freeze({
    version:'33',
    goTop:()=>
      document.getElementById('ark33ScrollTop')?.click()
  });

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',boot,{once:true});
  }else{
    boot();
  }
})();
