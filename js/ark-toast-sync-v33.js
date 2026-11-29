/* ARK_TOAST_SYNC_V33: reuse native ARK toast; no second toast host. */
(() => {
  'use strict';
  if (window.ARKToastSyncV33) return;
  const running = new Map();
  const recent = new Map();
  let mainJob = null;
  const limit = (v, n=260) => String(v ?? '').trim().slice(0, n);
  const normalize = (v) => { let s='info'; try { s = typeof v==='string' ? v.toLowerCase() : typeof v==='number' || typeof v==='boolean' ? String(v).toLowerCase() : 'info'; } catch { return 'info'; } return ({success:'ok', done:'ok', completed:'ok', error:'err', failed:'err', warning:'warn', waiting_approval:'warn', running:'progress', started:'progress', pending:'progress', queued:'progress', partial:'warn', partially_completed:'warn', cancelled:'info', canceled:'info', paused:'info', waiting:'warn'}[s] || (['ok','err','warn','info','progress','run'].includes(s)?s:'info')); };

  const main = () => { try { return typeof Toast !== 'undefined' && Toast && typeof Toast.notify==='function' ? Toast : null; } catch { return null; } };
  const admin = () => typeof window.ARKAdminToast === 'function' ? window.ARKAdminToast : null;
  const conn = () => typeof window.ARKConnNotify === 'function' ? window.ARKConnNotify : null;
  const role = () => admin() ? 'admin' : main() ? 'main' : conn() ? 'connections' : 'none';
  function warnNoRenderer() { if (!warnNoRenderer.done) { warnNoRenderer.done=true; console.warn('[ARK Toast V33] Trang này chưa có toast gốc; không tạo một bộ toast khác.'); } }

  function nativeNotify(message, kind='info') {
    if (admin()) { admin()(message,kind==='progress'?'info':kind,kind==='err'?9000:4200); return true; }
    if (main()) { main().notify(message,kind==='progress'?'info':kind); return true; }
    if (conn()) { conn()(message,kind==='err'?'err':kind,4500); return true; }
    if (window.parent && window.parent!==window) {
      try { window.parent.postMessage({type:'ARK_TOAST_SYNC_V33',message,kind},location.origin); return true; } catch { /* no host */ }
    }
    warnNoRenderer(); return false;
  }
  function distinct(message,kind,key='') {
    const sign = key || kind+'|'+message;
    const now=Date.now();
    if ((recent.get(sign)||0)+1600>now) return false;
    recent.set(sign,now);
    if (recent.size>100) for (const [k,t] of recent) { if (now-t>6000) recent.delete(k); }
    return true;
  }
  function notify(message,kind='info',key='') {
    message=limit(message); kind=normalize(kind);
    if (!message || !distinct(message,kind,key)) return false;
    return nativeNotify(message,kind);
  }
  function begin(id,message='Đang xử lý…') {
    id=limit(id,120)||'default'; message=limit(message);
    if (running.has(id)) return false;
    if (admin()) {
      const close = admin()(message,'run',0);
      running.set(id,{engine:'admin',close}); return true;
    }
    const t=main();
    if (t) {
      // The existing Index toast has one misc channel. If another task is
      // already active, do not claim an additional progress channel.
      if (mainJob && running.has(mainJob)) { running.set(id,{engine:'queued'}); return true; }
      mainJob=id; t.busy('misc',true); t.status('misc',message,false);
      running.set(id,{engine:'main',el:[...(document.getElementById('toasts')?.children||[])].reverse().find(x=>x.classList.contains('run') && x.querySelector('.tm')?.textContent===message)||null}); return true;
    }
    if (conn()) {
      conn()(message,'info',3500);
      running.set(id,{engine:'conn'}); return true;
    }
    running.set(id,{engine:'none'});
    return false;
  }
  // ARK_TOAST_PROGRESS_UPDATE_V2: refresh the existing persistent toast, never add duplicates.
  function update(id, message) {
    id=limit(id,120)||'default';message=limit(message);
    const job=running.get(id);
    if(!job||!message)return false;
    if(job.engine==='admin' && typeof job.close?.update==='function'){
      job.close.update(message);return true;
    }
    if(job.engine==='main' && mainJob===id && main()){
      main().status('misc',message,false);return true;
    }
    return false;
  }
  function settle(id,message,kind='ok') {
    id=limit(id,120)||'default'; message=limit(message);kind=normalize(kind);
    const job=running.get(id); running.delete(id);
    if (job?.engine==='admin' && typeof job.close?.finish==='function') {
      job.close.finish(message,kind,kind==='err'?9000:5200);return true;
    }
    if (job?.engine==='main' && main()) {
      main().busy('misc',false);
      if (kind==='warn') {
        // End this exact misc progress card before displaying one amber warning.
        job.el?.querySelector('.tx')?.click();
        main().notify(message,'warn');
      } else main().status('misc',message,kind==='err');
      mainJob=null; return true;
    }
    if (job?.engine==='queued') return notify(message,kind,id+'|'+kind+'|'+message);
    return notify(message,kind,id+'|'+kind+'|'+message);
  }
  function eventData(d) {
    if (!d || typeof d!=='object') return null;
    const id=limit(d.job_id||d.jobId||d.id||d.task_id||d.taskId||d.action||'default',120);
    const state=normalize(d.status||d.state||d.kind||d.type||'info');
    const formats=Array.isArray(d.formats)?d.formats.filter(x=>typeof x==='string').slice(0,12):[];
    let message=limit(d.message||d.text||'');
    if (!message && state==='progress') message='Đang thực hiện tác vụ…';
    if (!message && state==='ok') message='Đã hoàn thành và xác nhận kết quả.';
    if (!message && state==='err') message='Tác vụ thất bại. Xem chi tiết trong khu vực làm việc.';
    if (!message && state==='warn') message='Tác vụ cần kiểm tra thêm.';
    if (formats.length && (state==='ok'||state==='warn')) {
      const expected=Number(d.expected_count||d.expectedCount||0);
      const got=Number(d.completed_count||d.completedCount||0);
      if (expected>0 && got<expected) return {id,message:`Mới tạo được ${got}/${expected} file (${formats.join(', ')}). Kiểm tra những file còn thiếu.`,state:'warn'};
    }
    return {id,message,state};
  }
  function ingest(payload, source='') {
    if (payload && typeof payload==='object' && !payload.status && !payload.state && !payload.kind && !payload.type) {
      if (source==='ark:artifact-failed') payload={...payload,status:'err'};
      else if (source==='ark:research-progress') payload={...payload,status:'progress'};
    }
    const d=eventData(payload);if (!d) return false;
    if (d.state==='progress') return begin(d.id,d.message);
    if (running.has(d.id)) return settle(d.id,d.message,d.state);
    return notify(d.message,d.state);
  }
  // New and future agents can dispatch the same event contract.
  const events=['ark:toast','ark:job','ark:research','ark:research-progress','ark:report','ark:artifact','ark:artifact-failed','ark:project','ark:builder'];
  events.forEach(name=>window.addEventListener(name,e=>ingest(e.detail,name)));
  // Existing iframe notification bridges remain responsible for navigation and
  // connection toasts; only listen for explicitly tagged messages.
  window.addEventListener('message',e=>{
    if (e.origin!==location.origin || !e.data || e.data.type!=='ARK_TOAST_SYNC_V33') return;
    notify(e.data.message,e.data.kind);
  });
  // Index already has offline/online toasts in notify.js. Admin needs the same
  // useful notifications, but not on every tab change.
  if (document.readyState==='loading') {
    document.addEventListener('DOMContentLoaded',init,{once:true});
  } else init();
  function init(){
    if (role()==='admin' && !window.__arkV33NetworkListeners) {
      window.__arkV33NetworkListeners=true;
      window.addEventListener('offline',()=>notify('Mất kết nối mạng. Một số chức năng Admin có thể thất bại.','warn','network-offline'));
      window.addEventListener('online',()=>notify('Đã kết nối mạng trở lại.','ok','network-online'));
    }
  }
  window.ARKToastSyncV33 = Object.freeze({
    notify,begin,update,settle,ingest,
    inspect:()=>({ready:true,engine:role(),jobs:[...running.keys()],installedEvents:events})
  });
})();
