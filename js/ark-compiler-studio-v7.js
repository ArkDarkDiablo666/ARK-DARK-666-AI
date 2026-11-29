/* ARK_COMPILER_STUDIO_V13: repaired file explorer, larger layout, local-browser runner bridge, context actions, toast + local audit. */
(()=>{
'use strict';
if(window.ARKCompilerStudioV11)return;
const $=id=>document.getElementById(id), api=()=>window.ARKNotebookBridgeV7;
const LOG_KEY='ark_admin_notebook_logs_v11';
const root=$('arkNotebookV2');
if(!root||!api())return;
const toast=(message,kind='info')=>window.ARKToastSyncV33?.notify?.(message,kind)||window.ARKAdminToast?.(message,kind)||console.info('[ARK]',kind,message);
function audit(action,detail={},level='info'){
  const row={ts:Date.now(),action,detail,level,source:'ark-notebook-v11'};
  try{
    const cur=JSON.parse(localStorage.getItem(LOG_KEY)||'[]');
    cur.unshift(row);localStorage.setItem(LOG_KEY,JSON.stringify(cur.slice(0,800)));
  }catch(_){ }
  try{document.dispatchEvent(new CustomEvent('ark-notebook-log',{detail:row}));}catch(_){ }
  console[level==='error'?'error':'info']('[ARK NOTEBOOK]',action,row.detail||{});
}
function note(action,message,kind='info',detail={}){audit(action,{message,...detail},kind==='err'?'error':'info');toast(message,kind);}
let current=null,opened=new Set(),menu=null,tree=null,media=null,urls=[];
const ext=p=>String(p||'').split('.').pop().toLowerCase();
const mime=f=>f.mime||({jpg:'image/jpeg',png:'image/png',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',pdf:'application/pdf',txt:'text/plain',csv:'text/csv',json:'application/json',html:'text/html',htm:'text/html'}[ext(f.path)]||'application/octet-stream');
function status(message){const el=$('nbStatus');if(el)el.textContent=message;}
function runnerInfo(message){const el=$('nbRunnerInfo');if(el)el.textContent=message;}
function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'_');document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
async function bytes(f){if(!f.binary)return new TextEncoder().encode(f.content||'');const d=f.data||f.content||'';if(d.startsWith('data:'))return new Uint8Array(await (await fetch(d)).arrayBuffer());return Uint8Array.from(atob(d.split(',').pop()),c=>c.charCodeAt(0));}
const crc=(()=>{const a=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;a[i]=c>>>0;}return b=>{let c=0xffffffff;for(const x of b)c=a[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;};})();
function zip(files){let offset=0;const out=[],central=[];for(const f of files){const name=new TextEncoder().encode(f.name),d=f.data;const lh=new Uint8Array(30+name.length),lv=new DataView(lh.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x800,true);lv.setUint32(14,crc(d),true);lv.setUint32(18,d.length,true);lv.setUint32(22,d.length,true);lv.setUint16(26,name.length,true);lh.set(name,30);out.push(lh,d);const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,crc(d),true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);ch.set(name,46);central.push(ch);offset+=lh.length+d.length;}const size=central.reduce((v,x)=>v+x.length,0),e=new Uint8Array(22),dv=new DataView(e.buffer);dv.setUint32(0,0x06054b50,true);dv.setUint16(8,files.length,true);dv.setUint16(10,files.length,true);dv.setUint32(12,size,true);dv.setUint32(16,offset,true);return new Blob([...out,...central,e],{type:'application/zip'});}
function cleanup(){for(const u of urls)URL.revokeObjectURL(u);urls=[];if(media){media.hidden=true;media.replaceChildren();}const frame=$('nbPreview');if(frame){frame.hidden=true;frame.removeAttribute('srcdoc');frame.removeAttribute('src');}const out=$('nbOutput');if(out)out.hidden=false;}
function resolve(from,to){if(/^(data:|blob:|https?:|\/|#)/.test(to||''))return null;const parts=String(from||'').split('/');parts.pop();for(const x of String(to||'').split('/')){if(x==='..')parts.pop();else if(x&&x!=='.')parts.push(x);}return parts.join('/');}
function syncLang(path){const select=$('nbLang');if(!select||!path)return;const map={py:'python',js:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',html:'html',htm:'html',json:'json',css:'css',java:'java',c:'c',cpp:'cpp',cc:'cpp',cs:'csharp',go:'go',rs:'rust',rb:'ruby',php:'php',r:'r',sql:'sql',sh:'bash',bat:'batch',ps1:'powershell'};const target=map[ext(path)]||'';if(!target)return;const opts=[...select.options].map(o=>String(o.value||''));const hit=opts.find(v=>String(v).toLowerCase()===target)||opts.find(v=>String(v).toLowerCase().includes(target));if(hit)select.value=hit;}
function ensureOpened(snap){const folders=new Set(snap.folders||[]);for(const f of snap.files||[]){const bits=String(f.path||'').split('/');for(let i=1;i<bits.length;i++)folders.add(bits.slice(0,i).join('/'));}
  for(const path of folders){if(!path.includes('/'))opened.add(path);}if(current?.path){const bits=current.path.split('/');for(let i=1;i<bits.length;i++)opened.add(bits.slice(0,i).join('/'));}
}
function itemDepth(path){return String(path||'').split('/').length-1;}
function sortItems(a,b){const ad=itemDepth(a.path),bd=itemDepth(b.path);const ap=a.path.split('/').pop().toLowerCase(),bp=b.path.split('/').pop().toLowerCase();if((a.folder?0:1)!==(b.folder?0:1))return (a.folder?0:1)-(b.folder?0:1);if(ad!==bd&&a.path.split('/').slice(0,-1).join('/')===b.path.split('/').slice(0,-1).join('/'))return ad-bd;return a.path.localeCompare(b.path,'vi',{numeric:true,sensitivity:'base'})||ap.localeCompare(bp,'vi');}
async function preview(file){cleanup();const pane=media,frame=$('nbPreview'),out=$('nbOutput');if(frame)frame.hidden=true;if(out)out.hidden=false;if(!file)return;
  if(!file.binary&&['html','htm'].includes(ext(file.path))){
    const files=new Map((api().get().files||[]).map(x=>[x.path,x]));
    const doc=new DOMParser().parseFromString(String(file.content||''),'text/html');
    for(const link of [...doc.querySelectorAll('link[href]')]){if(link.rel!=='stylesheet')continue;const src=files.get(resolve(file.path,link.getAttribute('href')));if(src&&!src.binary){const s=doc.createElement('style');s.textContent=src.content||'';link.replaceWith(s);}}
    for(const script of [...doc.querySelectorAll('script[src]')]){const src=files.get(resolve(file.path,script.getAttribute('src')));if(src&&!src.binary){const s=doc.createElement('script');s.textContent=src.content||'';script.replaceWith(s);}}
    for(const node of [...doc.querySelectorAll('img[src],video[src],audio[src],source[src]')]){const src=files.get(resolve(file.path,node.getAttribute('src')));if(src){const blob=new Blob([await bytes(src)],{type:mime(src)}),u=URL.createObjectURL(blob);urls.push(u);node.src=u;}}
    const meta=doc.createElement('meta');meta.httpEquiv='Content-Security-Policy';meta.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'";doc.head.prepend(meta);
    if(frame){frame.setAttribute('sandbox','allow-scripts');frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;frame.hidden=false;}if(out)out.hidden=true;
    note('preview_html','Đã xem trước HTML cục bộ.','ok',{path:file.path});return;
  }
  if(!file.binary){api().open(file.path);syncLang(file.path);status('Đã mở '+file.path);audit('open_text',{path:file.path});return;}
  const blob=new Blob([await bytes(file)],{type:mime(file)}),u=URL.createObjectURL(blob);urls.push(u);let el=null;
  const type=mime(file);
  if(type.startsWith('image/'))el=document.createElement('img');
  else if(type.startsWith('video/')){el=document.createElement('video');el.controls=true;}
  else if(type.startsWith('audio/')){el=document.createElement('audio');el.controls=true;}
  else if(type==='application/pdf'){el=document.createElement('iframe');el.style.width='100%';el.style.height='480px';}
  else {note('preview_unsupported','Định dạng này chưa có xem trước trực tiếp. Bạn vẫn có thể tải file về.','warn',{path:file.path,mime:type});return;}
  el.src=u;el.style.maxWidth='100%';el.style.maxHeight='70vh';pane.hidden=false;pane.appendChild(el);if(out)out.hidden=true;note('preview_binary','Đã mở xem trước '+file.path,'ok',{path:file.path});
}
async function download(path,folder){const files=(api().get().files||[]).filter(f=>folder?f.path.startsWith(path+'/'):f.path===path);if(!files.length)throw Error('Không có file để tải.');if(!folder){save(new Blob([await bytes(files[0])],{type:mime(files[0])}),path.split('/').pop());return;}const entries=[];for(const f of files)entries.push({name:f.path.slice(path.length+1),data:await bytes(f)});save(zip(entries),path.split('/').pop()+'.zip');}
function selectedItem(snap){const sel=snap.selection||{};if(sel.type==='file')return {path:sel.id,folder:false};if(sel.type==='folder')return {path:sel.id,folder:true};return null;}
function draw(){if(!tree||!api())return;let snap;try{snap=api().get(false);}catch(e){status('Không đọc được dự án');return;}
  if(!current)current=selectedItem(snap)||current;ensureOpened(snap);const folderSet=new Set(snap.folders||[]);for(const f of snap.files||[]){const bits=String(f.path||'').split('/');for(let i=1;i<bits.length;i++)folderSet.add(bits.slice(0,i).join('/'));}
  const items=[...folderSet].map(path=>({path,folder:true})).concat((snap.files||[]).map(f=>({path:f.path,folder:false,binary:!!f.binary,mime:mime(f)}))).sort(sortItems);
  const frag=document.createDocumentFragment();let rendered=0;
  if(!items.length){const empty=document.createElement('div');empty.className='nb-v11-empty';empty.textContent='Chưa có file nào. Bấm vào khung này để tải file lên hoặc dùng nút + File / + Thư mục.';frag.append(empty);} else {
    for(const item of items){const parent=item.path.split('/').slice(0,-1).join('/');if(parent&&!opened.has(parent))continue;const btn=document.createElement('button');btn.type='button';btn.className='nb-v11-item'+(item.folder?' folder':' file');btn.style.paddingLeft=(10+itemDepth(item.path)*15)+'px';
      const basename=item.path.split('/').pop();const marker=item.folder?(opened.has(item.path)?'▾':'▸'):(item.binary?'⬢':'◇');btn.innerHTML='<span class="nb-v11-marker">'+marker+'</span><span class="nb-v11-name"></span>'+(item.binary?'<span class="nb-v11-badge">'+ext(item.path).toUpperCase()+'</span>':'');btn.querySelector('.nb-v11-name').textContent=basename;btn.title=item.path;
      if(current?.path===item.path&&!!current.folder===!!item.folder)btn.classList.add('on');
      btn.addEventListener('click',()=>{current={path:item.path,folder:item.folder};if(item.folder){opened.has(item.path)?opened.delete(item.path):opened.add(item.path);status((opened.has(item.path)?'Đã mở':'Đã thu gọn')+' '+item.path);audit('toggle_folder',{path:item.path,open:opened.has(item.path)});}else{api().open(item.path);syncLang(item.path);status('Đã mở '+item.path);audit('open_file',{path:item.path});}draw();});
      btn.addEventListener('dblclick',()=>{if(item.folder){opened.add(item.path);draw();}else{const f=(snap.files||[]).find(x=>x.path===item.path);if(f)preview(f).catch(e=>note('preview_error',String(e.message||e),'err',{path:item.path}));}});
      btn.addEventListener('contextmenu',e=>{e.preventDefault();current={path:item.path,folder:item.folder};draw();popup(e.clientX,e.clientY,item);});
      frag.append(btn);rendered++;}
  }
  tree.replaceChildren(frag);if($('nbCount'))$('nbCount').textContent=(snap.files?.length||0)+' file · '+(snap.cells?.length||0)+' cell';if(!rendered&&items.length){const empty=document.createElement('div');empty.className='nb-v11-empty';empty.textContent='Có dữ liệu nhưng cây file đang trống. Hãy mở rộng thư mục hoặc tải lại dự án.';tree.append(empty);} }

/* V13: use ARK Admin's existing toast-confirmation UI, never native prompt/confirm. */
async function askV13(mode,item){
  const name=item?.path?.split('/').pop()||'';
  const label=item?.folder?'thư mục':'file';
  const opts=mode==='rename'
    ? {input:true,def:name,ok:'Đổi tên',label:'Đổi tên '+label}
    : {danger:true,ok:'Xóa',label:'Xác nhận xóa '+label};
  const message=mode==='rename'?'Nhập tên mới cho '+label+' được chọn:':'Xóa '+label+' này khỏi dự án? Thao tác có thể không hoàn tác được.';
  if(typeof window.ARKAdminAsk==='function')return await window.ARKAdminAsk(message,opts);
  // Fallback when Admin's own dialog has not loaded; still no native browser popup.
  return await new Promise(resolve=>{
    const overlay=document.createElement('div');overlay.className='ark-v13-dialog-overlay';
    const dialog=document.createElement('section');dialog.className='ark-v13-dialog';dialog.setAttribute('role','alertdialog');dialog.setAttribute('aria-modal','true');
    const title=document.createElement('h3');title.textContent=opts.label;
    const msg=document.createElement('p');msg.textContent=message;
    const input=document.createElement('input');input.type='text';input.maxLength=240;input.value=name;input.hidden=mode!=='rename';input.setAttribute('aria-label','Tên mới');
    const actions=document.createElement('div');actions.className='ark-v13-dialog-buttons';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Hủy';
    const ok=document.createElement('button');ok.type='button';ok.textContent=opts.ok;ok.className=mode==='delete'?'danger':'primary';
    actions.append(cancel,ok);dialog.append(title,msg,input,actions);overlay.append(dialog);document.body.append(overlay);
    const focus=document.activeElement;let ended=false;
    function done(v){if(ended)return;ended=true;document.removeEventListener('keydown',onKey,true);overlay.remove();try{focus?.focus?.();}catch(_){}resolve(v);}
    function onKey(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(mode==='rename'?null:false);}else if(e.key==='Enter'&&document.activeElement!==cancel){e.preventDefault();e.stopPropagation();done(mode==='rename'?input.value:true);}}
    document.addEventListener('keydown',onKey,true);cancel.onclick=()=>done(mode==='rename'?null:false);ok.onclick=()=>done(mode==='rename'?input.value:true);
    overlay.onclick=e=>{if(e.target===overlay)done(mode==='rename'?null:false);};
    (mode==='rename'?input:ok).focus();if(mode==='rename')input.select();
  });
}


async function waitForV13(test){
  for(let attempt=0;attempt<7;attempt++){
    let snap;try{snap=api().get(false);}catch(_){}
    if(snap&&test(snap))return true;
    await new Promise(resolve=>setTimeout(resolve,85));
  }
  return false;
}

async function action(name,item){try{if(!item)return;const bridge=api();if(!bridge)throw Error('Thiếu ARKNotebookBridgeV7');
  if(name==='open'){if(item.folder){opened.add(item.path);draw();status('Đã mở '+item.path);}else{bridge.open(item.path);syncLang(item.path);status('Đã mở '+item.path);}audit('open_ctx',{path:item.path,folder:item.folder});return;}
  if(name==='preview'){const f=(bridge.get().files||[]).find(f=>f.path===item.path);if(f)await preview(f);return;}
  if(name==='rename'){const newName=await askV13('rename',item);if(newName===null)return;const clean=String(newName||'').trim();if(!clean)return note('rename_empty','Tên mới không được để trống.','warn',{path:item.path});if(clean===item.path.split('/').pop()){note('rename_unchanged','Tên không thay đổi.','info');return;}
    await bridge.rename(item.path,item.folder,clean);
    const targetPath=item.path.split('/').slice(0,-1).concat([clean]).filter(Boolean).join('/');
    const renameVerified=await waitForV13(snap=>item.folder?(snap.folders||[]).includes(targetPath)||(snap.files||[]).some(f=>String(f.path).startsWith(targetPath+'/')):(snap.files||[]).some(f=>f.path===targetPath));
    if(!renameVerified)throw Error('Chưa xác nhận được file/thư mục sau khi đổi tên. Kiểm tra dữ liệu dự án.');
    current={path:item.path.split('/').slice(0,-1).concat([clean]).filter(Boolean).join('/'),folder:item.folder};if(item.folder)opened.add(current.path);note('rename_item','Đã đổi tên '+item.path,'ok',{path:item.path,newName:clean});setTimeout(draw,0);return;}
  if(name==='delete'){if(!(await askV13('delete',item)))return;await bridge.remove(item.path,item.folder);
    const deleteVerified=await waitForV13(snap=>item.folder?!(snap.folders||[]).includes(item.path)&&!(snap.files||[]).some(f=>String(f.path).startsWith(item.path+'/')):!(snap.files||[]).some(f=>f.path===item.path));
    if(!deleteVerified)throw Error('File/thư mục vẫn còn trong dự án; chưa xác nhận xóa thành công.');
    note('delete_item','Đã xóa '+item.path,'ok',{path:item.path});current=null;setTimeout(draw,0);return;}
  if(name==='download'){await download(item.path,item.folder);note('download_item','Đã gửi yêu cầu tải file. Kiểm tra thư mục tải xuống.','info',{path:item.path,folder:item.folder});return;}
  if(name==='upload'){const file=$('nbV11Upload');file.dataset.folder=item.folder?item.path:item.path.split('/').slice(0,-1).join('/');file.click();audit('upload_open',{folder:file.dataset.folder||''});return;}
 }catch(e){note('action_error',String(e.message||e),'err',{name,path:item?.path||''});}}
function popup(x,y,item){if(!menu)return;menu.replaceChildren();const list=[['open','Mở'],...(!item.folder?[['preview','Xem trước']]:[]),['rename','Đổi tên'],['delete','Xóa'],['download',item.folder?'Tải thư mục (.zip)':'Tải file'],['upload','Tải file lên đây']];for(const [id,label] of list){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>{menu.hidden=true;action(id,item);});menu.append(b);}menu.hidden=false;menu.style.left=Math.min(x,innerWidth-240)+'px';menu.style.top=Math.min(y,innerHeight-260)+'px';}
function hideLegacyRunner(){const texts=['Dùng Cloudflare','Chạy Cloudflare','Runtime'];for(const el of [...root.querySelectorAll('button,label,span,div')]){const t=(el.textContent||'').replace(/\s+/g,' ').trim();if(!t)continue;if(texts.includes(t)||/Service Binding .*ARK_COMPILER/.test(t)){el.remove();}}
  $('arkUniversalPanel')?.remove();$('nbV7Diag')?.remove();runnerInfo('Chạy bằng Browser WASM / xem trước cục bộ. Không dùng Cloudflare compiler.');audit('runner_mode',{mode:'browser_local'});
}
function localRun(checkOnly){const bridge=window.ARKBrowserLocalV10||window.ARKBrowserLocalV11;if(bridge&&typeof bridge.launch==='function'){bridge.launch(!!checkOnly);audit(checkOnly?'check_browser':'run_browser',{mode:'browser_local'});return true;}note('runner_missing','Thiếu Browser Compiler cục bộ. Hãy kiểm tra ark-browser-compiler-v9.html và runtime V9.','warn');return false;}
function hookRunButtons(){const run=$('nbRun'),check=$('nbCheck'),runAll=$('nbRunAll');
  run?.addEventListener('click',e=>{let snap;try{snap=api().get();}catch{return;}const path=snap.selection?.type==='file'?snap.selection.id:null;const f=(snap.files||[]).find(x=>x.path===path);const lang=String($('nbLang')?.value||'').toLowerCase();if(f&&['html','htm'].includes(ext(f.path))){e.preventDefault();e.stopImmediatePropagation();preview(f).catch(error=>note('preview_error',String(error.message||error),'err',{path:f.path}));return;}if(f&&ext(f.path)==='json'){e.preventDefault();e.stopImmediatePropagation();try{JSON.parse(String(f.content||''));$('nbOutput').hidden=false;$('nbOutput').textContent='JSON hợp lệ.';note('check_json','JSON hợp lệ.','ok',{path:f.path});}catch(error){$('nbOutput').hidden=false;$('nbOutput').textContent=String(error.message||error);note('check_json','JSON không hợp lệ.','err',{path:f.path});}return;}if(['javascript','python','json','html'].includes(lang)||window.ARKBrowserLocalV10)return; e.preventDefault();e.stopImmediatePropagation();localRun(false);},true);
  check?.addEventListener('click',e=>{let snap;try{snap=api().get();}catch{return;}const path=snap.selection?.type==='file'?snap.selection.id:null;const f=(snap.files||[]).find(x=>x.path===path);if(f&&ext(f.path)==='json'){e.preventDefault();e.stopImmediatePropagation();try{JSON.parse(String(f.content||''));$('nbOutput').hidden=false;$('nbOutput').textContent='JSON hợp lệ.';note('check_json','JSON hợp lệ.','ok',{path:f.path});}catch(error){$('nbOutput').hidden=false;$('nbOutput').textContent=String(error.message||error);note('check_json','JSON không hợp lệ.','err',{path:f.path});}return;}const lang=String($('nbLang')?.value||'').toLowerCase();if(['html','javascript','python','json'].includes(lang)||window.ARKBrowserLocalV10)return; e.preventDefault();e.stopImmediatePropagation();localRun(true);},true);
  runAll?.addEventListener('click',()=>audit('run_all_click',{}),true);
}
function hookUploads(){const upload=document.createElement('input');upload.type='file';upload.multiple=true;upload.hidden=true;upload.id='nbV11Upload';document.body.append(upload);upload.addEventListener('change',async()=>{try{const files=[...upload.files||[]];const folder=upload.dataset.folder||'';const count=await api().add(files,folder);note('upload_files',Number(count)>0?'Đã thêm '+count+' file.':'Không có file nào được thêm.',Number(count)>0?'ok':'info',{folder,count});setTimeout(draw,0);}catch(e){note('upload_error',String(e.message||e),'err');}finally{upload.value='';}});
  tree.addEventListener('click',e=>{if(e.target===tree){upload.dataset.folder='';upload.click();}});
  tree.addEventListener('dragover',e=>e.preventDefault());
  tree.addEventListener('drop',async e=>{e.preventDefault();try{const files=[...e.dataTransfer.files||[]];const folder=current?.folder?current.path:'';const count=await api().add(files,folder);note('drop_upload',Number(count)>0?'Đã tải lên '+count+' file.':'Không có file nào được tải lên.',Number(count)>0?'ok':'info',{folder,count});setTimeout(draw,0);}catch(err){note('drop_upload',String(err.message||err),'err');}});
}
function hookToolbarAudit(){['nbNewProject','nbRenameProject','nbDeleteProject','nbNewFolder','nbNewFile','nbAddCell','nbUpload','nbUploadDir','nbExportProject','nbExportIpynb','nbExportAll','nbCloseWorkspace','nbSave','nbDownloadFile','nbRemove'].forEach(id=>$(id)?.addEventListener('click',()=>{audit('toolbar_click',{id});setTimeout(draw,150);setTimeout(draw,600);},true));$('nbLang')?.addEventListener('change',()=>audit('change_language',{value:$('nbLang').value}));$('nbProject')?.addEventListener('change',()=>setTimeout(draw,0));document.addEventListener('ark-nb-v7-changed',draw);}
function upgradeLayout(){root.classList.add('ark-v11');const aside=root.querySelector('.nb-explorer');if(aside){aside.style.flex='0 0 330px';aside.style.width='330px';aside.style.minWidth='300px';}const work=root.querySelector('.nb-workbench');if(work){work.style.flex='1 1 auto';work.style.minWidth='0';}const code=$('nbCode');if(code){code.rows=26;code.style.minHeight='420px';}const out=$('nbOutput');if(out)out.style.minHeight='220px';const cells=$('nbCells');if(cells)cells.style.maxHeight='200px';}
function boot(){if(window.ARKCompilerStudioV11)return;window.ARKCompilerStudioV11={version:'V12',doAction:(name,item)=>action(name,item||current),getSelected:()=>current?{...current}:null,refresh:()=>draw()};const old=$('nbTree');if(!old)return;upgradeLayout();hideLegacyRunner();old.hidden=true;old.style.display='none';tree=document.createElement('div');tree.id='nbV11Tree';old.after(tree);menu=document.createElement('div');menu.id='nbV11Context';menu.hidden=true;document.body.append(menu);document.addEventListener('click',e=>{if(menu&&!menu.hidden&&!menu.contains(e.target))menu.hidden=true;});media=document.createElement('div');media.id='nbV11Media';media.hidden=true;$('nbPreview')?.parentElement?.append(media);hookUploads();hookRunButtons();hookToolbarAudit();draw();status('Sẵn sàng');// Không hiện toast chỉ vì chuyển tab.
 status('Sẵn sàng');}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
