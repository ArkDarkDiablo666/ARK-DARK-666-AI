/* ARK_ACTIVITY_COLORS_AI_V23 — gradual enhancement on top of V22 badges.
 * Assignments are loaded/saved with Admin-only D1 API. Without API, V22 stays active.
 */
(() => {
  'use strict';
  if (window.__ARKActivityColorsV23) return;
  const ENDPOINT='/api/admin/action-colors';
  const KNOWN = new Set([
    'chat','ai.chat','code','ai.code','review','ai.review','summarize','ai.summarize',
    'route','ai.route','image','ai.image','video','ai.video','film','site-plan',
    'model.call','admin_view','admin_login','admin_logout',
    'agent_create','agent_update','agent_delete','connector_toggle',
    'connector_disconnect','connector_connect','connector_visibility',
    'admin.connector.toggle','ui.upload_menu_open','file_upload','file_delete',
    'login','logout','signup'
  ]);
  const saved=new Map(),queued=new Set(),attempted=new Set();
  let loaded=false,offline=false,loading=false,sending=false,paintTimer=0,sendTimer=0;
  const token=()=>{try{return sessionStorage.getItem('adm_gid')||'';}catch{return '';}};
  const clean=v=>String(v||'').normalize('NFC').trim().toLowerCase();
  const validHex=s=>/^#[0-9a-fA-F]{6}$/.test(s||'');

  async function request(method,body){
    const headers={'x-google-id':token()};
    if(method!=='GET')headers['content-type']='application/json';
    const response=await fetch(ENDPOINT,{method,headers,credentials:'same-origin',cache:'no-store',
      ...(body?{body:JSON.stringify(body)}:{})});
    if(!response.ok)throw Error('HTTP '+response.status);
    return response.json();
  }
  async function ensureLoaded(){
    if(loaded||offline||loading||!token())return;
    loading=true;
    try{
      const d=await request('GET');
      for(const item of d.colors||[]){
        if(item && validHex(item.color))saved.set(clean(item.name),item);
      }
      loaded=true;
      schedulePaint();
    }catch{
      offline=true; // Keep V22 hash colors when D1/API is not configured.
    }finally{loading=false;}
  }
  function assignColor(badge, data){
    if(!data||!validHex(data.color))return;
    badge.style.setProperty('--ark-v23-color',data.color);
    badge.dataset.arkV23='1';
    badge.title=badge.textContent+(data.source==='ai'?' · màu AI gợi ý (đã kiểm tra)':' · màu đã lưu');
  }
  function paint(){
    const body=document.getElementById('av3Rows');
    if(!body)return;
    for(const row of body.rows){
      const cells=row.cells;
      if(!cells||cells.length<9)continue;
      const c=cells[3];
      const badge=c?.querySelector('.ark-ac22-chip');
      if(!badge)continue;
      const name=clean(badge.textContent);
      if(!name||name==='—'||KNOWN.has(name))continue; // fixed colors remain V22
      const item=saved.get(name);
      if(item)assignColor(badge,item);
      else if(!attempted.has(name))queued.add(name);
    }
    if(!offline&&queued.size){
      void ensureLoaded();
      if(loaded)scheduleSend();
    }
  }
  function schedulePaint(){
    if(paintTimer) return;
    paintTimer=setTimeout(()=>{paintTimer=0;paint();},80);
  }
  function scheduleSend(){
    if(sendTimer||sending||!loaded||offline)return;
    sendTimer=setTimeout(()=>{sendTimer=0;void sendBatch();},350);
  }
  async function sendBatch(){
    if(sending||offline||!loaded||!token())return;
    const todo=[...queued].filter(n=>!saved.has(n)&&!attempted.has(n)).slice(0,32);
    if(!todo.length)return;
    sending=true;
    todo.forEach(n=>{queued.delete(n);attempted.add(n);});
    try{
      const d=await request('POST',{actions:todo});
      for(const item of d.colors||[]){
        if(item&&validHex(item.color))saved.set(clean(item.name),item);
      }
    }catch{offline=true;} // Avoid retries, loops, duplicate AI calls on failure.
    finally{sending=false; schedulePaint(); if(queued.size&&!offline)scheduleSend();}
  }
  function start(){
    const body=document.getElementById('av3Rows');
    if(!body)return false;
    window.__ARKActivityColorsV23={version:23,
      inspect:()=>({saved:saved.size,queued:queued.size,offline,loaded,ai:[...saved.values()].filter(i=>i.source==='ai').length})};
    new MutationObserver(schedulePaint).observe(body,{childList:true});
    schedulePaint();
    return true;
  }
  if(!start()){
    const obs=new MutationObserver(()=>{if(start())obs.disconnect();});
    obs.observe(document.documentElement,{subtree:true,childList:true});
  }
})();
