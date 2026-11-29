/* ARK_CONNECTOR_AUDIT_V4: thao tac nguoi dung, khong phai model request. */
(() => {
  'use strict';
  const names = new Map([
    ['kết nối lại','ui.connector_connect'],['đăng nhập & kết nối','ui.connector_connect'],
    ['ngắt tài khoản','ui.connector_disconnect'],['đọc thử','ui.connector_read'],
    ['bật','ui.connector_toggle'],['tắt','ui.connector_toggle'],
    ['ẩn','ui.connector_visibility'],['hiện lại','ui.connector_visibility'],
    ['xóa','ui.connector_delete'],['thiết lập','ui.connector_configure'],
    ['duyệt cấu hình','ui.connector_approve'],['tải lại','ui.connector_refresh']
  ]);
  function token(){
    try {
      const embed=new URLSearchParams(location.search).get('embed');
      if(embed==='admin')return sessionStorage.getItem('adm_gid')||'';
      return Date.now()<Number(localStorage.getItem('ptv_gexp')||0)?localStorage.getItem('ptv_gid')||'':'';
    } catch {return '';}
  }
  document.addEventListener('click',event=>{
    if(!event.isTrusted)return;
    const btn=event.target?.closest?.('button');
    if(!btn)return;
    const label=(btn.textContent||'').trim().toLowerCase();
    const action=names.get(label);
    if(!action)return;
    const withinCard=!!btn.closest('.platform');
    if(!withinCard && btn.id!=='reload')return;
    const t=token();if(!t)return;
    // Audit intent (attempt), not an assertion that OAuth/remote write succeeded.
    fetch('/api/activity/track',{method:'POST',credentials:'same-origin',keepalive:true,
      headers:{'content-type':'application/json','x-google-id':t},
      body:JSON.stringify({action})}).catch(()=>{});
  },true);
})();
