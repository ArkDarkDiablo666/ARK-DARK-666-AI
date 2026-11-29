/* ARK activity client telemetry: limited UI metadata; does not capture prompt, URLs, filenames or tokens. */
(() => {
  'use strict';
  if (window.__arkActivityTelemetryV1) return;
  window.__arkActivityTelemetryV1 = true;
  const seen=new Map();
  const auth=()=>{try{return Date.now()<Number(localStorage.getItem('ptv_gexp')||0)?localStorage.getItem('ptv_gid')||'':'';}catch{return '';}};
  function track(action,metadata={}){
    const token=auth();if(!token)return;
    const tag=action+':'+(metadata.mode||'');
    if(!/^ui\.(file_attached|file_removed|library_file_deleted|library_file_edited|library_file_reused|link_added|link_removed|links_cleared)$/.test(action) && Date.now()-(seen.get(tag)||0)<2000)return;
    seen.set(tag,Date.now());if(seen.size>100){const oldest=seen.keys().next().value;if(oldest!==undefined)seen.delete(oldest);}
    fetch('/api/activity/track',{method:'POST',credentials:'same-origin',keepalive:true,
      headers:{'content-type':'application/json','x-google-id':token},
      body:JSON.stringify({action,...metadata})}).catch(()=>{});
  }
  // ARK_ACTIVITY_V4_UI_EVENTS: dùng trong các callback khi thao tác đã hoàn tất.
  window.ARKUserAudit=(action,metadata={})=>{
    const allowed=new Set(['ui.file_attached','ui.file_removed','ui.library_file_deleted',
      'ui.library_file_edited','ui.library_file_reused','ui.link_added','ui.link_removed','ui.links_cleared']);
    if(allowed.has(action))track(action,metadata);
  };
  const modes={mChat:'chat',mImage:'image',mVideo:'video',mCode:'code',mFilm:'film',mConnections:'connections'};
  document.addEventListener('click',event=>{
    if(!event.isTrusted)return;
    const target=event.target instanceof Element?event.target:event.target?.parentElement;const el=target?.closest('button');if(!el)return;
    if(modes[el.id])track('ui.mode_open',{mode:modes[el.id]});
    else if(el.id==='attBtn')track('ui.upload_menu_open');
    else if(el.id==='arkApFocusLinksV6')track('ui.link_add_click');
    else if(el.id==='arkMemoryManageBtn')track('ui.memory_open');
    else if(el.id==='agentSel')track('ui.agent_open');
    else if(el.id==='convNew')track('ui.conversation_new');
    else if(el.id==='chatClear')track('ui.conversation_delete_click');
    else if(['convExpJson','convExpMd'].includes(el.id))track('ui.conversation_export');
  },true);
  document.addEventListener('change',event=>{
    if(event.target?.id==='attFile' && event.isTrusted){track('ui.file_selected',{files:Math.min(20,event.target.files?.length||0)});}
  },true);
})();
