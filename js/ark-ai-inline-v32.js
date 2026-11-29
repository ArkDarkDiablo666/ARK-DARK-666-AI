/* ARK_AI_CONTEXT_SAFE_V40 */
(()=>{
 'use strict';
 if(window.ARKInlineAI32)return;
 const $=id=>document.getElementById(id);
 const notebook=!!$('arkNotebookV2');
 const area=notebook?$('nbCode'):$('v9Editor');
 if(!area)return;
 const host=notebook?($('nbDocName')?.parentElement||area.parentElement):($('v9Current')?.parentElement||area.parentElement);
 const bar=document.createElement('div');bar.id='ark32AiBar';bar.className='ark32-ai-bar';
 const toggle=document.createElement('button');toggle.type='button';toggle.id='ark32AiToggle';
 const ask=document.createElement('button');ask.type='button';ask.id='ark40Suggest';ask.textContent='✦ Gợi ý';ask.title='Ctrl+Space';
 const status=document.createElement('span');status.id='ark32AiHint';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 bar.append(toggle,ask,status);host.append(bar);
 const panel=document.createElement('div');panel.id='ark32AiPreview';panel.className='ark32-ai-preview';panel.hidden=true;
 const head=document.createElement('strong');head.className='ark40-suggest-head';
 const code=document.createElement('pre');code.className='ark40-suggest-code';
 const actions=document.createElement('div');actions.className='ark40-suggest-actions';
 const insertBtn=document.createElement('button');insertBtn.type='button';insertBtn.textContent='Chèn bên dưới';
 const copyBtn=document.createElement('button');copyBtn.type='button';copyBtn.textContent='Sao chép';
 const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.textContent='Bỏ';
 actions.append(insertBtn,copyBtn,closeBtn);panel.append(head,code,actions);bar.after(panel);
 let enabled=true, suggestion='', anchor='', ctrl=null, cm=null, pending=false, n=0, cacheAt=0;
 const info=t=>{status.textContent=t||'';};
 const editor=()=>notebook?(document.querySelector('#arkNotebookV2 .nb-editor-host > .CodeMirror')?.CodeMirror||document.querySelector('#arkNotebookV2 .CodeMirror')?.CodeMirror||null):null;
 const value=()=>editor()?.getValue()??area.value;
 const cursor=()=>{const e=editor();return e?e.indexFromPos(e.getCursor()):area.selectionStart;};
 const selected=()=>{const e=editor();return e?e.somethingSelected():area.selectionStart!==area.selectionEnd;};
 const filename=()=>String((notebook?$('nbDocName'):$('v9Current'))?.textContent||'source').trim();
 const language=()=>String((notebook?$('nbLang'):$('v9Language'))?.value||'text');
 const key=()=>filename()+'\u0000'+language()+'\u0000'+value()+'\u0000'+cursor()+'\u0000'+String(selected());
 function clear(){suggestion='';anchor='';panel.hidden=true;code.textContent='';head.textContent='';}
 function cancel(){if(ctrl){ctrl.abort();ctrl=null;}pending=false;}
 function updateToggle(){toggle.textContent=enabled?'AI: Bật':'AI: Tắt';toggle.setAttribute('aria-pressed',String(enabled));}
 function notifyBad(msg){info(msg);try{window.ARKToastSyncV33?.notify?.(msg,'warn');}catch(_){}}
 function cleanCode(raw,source){
  let s=String(raw||'').replace(/\r\n?/g,'\n').trimEnd();
  if(/^```[\w+.-]*\s*\n[\s\S]*\n```\s*$/.test(s))s=s.replace(/^```[^\n]*\n/,'').replace(/\n```\s*$/,'');
  if(/^(?:<think>|diff --git|\*\*\* Begin Patch)/i.test(s.trimStart()))return '';
  if(!s.trim()||s.length>6000||s.split('\n').length>120)return '';
  // Reject whole-file rewrites and code already present in this file.
  const trimmed=s.trim();if(trimmed===source.trim()||source.includes(trimmed))return '';
  if(source.length>20 && (s.includes(source.trim())||s.trimStart().startsWith(source.slice(0,Math.min(90,source.length)).trim())))return '';
  return s;
 }
 function state(){
  const source=value(),at=cursor();const left=source.slice(0,at),right=source.slice(at);
  const start=left.lastIndexOf('\n')+1,stop=right.indexOf('\n');
  const line=source.slice(start,stop<0?source.length:at+stop);
  const number=left.split('\n').length;
  let files=[];try{files=(window.ARKNotebookBridgeV7?.get(false)?.files||[]).slice(0,100).map(f=>String(f.path||''));}catch(_){}
  return {source,at,before:left.slice(-8000),after:right.slice(0,4000),line,number,files};
 }
 function show(text,keyAt,meta){
  clear();suggestion=text;anchor=keyAt;head.textContent='Gợi ý · '+filename()+' · dòng '+meta.number;
  code.textContent=text;panel.hidden=false;info('Có gợi ý');
 }
 async function suggest(){
  if(!enabled){enabled=true;updateToggle();}
  if(pending||Date.now()-cacheAt<600)return;
  if(selected()){info('Bỏ vùng chọn trước khi gợi ý');return;}
  const snapshot=state();if(!snapshot.source.trim()){info('Nhập code trước khi gợi ý');return;}
  clear();cancel();pending=true;cacheAt=Date.now();const marker=key();
  const controller=new AbortController();ctrl=controller;info('Đang gợi ý…');
  const payload={language:language(),filename:filename(),before:snapshot.before,after:snapshot.after,
    context:{currentLine:snapshot.line,lineNumber:snapshot.number,projectFiles:snapshot.files,
      instruction:'Only suggest a minimal addition at the cursor or after the current line. Respect existing imports, identifiers, indentation and surrounding code. Do not repeat, delete, rewrite, or replace existing code. Return only code; no comments, docstrings or explanations.'}};
  try{
    let r=await fetch('/api/admin/code-suggest',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify(payload)});
    // Compatible with endpoints that reject optional context keys.
    if(r.status===400||r.status===422)r=await fetch('/api/admin/code-suggest',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({language:payload.language,filename:payload.filename,before:payload.before,after:payload.after})});
    const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(String(data.error||'HTTP '+r.status));
    if(marker!==key())return;
    const text=cleanCode(data.suggestion??data.code??'',snapshot.source);
    if(text)show(text,marker,snapshot);else info('Không có gợi ý bổ sung phù hợp');
  }catch(e){if(e?.name!=='AbortError')notifyBad('Gợi ý lỗi: '+String(e?.message||e).slice(0,90));}
  finally{if(ctrl===controller){ctrl=null;pending=false;}}
 }
 function insert(){
  if(!suggestion)return;
  if(anchor!==key()||selected()){clear();info('Code đã thay đổi, hãy gợi ý lại');return;}
  const text=suggestion,source=value(),at=cursor();
  const lineStart=source.lastIndexOf('\n',at-1)+1;
  const end=source.indexOf('\n',at);const lineEnd=end<0?source.length:end;
  const line=source.slice(lineStart,lineEnd);
  const nonEmpty=!!line.trim();
  let start=at,content=text;
  if(nonEmpty){
    const lang=language().toLowerCase();
    const leading=(line.match(/^[ \t]*/)||[''])[0];
    const block=lang==='python'&&/:\s*(?:#.*)?$/.test(line);
    const indent=leading+(block?'    ':'');
    if(indent&&!/^\s/.test(content))content=content.split('\n').map(part=>part.trim()?indent+part:part).join('\n');
  }
  if(nonEmpty){
    start=lineEnd;
    // A full statement is added on its own line; never concatenate after print(...).
    const needsNewLine=source[start]!=='\n';
    content=(needsNewLine?'\n':'')+content;
    if(!needsNewLine)start++;
    if(source.slice(start).trim() && !content.endsWith('\n'))content+='\n';
  } else if(source[start]!==undefined && !content.endsWith('\n') && source.slice(start).trim())content+='\n';
  const e=editor();
  if(e){const from=e.posFromIndex(start);e.operation(()=>e.replaceRange(content,from,from,'+input'));e.focus();}
  else {area.setRangeText(content,start,start,'end');area.dispatchEvent(new Event('input',{bubbles:true}));area.focus();}
  clear();info('Đã chèn');
 }
 toggle.addEventListener('click',()=>{enabled=!enabled;updateToggle();if(!enabled){cancel();clear();}info('');});
 ask.addEventListener('click',()=>void suggest());insertBtn.addEventListener('click',insert);
 copyBtn.addEventListener('click',async()=>{if(!suggestion)return;try{await navigator.clipboard.writeText(suggestion);info('Đã sao chép');}catch(_){info('Không thể sao chép');}});
 closeBtn.addEventListener('click',()=>{clear();info('');});
 document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.code==='Space'&&area.closest(notebook?'#arkNotebookV2':'.workspace')?.contains(document.activeElement)){
    event.preventDefault();event.stopImmediatePropagation();void suggest();}
  if(event.key==='Escape'&&!panel.hidden){clear();info('');}
 },true);
 function onEdit(){if(!panel.hidden&&anchor!==key())clear();cancel();}
 area.addEventListener('input',onEdit);
 function connect(){const e=editor();if(!e||e===cm)return;cm=e;cm.on('change',onEdit);cm.on('cursorActivity',()=>{if(suggestion&&anchor!==key())clear();});}
 if(notebook){connect();const poll=setInterval(()=>{connect();if(++n>=80)clearInterval(poll);},350);}
 try{enabled=sessionStorage.getItem('ark40-ai-off')!=='1';}catch(_){}
 toggle.addEventListener('click',()=>{try{sessionStorage.setItem('ark40-ai-off',enabled?'0':'1');}catch(_){}});
 updateToggle();window.ARKInlineAI32=Object.freeze({request:()=>suggest(),enable:v=>{enabled=!!v;updateToggle();if(!enabled){cancel();clear();}}});
})();
