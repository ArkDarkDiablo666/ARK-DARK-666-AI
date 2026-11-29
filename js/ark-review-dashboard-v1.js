/* ARK_REVIEW_DASHBOARD_V1 - Visualise verified review progress; no source execution. */
(() => {
  'use strict';
  if (window.ARKReviewDashboardV1) return;
  const $ = id => document.getElementById(id);
  const format = n => new Intl.NumberFormat('vi-VN').format(Number(n) || 0);
  const escTime = s => {
    if (!Number.isFinite(s) || s < 0) return '—';
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}g ${String(m).padStart(2,'0')}p` : m ? `${m}p ${String(sec).padStart(2,'0')}s` : `${sec}s`;
  };
  const severities = [
    ['critical','Nghiêm trọng'],['high','Cao'],['medium','Trung bình'],['low','Thấp'],['other','Khác']
  ];
  const severityOf = value => {
    const v = String(value ?? '').toLowerCase().trim();
    if (/^(critical|blocker|fatal|nghiêm trọng)$/.test(v)) return 'critical';
    if (/^(high|cao|major|serious)$/.test(v)) return 'high';
    if (/^(medium|moderate|trung bình|trungbinh)$/.test(v)) return 'medium';
    if (/^(low|minor|thấp|thap|info|informational)$/.test(v)) return 'low';
    return 'other';
  };
  const initial = () => ({
    loaded:[], files:new Map(), selected:[], startedAt:0, finishedAt:0,
    running:false, stopping:false, stopped:false, processed:0, success:0,
    failures:0, findings:0, levels:{critical:0,high:0,medium:0,low:0,other:0},
    tests:null, patchFiles:new Map(), current:'', stage:'Chưa bắt đầu'
  });
  let model = initial(), timer = null, frame = null, limitRows = 40;
  const niceStatus = (f) => {
    if (f.done >= f.total && f.total > 0) return f.fail ? 'Có lượt API lỗi' : 'Hoàn thành';
    if (f.done > 0) return model.running ? 'Đang kiểm tra' : 'Dở dang';
    return 'Chưa kiểm tra';
  };
  const totalChunks = () => model.selected.reduce((n,p) => n+(model.files.get(p)?.total || 0),0);
  const elapsed = () => !model.startedAt ? 0 : ((model.finishedAt || Date.now())-model.startedAt) / 1000;
  const fileInfo = f => ({path:f.path, chunks:f.total, processed:f.done, apiErrors:f.fail, findings:f.issues, levels:{...f.levels}, status:niceStatus(f)});
  function snapshot() {
    const selected = model.selected.length ? model.selected : model.loaded.map(x=>x.path);
    const list = selected.map(p=>model.files.get(p)).filter(Boolean);
    return {
      source:'ARK AI System Self-Review', version:'1.0.0',
      state:model.stage, running:model.running, stopped:model.stopped,
      startedAt:model.startedAt ? new Date(model.startedAt).toISOString() : null,
      finishedAt:model.finishedAt ? new Date(model.finishedAt).toISOString() : null,
      elapsedSeconds:Math.round(elapsed()), importedFiles:model.loaded.length,
      selectedFiles:selected.length,
      completedFiles:list.filter(f=>f.total && f.done===f.total).length,
      reviewedChunks:model.processed, totalChunks:totalChunks(),
      successfulCalls:model.success, failedCalls:model.failures,
      evidenceFindings:model.findings, bySeverity:{...model.levels},
      testLab:model.tests ? {...model.tests} : null,
      patchedFiles:model.patchFiles.size,
      patchEdits:[...model.patchFiles.values()].reduce((n,x)=>n+x.count,0),
      files:list.map(fileInfo)
    };
  }
  const readNumbers = () => {
    const total = totalChunks();
    return { total, pct: total ? Math.min(100, Math.round(100*model.processed/total)) : 0 };
  };
  function make() {
    if ($('srDashboard')) return true;
    const before = $('srTestLab'), section = $('v-selfreview');
    if (!before || !section) return false;
    const host = document.createElement('div');
    host.id = 'srDashboard'; host.className = 'card srdb';
    host.style.setProperty('--cc','#e11d2e');
    host.innerHTML = `
      <div class="srdb-head"><div><h3>Dashboard · Theo dõi Self-Review</h3>
        <p class="srdb-sub">Số liệu từ lượt kiểm tra đang chạy; lỗi AI phát hiện chưa đồng nghĩa lỗi đã xác minh bằng thực thi.</p></div>
        <div class="srdb-acts"><span id="srdb-state" class="srdb-state">Chưa bắt đầu</span>
          <button id="srdb-export" type="button" class="ghost" title="Xuất thống kê, không gồm nội dung mã nguồn">Xuất JSON</button></div></div>
      <div class="srdb-kpis" aria-label="Các chỉ số kiểm tra">
        <div class="srdb-kpi"><span>Tiến độ đoạn mã</span><b id="srdb-progress-count">0 / 0</b><small id="srdb-progress-pct">0% đã xử lý</small></div>
        <div class="srdb-kpi"><span>File hoàn thành</span><b id="srdb-files">0 / 0</b><small id="srdb-imported">0 file đã nạp</small></div>
        <div class="srdb-kpi"><span>Lỗi AI có bằng chứng</span><b id="srdb-issues">0</b><small id="srdb-issue-files">0 file có phát hiện</small></div>
        <div class="srdb-kpi"><span>Lượt gọi API lỗi</span><b id="srdb-errors">0</b><small id="srdb-success">0 lượt thành công</small></div>
        <div class="srdb-kpi"><span>Thời gian đã chạy</span><b id="srdb-time">0s</b><small id="srdb-eta">Dự kiến còn: —</small></div>
        <div class="srdb-kpi"><span>Đề xuất bản vá</span><b id="srdb-patches">0 file</b><small id="srdb-edits">0 đoạn sửa</small></div>
      </div>
      <div class="srdb-progressbox"><div class="srdb-split"><strong id="srdb-current">Chọn mã nguồn rồi nhấn Kiểm tra hệ thống</strong><span id="srdb-ratio">0%</span></div>
        <div id="srdb-progress" class="srdb-track" role="progressbar" aria-label="Tiến độ AI review" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="srdb-bar"></div></div>
        <p class="srdb-footnote" id="srdb-scope">Đang chờ chọn file.</p></div>
      <div class="srdb-panels">
        <section class="srdb-panel" aria-label="Lỗi theo mức độ"><h4>Phân bố mức độ lỗi AI phát hiện</h4><div id="srdb-severity"></div></section>
        <section class="srdb-panel" aria-label="Kết quả Test Lab"><h4>Test Lab · Kiểm tra tĩnh</h4>
          <div class="srdb-test-kpis"><div><strong id="srdb-pass">—</strong><span>PASS</span></div><div><strong id="srdb-fail">—</strong><span>FAIL</span></div><div><strong id="srdb-skip">—</strong><span>SKIP</span></div></div>
          <p class="srdb-small" id="srdb-test-note">Chưa chạy kiểm thử. PASS chỉ xác nhận các điều kiện của Test Lab, không phải API E2E.</p></section>
      </div>
      <div class="srdb-filehead"><h4>Tiến độ theo file</h4>
        <input id="srdb-filter" type="search" placeholder="Tìm file…" aria-label="Tìm file trong dashboard"></div>
      <div class="srdb-tablewrap"><table class="srdb-table"><thead><tr><th>File</th><th>Đoạn đã xử lý</th><th>Phát hiện</th><th>API lỗi</th><th>Trạng thái</th></tr></thead>
        <tbody id="srdb-rows"><tr><td colspan="5">Chưa có file</td></tr></tbody></table></div>
      <div class="srdb-tablefoot"><span id="srdb-showing"></span><button id="srdb-more" type="button" class="ghost" hidden>Xem thêm file</button></div>`;
    before.parentNode.insertBefore(host,before);
    $('srdb-filter').addEventListener('input', ()=>{limitRows=40; renderRows();});
    $('srdb-more').addEventListener('click', ()=>{limitRows+=50; renderRows();});
    $('srdb-export').addEventListener('click', exportJSON);
    return true;
  }
  const txt = (id,text) => { const e=$(id); if(e) e.textContent=String(text); };
  function exportJSON() {
    const report = snapshot();
    if (!report.importedFiles) {
      window.ARKToastSyncV33?.notify?.('Chưa có dữ liệu mã nguồn để xuất.', 'warn');
      return;
    }
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob); const a=document.createElement('a');
    a.href=url; a.download='ark-review-dashboard-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    window.ARKToastSyncV33?.notify?.('Đã xuất thống kê Self-Review (không chứa mã nguồn).', 'ok');
  }
  function renderRows() {
    if (!make()) return;
    const q=$('srdb-filter')?.value.toLowerCase().trim() || '';
    const selected=model.selected.length ? model.selected : model.loaded.map(x=>x.path);
    const files=selected.map(p=>model.files.get(p)).filter(Boolean)
      .filter(x=>!q||x.path.toLowerCase().includes(q))
      .sort((a,b)=> b.issues-a.issues || b.done-a.done || a.path.localeCompare(b.path));
    const host=$('srdb-rows'); host.replaceChildren();
    if (!files.length) {
      const tr=document.createElement('tr'), td=document.createElement('td');
      td.colSpan=5;td.textContent=q?'Không tìm thấy file phù hợp.':'Chưa có file được chọn.';tr.append(td);host.append(tr);
    }
    for(const f of files.slice(0,limitRows)) {
      const tr=document.createElement('tr');
      const data=[f.path,`${f.done}/${f.total}`,format(f.issues),format(f.fail),niceStatus(f)];
      for(let i=0;i<5;i++) {
        const td=document.createElement('td');td.textContent=data[i];
        if(i===0){td.title=f.path;td.className='srdb-path';}
        if(i===2&&f.issues)td.className='srdb-highlight';
        if(i===3&&f.fail)td.className='srdb-bad';
        tr.append(td);
      }
      if($('srResults')) {
        tr.classList.add('srdb-jump');tr.title='Nhấn để xem phần kết quả file (nếu đã review xong)';
        tr.addEventListener('click',()=>{
          const i=model.loaded.findIndex(x=>x.path===f.path);
          const item=$('sr-result-'+i);
          if(item) item.scrollIntoView({behavior:'smooth',block:'start'});
        });
      }
      host.append(tr);
    }
    txt('srdb-showing',`Hiển thị ${Math.min(limitRows,files.length)}/${files.length} file`);
    const more=$('srdb-more');if(more)more.hidden=files.length<=limitRows;
  }
  function paint() {
    frame=null;
    if (!make()) return;
    const {total,pct}=readNumbers();
    const currentSelected=model.selected.length?model.selected:model.loaded.map(f=>f.path);
    const selected=currentSelected.map(p=>model.files.get(p)).filter(Boolean);
    const completed=selected.filter(f=>f.total>0&&f.done===f.total).length;
    const issueFiles=selected.filter(f=>f.issues>0).length;
    const time=elapsed();
    txt('srdb-state',model.stage);
    $('srdb-state').dataset.status=model.running?'running':model.stopped?'stopped':model.processed===total&&total>0?'done':'idle';
    txt('srdb-progress-count',`${format(model.processed)} / ${format(total)}`);
    txt('srdb-progress-pct',`${pct}% đã xử lý`);
    txt('srdb-files',`${format(completed)} / ${format(currentSelected.length)}`);
    txt('srdb-imported',`${format(model.loaded.length)} file đã nạp`);
    txt('srdb-issues',format(model.findings));txt('srdb-issue-files',`${format(issueFiles)} file có phát hiện`);
    txt('srdb-errors',format(model.failures));txt('srdb-success',`${format(model.success)} lượt thành công`);
    txt('srdb-time',escTime(time));
    txt('srdb-eta',model.running&&model.processed>0&&total>model.processed
      ? `Ước tính còn: ${escTime(time/model.processed*(total-model.processed))}`
      : model.running ? 'Ước tính còn: đang tính…' : 'Ước tính còn: —');
    txt('srdb-patches',`${format(model.patchFiles.size)} file`);
    txt('srdb-edits',`${format([...model.patchFiles.values()].reduce((n,v)=>n+v.count,0))} đoạn sửa`);
    txt('srdb-current',model.current || (model.loaded.length?'Sẵn sàng kiểm tra':'Chọn mã nguồn rồi nhấn Kiểm tra hệ thống'));
    txt('srdb-ratio',`${pct}%`);
    $('srdb-progress').setAttribute('aria-valuenow',String(pct));
    $('srdb-bar').style.width=pct+'%';
    const backup=model.loaded.filter(f=>/(^|\/)(?:ark_backup[^/]*|backup|backups|old[-_]?versions?)(\/|$)/i.test(f.path));
    txt('srdb-scope',`Đã thành công ${format(model.success)} lượt, lỗi ${format(model.failures)} lượt; tổng ${format(total)} đoạn trong ${format(currentSelected.length)} file được chọn.`+
      (backup.length?` Lưu ý: có ${backup.length} file trong thư mục backup được nạp, có thể tạo nhận xét trùng.`:''));
    const host=$('srdb-severity');host.replaceChildren();
    for(const [key,label] of severities) {
      const row=document.createElement('div');row.className='srdb-sev';
      const name=document.createElement('span');name.textContent=label;
      const track=document.createElement('div');track.className='srdb-sevtrack';
      const bar=document.createElement('div');bar.className='srdb-sevbar '+key;
      bar.style.width=(model.findings?100*model.levels[key]/model.findings:0)+'%';track.append(bar);
      const count=document.createElement('b');count.textContent=format(model.levels[key]);
      row.append(name,track,count);host.append(row);
    }
    if(model.tests){
      txt('srdb-pass',format(model.tests.pass));txt('srdb-fail',format(model.tests.fail));txt('srdb-skip',format(model.tests.skip));
      txt('srdb-test-note',`Đã chạy kiểm tra tĩnh: ${format(model.tests.pass+model.tests.fail+model.tests.skip)} test. SKIP = thiếu file phù hợp; không phải E2E.`);
    } else {txt('srdb-pass','—');txt('srdb-fail','—');txt('srdb-skip','—');txt('srdb-test-note','Chưa chạy Test Lab. Kết quả sẽ cập nhật sau khi kiểm thử.');}
    renderRows();
  }
  function refresh(){if(frame===null)frame=requestAnimationFrame(paint);}
  function stopTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
  function setFiles(list) {
    const incoming=(Array.isArray(list)?list:[])
      .filter(x=>x&&typeof x.path==='string').map(x=>({path:x.path,total:Math.max(0,Number(x.chunks)||0)}));
    stopTimer();model=initial();model.loaded=incoming;
    model.selected=incoming.map(x=>x.path);
    model.files=new Map(incoming.map(x=>[x.path,{path:x.path,total:x.total,done:0,fail:0,issues:0,
      levels:{critical:0,high:0,medium:0,low:0,other:0}}]));
    model.stage=incoming.length?'Sẵn sàng':'Chưa có mã nguồn';
    model.current=incoming.length?'Đã nạp file; có thể bắt đầu AI review.':'Chọn mã nguồn rồi nhấn Kiểm tra hệ thống.';
    refresh();
  }
  function start(list) {
    if (!model.loaded.length) setFiles(list);
    stopTimer();
    const selected=(Array.isArray(list)?list:[]).map(x=>x.path).filter(p=>model.files.has(p));
    for (const f of model.files.values()) {f.done=0;f.fail=0;f.issues=0;for(const key in f.levels)f.levels[key]=0;}
    model.selected=selected;model.startedAt=Date.now();model.finishedAt=0;
    model.running=true;model.stopping=false;model.stopped=false;
    model.success=0;model.processed=0;model.failures=0;model.findings=0;
    model.levels={critical:0,high:0,medium:0,low:0,other:0};
    model.patchFiles.clear();model.stage='Đang kiểm tra';model.current='Đang gửi đoạn mã đầu tiên tới AI…';
    timer=setInterval(refresh,1000);refresh();
  }
  function chunkBegin(path,line) {
    if(!model.running)return;
    model.current=`Đang gọi AI: ${path} · dòng ${line}…`;
    refresh();
  }
  function chunkDone(path,issues,failed=false) {
    if(!model.running)return;
    const f=model.files.get(path);if(!f||f.done>=f.total)return;
    model.processed++;f.done++;
    if(failed){model.failures++;f.fail++;}
    else {
      model.success++;
      for(const issue of (Array.isArray(issues)?issues:[])) {
        if(!issue||issue.blocked||!issue.evidence)continue;
        const k=severityOf(issue.severity);
        f.issues++;f.levels[k]++;model.findings++;model.levels[k]++;
      }
    }
    model.current=`Đã xử lý ${model.processed}/${totalChunks()} đoạn; đang kiểm tra ${path}`;
    refresh();
  }
  function fileDone(path) {
    const f=model.files.get(path);
    if(f){model.current=f.done===f.total?`Đã kiểm tra xong ${path}`:`Đã xử lý một phần ${path}`;refresh();}
  }
  function finish({stopped=false}={}) {
    if(!model.startedAt)return;
    stopTimer();model.finishedAt=Date.now();model.running=false;
    model.stopped=!!stopped;
    const all=model.processed>=totalChunks()&&totalChunks()>0;
    model.stage=model.stopped?'Đã dừng':all?(model.failures?'Hoàn tất, có API lỗi':'Hoàn thành'):'Chưa hoàn tất';
    model.current=`Kết quả: ${model.processed}/${totalChunks()} đoạn, ${model.findings} phát hiện, ${model.failures} lượt API lỗi`;
    refresh();
  }
  function stopping(){if(model.running){model.stopping=true;model.stage='Đang dừng';refresh();}}
  function tests(summary){
    model.tests=summary?{pass:(Number.isFinite(+summary.pass)?Math.max(0,Math.floor(+summary.pass)):0),fail:(Number.isFinite(+summary.fail)?Math.max(0,Math.floor(+summary.fail)):0),skip:(Number.isFinite(+summary.skip)?Math.max(0,Math.floor(+summary.skip)):0)}:null;
    refresh();
  }
  function patch(path,data){
    if (!data || !(Number(data.count)>0)) model.patchFiles.delete(path);
    else model.patchFiles.set(path,{count:Number(data.count)||0,failed:Number(data.failed)||0,remaining:Number(data.remaining)||0});
    refresh();
  }
  const api=Object.freeze({files:setFiles,start,chunkBegin,chunkDone,fileDone,finish,stopping,tests,patch,
    snapshot,version:'ARK_REVIEW_DASHBOARD_V1'});
  window.ARKReviewDashboardV1=api;
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',refresh,{once:true});
  else refresh();
})();
