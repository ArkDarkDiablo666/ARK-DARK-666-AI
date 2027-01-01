/* ARK_SR_FIX_PACKAGES_V2: Export safe, verifiable AI patch packages; no automatic deployment. */
(() => {
  'use strict';
  if (window.ARKSRFixPackagesV2) return;
  const $ = id => document.getElementById(id);
  const textEncoder = new TextEncoder();
  const SEVERITY = ['critical','high','medium','low','all'];
  const NAME = {critical:'Nghiêm trọng',high:'Cao',medium:'Trung bình',low:'Thấp',all:'Toàn bộ lỗi'};
  const cssEscape = x => String(x).replace(/[^a-zA-Z0-9_-]/g,'-');
  const severityOf = x => {
    const s = String(x||'').toLowerCase().trim();
    if (/^(critical|blocker|fatal|nghiêm trọng)$/.test(s)) return 'critical';
    if (/^(high|cao|serious|major)$/.test(s)) return 'high';
    if (/^(medium|moderate|trung bình|trungbinh)$/.test(s)) return 'medium';
    if (/^(low|minor|thấp|thap|info|informational)$/.test(s)) return 'low';
    return 'other';
  };
  const safePath = p => typeof p==='string' && p.length<=180 && p.length>0 &&
    !p.startsWith('/') && !p.includes('\\') && !p.includes('\0') &&
    p.split('/').every(x=>x&&x!=='.'&&x!=='..') &&
    !/(^|\/)(\.git|node_modules|\.env(?:\..*)?|\.dev\.vars|secrets?|credentials?|\.wrangler)(\/|$)/i.test(p);
  const truncated = (s,n=140) => String(s||'').slice(0,n);
  const hash = async data => {
    const digest = await crypto.subtle.digest('SHA-256',data);
    return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  };
  function tell(msg, kind='info') {
    if (window.ARKToastSyncV33?.notify) window.ARKToastSyncV33.notify(msg,kind);
    else window.ARKAdminToast?.(msg,kind);
  }
  // Standard ZIP (STORE, no third-party CDN or compression library).
  const crcTable = (()=>{
    const a=new Uint32Array(256);
    for(let k=0;k<256;k++){let x=k;for(let j=0;j<8;j++)x=x&1?0xedb88320^(x>>>1):x>>>1;a[k]=x>>>0;}
    return a;
  })();
  const arkPerfOriginalCrc32 = bytes => {let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  // ARK_PERF_V58_CRC
  const crc32 = bytes => globalThis.ARKPerfV58 ? globalThis.ARKPerfV58.crc32(bytes,arkPerfOriginalCrc32) : arkPerfOriginalCrc32(bytes);
  function makeZip(items) {
    if(items.length>65535) throw new Error('Quá nhiều file trong gói ZIP.');
    let at=0;const local=[],center=[];
    const makeHead=(n)=>{const u=new Uint8Array(n);return {u,d:new DataView(u.buffer)};};
    for(const item of items){
      const name=textEncoder.encode(item.name);
      const data=item.data instanceof Uint8Array?item.data:textEncoder.encode(String(item.data));
      if(name.length>65535||data.length>0xffffffff||at>0xffffffff)throw new Error('Gói ZIP vượt giới hạn.');
      const crc=crc32(data);
      const lh=makeHead(30+name.length);
      lh.d.setUint32(0,0x04034b50,true);lh.d.setUint16(4,20,true);lh.d.setUint16(6,0x800,true);
      lh.d.setUint32(14,crc,true);lh.d.setUint32(18,data.length,true);lh.d.setUint32(22,data.length,true);
      lh.d.setUint16(26,name.length,true);lh.u.set(name,30);
      local.push(lh.u,data);
      const ch=makeHead(46+name.length);
      ch.d.setUint32(0,0x02014b50,true);ch.d.setUint16(4,20,true);ch.d.setUint16(6,20,true);
      ch.d.setUint16(8,0x800,true);ch.d.setUint32(16,crc,true);
      ch.d.setUint32(20,data.length,true);ch.d.setUint32(24,data.length,true);
      ch.d.setUint16(28,name.length,true);ch.d.setUint32(42,at,true);ch.u.set(name,46);
      center.push(ch.u);at+=lh.u.length+data.length;
    }
    const centralSize=center.reduce((n,b)=>n+b.length,0);
    const end=makeHead(22);
    end.d.setUint32(0,0x06054b50,true);end.d.setUint16(8,items.length,true);
    end.d.setUint16(10,items.length,true);end.d.setUint32(12,centralSize,true);end.d.setUint32(16,at,true);
    return new Blob([...local,...center,end.u],{type:'application/zip'});
  }
  const json = o=>JSON.stringify(o,null,2)+'\n';
  function createProgressToast(message){
    const native = window.ARKAdminToast;
    if(typeof native !== 'function')return {update:()=>{},done:msg=>tell(msg,'info')};
    const host=$('toasts'),previous=new Set(host?[...host.children]:[]);
    const close=native(message,'run',0);
    const node=[...($('toasts')?.children||[])].find(x=>!previous.has(x)&&x.classList.contains('run'));
    return {
      update:message=>{const txt=node?.querySelector('.tm');if(txt&&node.isConnected)txt.textContent=truncated(message,260);},
      done:(message,kind='ok')=>{if(node?.isConnected&&typeof close?.finish==='function')close.finish(message,kind,kind==='err'?8500:6000);else tell(message,kind);}
    };
  }
  function mount() {
    const target=$('srDashboard') || $('srTestLab');
    if(!target||$('arkSrFixPackagesV2'))return;
    const section=document.createElement('section');section.id='arkSrFixPackagesV2';
    section.className='card ark-srfix';section.style.setProperty('--cc','#e11d2e');
    section.innerHTML=`
      <header><div><h3>Tạo script khắc phục lỗi theo mức độ</h3>
        <p>AI chuẩn bị bản sửa cho các lỗi đã phát hiện. Gói ZIP chứa script Python, README, file đề xuất và báo cáo lỗi chưa sửa được. Không tự sửa/deploy hay chạy migration.</p></div></header>
      <div class="ark-srfix-cards">${SEVERITY.map(level=>`<button class="ghost" type="button" data-ark-sr-level="${level}"><span>${NAME[level]}</span><b id="ark-srfix-count-${level}">0</b></button>`).join('')}</div>
      <p id="ark-srfix-state" role="status">Hãy chạy Self-Review để có phát hiện rồi tạo gói.</p>
      <div class="ark-srfix-help">Gói từng mức độ chỉ chứa lỗi thuộc mức đó. “Toàn bộ lỗi” bao gồm tất cả mức đã review. Bản vá SQL/DB yêu cầu migration và xác minh thủ công.</div>`;
    target.insertAdjacentElement('afterend',section);
    section.addEventListener('click',e=>{
      const btn=e.target.closest('[data-ark-sr-level]');if(btn)start(btn.dataset.arkSrLevel);
    });
    refresh();
  }
  let active=false;
  function refresh(){
    const bridge=window.ARKSRFixExportV2;
    const data=bridge?.summary?.() || {counts:{},found:0,busy:false,reviewed:0,total:0};
    for(const level of SEVERITY){
      const el=$('ark-srfix-count-'+level);if(el)el.textContent=String(level==='all'?data.found:(data.counts[level]||0));
      const btn=document.querySelector(`#arkSrFixPackagesV2 [data-ark-sr-level="${level}"]`);
      if(btn)btn.disabled=active||!!data.busy||!(level==='all'?data.found:data.counts[level]);
    }
    if(!active&&$('ark-srfix-state')){
      $('ark-srfix-state').textContent=`Đã review ${data.reviewed}/${data.total} đoạn · ${data.found} phát hiện · ${data.completedFiles||0}/${data.totalFiles||0} file hoàn thành. `+
      (data.reviewed<data.total?'Review chưa đầy đủ: gói chỉ gồm các lỗi đã tìm thấy.':'Có thể tạo gói đề xuất sửa.');
    }
  }
  async function start(level){
    if(active||!SEVERITY.includes(level))return;
    const bridge=window.ARKSRFixExportV2;
    if(!bridge){tell('Chưa nạp mô-đun tạo bản sửa Self-Review.','err');return;}
    const before=bridge.summary();
    const count=level==='all'?before.found:before.counts[level]||0;
    if(!count){tell('Không có lỗi thuộc mức độ này để tạo script.','warn');return;}
    if(before.busy){tell('Hãy kết thúc hoặc dừng Review trước khi tạo script.','warn');return;}
    const partial=before.reviewed<before.total;
    const message=`Tạo gói sửa ${count} phát hiện (${NAME[level]}). AI có thể gọi API nhiều lần và tốn token. `+
      (partial?'Review chưa hoàn thành: các lỗi chưa được tìm thấy sẽ KHÔNG nằm trong gói. ':'')+
      'Bản vá SQL cần kiểm tra thủ công, không triển khai tự động. Tiếp tục?';
    const confirmed=typeof window.ARKAdminAsk==='function'?await window.ARKAdminAsk(message,{ok:'Tạo gói'}):(window.ARKUIV71 ? await window.ARKUIV71.ask(message,{ok:'Tạo gói'}) : false);
    if(!confirmed)return;
    active=true;refresh();
    const toast=createProgressToast(`Đang chuẩn bị ${NAME[level]}: 0/${count} phát hiện…`);
    const status=$('ark-srfix-state');
    try{
      const result=await bridge.generate(level,progress=>{
        const label=`Đang tạo bản vá ${progress.done}/${progress.total} phát hiện · ${progress.filesDone}/${progress.filesTotal} file · ${progress.path||''}`;
        toast.update(label);if(status)status.textContent=label;
      });
      const bundle=await buildBundle(level,result,before);
      const url=URL.createObjectURL(bundle);
      const a=document.createElement('a');a.href=url;
      a.download=`ARK_AI_FIX_${level.toUpperCase()}_${new Date().toISOString().slice(0,10)}.zip`;
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      const ok=result.findings.filter(x=>x.status==='patched').length;
      const left=result.findings.length-ok;
      const msg=`Đã chuẩn bị gói ${NAME[level]}: ${ok} lỗi có bản vá, ${left} lỗi chưa sửa được/cần duyệt. Kiểm tra README và file trước khi áp dụng.`;
      if(status)status.textContent=msg;
      toast.done(msg,left?'warn':'ok');
    }catch(e){
      const msg='Không tạo được gói: '+truncated(e?.message||e,230);
      if(status)status.textContent=msg;
      toast.done(msg,'err');console.error('[ARK SR Fix Packages]',e);
    }finally{active=false;refresh();}
  }
  async function buildBundle(level,result,before){
    const findings=result.findings||[];
    const manifest={schema:'ark-ai-fix-package-v2',source:'ARK AI Self-Review',createdAt:new Date().toISOString(),
      severity:level,reviewComplete:before.reviewed>=before.total,reviewedSegments:before.reviewed,totalSegments:before.total,
      verification:{status:'ai_proposed_only',runtimeTested:false,requiresHumanApproval:true},
      tests:result.tests||null,files:[],findings:findings.map(x=>({id:x.id||'',path:x.path,title:x.title,severity:x.severity,line:x.line,status:x.status,reason:x.reason||''}))};
    const entries=[];let manualSQL=[];
    for(const p of result.files||[]){
      if(!safePath(p.path)||p.original===p.patched)continue;
      const sql=/(^|\/)(db|migrations)(\/|$)|\.sql$/i.test(p.path);
      const data=textEncoder.encode(p.patched);
      const old=textEncoder.encode(p.original);
      const mode=sql?'manual':'apply';
      manifest.files.push({path:p.path,mode,original_sha256:await hash(old),patched_sha256:await hash(data),
        issuesPatched:p.patchedCount,issuesFailed:p.failedCount,packagePath:(sql?'manual_sql/':'patched/')+p.path});
      entries.push({name:(sql?'manual_sql/':'patched/')+p.path,data});
      if(sql)manualSQL.push(p.path);
    }
    const patched=manifest.findings.filter(x=>x.status==='patched').length;
    const unresolved=manifest.findings.filter(x=>x.status!=='patched');
    const lines=[
      '# ARK AI — Gói sửa lỗi AI Self-Review',
      '',`- Thời điểm tạo: ${manifest.createdAt}`,
      `- Phạm vi: ${NAME[level]} (chỉ các lỗi đã được AI phân tích)`,
      `- Đoạn đã kiểm tra: ${before.reviewed}/${before.total}`,
      `- Tổng phát hiện đưa vào gói: ${findings.length}; tạo bản vá: ${patched}; chưa sửa được/cần xem: ${unresolved.length}`,
      `- File có đề xuất sửa: ${manifest.files.length}; file SQL/DB yêu cầu xem thủ công: ${manualSQL.length}`,
      `- Kiểm tra tĩnh Test Lab: ${result.tests?`${result.tests.pass} PASS / ${result.tests.fail} FAIL / ${result.tests.skip} SKIP`:'không có dữ liệu'}`,
      '', '## Cấu trúc gói',
      '- `manifest.json`: danh sách file, SHA-256 file gốc và bản sửa, trạng thái từng phát hiện.',
      '- `apply_ark_fixes.py`: kiểm tra hash và áp dụng bản sửa đã duyệt; KHÔNG chạy database.',
      '- `patched/`: file ứng dụng được AI đề xuất thay thế (nếu có).',
      '- `manual_sql/`: bản nháp SQL/DB để đọc và chuyển thành migration mới. Không tự áp dụng.',
      '- `FINDINGS.md`: báo cáo mọi lỗi thuộc phạm vi và trạng thái tạo bản vá.',
      '- `DATABASE_README.md`: hướng dẫn an toàn cho các thay đổi CSDL (chỉ có khi phát hiện SQL).',
      '', '## Cách dùng trên Windows (PowerShell)',
      '1. Giải nén ZIP ở một thư mục riêng, không chép đè dự án trước khi so sánh.',
      '2. Đọc kỹ `FINDINGS.md`, kiểm tra file dưới `patched/`, xác nhận thay đổi AI hợp lý.',
      '3. Đảm bảo dự án sạch, chưa có thay đổi chưa lưu; nếu quan trọng nên sao lưu/sử dụng Git.',
      '4. Mở PowerShell ở thư mục giải nén, chạy:',
      '', '```powershell',
      'python apply_ark_fixes.py --root "F:\\ARK-DARK-666-AI" --check',
      '# Sau khi duyệt thủ công toàn bộ file và kết quả --check:',
      'python apply_ark_fixes.py --root "F:\\ARK-DARK-666-AI" --apply',
      '```',
      '', '5. Chạy `node --check` cho JS đã sửa, lệnh test của dự án và test tích hợp/API cần thiết.',
      '6. Triển khai thủ công sau khi kiểm thử; kiểm tra log và chuẩn bị phương án khôi phục.',
      '', '## Các giới hạn và điều kiện an toàn',
      '- Đây là bản vá do AI đề xuất, chưa bảo đảm đúng, chưa được chạy test E2E hoặc kiểm toán bảo mật.',
      '- Không coi tất cả phát hiện AI là lỗi được xác minh. Không có phát hiện không đồng nghĩa file an toàn.',
      '- Không thay thế file gốc khi SHA-256 không khớp: script sẽ từ chối, không cố ghi đè.',
      '- Không tự chạy file Python/JS được chọn, không chạy SQL, không deploy.',
      '- Nếu review chưa đủ 100%, gói chỉ xử lý phát hiện đã thấy; cần tiếp tục review phần còn lại.',
      '- Có thể có lỗi chưa sửa được. Đọc mục “Cần sửa thủ công” trong `FINDINGS.md`.',
      '- File nguồn có thể chứa nội dung nội bộ: không chia sẻ ZIP công khai nếu chưa rà soát dữ liệu.',
      '', '## Kiểm tra sau sửa',
      '- So sánh chức năng trước và sau sửa, chạy unit/integration/E2E; không dựa riêng Test Lab kiểm tra tĩnh.',
      '- Với auth, OAuth, kết nối ứng dụng và quyền owner: kiểm thử cả request được phép/bị từ chối.',
      '- Với migrations: tạo migration mới có thể chạy an toàn, kiểm tra DB dev/staging trước production.',
      '- Nếu gói không có file nào áp dụng được, đây là báo cáo chẩn đoán chứ không phải bản fix hoàn chỉnh.',
    ];
    if(manualSQL.length)lines.push('','## Lưu ý quan trọng về Database','Đọc `DATABASE_README.md` trước khi dùng bất kỳ file SQL nào.');
    const md=['# Phát hiện AI và trạng thái tạo bản vá','',`Tổng ${findings.length} phát hiện trong phạm vi ${NAME[level]}.`,''];
    findings.forEach((x,i)=>{
      md.push(`## ${i+1}. ${x.title||'Lỗi chưa đặt tên'}`,`- File: \`${String(x.path).replace(/`/g,'')}\``,
        `- Dòng: ${x.line||'?'}`,`- Mức độ: ${NAME[x.severity]||x.severity||'Khác'}`,
        `- Trạng thái: **${x.status==='patched'?'Đã tạo bản vá (chờ kiểm duyệt)':'Chưa có bản vá áp dụng được'}**`,
        `- Ghi chú: ${truncated(x.reason||'',320)}`,'');
    });
    entries.push({name:'manifest.json',data:json(manifest)},{name:'README.md',data:lines.join('\n')+'\n'},
      {name:'FINDINGS.md',data:md.join('\n')+'\n'},{name:'apply_ark_fixes.py',data:"#!/usr/bin/env python3\n# -*- coding: utf-8 -*-\n\"\"\"ARK AI reviewed-patch applier V4: preflight then explicit approval, no SQL/deploy.\"\"\"\nimport argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile\nfrom pathlib import Path\nBASE = Path(__file__).resolve().parent\nSENSITIVE = re.compile(r'(^|/)(db|migrations)(/|$)|\\.sql$|(^|/)(?:_middleware\\.js|_routes\\.json|auth\\.js|admin-session\\.js)$|oauth|csrf|session|account-lock',re.I)\ndef sha(b): return hashlib.sha256(b).hexdigest()\ndef safe(root,name):\n    if not isinstance(name,str) or not name or name.startswith('/') or '\\\\' in name or any(x in ('','.','..') for x in name.split('/')): raise ValueError('Unsafe path: '+str(name))\n    p=root.joinpath(*name.split('/'))\n    if not p.resolve().is_relative_to(root.resolve()) or any(x.is_symlink() for x in [p,*p.parents] if x!=root and root in x.parents): raise ValueError('Symlink/escape: '+name)\n    return p\ndef syntax(name,b):\n    if name.endswith('.json'):\n        obj=json.loads(b)\n        if name=='_routes.json':\n            if not isinstance(obj,dict) or not any(x in ('/*','/api/*') for x in obj.get('include',[])) or any(x in ('/*','/api/*') for x in obj.get('exclude',[])):\n                raise ValueError('Routes có nguy cơ vô hiệu hóa API Functions')\n    elif name.endswith('.py'): compile(b.decode('utf-8-sig'),name,'exec')\n    elif name.endswith(('.js','.mjs','.cjs')):\n        node=shutil.which('node')\n        if not node: raise ValueError('Thiếu Node.js để kiểm tra cú pháp JS')\n        s=b.decode('utf-8-sig'); module=name.endswith('.mjs') or bool(re.search(r'^\\s*(import|export)\\s',s,re.M))\n        cmd=[node,'--check']+(['--input-type=module'] if module else [])\n        p=subprocess.run(cmd,input=s,text=True,capture_output=True,timeout=20)\n        if p.returncode: raise ValueError('Sai cú pháp '+name+': '+(p.stderr or p.stdout)[-400:])\ndef main():\n    ap=argparse.ArgumentParser()\n    ap.add_argument('--root',required=True)\n    grp=ap.add_mutually_exclusive_group(required=True);grp.add_argument('--check',action='store_true');grp.add_argument('--apply',action='store_true')\n    ap.add_argument('--approve',action='store_true',help='Xác nhận đã kiểm thử trên staging và duyệt diff')\n    a=ap.parse_args();root=Path(a.root).resolve()\n    if not (root/'admin.html').is_file(): raise ValueError('Sai thư mục dự án')\n    m=json.loads((BASE/'manifest.json').read_text(encoding='utf-8'))\n    if m.get('schema')!='ark-ai-fix-package-v2': raise ValueError('Schema manifest không được hỗ trợ')\n    entries=m.get('files');issues=m.get('findings',[])\n    if not isinstance(entries,list) or not entries: raise ValueError('Gói không có file sửa')\n    if not isinstance(issues,list): raise ValueError('Findings không hợp lệ')\n    blocked=[];ready=[];seen=set();manual=[]\n    for it in entries:\n        name=it.get('path','') if isinstance(it,dict) else ''\n        if name in seen: blocked.append('File trùng: '+name);continue\n        seen.add(name)\n        try:\n            dst=safe(root,name);mode=it.get('mode')\n            if mode not in ('apply','manual','manual_sql'): raise ValueError('mode không hợp lệ')\n            if SENSITIVE.search(name) and mode=='apply': raise ValueError('Thay đổi nhạy cảm phải được duyệt riêng')\n            package=it.get('packagePath') or (('patched/' if mode=='apply' else 'manual_sql/')+name)\n            src=safe(BASE,package)\n            if not src.is_file() or not dst.is_file(): raise ValueError('Thiếu file source hoặc patch')\n            old=dst.read_bytes();new=src.read_bytes()\n            if sha(new)!=it.get('patched_sha256'): raise ValueError('Sai hash file vá')\n            if sha(old)!=it.get('original_sha256') and sha(old)!=it.get('patched_sha256'): raise ValueError('Source đã đổi so với manifest')\n            syntax(name,new)\n            if mode!='apply':manual.append(name)\n            elif old!=new:ready.append((dst,old,new))\n        except Exception as e: blocked.append(str(name)+': '+str(e))\n    tests=m.get('tests')\n    if not isinstance(tests,dict) or int(tests.get('fail',-1))!=0 or int(tests.get('pass',0))<1:\n        blocked.append('Không có kết quả Test Lab PASS hợp lệ hoặc vẫn còn FAIL')\n    if m.get('reviewComplete') is False: blocked.append('Báo cáo Self-Review chưa quét hoàn chỉnh')\n    unresolved=[x for x in issues if isinstance(x,dict) and x.get('status') not in ('patched','verified')]\n    print('[CHECK]',len(ready),'file sẵn sàng; ',len(manual),'file duyệt thủ công;',len(unresolved),'phát hiện chưa xử lý')\n    for e in blocked: print('[BLOCK]',e)\n    if blocked: return 2\n    if a.check: print('[OK] Qua kiểm tra tĩnh; chưa xác nhận runtime/E2E.');return 0\n    if not a.approve: raise ValueError('Chỉ áp dụng sau khi duyệt diff và chạy test thực tế: thêm --approve')\n    journal=Path(tempfile.mkdtemp(prefix='.ark-sr-rollback-',dir=root));done=[]\n    try:\n        for i,(p,old,new) in enumerate(ready):\n            (journal/str(i)).write_bytes(old)\n            fd,tmp=tempfile.mkstemp(prefix='.ark-stage-',dir=p.parent)\n            try:\n                with os.fdopen(fd,'wb') as out:out.write(new);out.flush();os.fsync(out.fileno())\n                os.chmod(tmp,p.stat().st_mode)\n                # Recheck source just before replacing; never overwrite concurrent modifications.\n                if p.read_bytes()!=old:raise ValueError('File thay đổi trong khi áp dụng: '+str(p))\n                os.replace(tmp,p)\n            finally:\n                if os.path.exists(tmp):os.unlink(tmp)\n            done.append((p,i))\n    except Exception:\n        for p,i in reversed(done):\n            original=(journal/str(i)).read_bytes()\n            fd,tmp=tempfile.mkstemp(prefix='.ark-restore-',dir=p.parent)\n            with os.fdopen(fd,'wb') as out:out.write(original)\n            os.chmod(tmp,p.stat().st_mode)\n            os.replace(tmp,p)\n        raise\n    finally:\n        # Files remain in journal on an interrupted process; they can be used for manual recovery.\n        if len(done)==len(ready): shutil.rmtree(journal,ignore_errors=True)\n        else: print('[RECOVERY]',journal)\n    print('[APPLIED]',len(done),'file; không chạy database, không deploy')\n    return 0\nif __name__=='__main__':\n    try:sys.exit(main())\n    except Exception as e:print('[ERROR]',str(e));sys.exit(2)\n"});
    if(manualSQL.length){
      const dbReadme=[
        '# DATABASE — Hướng dẫn review migration', '',
        'Các file dưới manual_sql/ là **bản đề xuất AI cho file SQL gốc**, KHÔNG phải migration an toàn để chạy trực tiếp trên DB.',
        '', '## Danh sách cần đánh giá',...manualSQL.map(p=>'- `'+p+'`'),
        '', '## Quy trình bắt buộc',
        '1. So sánh SQL bản gốc, schema hiện tại, dữ liệu và phiên bản migration đã chạy.',
        '2. Tạo migration MỚI theo đúng quy tắc D1/SQLite, không sửa lại migration cũ đã thực thi.',
        '3. Đảm bảo idempotent, không mất dữ liệu và có kế hoạch rollback hoặc phục hồi theo backup.',
        '4. Chạy và kiểm tra trên database development/staging trước.',
        '5. Kiểm tra tên database, binding DB, account_id, environment, backup production và các quyền đang dùng.',
        '6. Thực thi thủ công khi đã duyệt, ví dụ (THAY tên file và DB trước khi chạy):',
        '```powershell',
        'npx wrangler d1 execute <DB_NAME> --local --file="db/<NEW_MIGRATION>.sql"',
        '# Chỉ sau khi xác minh staging và backup:',
        'npx wrangler d1 execute <DB_NAME> --remote --file="db/<NEW_MIGRATION>.sql"',
        '```',
        '7. Xác nhận schema, số dòng, owner isolation, data integrity; chạy tests; sau đó deploy mã tương ứng.',
        '', 'Script `apply_ark_fixes.py` cố ý BỎ QUA SQL và các file trong thư mục `db/`/`migrations/`.',
      ];
      entries.push({name:'DATABASE_README.md',data:dbReadme.join('\n')+'\n'});
    }
    // ARK_SR_CODE_WORKSPACE_HOOK_V3: make generated files visible in a Code-like workspace.
    const bundle=makeZip(entries);
    try {
      window.ARKSRCodeWorkspaceV3?.receivePackage({
        level,entries,bundle,
        summary:{reviewed:before.reviewed,total:before.total,findings:findings.length}
      });
    } catch(workspaceError) {
      console.warn('[ARK Self-Review] Workspace preview unavailable; ZIP remains downloadable.',workspaceError);
    }
    return bundle;
  }
  window.ARKSRFixPackagesV2=Object.freeze({version:'ARK_SR_FIX_PACKAGES_V2',refresh,summary:()=>window.ARKSRFixExportV2?.summary?.()});
  const ready=()=>{mount();setInterval(refresh,2500);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
