/* ARK_UI_REPAIR_V71 */
// ARK AI Connector V4 UI. Uses existing ARK Google token; no OAuth secrets in browser.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const node = (tag, text, cls) => { const e=document.createElement(tag); if(text!=null)e.textContent=String(text); if(cls)e.className=cls; return e; };
  let admin=false, items=[], pending=[], loading=false, selected=null, readItem=null;
  // ARK_CONNECTIONS_V59: normalize optional arrays; never invent permission or connectivity.
  const arkV59Array = value => Array.isArray(value) ? value : [];
  const arkV59Objects = value => arkV59Array(value).filter(x => x && typeof x === 'object' && !Array.isArray(x));
  function arkV59Catalog(result) {
    if (!result || !Array.isArray(result.platforms)) throw new Error('API /api/connectors/catalog: thiếu mảng platforms.');
    const seen=new Set(), output=[];
    for (const p of result.platforms) {
      if (!p || typeof p.id !== 'string' || !p.id.trim() || seen.has(p.id)) continue;
      seen.add(p.id);
      const operations=arkV59Objects(p.operations).filter(o=>typeof o.id==='string').map(o=>({...o,params:arkV59Array(o.params).filter(x=>typeof x==='string')}));
      const row={...p,name:String(p.name||p.id),category:String(p.category||'Khác'),operations};
      if ('full_operations' in p) row.full_operations=arkV59Objects(p.full_operations);
      output.push(row);
    }
    return output;
  }
  function arkV59Log(phase,e) { console.error('[ARK Connections V59] '+phase, e); }


  // ARK_CONNECTOR_SCOPED_AUTH_V8

  const getToken = () => {
    const embed = new URLSearchParams(
      location.search
    ).get("embed");

    try {
      const adminToken =
        sessionStorage.getItem("adm_gid") || "";

      const userToken =
        Number(
          localStorage.getItem("ptv_gexp") || 0
        ) > Date.now() + 15000
          ? localStorage.getItem("ptv_gid") || ""
          : "";

      if (embed === "admin") {
        return adminToken;
      }

      if (embed === "index") {
        return userToken;
      }

      return userToken || adminToken;
    } catch {
      return "";
    }
  };

  window.ARKConnGetToken = getToken;

  const email = () => { try { return JSON.parse(localStorage.getItem("ptv_guser")||"null")?.email || sessionStorage.getItem("adm_email") || ""; } catch { return ""; } };
  function toast(message,type="info",duration=4600) {
    if(window.ARKUIV71)return window.ARKUIV71.notify(message,type,duration);
    if(type==='err' && /reading ['"]filter['"]/.test(String(message))) console.trace('[ARK Connections V59] filter call site');

    // ARK-CONNECTIONS-RELAY-TOAST-V5
    if (
      window.parent !== window &&
      ["admin", "index"].includes(
        new URLSearchParams(location.search).get("embed")
      )
    ) {
      const id = crypto.randomUUID();

      window.parent.postMessage({
        type: "ARK_CONNECTION_TOAST",
        id,
        message: String(message || ""),
        level: type,
        duration
      }, location.origin);

      return {
        close: () =>
          window.parent.postMessage({
            type: "ARK_CONNECTION_TOAST_CLOSE",
            id
          }, location.origin),

        finish: (msg, level = "ok") => {
          window.parent.postMessage({
            type: "ARK_CONNECTION_TOAST_CLOSE",
            id
          }, location.origin);

          window.parent.postMessage({
            type: "ARK_CONNECTION_TOAST",
            id: crypto.randomUUID(),
            message: String(msg || ""),
            level,
            duration: level === "err" ? 7000 : 4600
          }, location.origin);
        }
      };
    }

    const box=node("div",null,"toast "+type), title=node("strong",({ok:"Hoàn tất",err:"Có lỗi",warn:"Lưu ý",info:"Thông báo",run:"Đang xử lý"})[type]||"Thông báo");
    const body=node("p",message), close=node("button","×"), bar=node("div",null,"progress"); close.type="button";close.setAttribute("aria-label","Đóng thông báo");
    box.append(title,body,close,bar); $("toasts").prepend(box);
    while($("toasts").children.length>5)$("toasts").lastElementChild.remove();
    let done=false, start=performance.now(); const end=()=>{if(done)return;done=true;box.remove();}; close.onclick=end;
    if(duration>0){ const timer=setTimeout(end,duration);close.onclick=()=>{clearTimeout(timer);end();}; }
    function tick(now){if(done)return;bar.style.transform=`scaleX(${duration>0?Math.max(0,1-(now-start)/duration):0.8+0.2*Math.sin(now/600)})`;requestAnimationFrame(tick);}requestAnimationFrame(tick);
    return { close:end, finish:(m,k="ok")=>{end();toast(m,k,k==="err"?7000:4600);} };
  }

  // ARK-CONNECTIONS-EXPOSE-HUB-V5
  // Ẩn ở UI không phải là phân quyền API; backend phải xác thực độc lập.
  const available = p => p && !p.hidden && !!p.enabled;
  const safeItems = () => arkV59Objects(items).filter(p => admin || available(p));
  const isAllowed = p => !!p && (admin || available(p));
  window.ARKConnector = {
    get platforms() { return safeItems(); },
    get admin() { return admin; }
  };

  window.ARKConnToast = toast;
  function confirm(message) {
    if(window.ARKUIV71)return window.ARKUIV71.ask(message);
    return new Promise(resolve=>{
      const d=$("askDialog"),yes=$("askYes"),no=$("askNo");$("askBody").textContent=message; let finished=false;
      const finish=x=>{if(finished)return;finished=true;d.close();yes.removeEventListener("click",onYes);no.removeEventListener("click",onNo);d.removeEventListener("cancel",onCancel);resolve(x);};
      const onYes=()=>finish(true),onNo=()=>finish(false),onCancel=e=>{e.preventDefault();finish(false);};
      yes.addEventListener("click",onYes);no.addEventListener("click",onNo);d.addEventListener("cancel",onCancel);d.showModal();
    });
  }

  // ARK_CATALOG_COOKIE_REAL_V4_20261115
  async function api(url,method="GET",body) {
    const t=getToken(),dest=new URL(url,location.origin);
    if(dest.origin!==location.origin)throw new Error('API khác origin không được phép.');
    const adminCatalog=new URLSearchParams(location.search).get('embed')==='admin' && dest.pathname==='/api/connectors/catalog' && (method==='POST'||(method==='GET'&&dest.searchParams.get('view')==='admin'));
    if(!adminCatalog&&!t)throw new Error('Cần đăng nhập ARK AI để sử dụng kết nối cá nhân.');
    const headers={...(!adminCatalog&&t?{'x-google-id':t}:{}),...(body!==undefined?{'content-type':'application/json'}:{})};
    const r=await fetch(dest.href,{method,headers,credentials:'same-origin',cache:'no-store',...(body!==undefined?{body:JSON.stringify(body)}:{})});
    const j=await r.json().catch(()=>null);
    if(!r.ok)throw new Error(j?.error||`HTTP ${r.status}`);
    if(!j||typeof j!=='object'||Array.isArray(j))throw new Error('Phản hồi API không đúng cấu trúc.');
    return j;
  }
  async function mutate(body) {return api("/api/connectors/catalog","POST",body);}
  function btn(text,fn,cls="ghost",disabled=false) {const e=node("button",text,cls);e.type="button";e.disabled=disabled;e.addEventListener("click",fn);return e;}
  const hint = p => p.integration==="native"?"Adapter gốc":p.status==="draft"||p.integration==="draft"?"Cần hoàn thiện":"OAuth cấu hình sẵn";
  function createCard(p) {
    const card=node("article",null,"card platform");card.style.setProperty("--cc",p.enabled?"var(--ok)":"var(--line)");
    const head=node("div",null,"title"),logo=node("span",(p.name||"?")[0],"logo"),text=node("div");
    text.append(node("h3",p.name),node("small",p.category,"msg"));head.append(logo,text);
    const status=node("span",p.connected?"Tài khoản đã kết nối":p.enabled?(p.configured?"Sẵn sàng kết nối":"Thiếu OAuth Secrets"):"Chưa bật", "state "+(p.connected?"good":p.enabled&&!p.configured?"warn":""));
    const meta=node("div",`${hint(p)} · ${p.operations?.length||0} thao tác đọc${p.hidden?" · Đã ẩn":""}`,"meta");
    const descr=node("p",p.description || "Nền tảng trong danh mục ARK AI.","desc");
    const acts=node("div",null,"row");
    if(admin) {
      acts.append(btn(p.enabled?"Tắt":"Bật",()=>toggle(p),p.enabled?"danger":"primary",p.hidden || (!p.supported && !p.enabled)));
      if(p.integration!=="native")acts.append(btn("Thiết lập",()=>openEditor(p)));
      if(p.status==="draft" && (p.source==="custom" || p.source==="override"))acts.append(btn("Duyệt cấu hình",()=>approve(p),"primary"));
      if(p.source==="custom"||p.source==="override")acts.append(btn("Xóa",()=>remove(p),"danger"));
      else if(p.integration!=="native")acts.append(btn(p.hidden?"Hiện lại":"Ẩn",()=>hide(p)));
    }
    if(p.enabled && p.supported && !p.hidden) {
      acts.append(btn(p.connected?"Kết nối lại":"Đăng nhập & kết nối",()=>connect(p),"primary",!p.configured));
      if(p.connected)acts.append(btn("Ngắt tài khoản",()=>disconnect(p),"danger"));
      if(p.connected && (p.operations||[]).length)acts.append(btn("Đọc thử",()=>openRead(p)));
    }
    card.append(head,status,descr,meta,acts);
    if(admin && !p.configured && p.integration==="oauth2")card.append(node("small",`Cloudflare: ${p.env?.id||"CONNECT_<ID>_CLIENT_ID"} và ${p.env?.secret||"CONNECT_<ID>_CLIENT_SECRET"}`,"msg"));
    return card;
  }
  // ARK_CONNECTOR_DISPLAY_V5: phân quyền và bộ lọc chung cho toàn bộ UI.
  const arkVisibleList=()=>arkV59Objects(items).filter(p=>p&&(admin||(p.enabled===true&&!p.hidden)));
  function render(){
    const filter=$('filter'),f=filter.value;
    const active=arkV59Objects(items).filter(p=>admin?(f==='hidden'?p.hidden===true:true):(p.enabled===true&&!p.hidden));
    const cat=$('category'),previous=cat.value;
    const categories=[...new Set(active.map(p=>String(p.category||'Khác')))].sort((a,b)=>a.localeCompare(b,'vi'));
    const desired=['',...categories];
    if(JSON.stringify(Array.from(cat.options,o=>o.value))!==JSON.stringify(desired)){
      cat.replaceChildren(new Option('Tất cả nhóm',''),...categories.map(x=>new Option(x,x)));
      cat.value=categories.includes(previous)?previous:'';
    }
    const q=$('search').value.trim().toLocaleLowerCase('vi'),group=cat.value;
    const list=active.filter(p=>!group||p.category===group)
      .filter(p=>!q||[p.name,p.id,p.category,p.description].join(' ').toLocaleLowerCase('vi').includes(q))
      .filter(p=>!f?true:f==='hidden'?(admin&&p.hidden===true):
        f==='enabled'?p.enabled===true:f==='connected'?p.connected===true:
        f==='configured'?p.configured===true:f==='draft'?!p.supported:true);
    const box=$('platforms'),fragment=document.createDocumentFragment();
    for(const p of list){const card=createCard(p);card.dataset.platformId=p.id;fragment.append(card);}
    if(!list.length)fragment.append(node('div',admin?'Không có nền tảng phù hợp.':'Chưa có nền tảng nào được Admin cho phép.','empty'));
    box.replaceChildren(fragment);
    $('counter').textContent=`${list.length} / ${active.length} nền tảng`;
  }
  async function load(notify=false){
    if(loading)return;loading=true;
    const progress=notify?toast('Đang làm mới danh mục…','run',0):null;
    const adminView=new URLSearchParams(location.search).get('embed')==='admin';
    let phase='catalog';
    try{
      const result=await api('/api/connectors/catalog?view='+(adminView?'admin':'user'));
      if(adminView && result?.admin!==true)throw new Error('Phiên Admin không hợp lệ hoặc không có quyền quản trị danh mục.');
      const next=arkV59Catalog(result);
      admin=adminView&&result.admin===true;
      items=next.filter(p=>admin||(p.enabled===true&&!p.hidden));
      const option=$('filter').querySelector('option[value="hidden"]');
      if(!admin){if(option)option.remove();if($('filter').value==='hidden')$('filter').value='';}
      else if(!option)$('filter').add(new Option('Đã ẩn (Admin)','hidden'));
      $('adminNav').hidden=!admin;$('newPlatform').hidden=!admin;$('aiPlatform').hidden=!admin;
      $('who').textContent=result.email||(admin?'Admin':'User');
      phase='render catalog';render();
      window.ARKConnectorSnapshot={platforms:items.slice(),admin};
      window.dispatchEvent(new Event('ark:catalog'));
      $('status').textContent='Cập nhật lúc '+new Date().toLocaleTimeString('vi-VN');
      // Admin's catalog cookie is not a personal Google OAuth credential.
      // Never call personal actions merely because the admin catalog is open.
      phase='personal pending';pending=[];
      const panel=$('pendingPanel');if(panel)panel.hidden=adminView;
      if(!adminView && getToken()){
        try{
          const data=await api('/api/connectors');
          if(!Array.isArray(data?.pending))throw new Error('API /api/connectors: thiếu mảng pending.');
          pending=arkV59Objects(data.pending);
          renderPending();
        }catch(e){
          pending=[];arkV59Log(phase,e);
          $('pending').replaceChildren(node('p','Không tải được thao tác chờ duyệt. Hãy tải lại.','empty'));
          $('pendingCount').textContent='Không khả dụng';
          if(notify)progress.finish('Đã tải danh mục; chưa tải được tác vụ cá nhân.','warn');
          else toast('Chưa tải được tác vụ cá nhân: '+e.message,'warn');
          return;
        }
      }else renderPending();
      if(notify)progress.finish('Đã tải lại danh mục nền tảng.');
    }catch(e){
      arkV59Log(phase,e);admin=false;items=[];pending=[];
      $('adminNav').hidden=true;$('newPlatform').hidden=true;$('aiPlatform').hidden=true;
      const option=$('filter').querySelector('option[value="hidden"]');if(option)option.remove();
      if($('filter').value==='hidden')$('filter').value='';
      window.ARKConnectorSnapshot={platforms:[],admin:false};
      window.dispatchEvent(new Event('ark:catalog'));
      $('platforms').replaceChildren(node('div','Không tải được danh mục: '+e.message,'empty'));
      $('counter').textContent='Không khả dụng';
      renderPending();
      progress?.finish(e.message,'err');if(!notify)toast(e.message,'err',6500);
      $('status').textContent=e.message;
    }finally{loading=false;}
  }
  async function toggle(p) {
    if(!await confirm(`${p.enabled?"Tắt":"Bật"} nền tảng ${p.name} cho người dùng ARK AI?`))return;
    const t=toast("Đang lưu trạng thái…","run",0);
    try{await mutate({op:"toggle",id:p.id,enabled:!p.enabled});t.finish("Đã cập nhật "+p.name);await load();}
    catch(e){t.finish(e.message,"err");}
  }
  async function hide(p){if(!await confirm(`${p.hidden?"Hiện lại":"Ẩn"} nền tảng ${p.name}?`))return;const t=toast("Đang xử lý…","run",0);
    try{await mutate({op:p.hidden?"unhide":"hide",id:p.id});t.finish("Đã cập nhật hiển thị.");await load();}catch(e){t.finish(e.message,"err");}}
  async function remove(p){if(!await confirm(`XÓA ${p.name}? Token nội bộ của người dùng đã kết nối nền tảng này cũng bị xóa. Không thể hoàn tác.`))return;
    const t=toast("Đang xóa…","run",0);try{const r=await mutate({op:"delete",id:p.id});t.finish(r.note||"Đã xóa nền tảng.");await load();}catch(e){t.finish(e.message,"err");}}
  async function connect(p) {
    // ARK_CONNECTOR_CONNECT_V5
    if(!p || p.hidden || !p.enabled || !p.supported) return toast("Nền tảng không khả dụng.","warn");
    if(!isAllowed(p) || p.hidden) return toast("Nền tảng đã ẩn hoặc không được phép kết nối.","warn");
    if(!getToken())return toast("Cần đăng nhập ARK AI.","warn");
    const popup=window.open("about:blank","ark_oauth_"+p.id,"width=650,height=760,scrollbars=yes,resizable=yes");
    if(!popup)return toast("Trình duyệt chặn popup. Hãy cho phép mở popup.","warn");
    try{popup.document.title="ARK AI · Đang kết nối";popup.document.body.textContent="Đang chuẩn bị cấp quyền…";}catch{}
    const t=toast("Đang khởi tạo OAuth "+p.name+"…","run",0);
    try{const endpoint=p.integration==="native"?"/api/connectors/start":"/api/connectors/oauth-start";
      const result=await api(endpoint,"POST",{provider:p.id});const u=new URL(result.url);
      if(u.protocol!=="https:"||u.username||u.password)throw new Error("URL OAuth không hợp lệ.");
      if(popup.closed)throw new Error("Popup đã bị đóng.");popup.location.replace(u.href);
      t.finish("Đã mở trang đăng nhập. Hãy cấp quyền tài khoản riêng của bạn.","info");
    }catch(e){try{popup.close();}catch{}t.finish(e.message,"err");}
  }
  async function disconnect(p){if(!await confirm(`Ngắt ${p.name} khỏi tài khoản ARK AI của bạn? Token cục bộ sẽ bị xóa.`))return;
    const t=toast("Đang ngắt kết nối…","run",0);try{const r=await api("/api/connectors/disconnect","POST",{provider:p.id});t.finish(r.note||"Đã ngắt kết nối.");await load();}catch(e){t.finish(e.message,"err");}}
  function renderPending(){const box=$("pending");box.replaceChildren();$("pendingCount").textContent=pending.length+" yêu cầu";
    if(!pending.length){box.append(node("p","Không có yêu cầu nào chờ duyệt.","empty"));return;}
    for(const p of pending){const wrap=node("div",null,"pending-item");wrap.append(node("strong",p.action+" · "+p.provider),node("pre",JSON.stringify(p.args||{},null,2)));
      const bar=node("div",null,"row");bar.append(btn("Duyệt & thực hiện",()=>decide(p,true),"primary"),btn("Từ chối",()=>decide(p,false),"danger"));wrap.append(bar);box.append(wrap);}
  }
  async function decide(p,approve){if(!await confirm(`${approve?"Thực hiện":"Từ chối"} ${p.action}? Hãy đọc lại tham số trước khi tiếp tục.`))return;
    const t=toast("Đang xử lý yêu cầu…","run",0);try{const r=await api("/api/connectors/actions","POST",{op:approve?"approve":"reject",id:p.id});
      t.finish(r.status==="unknown"?"Chưa xác định tác vụ đã thực hiện. Kiểm tra trực tiếp trước khi thử lại.":"Trạng thái: "+r.status,r.status==="unknown"?"warn":"ok");await load();}catch(e){t.finish(e.message,"err");}}
  const fields = [
    ["id","ID nền tảng"],["name","Tên hiển thị"],["category","Nhóm"],["description","Mô tả","textarea"],
    ["auth_url","OAuth authorization URL"],["token_url","OAuth token URL"],["api_base","API Base URL"],
    ["scopes","OAuth scopes"],["token_auth","Token auth: body / basic","select",["body","basic"]],
    ["scope_param","Scope param: scope / user_scope","select",["scope","user_scope"]],
    ["scope_separator","Scope separator","select",["space","comma"]],
    ["pkce","Sử dụng PKCE","check"],["extra_params","OAuth extra params JSON","textarea"],
    ["full_operations","Tác vụ ĐỌC - JSON array","textarea"]
  ];
  function fieldRow(def,p){const [k,title,type,opts]=def,wrap=node("label",null,"fld "+(["description","extra_params","full_operations"].includes(k)?"full":""));wrap.append(node("span",title));let el;
    if(type==="select"){el=node("select");for(const v of opts)el.append(new Option(v,v));el.value=p[k]||opts[0];}
    else if(type==="textarea"){el=node("textarea");el.rows=k==="full_operations"?7:3;el.value=k==="extra_params"?JSON.stringify(p.extra_params||{},null,2):k==="full_operations"?JSON.stringify(p.full_operations||p.operations||[],null,2):p[k]||"";}
    else{el=node("input");el.type=type==="check"?"checkbox":"text";if(type==="check")el.checked=!!p[k];else el.value=p[k]||"";}
    el.dataset.field=k; if(k==="id"&&selected)el.readOnly=true;wrap.append(el);return wrap;}
  function openEditor(p=null){selected=p;const fresh=p||{id:"",name:"",category:"Khác",description:"",token_auth:"body",scope_param:"scope",scope_separator:"space",extra_params:{},full_operations:[]};
    $("editorTitle").textContent=p?"Thiết lập: "+p.name:"Thêm nền tảng";$("fields").replaceChildren(...fields.map(f=>fieldRow(f,fresh)));
    const code=String(fresh.id||"ID").toUpperCase().replace(/[^A-Z0-9]/g,"_");$("envHint").textContent=`Cloudflare Secrets: CONNECT_${code}_CLIENT_ID và CONNECT_${code}_CLIENT_SECRET. Adapter có sẵn có thể dùng biến chung khác.`;
    $("editor").showModal();}
  function readEditor(){const p={};for(const el of $("fields").querySelectorAll("[data-field]")){const k=el.dataset.field;p[k]=el.type==="checkbox"?el.checked:el.value.trim();}
    p.extra_params=JSON.parse(p.extra_params||"{}");p.operations=JSON.parse(p.full_operations||"[]");delete p.full_operations;return p;}
  async function saveEditor(){const t=toast("Đang lưu bản nháp…","run",0);try{const p=readEditor();await mutate({op:"save",platform:p});$("editor").close();t.finish("Đã lưu bản nháp. Hãy duyệt cấu hình trước khi bật.");await load();}
    catch(e){t.finish("Không thể lưu: "+e.message,"err");}}
  async function approve(p){if(!await confirm(`Bạn đã đối chiếu tài liệu chính thức, endpoint, scope và quyền đọc của ${p.name}?`))return;
    const t=toast("Đang duyệt manifest…","run",0);try{await mutate({op:"approve",id:p.id});t.finish("Đã duyệt cấu hình. Tiếp theo thêm secrets và bật.");await load();}catch(e){t.finish(e.message,"err");}}
  async function aiSetup(){const prompt=$("aiPrompt").value.trim();if(!prompt)return toast("Hãy mô tả nền tảng cần AI setup.","warn");
    const t=toast("AI đang soạn cấu hình (có thể tốn token)…","run",0);$("aiCreate").disabled=true;
    try{const r=await mutate({op:"ai_draft",prompt});$("aiDialog").close();openEditor({...r.draft,full_operations:r.draft.operations||[]});
      t.finish("Đã có bản nháp. Phải kiểm tra tài liệu chính thức và Cloudflare secrets trước khi bật.","warn");
      if(r.draft.verification_notes)toast(r.draft.verification_notes,"info",9000);
    }catch(e){t.finish(e.message,"err");}finally{$("aiCreate").disabled=false;}}
  function openRead(p){
    // ARK_CONNECTOR_READ_V5
    if(!p || p.hidden || !p.enabled || !p.supported || !p.operations?.length) return toast("Nền tảng không cho phép đọc dữ liệu.","warn");
    if (!isAllowed(p) || p.hidden || !p.enabled || !p.operations?.length) {
      toast("Nền tảng không khả dụng để đọc dữ liệu.","warn"); return;
    }
    readItem={provider:p,operation:p.operations[0]};$("readTitle").textContent="Đọc thử "+p.name;$("readFields").replaceChildren();
    const opSelect=node("select");for(const op of p.operations)opSelect.append(new Option(op.label||op.id,op.id));
    const wrapper=node("label",null,"fld full");wrapper.append(node("span","Thao tác đọc"),opSelect);$("readFields").append(wrapper);
    function extra(){const op=p.operations.find(o=>o.id===opSelect.value);readItem.operation=op;$("readFields").querySelectorAll(".paramfld").forEach(e=>e.remove());
      for(const k of op.params||[]){const lab=node("label",null,"fld paramfld");lab.append(node("span",k));const inp=node("input");inp.dataset.param=k;inp.placeholder="Giá trị "+k;if(k==="timeMin")inp.placeholder="2026-11-01T00:00:00Z";lab.append(inp);$("readFields").append(lab);}}
    opSelect.onchange=extra;extra();$("readOutput").textContent="";$("readDialog").showModal();}
  async function doRead(){if(!readItem)return;
    if (!isAllowed(readItem.provider) || readItem.provider.hidden || !readItem.provider.enabled) {
      return toast("Nền tảng đã ẩn hoặc bị tắt.","warn");
    }
    const params={};for(const inp of $("readFields").querySelectorAll("[data-param]"))params[inp.dataset.param]=inp.value;
    const t=toast("Đang đọc dữ liệu…","run",0);try{const r=await api("/api/connectors/read","POST",{provider:readItem.provider.id,operation:readItem.operation.id,params});
      $("readOutput").textContent=JSON.stringify(r.data,null,2).slice(0,20000);t.finish("Đã nhận phản hồi API đọc.");}catch(e){$("readOutput").textContent=e.message;t.finish(e.message,"err");}}
  // ARK_CONNECTOR_V11_SEARCH_DEBOUNCE
  let searchTimer;$("search").oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,130);};$("category").onchange=render;$("filter").onchange=render;$("reload").onclick=()=>load(true);
  $("theme").onclick=()=>{const t=document.documentElement.dataset.theme==="light"?"dark":"light";document.documentElement.dataset.theme=t;try{localStorage.setItem("ptv_theme",t);}catch{}toast("Đã đổi giao diện "+t,"ok");};
  $("newPlatform").onclick=()=>openEditor();$("aiPlatform").onclick=()=>$("aiDialog").showModal();$("closeEditor").onclick=()=>$("editor").close();$("saveEditor").onclick=saveEditor;
  $("aiClose").onclick=()=>$("aiDialog").close();$("aiCreate").onclick=aiSetup;$("readClose").onclick=()=>$("readDialog").close();$("readRun").onclick=doRead;
  window.addEventListener("message",e=>{if(e.origin!==location.origin||e.data?.type!=="ARK_CONNECT_DONE")return;toast(e.data.ok?"Đã nhận kết quả OAuth, đang cập nhật…":"OAuth bị từ chối hoặc lỗi.",e.data.ok?"ok":"warn");load();});
  window.addEventListener("online",()=>{toast("Đã có mạng trở lại.","ok");load();});window.addEventListener("offline",()=>toast("Mất kết nối mạng.","warn"));
  window.addEventListener("unhandledrejection",e=>toast("Có lỗi: "+String(e.reason?.message||e.reason).slice(0,180),"err"));
  $("who").textContent=email()||"Chưa đăng nhập";
  if(!getToken() && new URLSearchParams(location.search).get("embed")!=="admin"){ $("status").textContent="Bạn chưa đăng nhập ARK AI.";$("platforms").replaceChildren(node("div","Hãy đăng nhập ở Trang chính rồi mở lại Kết nối ứng dụng.","empty"));toast("Hãy đăng nhập ARK AI trước.","warn"); }
  else load();
})();
