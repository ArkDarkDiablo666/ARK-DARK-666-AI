(() => {
  'use strict';
  if (window.__ARK_ATTACH_V6) return;
  const boot = () => {
    const btn = document.getElementById('attBtn');
    const input = document.getElementById('attFile');
    const prompt = document.getElementById('prompt');
    const attList = document.getElementById('attList');
    if (!btn || !input || !prompt || !attList) return;
    window.__ARK_ATTACH_V6 = true;
    // Native attachments.js owns the attachment list, reading and upload limits.
    const API = () => window.ARKAttachmentAPI;
    const glyph = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
    const ICON = {
      file: glyph('<path d="M4 6h16v13H4z"/><path d="M8 3h8M12 10v6M9 13h6"/>'),
      link: glyph('<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>'),
      cloud: glyph('<path d="M7 18a4 4 0 0 1-.6-8 6.4 6.4 0 0 1 12.5 1.1A3.5 3.5 0 0 1 18 18Z"/>'),
      code: glyph('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4 10 20"/>')
    };
    const menu = document.createElement('section');
    menu.id = 'arkAttachSourcesV6';menu.hidden = true;
    menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Quản lý tệp và liên kết');
    menu.innerHTML = `
      <div class="ap-head"><span class="ap-title">Thêm nội dung vào ARK AI</span><button type="button" class="ap-x" id="arkApCloseV6" aria-label="Đóng">×</button></div>
      <div class="ap-ops">
        <button type="button" class="ap-op" id="arkApPickV6"><span class="ap-ico">${ICON.file}</span><span><b>Chọn file</b><small>Thêm vào danh sách chờ</small></span></button>
        <button type="button" class="ap-op" id="arkApFocusLinksV6"><span class="ap-ico">${ICON.link}</span><span><b>Thêm liên kết</b><small>Dán mỗi URL một dòng</small></span></button>
      </div>
      <div class="ap-section"><b>Tệp chờ gửi</b><span id="arkApFileCountV6">0 tệp</span></div>
      <div class="ap-list" id="arkApFilesV6"></div>
      <div class="ap-section"><b>Liên kết chờ gửi</b><span id="arkApLinkCountV6">0 liên kết</span></div>
      <div class="ap-linkbox"><textarea id="arkApUrls" rows="1" placeholder="Dán liên kết vào đây..." aria-label="Nhiều liên kết, mỗi dòng một URL"></textarea></div>
      <div class="ap-muted" id="arkApLinkStatusV6" role="status"></div>
      <div class="ap-list" id="arkApLinksV6"></div>
      <div class="ap-section"><b>Ứng dụng được phép</b><span>theo tài khoản</span></div>
      <div id="arkApCloudV6"></div>
      <div class="ap-muted" id="arkApCloudStatusV6" role="status"></div>
      <p class="ap-foot">Ứng dụng đám mây hiện chỉ mở trang quản lý kết nối; chưa tự nhập file từ Figma hoặc Drive.</p>`;
    document.body.append(menu);
    const $ = id => menu.querySelector('#'+id);
    const linkShelf = document.createElement('section');
    linkShelf.id='arkLinkShelf'; linkShelf.hidden=true;
    linkShelf.innerHTML='<div class="ark-link-head"><b>Liên kết đã thêm (<span id="arkLinkShelfCount">0</span>)</b><button id="arkLinkClear" type="button">Xóa tất cả link</button></div><div class="ark-link-list" id="arkLinkShelfList"></div>';
    attList.insertAdjacentElement('afterend',linkShelf);
    const links = [];
    const START='\n[LIÊN KẾT ĐÍNH KÈM — ARK AI]\n';
    const END='\n[/LIÊN KẾT ĐÍNH KÈM]';
    let internalEdit=false, revision=0;
    function stripBlock(text) {
      const start=text.indexOf(START);
      if (start<0) return text;
      const end=text.indexOf(END,start+START.length);
      if (end<0) return text;
      return text.slice(0,start) + text.slice(end+END.length);
    }
    function syncPrompt() {
      const raw=stripBlock(prompt.value).trimEnd();
      internalEdit=true;
      prompt.value=raw+(links.length?START+links.join('\n')+END:'');
      prompt.dispatchEvent(new Event('input',{bubbles:true}));
      internalEdit=false;
    }
    function item(name,remove,href){
      const r=document.createElement('div');r.className='ap-item';
      const title=document.createElement(href?'a':'span');title.className='ap-name';title.textContent=name;title.title=name;
      if(href){title.href=href;title.target='_blank';title.rel='noopener noreferrer';}
      const x=document.createElement('button');x.type='button';x.className='ap-remove';x.textContent='×';x.title='Bỏ '+name;x.setAttribute('aria-label','Xóa '+name);x.addEventListener('click',remove);
      r.append(title,x);return r;
    }
    function renderFiles(){
      const data=API()?.list?.()||[];
      $('arkApFileCountV6').textContent=`${data.length} tệp`;
      const box=$('arkApFilesV6');box.replaceChildren();
      if(!data.length){const p=document.createElement('div');p.className='ap-muted';p.textContent='Chưa có file được chọn.';box.append(p);return;}
      for(const [i,f] of data.entries()) box.append(item((f.kind==='image'?'Ảnh · ':'File · ')+f.name,()=>API()?.remove?.(i)));
    }
    function renderLinks(){
      $('arkApLinkCountV6').textContent=`${links.length} liên kết`;
      document.getElementById('arkLinkShelfCount').textContent=links.length;
      linkShelf.hidden=links.length===0;
      $('arkApLinksV6').replaceChildren();
      const outside=document.getElementById('arkLinkShelfList');outside.replaceChildren();
      links.forEach((url,i)=>{
        const remove=()=>{links.splice(i,1);syncPrompt();renderLinks();};
        $('arkApLinksV6').append(item(url,remove,url));
        const r=document.createElement('div');r.className='ark-link-row';
        const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=url;a.title=url;
        const x=document.createElement('button');x.type='button';x.textContent='×';x.title='Xóa liên kết';x.setAttribute('aria-label','Xóa liên kết '+url);x.onclick=remove;
        r.append(a,x);outside.append(r);
      });
    }
    $('arkLinkClear')?.addEventListener('click',()=>{links.splice(0);syncPrompt();renderLinks();});
    // ARK_EMPTY_LINK_V9: chỉ một dòng khi trống, tối đa 5 dòng.
    const arkUrlField = $('arkApUrls');
    function arkFitUrls() {
      arkUrlField.style.height = '42px';
      const natural = arkUrlField.scrollHeight;
      arkUrlField.style.height = Math.min(142, Math.max(42, natural)) + 'px';
      arkUrlField.style.overflowY = natural > 142 ? 'auto' : 'hidden';
    }
    arkUrlField.addEventListener('input', arkFitUrls);
    requestAnimationFrame(arkFitUrls);
    function addLinks(){
      const raw=$('arkApUrls').value.trim();if(!raw)return;
      let added=0,invalid=0,duplicated=0;
      for(const line of raw.split(/\r?\n/)) {
        const part=line.trim();if(!part)continue;
        try{
          const url=new URL(part);
          if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>2048)throw Error('invalid');
          if(links.includes(url.href)){duplicated++;continue;}
          if(links.length>=30){invalid++;continue;}
          links.push(url.href);added++;
        }catch{invalid++;}
      }
      $('arkApLinkStatusV6').textContent=`Đã thêm ${added} link${duplicated?', trùng '+duplicated:''}${invalid?', không hợp lệ/quá giới hạn '+invalid:''}.`;
      $('arkApUrls').value='';
      arkFitUrls();
      if(added){syncPrompt();renderLinks();}
    }
    $('arkApUrls').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();addLinks();}});
    $('arkApPickV6').onclick=()=>{input.multiple=true;input.click();};
    $('arkApFocusLinksV6').onclick=()=>{const f=$('arkApUrls');if(f.value.trim())addLinks();f.focus();};
    // ARK_ATTACH_CLOSE_V25: V24 da xoa nham close() khi thay ham place().
    function close() {
      if (menu.hidden) return;
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      revision++;
    }
    // ARK_ATTACH_FULL_NO_SCROLL_V24
    // Never create an inner scrolling viewport. Show the complete menu.
    // If it cannot fit below the real header, place it in the sidebar's
    // NORMAL document flow: the pre-existing sidebar scroll can reach it.
    let arkV24Busy = false;
    let arkV24Scheduled = false;
    function arkV24SafeTop() {
      const header = document.querySelector('header.top') ||
        document.querySelector('#topbar') || document.querySelector('header');
      const r = header && header.getBoundingClientRect();
      return Math.max(12, Math.ceil((r && r.height > 0 ? r.bottom : 60) + 12));
    }
    function arkV24SetNaturalSize() {
      menu.style.setProperty('height', 'auto', 'important');
      menu.style.setProperty('max-height', 'none', 'important');
      menu.style.setProperty('overflow', 'visible', 'important');
      menu.style.setProperty('overflow-y', 'visible', 'important');
      menu.style.setProperty('overflow-x', 'visible', 'important');
      menu.style.setProperty('scrollbar-width', 'none', 'important');
    }
    function arkV24Inline(upload) {
      if (upload && upload.parentNode &&
          (menu.parentNode !== upload.parentNode || menu.previousElementSibling !== upload)) {
        upload.insertAdjacentElement('afterend', menu);
      }
      menu.classList.remove('ark-ap-side-by-side');
      menu.classList.add('ark-ap-inline');
      menu.style.setProperty('position', 'relative');
      menu.style.setProperty('width', '100%');
      menu.style.setProperty('max-width', '100%');
      menu.style.setProperty('margin-top', '12px');
      menu.style.setProperty('left', 'auto');
      menu.style.setProperty('top', 'auto');
      menu.style.setProperty('right', 'auto');
      menu.style.setProperty('bottom', 'auto');
      arkV24SetNaturalSize();
    }
    function place() {
      if (menu.hidden || arkV24Busy) return;
      arkV24Busy = true;
      try {
        const upload = btn.closest('.attach') || btn.parentElement;
        const sidebar = btn.closest('.side') || document.querySelector('#shell .side');
        const sr = sidebar && sidebar.getBoundingClientRect();
        const ur = upload && upload.getBoundingClientRect();
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = window.innerHeight;
        const gap = 12;
        const safeTop = arkV24SafeTop();
        const availableH = Math.max(0, vh - safeTop - gap);
        const availableW = sr ? vw - sr.right - gap * 2 : 0;
        const canDock = !!sr && sr.width > 0 && availableW >= 330 && availableH >= 250;

        // Readable, consistent spacing on shorter displays; no forced clipping.
        menu.classList.toggle('ark-ap-compact-v24', vh < 740);
        if (!canDock) { arkV24Inline(upload); return; }

        arkV24SetNaturalSize();
        const wasInline = menu.classList.contains('ark-ap-inline');
        // Don't repeatedly teleport a tall inline menu on sidebar scroll.
        if (wasInline && menu.scrollHeight > availableH + 1) {
          arkV24Inline(upload);
          return;
        }

        if (menu.parentNode !== document.body) document.body.appendChild(menu);
        menu.classList.remove('ark-ap-inline');
        menu.classList.add('ark-ap-side-by-side');
        menu.style.setProperty('position', 'fixed');
        menu.style.setProperty('width', Math.floor(Math.min(440, availableW)) + 'px');
        menu.style.setProperty('max-width', 'calc(100vw - 24px)');
        menu.style.setProperty('margin-top', '0');
        menu.style.setProperty('right', 'auto');
        menu.style.setProperty('bottom', 'auto');
        menu.style.setProperty('left', Math.round(sr.right + gap) + 'px');
        menu.style.setProperty('top', Math.round(safeTop) + 'px');
        arkV24SetNaturalSize();

        const naturalH = Math.max(menu.scrollHeight, Math.ceil(menu.getBoundingClientRect().height));
        if (naturalH > availableH + 1) {
          // Physically impossible to show a taller panel inside a shorter viewport.
          // Use the existing sidebar scroll, not a second scrollbar inside this menu.
          arkV24Inline(upload);
          return;
        }
        // Prioritize aligning with upload, then raise the WHOLE panel as needed.
        const wantedTop = ur ? ur.top : safeTop;
        const top = Math.max(safeTop, Math.min(wantedTop, vh - naturalH - gap));
        menu.style.setProperty('top', Math.round(top) + 'px');
      } finally {
        arkV24Busy = false;
      }
    }
    function arkV24SchedulePlace() {
      if (menu.hidden || arkV24Scheduled) return;
      arkV24Scheduled = true;
      requestAnimationFrame(() => { arkV24Scheduled = false; place(); });
    }
    if (typeof ResizeObserver !== 'undefined') {
      const arkV24Observer = new ResizeObserver(arkV24SchedulePlace);
      arkV24Observer.observe(menu);
    }
    async function providers(){
      const epoch=revision;const box=$('arkApCloudV6'),msg=$('arkApCloudStatusV6');box.replaceChildren();msg.textContent='Đang tải danh mục…';
      let token='';try{if(Date.now()<Number(localStorage.getItem('ptv_gexp')||0))token=localStorage.getItem('ptv_gid')||'';}catch{}
      if(!token){msg.textContent='Đăng nhập Google để xem kết nối.';return;}
      try{
        const res=await fetch('/api/connectors/catalog?view=user',{headers:{'x-google-id':token},credentials:'same-origin',cache:'no-store'});
        const data=await res.json();if(!res.ok)throw Error(data.error||`HTTP ${res.status}`);
        if(epoch!==revision)return;
        const entries=Array.isArray(data.platforms)?data.platforms.filter(p=>p&&p.enabled===true&&p.hidden!==true):[];
        msg.textContent=entries.length?'':'Chưa có ứng dụng được phép.';
        for(const p of entries){
          const b=document.createElement('button');b.type='button';b.className='ap-provider';
          const ico=document.createElement('span');ico.className='ap-ico';ico.innerHTML=ICON.cloud;
          const name=document.createElement('span');name.className='ap-provider-name';name.textContent=p.name||p.id;
          const status=document.createElement('span');status.className='ap-provider-status';status.textContent=p.connected?'Đã kết nối':'Chưa kết nối';
          b.append(ico,name,status);b.addEventListener('click',()=>{close();document.getElementById('mConnections')?.click();});box.append(b);
        }
        if(!menu.hidden)requestAnimationFrame(place);
      }catch(e){if(epoch===revision)msg.textContent='Không tải được danh mục: '+String(e.message||e);}
    }
    function toggle(){
      if(!menu.hidden){close();return;}
      menu.hidden=false;btn.setAttribute('aria-expanded','true');revision++;
      renderFiles();renderLinks();place();void providers();
    }
    btn.textContent='＋ Thêm tệp / ứng dụng';btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-controls','arkAttachSourcesV6');btn.setAttribute('aria-expanded','false');
    // The pre-existing click handler on #attBtn is at bubble phase; intercept only this button.
    btn.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();toggle();},true);
    // ARK_ATTACH_CLOSE_V25: mouse, touch, keyboard, khong de click bi mat khi popup di chuyen.
    const arkV25CloseButton = $('arkApCloseV6');
    arkV25CloseButton.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }, true);
    arkV25CloseButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    window.addEventListener('ark:attachments-changed',renderFiles);
    document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!btn.contains(e.target))close();},true);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){close();btn.focus();}});
    window.addEventListener('resize',()=>{if(!menu.hidden)place();});
    document.addEventListener('scroll',()=>{if(!menu.hidden)place();},true);
    prompt.addEventListener('input',()=>{if(internalEdit)return;if(links.length && !prompt.value.includes(START)) {links.splice(0);renderLinks();}},true);
    document.getElementById('gen')?.addEventListener('click',()=>{
      // The chat/code handler may reset prompt after successful send.
      setTimeout(()=>{if(links.length && !prompt.value.includes(START)){links.splice(0);renderLinks();}},1200);
    });
    function enhanceCode(){
      const empty=document.getElementById('codeEmpty');if(!empty||empty.querySelector('.ark-code-welcome'))return;
      empty.replaceChildren();
      const w=document.createElement('div');w.className='ark-code-welcome';
      w.innerHTML=`<div class="ark-code-mark">${ICON.code}</div><h3>Khởi tạo dự án cùng ARK AI</h3><p>Chọn mẫu bên dưới hoặc mô tả yêu cầu, có thể đính kèm nhiều tệp và liên kết.</p><div class="ark-code-examples"></div>`;
      const samples=[['API FastAPI','Quản lý món ăn, CRUD và Dockerfile','Viết dự án FastAPI quản lý món ăn, CRUD, SQLite và Dockerfile.'],['Website HTML/CSS','Trang có responsive và giao diện đẹp','Tạo website HTML CSS JavaScript responsive cho một cửa hàng, chia file rõ ràng.'],['Review mã nguồn','Tìm lỗi và đề xuất cải thiện','Phân tích và sửa lỗi trong các file đính kèm, giải thích các thay đổi cần thiết.']];
      const grid=w.querySelector('.ark-code-examples');
      samples.forEach(([name,desc,value])=>{
        const b=document.createElement('button');b.type='button';b.className='ark-code-example';
        const strong=document.createElement('b');strong.textContent=name;const small=document.createElement('small');small.textContent=desc;
        b.append(strong,small);b.onclick=()=>{prompt.value=value;prompt.dispatchEvent(new Event('input',{bubbles:true}));prompt.focus();};grid.append(b);
      });
      empty.append(w);
    }
    enhanceCode();renderFiles();renderLinks();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();