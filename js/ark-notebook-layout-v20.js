/* ARK_NOTEBOOK_LAYOUT_V20_20261118
 * One-page bounded code editor, embedded HTML preview, unified create prompts.
 * No project data migration, no new code execution permissions.
 */
(() => {
  'use strict';
  if (window.ARKNotebookLayoutV20) return;
  const VERSION = 'ARK_NOTEBOOK_LAYOUT_V20_20261118';
  const root = document.getElementById('arkNotebookV2');
  if (!root) return;
  const $ = id => document.getElementById(id);
  let currentMode = 'stack', previewUrls = [], dialogBusy = false, ready = false;
  const notify = (msg, kind='info') => {
    if (window.ARKToastSyncV33?.notify) window.ARKToastSyncV33.notify(msg, kind, 'ark20-' + kind + '-' + msg.slice(0,35));
    else if (typeof window.ARKAdminToast === 'function') window.ARKAdminToast(msg,kind);
    else console[kind==='err'?'error':'info']('[ARK V20]',msg);
  };
  const audit = (action, extra={}) => {
    try { window.dispatchEvent(new CustomEvent('ark:workspace-audit', {detail:{action,detail:{source:'v20',...extra}}})); } catch (_) {}
  };
  const bridge = () => window.ARKNotebookBridgeV7;
  const filePath = f => String(f?.path||f?.name||'').replace(/\\/g,'/');
  const ext = p => String(p||'').split('.').pop().toLowerCase();
  function status(s) { const el=$('nbStatus'); if(el) el.textContent=s; }
  function refreshTree() {
    try { window.ARKNotebookV14?.refresh?.(); } catch (e) { console.warn('[ARK V20] refresh',e); }
    try { window.ARKCompilerStudioV7?.draw?.(); } catch (_) {}
  }
  function currentSnapshot(){
    const b=bridge();
    if(!b||typeof b.get!=='function') throw Error('Notebook chưa cung cấp dữ liệu dự án.');
    const s=b.get(false); if(!s||!Array.isArray(s.files)) throw Error('Không lấy được danh sách file dự án.');
    return s;
  }
  function getHTMLFile(s){
    const selected=s.selection?.type==='file'?String(s.selection.id||''):'';
    const list=s.files||[];
    return list.find(f=>filePath(f)===selected && /^(html|htm)$/.test(ext(filePath(f))))
       || list.find(f=>filePath(f)==='index.html')
       || list.find(f=>/\/(index\.html|index\.htm)$/i.test(filePath(f)))
       || list.find(f=>/\.(html|htm)$/i.test(filePath(f)));
  }
  function pathRelative(from, relative){
    if(!relative || /^(?:data:|blob:|https?:|\/|#|javascript:)/i.test(relative)) return null;
    const result=String(from).split('/');result.pop();
    for (const piece of String(relative).split(/[/?#]/)[0].replace(/\\/g,'/').split('/')) {
      if (!piece || piece==='.') continue;
      if (piece==='..') { if(!result.length)return null; result.pop(); }
      else result.push(piece);
    }
    return result.join('/');
  }
  const mime = f => f?.mime || ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',pdf:'application/pdf'}[ext(filePath(f))]||'application/octet-stream');
  async function binaryBytes(f){
    const d=String(f?.data||f?.content||'');
    if(d.startsWith('data:'))return new Uint8Array(await (await fetch(d)).arrayBuffer());
    const source=d.includes(',')?d.slice(d.indexOf(',')+1):d;
    return Uint8Array.from(atob(source),x=>x.charCodeAt(0));
  }
  function cleanupUrls(){for(const u of previewUrls) URL.revokeObjectURL(u);previewUrls=[];}
  async function openPreview(){
    const frame=$('nbPreview'), output=$('nbOutput'), results=root.querySelector('.nb-results');
    if(!frame||!results) throw Error('Không tìm thấy khung xem trước trong Notebook.');
    const snap=currentSnapshot(), file=getHTMLFile(snap);
    if(!file) throw Error('Dự án chưa có file HTML để xem trước.');
    const files=new Map(snap.files.map(f=>[filePath(f),f]));
    // Use the current editor buffer for the selected file without writing or saving project data.
    const selected=snap.selection?.type==='file'?String(snap.selection.id||''):'';
    const editor=$('nbCode');
    if(editor && selected && files.has(selected) && !files.get(selected).binary){
      files.set(selected,{...files.get(selected),content:editor.value});
    }
    const path=filePath(file), source=files.get(path)||file, doc=new DOMParser().parseFromString(String(source.content||''),'text/html');
    cleanupUrls();
    // Resolve local stylesheet and script links from the same project; no network fetch.
    for(const link of [...doc.querySelectorAll('link[rel="stylesheet"][href]')]){
      const asset=files.get(pathRelative(path,link.getAttribute('href')));
      if(asset&&!asset.binary){const style=doc.createElement('style');style.textContent=asset.content||'';link.replaceWith(style);}
    }
    for(const script of [...doc.querySelectorAll('script[src]')]){
      const asset=files.get(pathRelative(path,script.getAttribute('src')));
      if(asset&&!asset.binary){const el=doc.createElement('script');
        for(const a of [...script.attributes])if(a.name!=='src')el.setAttribute(a.name,a.value);
        el.textContent=String(asset.content||'');script.replaceWith(el);}
    }
    for(const node of [...doc.querySelectorAll('img[src],video[src],audio[src],source[src]')]){
      const asset=files.get(pathRelative(path,node.getAttribute('src')));
      if(asset?.binary){const blob=new Blob([await binaryBytes(asset)],{type:mime(asset)}),u=URL.createObjectURL(blob);previewUrls.push(u);node.setAttribute('src',u);}
    }
    const meta=doc.createElement('meta');meta.httpEquiv='Content-Security-Policy';
    meta.content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
    doc.head.prepend(meta);
    frame.setAttribute('sandbox','allow-scripts');
    frame.srcdoc='<!doctype html>\n'+doc.documentElement.outerHTML;
    frame.hidden=false;
    if(output)output.hidden=true;
    const media=$('nbV11Media');if(media)media.hidden=true;
    status('Xem trước '+path+' ngay trong Biên dịch.');
    audit('notebook.preview_open',{kind:'html'});
    return path;
  }
  function setMode(mode){
    if(!['stack','split','preview'].includes(mode))return;
    currentMode=mode;
    root.dataset.ark20Layout=mode;
    for(const b of root.querySelectorAll('#ark20Modes button[data-layout]')){
      const selected=b.dataset.layout===mode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));
    }
    try{sessionStorage.setItem('ark20_notebook_layout',mode);}catch(_){}
    // Layout changes are ordinary navigation: no toast and no audit log.
  }
  function makeButton(label,mode,title){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.layout=mode;button.title=title;
    button.addEventListener('click',async()=>{
      if(mode!=='stack'){
        try {await openPreview();}
        catch(e){notify(String(e.message||e),'warn');if(mode==='preview')return;}
      }
      setMode(mode);
    });
    return button;
  }
  function buildLayout(){
    const work=root.querySelector('.nb-workbench'),edit=root.querySelector('.nb-editor-host'),out=root.querySelector('.nb-results');
    if(!work||!edit||!out)return false;
    root.classList.add('ark20-ide');
    const original=work.querySelector('.ark20-panes');
    if(!original){
      const panes=document.createElement('div');panes.className='ark20-panes';
      edit.before(panes);panes.append(edit,out);
    }
    let modes=$('ark20Modes');
    if(!modes){
      modes=document.createElement('div');modes.id='ark20Modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','Bố cục biên dịch');
      modes.append(makeButton('Code + Kết quả','stack','Code phía trên, kết quả cuộn ở dưới'),
                   makeButton('Chia đôi','split','Code bên trái, xem trước bên phải'),
                   makeButton('Chỉ xem trước','preview','Xem giao diện trên cùng trang'));
      const update=document.createElement('button');update.id='ark20RefreshPreview';update.type='button';update.textContent='Làm mới giao diện';
      update.title='Tải lại HTML/CSS/JS trong khung xem trước ở trang hiện tại';
      update.addEventListener('click',async()=>{
        try{const path=await openPreview();if(currentMode==='stack')setMode('split');notify('Đã cập nhật xem trước '+path+'.','ok');}
        catch(e){notify('Không thể xem trước: '+String(e.message||e),'err');}
      });
      modes.append(update);
      const docbar=work.querySelector('.nb-docbar');
      if(docbar)docbar.after(modes);else work.prepend(modes);
    }
    let initial='stack';try{const saved=sessionStorage.getItem('ark20_notebook_layout');if(['stack','split','preview'].includes(saved))initial=saved;}catch(_){}
    // Do not persist full-preview on reload: a new project may lack an HTML file.
    setMode(initial==='preview'?'stack':initial);
    return true;
  }
  function selectedParent(){
    const el=root.querySelector('#arkTreeV14 .ark-v14-tree-main.active');
    if(el?.dataset.folder==='true')return String(el.dataset.filepath||'');
    return '';
  }
  function validLeaf(name){return !!name && name!=='.'&&name!=='..'&&name.length<=180&&!/[\\/:*?"<>|\x00-\x1f]/.test(name)&&!/[. ]$/.test(name);}
  async function askCreate(kind, initial){
    if((window.ARKUIV71?.ask||typeof window.ARKAdminAsk==='function')){
      return (window.ARKUIV71?.ask||window.ARKAdminAsk)(kind==='file'?'Nhập tên file cần tạo:':'Nhập tên thư mục cần tạo:',
        {input:true,def:initial,ok:'Tạo',label:kind==='file'?'Tạo file mới':'Tạo thư mục mới'});
    }
    return new Promise(resolve=>{
      const overlay=document.createElement('div');overlay.className='ark20-dialog-backdrop';
      const card=document.createElement('section');card.className='ark20-dialog';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
      const title=document.createElement('h3');title.textContent=kind==='file'?'Tạo file mới':'Tạo thư mục mới';
      const input=document.createElement('input');input.type='text';input.value=initial;input.maxLength=180;
      const row=document.createElement('div');row.className='ark20-dialog-actions';
      const cancel=document.createElement('button');cancel.textContent='Hủy';cancel.type='button';
      const confirm=document.createElement('button');confirm.textContent='Tạo';confirm.type='button';confirm.className='primary';
      row.append(cancel,confirm);card.append(title,input,row);overlay.append(card);document.body.append(overlay);
      let done=false;const finish=v=>{if(done)return;done=true;document.removeEventListener('keydown',key,true);overlay.remove();resolve(v);};
      const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(null);}if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();finish(input.value);}};
      document.addEventListener('keydown',key,true);
      cancel.onclick=()=>finish(null);confirm.onclick=()=>finish(input.value);overlay.onclick=e=>{if(e.target===overlay)finish(null);};
      input.focus();input.select();
    });
  }
  function contains(s,path,folder){return folder?(s.folders||[]).includes(path)||(s.files||[]).some(f=>filePath(f).startsWith(path+'/')):(s.files||[]).some(f=>filePath(f)===path);}
  async function waitFor(predicate){for(let i=0;i<12;i++){try{if(predicate())return true;}catch(_){}await new Promise(r=>setTimeout(r,75));}return false;}
  async function create(kind){
    if(dialogBusy)return;
    const b=bridge();if(!b)return notify('Notebook chưa sẵn sàng.','err');
    if(kind==='file' && typeof b.add!=='function')return; // Let the original Notebook handler run.
    if(kind==='folder' && typeof b.mkdir!=='function' && typeof b.createFolder!=='function')return; // Preserve native folder support.
    dialogBusy=true;
    try{
      if(kind==='file'&&typeof b.createFile98==='function'){await b.createFile98(selectedParent());refreshTree();return;}
      const nameRaw=await askCreate(kind,kind==='file'?'new-file.txt':'new-folder');
      if(nameRaw==null)return;
      const name=String(nameRaw).trim();if(!validLeaf(name))throw Error('Tên không hợp lệ. Chỉ nhập tên file/thư mục, không chứa dấu / hoặc \\.');
      const parent=selectedParent();const path=(parent?parent+'/':'')+name;
      if(contains(currentSnapshot(),path,true)||contains(currentSnapshot(),path,false))throw Error('Đã tồn tại '+path+'.');
      if(kind==='file')await b.add([new File([''],name,{type:'text/plain'})],parent);
      else if(typeof b.mkdir==='function')await b.mkdir(path);
      else await b.createFolder(path);
      if(!await waitFor(()=>contains(currentSnapshot(),path,kind==='folder')))throw Error('Không xác nhận được file/thư mục đã được lưu.');
      refreshTree();
      if(kind==='file')try{b.open?.(path);}catch(_){}
      notify('Đã tạo '+(kind==='file'?'file ':'thư mục ')+path+'.','ok');
      audit(kind==='file'?'notebook.create_file':'notebook.create_folder',{kind});
    }catch(e){notify('Tạo '+(kind==='file'?'file':'thư mục')+' thất bại: '+String(e.message||e),'err');}
    finally{dialogBusy=false;}
  }
  // Intercept the two native toolbar actions only when the current bridge can perform
  // the same operation. Otherwise preserve the original UI & persistence behavior.
  function bindUnifiedCreate(){
    window.addEventListener('click',e=>{
      const node=e.target;
      if(!(node instanceof Element))return;
      const btn=node.closest('#nbNewFile,#nbNewFolder');
      if(!btn||!root.contains(btn))return;
      const b=bridge(),kind=btn.id==='nbNewFile'?'file':'folder';
      if(!b || (kind==='file'&&typeof b.add!=='function') ||
        (kind==='folder'&&typeof b.mkdir!=='function'&&typeof b.createFolder!=='function'))return;
      e.preventDefault();e.stopImmediatePropagation();
      void create(kind);
    },true);
  }
  // Older "view full interface" commands should use the embedded preview as well.
  // Scope strictly to the Notebook to avoid changing the separate User Code tab.
  function bindLegacyFullPreview(){
    window.addEventListener('click',e=>{
      if(!(e.target instanceof Element))return;
      const control=e.target.closest('button,a');
      if(!control||!root.contains(control)||control.closest('#ark20Modes'))return;
      const title=String(control.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
      if(!['xem toàn bộ giao diện','xem giao diện đầy đủ','xem trước toàn bộ'].includes(title))return;
      e.preventDefault();e.stopImmediatePropagation();
      void openPreview().then(()=>setMode('preview')).catch(err=>notify('Không thể xem trước: '+String(err.message||err),'err'));
    },true);
  }
  function boot(){
    if(ready || !root.isConnected)return;
    if(!buildLayout())return;
    bindUnifiedCreate();bindLegacyFullPreview();ready=true;
    window.ARKNotebookLayoutV20=Object.freeze({version:VERSION,setMode,openPreview});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
  // Allow a separately loaded Notebook module to initialize after this script.
  if(!ready){let tries=0;const id=setInterval(()=>{if(ready||++tries>25){clearInterval(id);return;}boot();},200);}
})();
