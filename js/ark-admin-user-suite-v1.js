/* ARK_NOTEBOOK_STANDALONE_SUITE_V5 */
/* ARK_ADMIN_USER_SUITE_V1 - preserved existing Admin/Index handlers. */
(() => {
'use strict';
if(window.ARKAdminUserSuiteV1) return;
const $=id=>document.getElementById(id);
const modes=['chat','image','video','code','film','documents','data','marketing','audio','research','library'];
let active='chat', frameReady=false, runnerBusy=false, localId=0, currentRun=null;
const frame=()=> $('arkUsFrame');
const sandbox=()=> $('arkUsSandbox');
const notice=(msg,kind='info')=>{ if(window.ARKToastSyncV33?.notify) window.ARKToastSyncV33.notify(msg,kind);else if(window.ARKAdminToast) window.ARKAdminToast(msg,kind); };

/* ARK_ADMIN_TOAST_AUDIT_V1: one persistent toast for one quick-code job. */
let arkCodeToast = null;
function arkCodeBegin(message) {
  if (window.ARKToastSyncV33?.begin) {
    const ok = window.ARKToastSyncV33.begin('ark-admin-quick-code',message);
    arkCodeToast = ok ? 'bridge' : null;
  } else if (typeof window.ARKAdminToast === 'function') {
    arkCodeToast = window.ARKAdminToast(message,'run',0);
  } else arkCodeToast = null;
}
function arkCodeFinish(message,kind='ok') {
  const holder=arkCodeToast;arkCodeToast=null;
  if(holder==='bridge') {
    window.ARKToastSyncV33?.settle?.('ark-admin-quick-code',message,kind);
  } else if (typeof holder==='function') {
    if(typeof holder.finish==='function')holder.finish(message,kind,kind==='err'?8500:4200);
    else {holder();notice(message,kind);}
  } else notice(message,kind);
}

const examples={
  javascript:'const a = [1, 2, 3, 4];\nconsole.log("Tổng:", a.reduce((x,y)=>x+y,0));',
  python:'numbers = [1, 2, 3, 4]\nprint("Tổng:", sum(numbers))',
  html:'<!doctype html>\n<html><head><style>body{font:20px system-ui;text-align:center;padding:32px;color:#e11d2e}</style></head><body><h1>ARK AI</h1><button onclick="this.textContent=\'Đã bấm\'">Thử</button></body></html>',
  json:'{\n  "name": "ARK AI",\n  "features": ["Chat", "Code", "Compiler"]\n}',
  typescript:'const greet = (name: string): string => `Xin chào ${name}`;\nconsole.log(greet("ARK AI"));',
  c:'#include <stdio.h>\nint main(void) { printf("Hello ARK AI!\\n"); return 0; }',
  cpp:'#include <iostream>\nint main() { std::cout << "Hello ARK AI!\\n"; }',
  java:'public class Main { public static void main(String[] args) { System.out.println("Hello ARK AI!"); } }',
  go:'package main\nimport "fmt"\nfunc main() { fmt.Println("Hello ARK AI!") }',
  rust:'fn main() { println!("Hello ARK AI!"); }',
  csharp:'using System;\nclass Program { static void Main() { Console.WriteLine("Hello ARK AI!"); } }',
  php:'<?php\necho "Hello ARK AI!\\n";',
  ruby:'puts "Hello ARK AI!"',
  kotlin:'fun main() { println("Hello ARK AI!") }',
  swift:'print("Hello ARK AI!")'
};
/* ARK_ADMIN_MODE_SYNC_V2_20261117 */
let modeSeq=0, confirmedMode='chat', modeTimer=null, pendingMode=false;
function paint(mode){
 document.querySelectorAll('#arkUsTabs [data-us-mode]').forEach(b=>{
  const on=b.dataset.usMode===mode;
  b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;
 });
}
function sendMode(mode){
 if(mode==='quick')return;
 const f=frame();if(!f?.contentWindow)return;
 const seq=++modeSeq;pendingMode=true;
 if(modeTimer)clearTimeout(modeTimer);
 modeTimer=setTimeout(()=>{
  if(modeSeq!==seq||active!==mode)return;
  pendingMode=false;modeTimer=null;active=confirmedMode;paint(confirmedMode);
  notice('Không nhận được xác nhận chuyển chế độ '+mode+' từ Index.','warn');
 },7000);
 try{f.contentWindow.postMessage({type:'ARK_ADMIN_USER_MODE_V1',mode,seq},location.origin);}
 catch(_){clearTimeout(modeTimer);modeTimer=null;pendingMode=false;active=confirmedMode;paint(confirmedMode);notice('Không gửi được yêu cầu chuyển tab.','err');}
}
function select(mode){
 if(!modes.includes(mode))return;
 active=mode;
 const f=frame(),r=$('arkUsRunner');
 if(f)f.hidden=mode==='quick';
 if(r)r.hidden=mode!=='quick';
 if(mode==='quick'){
  if(modeTimer)clearTimeout(modeTimer);
  modeSeq++;confirmedMode='quick';paint(mode);
  window.ARKNotebookV2?.activate();return;
 }
 if(!f)return;
 if(!f.getAttribute('src')){
  frameReady=false;
  f.src='/?ark_admin_embed=1&ark_mode='+encodeURIComponent(mode)+'&ark_suite_v=81';
 }else if(frameReady)sendMode(mode);
}
function activate(){select(active);}
function output(text,bad=false){const el=$('arkUsStdout');if(!el)return;el.textContent=String(text).slice(0,28000);el.style.color=bad?'var(--bad)':'var(--ink)';}
function setRunning(v,status){runnerBusy=v;$('arkUsRun').disabled=v;$('arkUsStop').disabled=!v;$('arkUsRunStatus').textContent=status|| (v?'Đang chạy':'Sẵn sàng');}
function setupEditor(){const lang=$('arkUsLang'), code=$('arkUsCode');const cache=new Map();
  lang.addEventListener('change',()=>{resetPreview();const prev=lang.dataset.prev||'javascript';cache.set(prev,code.value);lang.dataset.prev=lang.value;code.value=cache.get(lang.value)??examples[lang.value]??'';output('Chọn Chạy / Kiểm tra để xem kết quả.');});
  code.value=examples.javascript;lang.dataset.prev='javascript';
  code.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();const p=code.selectionStart;code.setRangeText('  ',p,code.selectionEnd,'end');}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run(false);}});
  $('arkUsSample').addEventListener('click',()=>{code.value=examples[lang.value]||'';notice('Đã nạp mã ví dụ vào trình soạn thảo.','info');});
  $('arkUsClear').addEventListener('click',()=>{if(runnerBusy){notice('Hãy dừng chương trình trước khi xóa kết quả.','warn');return;}resetPreview();output('');notice('Đã xóa kết quả chạy và kiểm tra, giữ nguyên mã nguồn.','info');});
  $('arkUsDownload').addEventListener('click',()=>{const ext={javascript:'js',python:'py',html:'html',json:'json',typescript:'ts',c:'c',cpp:'cpp',java:'java',go:'go',rust:'rs',csharp:'cs',php:'php',ruby:'rb',kotlin:'kt',swift:'swift'}[lang.value]||'txt';const u=URL.createObjectURL(new Blob([code.value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='ark-quick.'+ext;a.click();notice('Đã yêu cầu tải file mã nguồn; kiểm tra thư mục tải xuống.','ok');setTimeout(()=>URL.revokeObjectURL(u),1500);});
  $('arkUsOpen').addEventListener('click',()=>$('arkUsFile').click());
  $('arkUsFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>100000){notice('File quá lớn (tối đa 100 KB)','warn');return;}try{code.value=await f.text();notice('Đã mở file '+f.name+'.','ok');}catch(err){notice('Không đọc được file: '+String(err?.message||err),'err');}finally{e.target.value='';}});
  $('arkUsRun').addEventListener('click',()=>run(false));$('arkUsCheck').addEventListener('click',()=>run(true));$('arkUsStop').addEventListener('click',stop);

  window.addEventListener('message',evt=>{if(evt.source!==sandbox()?.contentWindow||evt.data?.type!=='ARK_QUICK_RESULT_V1'||evt.data.id!==currentRun?.id)return;
    if(evt.data.step==='loading'){ $('arkUsRunStatus').textContent=evt.data.text||'Đang tải runtime';window.ARKToastSyncV33?.update?.('ark-admin-quick-code',evt.data.text||'Đang tải runtime');return;}
    if(evt.data.step==='done'){output(evt.data.text||'(Không có đầu ra)',!!evt.data.error);setRunning(false,evt.data.error?'Có lỗi':'Đã chạy');arkCodeFinish(evt.data.error?'Chạy code thất bại, xem đầu ra.':'Đã chạy xong; kết quả ở khung đầu ra.',evt.data.error?'err':'ok');currentRun=null;}
  });
}
function stop(){if(!runnerBusy)return;if(currentRun?.abort)currentRun.abort.abort();const s=sandbox();s.src='about:blank';currentRun=null;output('Đã dừng chương trình.');setRunning(false,'Đã dừng');arkCodeFinish('Đã dừng chương trình.','info');}
async function remoteRun(language,source,stdin,check,id){const ac=new AbortController();currentRun.abort=ac;
 const timer=setTimeout(()=>ac.abort(),20000);
 try{
  const r=await fetch('/api/admin/code-run',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-ARK-Code-Run':'1'},body:JSON.stringify({language,code:source,stdin,check}),signal:ac.signal});
  const d=await r.json().catch(()=>({error:'API không trả JSON hợp lệ'}));if(currentRun?.id!==id)return;
  if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);
  let parts=[];if(d.compile?.output)parts.push('BIÊN DỊCH:\n'+d.compile.output);if(d.run?.output)parts.push('CHẠY:\n'+d.run.output);if(!parts.length)parts.push('(Chương trình không có đầu ra)');
  output(parts.join('\n\n')+'\n\nExit code: '+String(d.run?.code??d.compile?.code??'—'),!!(d.compile?.code||d.run?.code));setRunning(false,'Hoàn tất');arkCodeFinish((d.compile?.code||d.run?.code)?'Biên dịch/chạy có lỗi; xem kết quả chi tiết.':'Đã hoàn thành biên dịch và chạy.',(d.compile?.code||d.run?.code)?'err':'ok');currentRun=null;
 }catch(e){if(currentRun?.id!==id)return;output(String(e.message||e),true);setRunning(false,'Thất bại');arkCodeFinish('Không thể chạy chương trình: '+String(e?.message||e),'err');currentRun=null;}finally{clearTimeout(timer);}
}
function htmlPreview(source){const preview=$('arkUsPreview');preview.hidden=false;$('arkUsStdout').hidden=true;
 const csp=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none';">`;
 preview.srcdoc=csp+source;output('Đã tải bản xem trước HTML vào iframe sandbox.');setRunning(false,'Xem trước');arkCodeFinish('Đã mở bản xem trước HTML trong vùng cách ly.','ok');currentRun=null;
}
function resetPreview(){const p=$('arkUsPreview');p.hidden=true;$('arkUsStdout').hidden=false;p.srcdoc='';}
function run(check){if(runnerBusy)return;const language=$('arkUsLang').value,source=$('arkUsCode').value,stdin=$('arkUsStdin').value;
 if(!source.trim()){output('Chưa nhập mã nguồn.',true);notice('Hãy nhập mã nguồn trước khi chạy hoặc kiểm tra.','warn');return;}if(source.length>40000){output('Mã nguồn quá dài (tối đa 40.000 ký tự).',true);notice('Mã nguồn vượt giới hạn 40.000 ký tự.','warn');return;}
 resetPreview();const id=++localId;currentRun={id};setRunning(true,check?'Đang kiểm tra':'Đang chạy');arkCodeBegin(check?'Đang kiểm tra mã nguồn…':'Đang chạy chương trình…');
 if(language==='json'){try{JSON.parse(source);output('JSON hợp lệ.');setRunning(false,'Hợp lệ');arkCodeFinish('JSON hợp lệ.','ok');}catch(e){output('JSON sai: '+e.message,true);setRunning(false,'Có lỗi');arkCodeFinish('JSON không hợp lệ: '+e.message,'err');}currentRun=null;return;}
 if(language==='html'){if(check){try{const doc=new DOMParser().parseFromString(source,'text/html');const bad=doc.querySelector('parsererror');output(bad?'HTML có lỗi phân tích: '+bad.textContent:'Đã phân tích HTML. HTML được trình duyệt tự khôi phục cú pháp; hãy dùng Xem trước/Chạy để kiểm tra trực quan.',!!bad);}catch(e){output(String(e.message||e),true);}setRunning(false,'Đã kiểm tra');arkCodeFinish('Đã phân tích HTML; chưa bảo đảm mọi lỗi đều được phát hiện.','info');currentRun=null;}else htmlPreview(source);return;}
 if(['javascript','python'].includes(language)){
   const f=sandbox();f.onload=()=>{if(currentRun?.id===id)f.contentWindow.postMessage({type:'ARK_QUICK_RUN_V1',id,language,code:source,stdin,check},'*');};
   f.src='/ark-quick-sandbox.html?run='+id;return;
 }
 if(check){output('Đối với '+language+': Piston API không có chế độ compile-only chuẩn. Bấm Chạy để biên dịch và thực thi trong runner cách ly; lỗi biên dịch và lỗi khi chạy sẽ hiển thị tại đây.',true);setRunning(false,'Chưa biên dịch');arkCodeFinish('Chế độ kiểm tra độc lập chưa hỗ trợ ngôn ngữ này.','warn');currentRun=null;return;}
 remoteRun(language,source,stdin,check,id);
}

/* ARK_US_TABS_HOTFIX_V1_20261116 */
function setupTabs() {
  const tabs = $('arkUsTabs');
  const iframe = $('arkUsFrame');

  if (!tabs || tabs.dataset.tabsBound === '1') return;
  tabs.dataset.tabsBound = '1';

  tabs.addEventListener('click', e => {
    const btn = e.target.closest('button[data-us-mode]');
    if (!btn || !tabs.contains(btn)) return;
    select(btn.dataset.usMode);
  });

  tabs.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const btns = [...tabs.querySelectorAll('button[data-us-mode]')];
    if (!btns.length) return;

    let i = btns.indexOf(document.activeElement);
    if (i < 0) i = 0;

    if (e.key === 'ArrowRight') i = (i + 1) % btns.length;
    if (e.key === 'ArrowLeft') i = (i - 1 + btns.length) % btns.length;
    if (e.key === 'Home') i = 0;
    if (e.key === 'End') i = btns.length - 1;

    e.preventDefault();
    btns[i].focus();
    select(btns[i].dataset.usMode);
  });

  // An iframe may be restricted by User policy: never mark its tab selected until ACK.
  window.addEventListener('message', ev => {
    if(ev.origin!==location.origin||ev.source!==frame()?.contentWindow)return;
    const d=ev.data;
    if(d?.type==='ARK_ADMIN_USER_MODE_CHANGED_V81'){
      if(!pendingMode&&d.seq===modeSeq&&modes.includes(d.actual)){active=confirmedMode=d.actual;paint(active);}
      return;
    }
    if(d?.type!=='ARK_ADMIN_USER_MODE_ACK_V2')return;
    if(d.seq!==modeSeq || d.requested!==active)return;
    if(modeTimer){clearTimeout(modeTimer);modeTimer=null;}
    pendingMode=false;
    if(d.ok===true && d.actual===active){confirmedMode=active;paint(active);}
    else {
      const rejected=active;
      confirmedMode=modes.includes(d.actual)?d.actual:confirmedMode;
      active=confirmedMode;paint(active);
      notice('Không mở được '+rejected+': '+String(d.reason||'Chưa xác nhận được chế độ').slice(0,140),'err');
    }
  });
  if (iframe) {
    iframe.addEventListener('load', () => {
      frameReady = true;
      sendMode(active);
    });
  }
}

function boot(){if(!$('arkUsTabs'))return;setupTabs();if($('arkUsCode'))setupEditor();window.ARKAdminUserSuiteV1=Object.freeze({activate,select,version:'ARK_ADMIN_USER_SUITE_V81'});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
