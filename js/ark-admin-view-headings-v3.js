/* ARK_ADMIN_PAGE_TOP_AND_USERS_SINGLE_V3_20261115 */
(()=>{'use strict';
  if(window.ARKAdminPageTopV3) return;
  const $=id=>document.getElementById(id);
  const title={
    overview:['Tổng quan ARK AI','Thống kê Request, token, chi phí và hiệu suất hệ thống theo thời gian.'],
    users:['Người dùng ARK AI','Thống kê sử dụng và quản lý Khóa/Mở khóa tài khoản trong cùng một danh sách.'],
    activity:['Giám sát hoạt động ARK AI','Request, Nhật ký và hoạt động AI theo nguồn phát sinh; dữ liệu đọc trực tiếp từ D1.'],
    settings:['Cài đặt ARK AI','Quản lý quyền hiển thị tab và cấu hình của hệ thống.'],
    agents:['Agent ARK AI','Quản lý Agent, Skill và Công cụ trong một giao diện.'],
    connections:['Kết nối ứng dụng ARK AI','Quản lý nền tảng, OAuth, adapter và trạng thái kết nối.'],
    analysis:['Phân tích & Cải tiến hệ thống','Kiểm tra hệ thống, phân tích mã nguồn và đóng gói các đề xuất nâng cấp.']
  };
  let last='',scheduled=false, oldRemoved=0;
  function dropOld(){
    const old=$('arkAccountLockPanel');
    if(old){old.remove();oldRemoved++;}
  }
  function current(){
    const btn=document.querySelector('#tabs button[data-v].on');
    if(btn && title[btn.dataset.v])return btn.dataset.v;
    for(const [k] of Object.entries(title)){
      const panel=$('v-'+k);if(panel && !panel.hidden && getComputedStyle(panel).display!=='none')return k;
    }
    return 'overview';
  }
  function analysisSub(){
    const active=document.querySelector('#v-analysis .ark31-nav button[aria-selected="true"]');
    const sub=active?.dataset?.ark31||window.__ark31Sub||'review';
    return {review:'Kiểm tra hệ thống ARK AI',github:'GitHub & Nâng cấp',reverse:'Dịch ngược & Đóng gói'}[sub]||'Kiểm tra hệ thống ARK AI';
  }
  function orderCompletion(){
    const panel=$('arkCompletionStatsV1'),analysis=$('v-analysis');
    if(!panel||!analysis||panel.parentElement!==analysis)return;
    const anchor=$('ark31NoReview') || analysis.querySelector('.ark31-foot') || analysis.querySelector('.ark31-nav');
    if(anchor&&anchor.nextElementSibling!==panel)anchor.insertAdjacentElement('afterend',panel);
  }
  function sync(){
    const box=$('arkAdminPageTopV3');if(!box)return;
    dropOld();orderCompletion();
    const tab=current();let data=title[tab]||title.overview;
    if(tab==='analysis')data=[data[0],analysisSub()+' · '+data[1]];
    const key=tab+'|'+data[1];if(key===last)return;last=key;
    $('arkAdminTopTitleV3').textContent=data[0];
    $('arkAdminTopDescV3').textContent=data[1];
    const counter=$('av3Counter'),slot=$('arkAdminTopCounterV3');
    if(slot){slot.hidden=tab!=='activity';if(tab==='activity'&&counter&&counter.parentElement!==slot)slot.appendChild(counter);}
  }
  function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;sync()})}
  function mount(){
    const app=$('app'),nav=$('tabs');if(!app||!nav)return;
    let head=$('arkAdminPageTopV3');
    if(!head){
      head=document.createElement('div');head.id='arkAdminPageTopV3';head.setAttribute('role','region');head.setAttribute('aria-label','Tiêu đề trang quản trị');
      const left=document.createElement('div');left.className='ark-top-title';
      const h=document.createElement('h2');h.id='arkAdminTopTitleV3';
      const p=document.createElement('p');p.id='arkAdminTopDescV3';left.append(h,p);
      const right=document.createElement('div');right.id='arkAdminTopCounterV3';right.className='ark-top-counter';right.hidden=true;
      head.append(left,right);app.insertBefore(head,app.firstChild);
    }
    document.documentElement.classList.add('ark-admin-page-top-v3');
    sync();
    const obs=new MutationObserver(schedule);
    obs.observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
    const analysis=$('v-analysis');if(analysis){
      const nav2=analysis.querySelector('.ark31-nav');if(nav2)obs.observe(nav2,{subtree:true,attributes:true,attributeFilter:['aria-selected','class']});
    }
    const users=$('v-users');if(users){
      const uobs=new MutationObserver(()=>{if($('arkAccountLockPanel'))dropOld()});
      uobs.observe(users,{childList:true,subtree:false});
      // Legacy implementation may insert directly into a nested card; cleanup on click/view changes too.
    }
    nav.addEventListener('click',schedule);
    window.addEventListener('pageshow',schedule);
    document.addEventListener('click',e=>{
      if(e.target?.closest?.('#v-analysis .ark31-nav'))schedule();
      if(e.target?.closest?.('#tabs [data-v="users"]'))dropOld();
    });
    // The V1 panel can be injected during DOMContentLoaded; allow late modules to settle.
    queueMicrotask(()=>{dropOld();orderCompletion();schedule()});
  }
  window.ARKAdminPageTopV3=Object.freeze({version:'ARK_ADMIN_PAGE_TOP_AND_USERS_SINGLE_V3_20261115',refresh:sync,inspect:()=>({view:current(),removedLegacyPanels:oldRemoved,hasUnified:!!$('arkUsersUnifiedPanel'),hasOld:!!$('arkAccountLockPanel')})});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
