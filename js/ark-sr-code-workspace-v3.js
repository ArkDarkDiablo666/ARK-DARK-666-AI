/* ARK_SR_CODE_WORKSPACE_V3 — inspect generated fix scripts like Code tab; never executes code. */
(() => {
  'use strict';
  if (window.ARKSRCodeWorkspaceV3) return;
  const APPLY_SCRIPT = "#!/usr/bin/env python3\n# -*- coding: utf-8 -*-\n\"\"\"ARK AI reviewed-patch applier V4: preflight then explicit approval, no SQL/deploy.\"\"\"\nimport argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile\nfrom pathlib import Path\nBASE = Path(__file__).resolve().parent\nSENSITIVE = re.compile(r'(^|/)(db|migrations)(/|$)|\\.sql$|(^|/)(?:_middleware\\.js|_routes\\.json|auth\\.js|admin-session\\.js)$|oauth|csrf|session|account-lock',re.I)\ndef sha(b): return hashlib.sha256(b).hexdigest()\ndef safe(root,name):\n    if not isinstance(name,str) or not name or name.startswith('/') or '\\\\' in name or any(x in ('','.','..') for x in name.split('/')): raise ValueError('Unsafe path: '+str(name))\n    p=root.joinpath(*name.split('/'))\n    if not p.resolve().is_relative_to(root.resolve()) or any(x.is_symlink() for x in [p,*p.parents] if x!=root and root in x.parents): raise ValueError('Symlink/escape: '+name)\n    return p\ndef syntax(name,b):\n    if name.endswith('.json'):\n        obj=json.loads(b)\n        if name=='_routes.json':\n            if not isinstance(obj,dict) or not any(x in ('/*','/api/*') for x in obj.get('include',[])) or any(x in ('/*','/api/*') for x in obj.get('exclude',[])):\n                raise ValueError('Routes có nguy cơ vô hiệu hóa API Functions')\n    elif name.endswith('.py'): compile(b.decode('utf-8-sig'),name,'exec')\n    elif name.endswith(('.js','.mjs','.cjs')):\n        node=shutil.which('node')\n        if not node: raise ValueError('Thiếu Node.js để kiểm tra cú pháp JS')\n        s=b.decode('utf-8-sig'); module=name.endswith('.mjs') or bool(re.search(r'^\\s*(import|export)\\s',s,re.M))\n        cmd=[node,'--check']+(['--input-type=module'] if module else [])\n        p=subprocess.run(cmd,input=s,text=True,capture_output=True,timeout=20)\n        if p.returncode: raise ValueError('Sai cú pháp '+name+': '+(p.stderr or p.stdout)[-400:])\ndef main():\n    ap=argparse.ArgumentParser()\n    ap.add_argument('--root',required=True)\n    grp=ap.add_mutually_exclusive_group(required=True);grp.add_argument('--check',action='store_true');grp.add_argument('--apply',action='store_true')\n    ap.add_argument('--approve',action='store_true',help='Xác nhận đã kiểm thử trên staging và duyệt diff')\n    a=ap.parse_args();root=Path(a.root).resolve()\n    if not (root/'admin.html').is_file(): raise ValueError('Sai thư mục dự án')\n    m=json.loads((BASE/'manifest.json').read_text(encoding='utf-8'))\n    if m.get('schema')!='ark-ai-fix-package-v2': raise ValueError('Schema manifest không được hỗ trợ')\n    entries=m.get('files');issues=m.get('findings',[])\n    if not isinstance(entries,list) or not entries: raise ValueError('Gói không có file sửa')\n    if not isinstance(issues,list): raise ValueError('Findings không hợp lệ')\n    blocked=[];ready=[];seen=set();manual=[]\n    for it in entries:\n        name=it.get('path','') if isinstance(it,dict) else ''\n        if name in seen: blocked.append('File trùng: '+name);continue\n        seen.add(name)\n        try:\n            dst=safe(root,name);mode=it.get('mode')\n            if mode not in ('apply','manual','manual_sql'): raise ValueError('mode không hợp lệ')\n            if SENSITIVE.search(name) and mode=='apply': raise ValueError('Thay đổi nhạy cảm phải được duyệt riêng')\n            package=it.get('packagePath') or (('patched/' if mode=='apply' else 'manual_sql/')+name)\n            src=safe(BASE,package)\n            if not src.is_file() or not dst.is_file(): raise ValueError('Thiếu file source hoặc patch')\n            old=dst.read_bytes();new=src.read_bytes()\n            if sha(new)!=it.get('patched_sha256'): raise ValueError('Sai hash file vá')\n            if sha(old)!=it.get('original_sha256') and sha(old)!=it.get('patched_sha256'): raise ValueError('Source đã đổi so với manifest')\n            syntax(name,new)\n            if mode!='apply':manual.append(name)\n            elif old!=new:ready.append((dst,old,new))\n        except Exception as e: blocked.append(str(name)+': '+str(e))\n    tests=m.get('tests')\n    if not isinstance(tests,dict) or int(tests.get('fail',-1))!=0 or int(tests.get('pass',0))<1:\n        blocked.append('Không có kết quả Test Lab PASS hợp lệ hoặc vẫn còn FAIL')\n    if m.get('reviewComplete') is False: blocked.append('Báo cáo Self-Review chưa quét hoàn chỉnh')\n    unresolved=[x for x in issues if isinstance(x,dict) and x.get('status') not in ('patched','verified')]\n    print('[CHECK]',len(ready),'file sẵn sàng; ',len(manual),'file duyệt thủ công;',len(unresolved),'phát hiện chưa xử lý')\n    for e in blocked: print('[BLOCK]',e)\n    if blocked: return 2\n    if a.check: print('[OK] Qua kiểm tra tĩnh; chưa xác nhận runtime/E2E.');return 0\n    if not a.approve: raise ValueError('Chỉ áp dụng sau khi duyệt diff và chạy test thực tế: thêm --approve')\n    journal=Path(tempfile.mkdtemp(prefix='.ark-sr-rollback-',dir=root));done=[]\n    try:\n        for i,(p,old,new) in enumerate(ready):\n            (journal/str(i)).write_bytes(old)\n            fd,tmp=tempfile.mkstemp(prefix='.ark-stage-',dir=p.parent)\n            try:\n                with os.fdopen(fd,'wb') as out:out.write(new);out.flush();os.fsync(out.fileno())\n                os.chmod(tmp,p.stat().st_mode)\n                # Recheck source just before replacing; never overwrite concurrent modifications.\n                if p.read_bytes()!=old:raise ValueError('File thay đổi trong khi áp dụng: '+str(p))\n                os.replace(tmp,p)\n            finally:\n                if os.path.exists(tmp):os.unlink(tmp)\n            done.append((p,i))\n    except Exception:\n        for p,i in reversed(done):\n            original=(journal/str(i)).read_bytes()\n            fd,tmp=tempfile.mkstemp(prefix='.ark-restore-',dir=p.parent)\n            with os.fdopen(fd,'wb') as out:out.write(original)\n            os.chmod(tmp,p.stat().st_mode)\n            os.replace(tmp,p)\n        raise\n    finally:\n        # Files remain in journal on an interrupted process; they can be used for manual recovery.\n        if len(done)==len(ready): shutil.rmtree(journal,ignore_errors=True)\n        else: print('[RECOVERY]',journal)\n    print('[APPLIED]',len(done),'file; không chạy database, không deploy')\n    return 0\nif __name__=='__main__':\n    try:sys.exit(main())\n    except Exception as e:print('[ERROR]',str(e));sys.exit(2)\n";
  const $ = id => document.getElementById(id);
  const TE = new TextEncoder(), TD = new TextDecoder();
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const state = {entries:[],selected:'',tab:'code',blob:null,source:'',level:'',filesPatched:0,
    pending:false,lastLegacy:'',lastReview:'',lastPrompt:'',autoAsk:true,active:false};
  let saveVersion=0, mounted=false, observer=null;
  const info = (s,k='info') => {
    try {
      if (typeof window.ARKToastSyncV33?.notify === 'function') return window.ARKToastSyncV33.notify(s,k);
      if (typeof window.ARKAdminToast === 'function') return window.ARKAdminToast(s,k);
      if (typeof window.Toast?.notify === 'function') return window.Toast.notify(s,k);
    } catch {}
    const status=$('arkSrWsStatus');if(status)status.textContent=s;
  };
  const clean = x => String(x??'');
  const basename = p => clean(p).split('/').pop();
  const safePath = p => typeof p==='string' && p.length>0 && p.length<=220 &&
    !p.startsWith('/') && !p.includes('\\') && !p.includes('\0') &&
    !/(^|\/)(?:\.\.?|\.env(?:\..*)?|\.dev\.vars|\.git|node_modules|\.wrangler|credentials?|secrets?|private_key)(?:\/|$)/i.test(p) &&
    p.split('/').every(t=>t && t!=='.' && t!=='..');
  const toBytes = d => d instanceof Uint8Array?d:TE.encode(String(d??''));
  const toText = d => d instanceof Uint8Array?TD.decode(d):String(d??'');
  const sha256=async x=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',toBytes(x)))]
    .map(b=>b.toString(16).padStart(2,'0')).join('');
  const asJson = x=>JSON.stringify(x,null,2)+'\n';
  const limited = (x,n=700000)=>String(x).length>n?String(x).slice(0,n)+'\n\n[Đã giới hạn bản xem trước; tải file gốc để xem toàn bộ.]':String(x);

  const crcTab=(()=>{const a=new Uint32Array(256);for(let k=0;k<256;k++){
    let x=k;for(let i=0;i<8;i++)x=x&1?0xedb88320^(x>>>1):x>>>1;a[k]=x>>>0;
  }return a;})();
  const arkPerfOriginalCrc32=a=>{let c=0xffffffff;for(const b of a)c=crcTab[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  // ARK_PERF_V58_CRC
  const crc32 = a => globalThis.ARKPerfV58 ? globalThis.ARKPerfV58.crc32(a,arkPerfOriginalCrc32) : arkPerfOriginalCrc32(a);
  function zip(items) {
    if(items.length>65535)throw new Error('Quá nhiều file xuất.');
    const blocks=[],central=[];let off=0,bytes=0;
    const header=n=>{const a=new Uint8Array(n);return {a,d:new DataView(a.buffer)};};
    for(const e of items) {
      if(!safePath(e.name))throw new Error('Tên file không an toàn: '+e.name);
      const name=TE.encode(e.name),data=toBytes(e.data);bytes+=data.length;
      if(name.length>65535||data.length>0xffffffff||bytes>50*1024*1024)throw new Error('ZIP vượt giới hạn 50 MB.');
      const checksum=crc32(data),l=header(30+name.length),c=header(46+name.length);
      l.d.setUint32(0,0x04034b50,true);l.d.setUint16(4,20,true);l.d.setUint16(6,0x800,true);
      l.d.setUint32(14,checksum,true);l.d.setUint32(18,data.length,true);l.d.setUint32(22,data.length,true);
      l.d.setUint16(26,name.length,true);l.a.set(name,30);blocks.push(l.a,data);
      c.d.setUint32(0,0x02014b50,true);c.d.setUint16(4,20,true);c.d.setUint16(6,20,true);
      c.d.setUint16(8,0x800,true);c.d.setUint32(16,checksum,true);
      c.d.setUint32(20,data.length,true);c.d.setUint32(24,data.length,true);
      c.d.setUint16(28,name.length,true);c.d.setUint32(42,off,true);c.a.set(name,46);central.push(c.a);
      off+=l.a.length+data.length;
    }
    const total=central.reduce((n,a)=>n+a.length,0),end=header(22);
    end.d.setUint32(0,0x06054b50,true);end.d.setUint16(8,items.length,true);
    end.d.setUint16(10,items.length,true);end.d.setUint32(12,total,true);end.d.setUint32(16,off,true);
    return new Blob([...blocks,...central,end.a],{type:'application/zip'});
  }
  const ICONS = {py:'PY',js:'JS',mjs:'JS',ts:'TS',css:'CSS',json:'{}',md:'MD',html:'HTML',sql:'SQL'};
  const fileType = p=>ICONS[(basename(p).split('.').pop()||'').toLowerCase()]||'FILE';

  function mount(){
    if(mounted) return true;
    const result=$('srResults');
    const anchor=$('arkSrFixPackagesV2')||result?.closest('.card')||$('srTestLab');
    if(!anchor||!anchor.parentNode)return false;
    const el=document.createElement('section');el.id='arkSrCodeWorkspaceV3';el.className='card ark-sr-code-workspace';
    el.innerHTML=`<div class="ark-sr-ws-header">
      <div><h3>Script sửa lỗi &amp; file liên quan</h3>
      <p>Khung xem mã theo kiểu tab Code. Đây là bản đề xuất: không tự thực thi, sửa file máy tính hay deploy.</p></div>
      <span id="arkSrWsState" class="ark-sr-ws-status-dot" aria-live="polite">Chưa tạo script</span>
    </div>
    <div class="ark-sr-ws-toolbar">
      <button type="button" class="ghost" id="arkSrWsGenerate">Tạo script sửa lỗi</button>
      <button type="button" class="ghost" id="arkSrWsDownloadZip" disabled>Tải toàn bộ ZIP</button>
      <button type="button" class="ghost" id="arkSrWsDownloadFile" disabled>Tải file đang xem</button>
      <button type="button" class="ghost" id="arkSrWsCopy" disabled>Sao chép mã</button>
      <label><input type="checkbox" id="arkSrWsAskAfter" checked> Hỏi tạo script sau khi review xong</label>
    </div>
    <p id="arkSrWsStatus" role="status" class="ark-sr-ws-note">Review chỉ tìm lỗi. Nhấn “Tạo script sửa lỗi” để AI sinh bản vá; đây là bước riêng và có thể tốn token.</p>
    <div class="ark-sr-ws-shell">
      <aside class="ark-sr-ws-aside" aria-label="Danh sách file sửa">
        <label for="arkSrWsSearch">File trong gói sửa <span id="arkSrWsCounter">(0)</span></label>
        <input type="search" id="arkSrWsSearch" placeholder="Tìm file: .py, .js, README…" autocomplete="off">
        <div id="arkSrWsFiles" class="ark-sr-ws-files" role="listbox" aria-label="Danh sách file"></div>
      </aside>
      <div class="ark-sr-ws-editor">
        <div class="ark-sr-ws-editor-head"><strong id="arkSrWsPath">Chưa có file sửa</strong>
          <span id="arkSrWsSize"></span></div>
        <div class="ark-sr-ws-subtabs" role="tablist" aria-label="Kiểu xem file">
          <button type="button" role="tab" data-ark-sr-ws-tab="code" aria-selected="true">Nội dung file</button>
          <button type="button" role="tab" data-ark-sr-ws-tab="diff" aria-selected="false">Thay đổi</button>
          <button type="button" role="tab" data-ark-sr-ws-tab="meta" aria-selected="false">Chi tiết</button>
        </div>
        <div class="ark-sr-ws-code-wrap"><div id="arkSrWsGutter" class="ark-sr-ws-gutter" aria-hidden="true"></div>
          <pre id="arkSrWsCode" class="ark-sr-ws-code" tabindex="0">Hãy hoàn thành review và tạo bản vá để xem script ở đây.</pre></div>
      </div>
    </div>
    <p class="ark-sr-ws-foot">Các file SQL/migration chỉ được xem và tải, không được tự chạy trên database. Mọi script sửa cần kiểm tra và chạy test trước khi áp dụng.</p>`;
    anchor.insertAdjacentElement('afterend',el);mounted=true;
    $('arkSrWsSearch').addEventListener('input',renderTree);
    $('arkSrWsFiles').addEventListener('click',e=>{const b=e.target.closest('button[data-ark-sr-ws-file]');if(b)choose(b.dataset.arkSrWsFile);});
    $('arkSrWsGenerate').addEventListener('click',generate);
    $('arkSrWsDownloadZip').addEventListener('click',downloadAll);
    $('arkSrWsDownloadFile').addEventListener('click',downloadFile);
    $('arkSrWsCopy').addEventListener('click',copyFile);
    $('arkSrWsAskAfter').addEventListener('change',e=>state.autoAsk=e.target.checked);
    el.querySelectorAll('[data-ark-sr-ws-tab]').forEach(b=>b.addEventListener('click',()=>{
      state.tab=b.dataset.arkSrWsTab;renderPreview();
    }));
    renderTree();return true;
  }
  function setState(label,message){
    if($('arkSrWsState'))$('arkSrWsState').textContent=label;
    if($('arkSrWsStatus'))$('arkSrWsStatus').textContent=message;
  }
  function renderTree(){
    if(!mount())return;
    const parent=$('arkSrWsFiles');parent.replaceChildren();
    const query=$('arkSrWsSearch').value.trim().toLocaleLowerCase();
    const all=state.entries.filter(x=>x.name.toLocaleLowerCase().includes(query));
    $('arkSrWsCounter').textContent=`(${state.entries.length})`;
    for(const file of all){
      const btn=document.createElement('button');btn.type='button';btn.className='ark-sr-ws-file';
      if(file.name===state.selected)btn.classList.add('on');
      btn.setAttribute('role','option');btn.setAttribute('aria-selected',String(file.name===state.selected));
      btn.dataset.arkSrWsFile=file.name;
      const t=document.createElement('span');t.className='ark-sr-ws-ext';t.textContent=fileType(file.name);
      const s=document.createElement('span');s.className='ark-sr-ws-file-name';s.textContent=file.name;
      btn.append(t,s);parent.append(btn);
    }
    if(!all.length){const p=document.createElement('p');p.className='ark-sr-ws-empty';
      p.textContent=query?'Không tìm thấy file tương ứng.':'Chưa có file bản vá. Tạo bản vá hoặc chọn một file đã sửa.';parent.append(p);}
  }
  function choose(path){state.selected=path;renderTree();renderPreview();}
  function originalOf(path){
    const p=path.startsWith('patched/')?path.slice(8):null;
    if(!p)return null;
    const snap=window.ARKSelfReview?.workspaceSnapshot?.();
    const found=(snap?.files||[]).find(x=>x.path===p);
    return found?.content ?? null;
  }
  function renderPreview(){
    if(!mount())return;
    for(const b of document.querySelectorAll('#arkSrCodeWorkspaceV3 [data-ark-sr-ws-tab]'))
      b.setAttribute('aria-selected',String(b.dataset.arkSrWsTab===state.tab));
    const file=state.entries.find(x=>x.name===state.selected),panel=$('arkSrWsCode'),gutter=$('arkSrWsGutter');
    if(!file){
      $('arkSrWsPath').textContent='Chưa có file sửa';$('arkSrWsSize').textContent='';
      panel.textContent='Chưa có nội dung. Hãy review, sau đó nhấn “Tạo script sửa lỗi”.';
      gutter.textContent='';return;
    }
    $('arkSrWsPath').textContent=file.name;
    $('arkSrWsSize').textContent=(toBytes(file.data).length/1024).toFixed(1)+' KB';
    let content=toText(file.data);
    if(state.tab==='diff'){
      const original=originalOf(file.name);
      if(original==null)content='Chế độ so sánh chỉ áp dụng cho file trong patched/ khi file gốc còn trong lần review.\n\n'+content;
      else if(original===content)content='Không có thay đổi so với file gốc.';
      else {
        const o=String(original).split('\n'),n=String(content).split('\n');let j=0;
        const lines=[];const count=Math.min(Math.max(o.length,n.length),5000);
        for(let i=0;i<count;i++)if(o[i]!==n[i]){
          lines.push(`@@ dòng ${i+1} @@`);
          if(i<o.length)lines.push('- '+o[i]);
          if(i<n.length)lines.push('+ '+n[i]);
          j++;if(j>=400){lines.push('[Giới hạn 400 vị trí khác nhau; tải hai file để so sánh đầy đủ.]');break;}
        }
        content='BẢN SO SÁNH THEO VỊ TRÍ DÒNG (không phải unified diff):\n'+lines.join('\n');
      }
    }else if(state.tab==='meta'){
      content=`Tên file: ${file.name}\nLoại: ${fileType(file.name)}\nKích thước: ${toBytes(file.data).length} byte\n`+
        `Nguồn: ${state.source||'Self-Review'}\n`+
        `Trạng thái: ${file.name.startsWith('patched/')?'AI đề xuất, CHƯA qua kiểm thử runtime':'Tệp thông tin/gói sửa'}\n`+
        `\nKhông tự áp dụng file SQL, secret hoặc migration.\n`;
    }
    content=limited(content);
    if (window.ARKSRSyntaxV4?.render) window.ARKSRSyntaxV4.render(panel,content,file.name,state.tab);
    else panel.textContent=content;
    const lineCount=Math.min(6000,content.split('\n').length);
    gutter.textContent=Array.from({length:lineCount},(_,i)=>i+1).join('\n');
    // Code + gutter share the same scroll container, including horizontal scrolling.
    const scroller=panel.closest('.ark-sr-ws-code-wrap');
    if (scroller) { scroller.scrollTop=0; scroller.scrollLeft=0; }
    const disabled=state.entries.length===0;
    $('arkSrWsDownloadFile').disabled=disabled;$('arkSrWsCopy').disabled=disabled;
  }
  function loadEntries(entries,options={}){
    if(!Array.isArray(entries)||entries.length>3000)throw new Error('Gói có số file không hợp lệ.');
    const data=entries.filter(x=>x && safePath(x.name) && (typeof x.data==='string'||x.data instanceof Uint8Array));
    if(data.length!==entries.length)throw new Error('Gói có file không hợp lệ hoặc đường dẫn không an toàn.');
    const order = x=>x==='apply_ark_fixes.py'?0:x==='README.md'?1:x==='FINDINGS.md'?2:x==='manifest.json'?3:x.startsWith('patched/')?4:x.startsWith('manual_sql/')?5:9;
    data.sort((a,b)=>order(a.name)-order(b.name)||a.name.localeCompare(b.name));
    state.entries=data;state.blob=options.bundle||null;state.source=options.source||'Self-Review';
    state.level=options.level||'all';state.filesPatched=options.filesPatched||data.filter(x=>x.name.startsWith('patched/')).length;
    state.pending=false;
    if(!data.some(x=>x.name===state.selected))state.selected=data.find(x=>x.name==='apply_ark_fixes.py')?.name||data[0]?.name||'';
    if(!mount())return;
    $('arkSrWsDownloadZip').disabled=false;
    const changed=state.filesPatched;
    setState(changed?'Đã tạo script':'Chưa có bản vá áp dụng được',
      changed?`Đã tạo ${changed} file đề xuất sửa · ${data.length} file trong gói. Chọn tên file bên trái để xem toàn bộ mã, script và README.`:
        `Đã xuất báo cáo nhưng không có file sửa hợp lệ. Xem FINDINGS.md và README.md; không nên chạy script áp dụng.`);
    renderTree();renderPreview();
    try{document.dispatchEvent(new CustomEvent('ark:sr-workspace-ready',{detail:{files:changed,items:data.length}}));}catch{}
  }
  function receivePackage(pkg){
    if(!pkg||!Array.isArray(pkg.entries))throw new Error('Không có danh sách file để xem.');
    state.lastLegacy='';
    loadEntries(pkg.entries,{bundle:pkg.bundle,level:pkg.level,source:'Self-Review V2',
      filesPatched:pkg.entries.filter(x=>x.name.startsWith('patched/')).length});
  }
  async function legacyPackage(snapshot){
    if(!snapshot?.patches?.length)return;
    const paths=new Map((snapshot.files||[]).map(f=>[f.path,f]));
    const manifest={schema:'ark-ai-fix-package-v2',source:'ARK AI Self-Review (legacy)',
      createdAt:new Date().toISOString(),reviewComplete:false,files:[],
      findings:(snapshot.findings||[]).map(x=>({path:x.path,title:x.title||'',severity:x.severity||'unknown',
        status:'manual-review-required'}))};
    const out=[],readme=['# ARK AI — Bộ mã nguồn do Self-Review đề xuất','',
      '> Các file được tạo qua thao tác Đề xuất sửa, không được xem là đã sửa thành công khi chưa kiểm tra build/test.',
      '','## Các file đề xuất sửa',''];
    let changed=0;
    for(const p of snapshot.patches){
      if(!safePath(p.path)||!paths.has(p.path)||typeof p.content!=='string')continue;
      const orig=paths.get(p.path).content;
      if(orig===p.content)continue;
      const sql=/(?:^|\/)(?:db|migrations)\//i.test(p.path)||/\.sql$/i.test(p.path);
      manifest.files.push({path:p.path,mode:sql?'manual_sql':'apply',
        original_sha256:await sha256(orig),patched_sha256:await sha256(p.content)});
      out.push({name:(sql?'manual_sql/':'patched/')+p.path,data:p.content});
      readme.push('- `'+p.path+'` — '+(sql?'SQL: chỉ xem, tạo migration mới':'Cần kiểm tra mã trước khi áp dụng'));
      changed++;
    }
    if(!changed)return;
    readme.push('','## Áp dụng sau khi duyệt','',
      '1. Giải nén ZIP trong một thư mục riêng.','2. Mở từng file trong patched/ và so sánh với mã gốc.',
      '3. Chạy `python apply_ark_fixes.py --root "F:\\ARK-DARK-666-AI" --check`.','4. Chạy build/test của dự án.',
      '5. Khi đã xác minh, mới dùng `--apply`. Không tự triển khai hoặc chạy migration.','',
      '## Hạn chế','- Chưa xác minh E2E/production.','- Không đưa dữ liệu bí mật vào file xuất.');
    const FINDINGS='# ARK AI — Findings\n\n'+(snapshot.findings||[]).map(x=>
      `- ${x.path}: ${x.title||'Vấn đề'} (${x.severity||'?'})`).join('\n')+'\n';
    out.push({name:'README.md',data:readme.join('\n')+'\n'},
      {name:'FINDINGS.md',data:FINDINGS},
      {name:'manifest.json',data:asJson(manifest)},
      {name:'apply_ark_fixes.py',data:APPLY_SCRIPT});
    if(manifest.files.some(x=>x.mode==='manual_sql'))out.push({name:'DATABASE_README.md',data:
      '# Database\n\nCác file SQL chỉ là đề xuất, **không chạy trực tiếp**. Tạo migration mới, thử trên staging, xác nhận binding D1 rồi mới áp dụng thủ công.\n'});
    if(saveVersion!==snapshot.version)return;
    loadEntries(out,{source:'Self-Review: đề xuất sửa từng file',filesPatched:changed});
  }
  function refreshLegacy(){
    if(state.source==='Self-Review V2')return;
    const snap=window.ARKSelfReview?.workspaceSnapshot?.();
    if(!snap || snap.busy || !snap.patches?.length)return;
    const signature=snap.patches.map(x=>x.path+':'+x.content.length+':'+(x.count||0)).join('|');
    if(signature===state.lastLegacy)return;
    state.lastLegacy=signature;const seq=++saveVersion;
    legacyPackage({...snap,version:seq}).catch(e=>{console.warn('[ARK SR Workspace] legacy',e);setState('Lỗi xuất bản vá',String(e?.message||e));});
  }
  function promptAfterReview(){
    // Do not re-open the AI cost confirmation after a package was already generated.
    if(!state.autoAsk||state.pending||state.active||state.entries.length)return;
    const bridge=window.ARKSRFixExportV2;
    const snap=bridge?.summary?.();
    if(!snap || snap.busy || !snap.found || snap.total<=0 || snap.reviewed<snap.total)return;
    const msg=$('srStatus')?.textContent||'';
    const reportFinished=/đoạn review thành công|đã kiểm tra .*đoạn|đã kiểm tra hệ thống/i.test(msg);
    if(!reportFinished)return;
    const signature=`${snap.total}|${snap.found}|${snap.reviewed}|${snap.completedFiles}`;
    if(signature===state.lastPrompt)return;
    state.lastPrompt=signature;state.pending=true;
    const btn=document.querySelector('#arkSrFixPackagesV2 [data-ark-sr-level="all"]');
    if(btn && !btn.disabled){
      setState('Review hoàn tất',`Đã phát hiện ${snap.found} nhận xét. Hệ thống sẽ hỏi xác nhận trước khi AI tạo script (tốn token).`);
      btn.click();
    }else{
      setState('Review hoàn tất',`Đã có ${snap.found} nhận xét. Nhấn “Tạo script sửa lỗi” để tạo bản vá.`);
    }
    state.pending=false;
  }
  function monitor(){
    if(!mount())return;
    refreshLegacy();promptAfterReview();
    const snap=window.ARKSRFixExportV2?.summary?.();
    if(snap?.busy&&state.entries.length){
      $('arkSrWsState').textContent='Bản vá từ lần trước';
      $('arkSrWsStatus').textContent='Đang có lượt xử lý mới. Các file đang xem thuộc gói sửa lần trước; hãy tạo gói mới sau khi review xong.';
    }
    if(!state.entries.length&&snap?.found){
      $('arkSrWsState').textContent=snap.busy?'Đang kiểm tra mã':'Có phát hiện';
      $('arkSrWsStatus').textContent=`Đã phát hiện ${snap.found} nhận xét; chưa có file đã sửa. Bấm “Tạo script sửa lỗi” để tạo bản vá thực tế.`;
    }
  }
  function generate(){
    if(state.active)return;
    const btn=document.querySelector('#arkSrFixPackagesV2 [data-ark-sr-level="all"]');
    if(btn){
      if(btn.disabled){const s=window.ARKSRFixExportV2?.summary?.();
        info(s?.busy?'Review đang chạy, hãy dừng hoặc chờ hoàn tất.':!s?.found?'Chưa có lỗi xác minh để tạo script.':'Nút tạo gói chưa khả dụng.','warn');return;}
      state.active=true;btn.click();setTimeout(()=>{state.active=false;},1000);return;
    }
    const legacy=$('srFixAll');if(legacy&&!legacy.disabled){legacy.click();return;}
    info('Chưa có lỗi có thể tạo bản vá hoặc module Self-Review chưa sẵn sàng.','warn');
  }
  function triggerDownload(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;a.style.display='none';document.body.append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  }
  function downloadAll(){
    if(!state.entries.length)return info('Chưa có file để xuất.','warn');
    try{
      const blob=state.blob||zip(state.entries);
      triggerDownload(blob,`ARK_AI_FIX_WORKSPACE_${new Date().toISOString().slice(0,10)}.zip`);
      info('Đã yêu cầu tải ZIP gồm '+state.entries.length+' file; kiểm tra thư mục tải xuống của trình duyệt.','ok');
    }catch(e){info('Không xuất được ZIP: '+String(e?.message||e),'err');}
  }
  function downloadFile(){
    const f=state.entries.find(x=>x.name===state.selected);if(!f)return;
    try{triggerDownload(new Blob([toBytes(f.data)],{type:'text/plain;charset=utf-8'}),basename(f.name));
      info('Đã yêu cầu tải '+basename(f.name)+'.','ok');}
    catch(e){info('Không tải được file: '+String(e?.message||e),'err');}
  }
  async function copyFile(){
    const f=state.entries.find(x=>x.name===state.selected);if(!f)return;
    try{await navigator.clipboard.writeText(toText(f.data));info('Đã sao chép toàn bộ mã trong '+f.name+'.','ok');}
    catch{info('Không thể sao chép tự động. Hãy chọn và sao chép trong khung mã.','warn');}
  }
  window.ARKSRCodeWorkspaceV3=Object.freeze({
    version:'ARK_SR_CODE_WORKSPACE_V3',receivePackage,refresh:monitor,downloadAll,
    state:()=>({entries:state.entries.map(e=>e.name),source:state.source,filesPatched:state.filesPatched})
  });
  const start=()=>{
    mount();monitor();
    const target=$('srStatus');if(target){observer=new MutationObserver(()=>{
      if(window.requestIdleCallback)requestIdleCallback(monitor,{timeout:250});else setTimeout(monitor,50);
    });observer.observe(target,{childList:true,characterData:true,subtree:true});}
    setInterval(monitor,2700);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
