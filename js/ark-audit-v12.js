/* ARK AUDIT V12 - authenticated D1 events, no prompt/file path or tokens sent to logs. */
(()=>{'use strict';if(window.ARKAuditV12)return;
const endpoint='/api/activity/workspace';
const isAdmin=()=>location.pathname==='/' ? false : /^\/admin(?:\/|$)/.test(location.pathname);
const surface=isAdmin()?'admin':'user';
let failedAt=0, lastFailMessage=0, written=0, rejected=0;
const token=()=>{try{return(surface==='admin'?sessionStorage.getItem('adm_gid'):localStorage.getItem('ptv_gid'))||'';}catch(_){return '';}};
const toast=(message,kind='warn')=>{if(window.ARKToastSyncV33?.notify)window.ARKToastSyncV33.notify(message,kind,'ark-audit-v12-'+kind);else if(typeof window.ARKAdminToast==='function')window.ARKAdminToast(message,kind);};
function badge(){const node=document.getElementById('arkAuditStatusV12');if(node)node.textContent=`Nhật ký D1: ${written} đã ghi${rejected?' · '+rejected+' lỗi':''}`;}
async function record(action,detail={},status='ok',overrideSurface=surface){
  if(typeof action!=='string'||!/^[a-z][a-z0-9._:-]{0,76}$/.test(action))return false;
  const fields={};if(detail&&typeof detail==='object'&&!Array.isArray(detail)){
    for(const key of ['mode','kind','id','files','links','calls','source','tool']){
      const value=detail[key];if(typeof value==='string')fields[key]=value.slice(0,50);else if(Number.isFinite(value))fields[key]=Math.max(0,Math.min(10000,Math.round(value)));
    }
    if(typeof detail.folder==='boolean')fields.folder=detail.folder;
  }
  try{
    const headers={'content-type':'application/json'};const gid=token();if(gid)headers['x-google-id']=gid;
    const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers,body:JSON.stringify({action,status:status==='error'?'error':'ok',surface:overrideSurface,detail:fields})});
    if(!response.ok)throw Error('HTTP '+response.status);
    const result=await response.json();if(result?.ok!==true||result.persisted!==true)throw Error('Server không xác nhận ghi D1');
    written++;badge();return true;
  }catch(error){rejected++;badge();const now=Date.now();if(now-lastFailMessage>45000){lastFailMessage=now;toast('Nhật ký chưa được ghi vào D1. Kiểm tra đăng nhập Admin, binding DB hoặc migration ark_activity.','warn');}
    if(now-failedAt>15000){failedAt=now;console.warn('[ARK AUDIT V12] D1 logging unavailable:',String(error.message||error));}return false;}
}
const translate={rename_item:'notebook.rename',delete_item:'notebook.delete',download_item:'notebook.download',upload_files:'notebook.upload',drop_upload:'notebook.upload',upload_error:'notebook.upload_error',drop_upload_error:'notebook.upload_error',preview_html:'notebook.preview',preview_binary:'notebook.preview',preview_error:'notebook.preview_error',open_file:'notebook.open',open_text:'notebook.open',open_ctx:'notebook.open',toggle_folder:'notebook.folder_toggle',check_json:'notebook.check',run_browser:'notebook.run',check_browser:'notebook.check',runner_missing:'notebook.runner_unavailable',action_error:'notebook.error',toolbar_click:'notebook.toolbar_click',change_language:'notebook.change_language',run_all_click:'notebook.run_all_click'};
document.addEventListener('ark-notebook-log',event=>{
  const d=event.detail||{},action=translate[d.action];if(!action)return;
  const v=d.detail||{};
  const info={mode:'notebook',kind:typeof v.folder==='boolean'?(v.folder?'folder':'file'):'',id:d.action==='toolbar_click'?String(v.id||''):undefined,source:'admin-workspace',files:typeof v.count==='number'?v.count:undefined,folder:!!v.folder};
  void record(action,info,d.level==='error'?'error':'ok','admin');
});
window.addEventListener('ark:workspace-audit',event=>{const d=event.detail||{};if(typeof d.action==='string')void record(d.action,d.detail||{},d.status==='error'?'error':'ok',surface);});
function init(){if(surface!=='admin'||document.getElementById('arkAuditStatusV12'))return;const root=document.getElementById('arkNotebookV2');const anchor=root?.querySelector('.nb-exitbar,.nb-toolbar');if(!root||!anchor)return;const node=document.createElement('span');node.id='arkAuditStatusV12';node.setAttribute('role','status');node.setAttribute('aria-live','polite');node.textContent='Nhật ký D1: 0 đã ghi';anchor.append(node);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.ARKAuditV12=Object.freeze({record,get summary(){return {written,rejected,endpoint};}});
})();
