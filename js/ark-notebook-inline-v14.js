/* ARK NOTEBOOK V14: inline Browser Compiler, visible all-files explorer, safe language switch. */
(()=>{'use strict';
if(window.ARKNotebookV14)return;
const root=document.getElementById('arkNotebookV2');if(!root)return;
const $=id=>document.getElementById(id);
const bridge=()=>window.ARKNotebookBridgeV7;
// ARK_NOTEBOOK_UI_SYNC_V16_20261117: one native toast system, message-level dedupe.
const toast=(message,kind='info')=>{
  const msg=String(message??'').trim();if(!msg)return false;
  const type=({success:'ok',error:'err',warning:'warn'}[kind]||kind);
  // Key must include the actual message; a shared key per kind hides distinct results.
  const key='ark-notebook-v16:'+type+':'+msg.slice(0,150);
  if(typeof window.ARKToastSyncV33?.notify==='function')return window.ARKToastSyncV33.notify(msg,type,key);
  if(typeof window.ARKAdminToast==='function'){window.ARKAdminToast(msg,type);return true;}
  console[type==='err'?'error':'info']('[ARK NOTEBOOK]',msg);return false;
};
const audit=(action,extra={})=>{
  try{window.dispatchEvent(new CustomEvent('ark:workspace-audit',{detail:{action,detail:{mode:'notebook',source:'v14',...extra}}}));}catch(_){ }
};
const read=()=>{const b=bridge();if(!b||typeof b.get!=='function')throw Error('Notebook chưa sẵn sàng: thiếu ARKNotebookBridgeV7');const s=b.get(false);if(!s||!Array.isArray(s.files))throw Error('Không đọc được file dự án từ Notebook');return s;};
function countFiles(){try{return read().files.length;}catch(_){return 0;}}
// ARK_TREE_COLLAPSE_V15_20261117
let activePath='',activeFolder=false,search='',lastSignature='',drawing=false;
const collapsedFolders=new Set();
let tree=null,filter=null,summary=null,filename=null,runnerHost=null;
function filePath(f,i){return String(f.path||f.name||f.id||'').trim()||'file-chua-co-ten-'+(i+1);}
function sortedEntries(s){const names=new Set((s.folders||[]).filter(x=>typeof x==='string'&&x.trim()));const files=(s.files||[]).map((f,i)=>({...f,path:filePath(f,i)}));
  for(const f of files){const parts=f.path.split('/');for(let j=1;j<parts.length;j++)names.add(parts.slice(0,j).join('/'));}
  return {folders:[...names].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true})),files:files.sort((a,b)=>a.path.localeCompare(b.path,'vi',{numeric:true}))};}
function selection(p,isFolder){activePath=p;activeFolder=isFolder;const name=$('arkTreeV14Selection');if(name)name.textContent=p||'Chưa chọn mục';for(const btn of tree?.querySelectorAll('[data-filepath]')||[])btn.classList.toggle('active',btn.dataset.filepath===p&&btn.dataset.folder===String(isFolder));}
function render(force=false){if(!tree||drawing)return;drawing=true;
try{let s=read();const {folders,files}=sortedEntries(s);
  const signature=JSON.stringify([s.projectId||s.project||$('nbProject')?.value||'',folders,files.map(f=>[f.path,!!f.binary,String(f.content||'').length]),search,[...collapsedFolders].sort()]);
  if(!force&&lastSignature===signature)return;lastSignature=signature;
  const frag=document.createDocumentFragment();let shown=0;
  function addRow(path,isFolder,binary=false){
    const lower=path.toLocaleLowerCase('vi');
    if(search){
      const descendantMatch=isFolder&&files.some(f=>f.path.startsWith(path+'/')&&f.path.toLocaleLowerCase('vi').includes(search));
      if(!lower.includes(search)&&!descendantMatch)return;
    } else {
      // The entire branch disappears when ANY ancestor is collapsed.
      const parts=path.split('/');
      for(let k=1;k<parts.length;k++)if(collapsedFolders.has(parts.slice(0,k).join('/')))return;
    }
    const row=document.createElement('div');row.className='ark-v14-tree-row';
    const btn=document.createElement('button');btn.type='button';btn.className='ark-v14-tree-main';btn.dataset.filepath=path;btn.dataset.folder=String(isFolder);btn.title=path;
    const depth=Math.max(0,path.split('/').length-1);
    btn.style.paddingLeft=(10+depth*17)+'px';
    btn.setAttribute('role','treeitem');btn.setAttribute('aria-level',String(depth+1));
    if(isFolder)btn.setAttribute('aria-expanded',String(!collapsedFolders.has(path)));
    const ic=document.createElement('span');ic.textContent=isFolder?(collapsedFolders.has(path)?'▸':'▾'):'◇';ic.className='ark-v14-tree-icon';
    const name=document.createElement('span');name.className='ark-v14-tree-name';name.textContent=path;
    btn.append(ic,name);if(binary){const b=document.createElement('span');b.className='ark-v14-tree-binary';b.textContent='BIN';btn.append(b);}
    btn.addEventListener('click',()=>{
      selection(path,isFolder);
      if(isFolder){
        const willClose=!collapsedFolders.has(path);
        if(willClose)collapsedFolders.add(path);else collapsedFolders.delete(path);
        audit('notebook.toggle_folder',{kind:'folder',collapsed:willClose});
        render(true);
      }else{
        try{bridge().open(path);audit('notebook.open',{kind:'file'});}
        catch(e){toast('Không mở được file: '+String(e.message||e),'err');}
      }
    });
    btn.addEventListener('contextmenu',event=>{event.preventDefault();selection(path,isFolder);openActions(path,isFolder,event.clientX,event.clientY);});
    const dots=document.createElement('button');dots.type='button';dots.className='ark-v14-tree-more';dots.title='Thao tác với '+path;dots.setAttribute('aria-label','Thao tác với '+path);dots.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';dots.addEventListener('click',event=>{selection(path,isFolder);const r=dots.getBoundingClientRect();openActions(path,isFolder,r.right,r.bottom);});
    row.append(btn,dots);frag.append(row);shown++;
  }
  // Pre-order tree: folders are displayed beside their own children, not in a separate flat block.
  const ordered=[...folders.map(path=>({path,folder:true,binary:false})),
                 ...files.map(f=>({path:f.path,folder:false,binary:!!f.binary}))];
  ordered.sort((a,b)=>{
    const pa=a.path.split('/'),pb=b.path.split('/');
    for(let i=0;i<Math.min(pa.length,pb.length);i++){
      const d=pa[i].localeCompare(pb[i],'vi',{numeric:true,sensitivity:'base'});
      if(d)return d;
    }
    if(pa.length!==pb.length)return pa.length-pb.length;
    return Number(b.folder)-Number(a.folder);
  });
  for(const item of ordered)addRow(item.path,item.folder,item.binary);
  if(!shown){const p=document.createElement('p');p.className='ark-v14-tree-empty';p.textContent=(files.length||folders.length)?'Không có mục khớp tìm kiếm. Hãy xóa bộ lọc.':'Dự án đang trống. Tạo file hoặc tải file lên để bắt đầu.';frag.append(p);}
  tree.replaceChildren(frag);
  if(summary)summary.textContent=`${files.length} file · ${folders.length} thư mục · hiển thị ${shown}`;
  if(filename)filename.textContent=activePath||'Chọn một file/thư mục';selection(activePath,activeFolder);
}catch(e){tree.textContent='Không tải được danh sách: '+String(e.message||e);if(summary)summary.textContent='Lỗi đọc dữ liệu';}finally{drawing=false;}}
/* ARK_NOTEBOOK_CONTEXT_V17_20261117: context actions use existing Notebook project bridge. */
function parentFolder(path,isFolder){return isFolder?String(path||''):String(path||'').split('/').slice(0,-1).join('/');}
function validLeaf(name){return !!name&&name!=='.'&&name!=='..'&&name.length<=180&&!/[\\/:*?"<>|\x00-\x1f]/.test(name)&&!/[. ]$/.test(name);}
function joinPath(parent,name){return [parent,name].filter(Boolean).join('/');}
function expandTo(path){const ps=String(path||'').split('/');for(let i=1;i<=ps.length;i++)collapsedFolders.delete(ps.slice(0,i).join('/'));}
function hasFile(s,path){return (s.files||[]).some((f,i)=>filePath(f,i)===path);}
function hasFolder(s,path){return (s.folders||[]).includes(path)||(s.files||[]).some((f,i)=>filePath(f,i).startsWith(path+'/'));}
async function createNewFile(parent){
  const b=bridge();if(!b){toast('Chưa kết nối được Workspace.','err');return;}
  if(typeof b.add!=='function'){const native=$('nbNewFile');if(!native){toast('Notebook chưa hỗ trợ tạo file.','err');return;}native.click();return;}
  if(typeof b.createFile98==='function'){const path=await b.createFile98(parent);if(path){expandTo(parent);render(true);}return;}
  const raw=await askText('Tạo file mới'+(parent?' trong '+parent:''),'new-file.txt');if(raw===null)return;
  const name=String(raw).trim();if(!validLeaf(name)){toast('Tên file không hợp lệ. Chỉ nhập tên, không nhập đường dẫn.','warn');return;}
  const dest=joinPath(parent,name);
  if(hasFile(read(),dest)||hasFolder(read(),dest)){toast('Đã tồn tại '+dest+'.','warn');return;}
  try{
    if(typeof b.add==='function'){
      await b.add([new File([''],name,{type:'text/plain'})],parent);
      await waitChange(()=>hasFile(read(),dest));
      expandTo(parent);selection(dest,false);render(true);
      if(typeof b.open==='function')b.open(dest);
      toast('Đã tạo file '+dest+'.','ok');audit('notebook.create_file',{kind:'file'});
    }else{
      const native=$('nbNewFile');if(!native)throw Error('Notebook chưa cung cấp chức năng tạo file.');
      toast('Đã mở chức năng tạo file của Notebook.','info');native.click();
    }
  }catch(err){toast('Tạo file thất bại: '+String(err?.message||err),'err');audit('notebook.error',{kind:'file_create'});}
}
async function createNewFolder(parent){
  const b=bridge();if(!b){toast('Chưa kết nối được Workspace.','err');return;}
  if(typeof b.mkdir!=='function'&&typeof b.createFolder!=='function'){
    const native=$('nbNewFolder');if(!native){toast('Notebook chưa hỗ trợ tạo thư mục con và không có nút tạo thư mục.','err');return;}
    if(parent)toast('Notebook hiện chỉ có hộp thoại tạo thư mục gốc; hãy nhập đường dẫn '+parent+'/... nếu tính năng gốc hỗ trợ.','info');
    native.click();return;
  }
  const raw=await askText('Tạo thư mục'+(parent?' trong '+parent:''),'new-folder');if(raw===null)return;
  const name=String(raw).trim();if(!validLeaf(name)){toast('Tên thư mục không hợp lệ.','warn');return;}
  const dest=joinPath(parent,name);if(hasFolder(read(),dest)||hasFile(read(),dest)){toast('Đã tồn tại '+dest+'.','warn');return;}
  try{
    if(typeof b.mkdir==='function'){
      await b.mkdir(dest);await waitChange(()=>hasFolder(read(),dest));
      expandTo(parent);selection(dest,true);render(true);
      toast('Đã tạo thư mục '+dest+'.','ok');audit('notebook.create_folder',{kind:'folder'});
    }else if(typeof b.createFolder==='function'){
      await b.createFolder(dest);await waitChange(()=>hasFolder(read(),dest));
      expandTo(parent);selection(dest,true);render(true);
      toast('Đã tạo thư mục '+dest+'.','ok');audit('notebook.create_folder',{kind:'folder'});
    }else{
      // The legacy Notebook may expose folder creation ONLY via its own toolbar.
      // No silent synthetic .keep file, no overwrite of IndexedDB internals.
      const native=$('nbNewFolder');if(!native)throw Error('Không tìm thấy API hoặc nút tạo thư mục của Notebook.');
      toast('Notebook chưa hỗ trợ tạo thư mục con qua API. Đang mở chức năng tạo thư mục gốc; hãy nhập đường dẫn '+dest+' nếu hộp thoại cho phép.','info');
      native.click();
    }
  }catch(err){toast('Tạo thư mục thất bại: '+String(err?.message||err),'err');audit('notebook.error',{kind:'folder_create'});}
}
function normalizeRelative(rel){const parts=String(rel||'').replace(/\\/g,'/').split('/').filter(Boolean);if(!parts.length||parts.some(p=>p==='.'||p==='..'||!validLeaf(p)))throw Error('Đường dẫn không an toàn: '+rel);return parts;}
async function uploadFromPicker(parent,directory=false){
  const b=bridge();if(!b||typeof b.add!=='function'){
    const native=$(directory?'nbUploadDir':'nbUpload');
    if(!native){toast('Notebook chưa hỗ trợ tải file/thư mục.','err');return;}
    toast('Đã mở bộ chọn tệp của Notebook.','info');native.click();return;
  }
  const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.hidden=true;
  if(directory){picker.setAttribute('webkitdirectory','');picker.setAttribute('directory','');}
  document.body.append(picker);
  picker.addEventListener('change',async()=>{
    try{
      const items=[...picker.files];if(!items.length)return;
      if(items.length>800)throw Error('Tối đa 800 file mỗi lần tải; hãy chia nhiều đợt.');
      const groups=new Map();
      for(const file of items){
        const seg=normalizeRelative(directory?(file.webkitRelativePath||file.name):file.name);
        const folder=joinPath(parent,seg.slice(0,-1).join('/'));
        if(!groups.has(folder))groups.set(folder,[]);
        groups.get(folder).push(file);
      }
      let confirmed=0;
      for(const [folder,group] of groups){
        const before=read();const prev=new Set(before.files.map((f,i)=>filePath(f,i)));
        await b.add(group,folder);
        await waitChange(()=>group.some(f=>hasFile(read(),joinPath(folder,f.name))));
        const after=read();confirmed+=group.filter(f=>!prev.has(joinPath(folder,f.name))&&hasFile(after,joinPath(folder,f.name))).length;
      }
      expandTo(parent);render(true);
      toast('Đã thêm '+confirmed+' file mới vào dự án.'+(confirmed<items.length?' Một số tệp có thể đã tồn tại.':''),confirmed?'ok':'info');
      audit('notebook.upload',{kind:directory?'folder':'file',files:confirmed});
    }catch(err){toast('Tải '+(directory?'thư mục':'file')+' thất bại: '+String(err?.message||err),'err');audit('notebook.error',{kind:'upload'});}
    finally{picker.remove();}
  },{once:true});
  // No positive toast before the user actually chooses files.
  picker.click();
}
async function itemData(file){
  if(!file.binary)return new TextEncoder().encode(String(file.content||''));
  let data=String(file.data||file.content||'');
  if(data.startsWith('data:'))return new Uint8Array(await (await fetch(data)).arrayBuffer());
  data=data.includes(',')?data.split(',').pop():data;
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}
const crc32=(()=>{const table=new Uint32Array(256);for(let i=0;i<256;i++){let v=i;for(let j=0;j<8;j++)v=v&1?0xedb88320^(v>>>1):v>>>1;table[i]=v>>>0;}return a=>{let crc=0xffffffff;for(const b of a)crc=table[(crc^b)&255]^(crc>>>8);return(crc^0xffffffff)>>>0;};})();
function makeZip(entries){
  if(entries.length>500)throw Error('Giới hạn tải thư mục: 500 file/lần.');
  const chunks=[],catalog=[];let offset=0;const encoder=new TextEncoder();
  for(const {name,data} of entries){const fname=encoder.encode(name),n=data.length;
    const local=new Uint8Array(30+fname.length),d=new DataView(local.buffer);
    d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);
    d.setUint32(14,crc32(data),true);d.setUint32(18,n,true);d.setUint32(22,n,true);d.setUint16(26,fname.length,true);local.set(fname,30);chunks.push(local,data);
    const central=new Uint8Array(46+fname.length),c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);
    c.setUint32(16,crc32(data),true);c.setUint32(20,n,true);c.setUint32(24,n,true);
    c.setUint16(28,fname.length,true);c.setUint32(42,offset,true);central.set(fname,46);catalog.push(central);offset+=local.length+n;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);
  e.setUint32(12,catalog.reduce((n,c)=>n+c.length,0),true);e.setUint32(16,offset,true);
  return new Blob([...chunks,...catalog,end],{type:'application/zip'});
}
async function downloadFolder(path){
  const snap=read();const files=snap.files.filter((f,i)=>filePath(f,i).startsWith(path+'/'));
  if(!files.length){toast('Thư mục trống, chưa có file để tải.','warn');return;}
  let total=0;const entries=[];for(const file of files){const data=await itemData(file);total+=data.length;if(total>60*1024*1024)throw Error('Thư mục vượt 60 MB; hãy dùng xuất ZIP dự án hoặc chia nhỏ.');entries.push({name:file.path.slice(path.length+1),data});}
  const blob=makeZip(entries),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=path.split('/').pop()+'.zip';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  toast('Đã gửi yêu cầu tải '+files.length+' file trong '+path+'.','info');audit('notebook.download',{kind:'folder',files:files.length});
}

async function itemAction(type,path,folder){
  const b=bridge();if(!b){toast('Notebook không sẵn sàng.','err');return;}
  try{
    const dest=parentFolder(path,folder);
    // ARK_PROJECT_PATHS_V18_20261117 — actual paths recognized by Pyodide V9.
    if(['copyPath','copyRelative','copyPythonRead','insertPath'].includes(type)){
      if(!path){toast('Hãy chọn file hoặc thư mục trước.','warn');return;}
      const pathTools=window.ARKProjectPathsV18;
      if(!pathTools?.act){toast('Chưa nạp công cụ đường dẫn V18.','err');return;}
      await pathTools.act(type,path,folder);return;
    }
    if(type==='createFile'){await createNewFile(dest);return;}
    if(type==='createFolder'){await createNewFolder(dest);return;}
    if(type==='uploadFiles'){await uploadFromPicker(dest,false);return;}
    if(type==='uploadFolder'){await uploadFromPicker(dest,true);return;}
    if(type==='open'){
      if(!path)return;
      if(folder){collapsedFolders.delete(path);render(true);}else await b.open(path);
      audit('notebook.open',{kind:folder?'folder':'file'});return;
    }
    if(type==='rename'){
      if(!path){toast('Hãy chọn file hoặc thư mục cần đổi tên.','warn');return;}
      const result=await askText('Đổi tên '+(folder?'thư mục':'file'),path.split('/').pop());
      if(result==null)return;
      const name=String(result).trim();if(!validLeaf(name)){toast('Tên file/thư mục không hợp lệ.','warn');return;}
      if(name===path.split('/').pop()){toast('Tên không thay đổi.','info');return;}
      const next=joinPath(path.split('/').slice(0,-1).join('/'),name);
      if(hasFile(read(),next)||hasFolder(read(),next)){toast('Tên mới đã tồn tại.','warn');return;}
      await b.rename(path,folder,name);
      await waitChange(()=>folder?hasFolder(read(),next):hasFile(read(),next));
      selection(next,folder);expandTo(dest);render(true);
      toast('Đã đổi tên thành '+name+'.','ok');audit('notebook.rename',{kind:folder?'folder':'file'});return;
    }
    if(type==='delete'){
      if(!path){toast('Hãy chọn mục cần xóa.','warn');return;}
      if(!await askConfirm('Xóa '+(folder?'thư mục':'file')+' '+path+'?','Thao tác không thể hoàn tác.',true))return;
      await b.remove(path,folder);
      await waitChange(()=>folder?!hasFolder(read(),path):!hasFile(read(),path));
      selection('',false);render(true);
      toast('Đã xóa '+(folder?'thư mục':'file')+' '+path+'.','ok');audit('notebook.delete',{kind:folder?'folder':'file'});return;
    }
    if(type==='download'){
      if(!path){toast('Hãy chọn mục cần tải.','warn');return;}
      if(folder){await downloadFolder(path);return;}
      await b.open(path);
      const button=$('nbDownloadFile');if(!button)throw Error('Không tìm thấy nút tải file của Notebook.');
      button.click();toast('Đã gửi yêu cầu tải file '+path+'.','info');audit('notebook.download',{kind:'file'});return;
    }
  }catch(e){toast('Thao tác không thành công: '+String(e.message||e),'err');audit('notebook.error',{kind:type});}
}
function openActions(path,folder,x,y){
  const base=[['createFile','Tạo file'],['createFolder','Tạo thư mục'],['uploadFiles','Tải file lên'],['uploadFolder','Tải thư mục lên']];
  const items=path?[
    ['open',folder?'Mở rộng thư mục':'Mở file'],...base,
    ['copyPath','Sao chép đường dẫn /project'],['copyRelative','Sao chép đường dẫn tương đối'],
    ['insertPath','Chèn đường dẫn vào code'],['copyPythonRead',window.ARKPathSnippetsV34?.menuLabel($('nbLang')?.value||'python',path)||'Sao chép lệnh đọc file'],
    ['rename','Đổi tên'],['delete','Xóa'],['download',folder?'Tải thư mục (.zip)':'Tải file']
  ]:base;
  const menu=$('arkTreeV14Menu');if(!menu)return;
  menu.replaceChildren();
  for(const [id,label] of items){
    const btn=document.createElement('button');btn.type='button';btn.append(arkActionIcon(id),document.createTextNode(label));
    if(id==='delete')btn.classList.add('ark-v17-danger');
    btn.addEventListener('click',()=>{menu.hidden=true;itemAction(id,path,folder);});menu.append(btn);
  }
  menu.hidden=false;
  const selected=[...tree.querySelectorAll('.ark-v14-tree-main')].find(el=>el.dataset.filepath===path);
  const bounds=selected?.getBoundingClientRect();
  const px=Number.isFinite(x)?x:(bounds?.right||32),py=Number.isFinite(y)?y:(bounds?.bottom||120);
  menu.style.setProperty('right','auto','important');menu.style.setProperty('bottom','auto','important');
  const menuW=Math.max(220,menu.offsetWidth||220),menuH=Math.max(180,menu.offsetHeight||180);
  menu.style.setProperty('left',Math.max(8,Math.min(px,innerWidth-menuW-8))+'px','important');
  menu.style.setProperty('top',Math.max(8,Math.min(py,innerHeight-menuH-8))+'px','important');
  menu.focus();
}

function arkActionIcon(name){
  const shapes={
    copyPath:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"/>',
    copyRelative:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"/>',
    copyPythonRead:'<path d="M8 9 4 12l4 3m8-6 4 3-4 3M14 5l-4 14"/>',
    insertPath:'<path d="M12 19V5m-6 6 6-6 6 6M4 20h16"/>',

    open:'<path d=\"M3 7h6l2 2h10v10H3z\"/><path d=\"M3 7V5h7\"/>',
    rename:'<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/>',
    delete:'<path d=\"M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6M10 10v7m4-7v7\"/>',
    download:'<path d=\"M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4\"/>'
  };
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');
  svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('aria-hidden','true');svg.classList.add('ark-v16-action-icon');
  svg.innerHTML=shapes[name]||shapes.open;return svg;
}
function dialogShell(title,desc,buttons,inputValue){return new Promise(resolve=>{
  const ov=document.createElement('div');ov.className='ark-v14-modal-overlay';const card=document.createElement('div');card.className='ark-v14-modal';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');const h=document.createElement('h3');h.textContent=title;const p=document.createElement('p');p.textContent=desc;card.append(h,p);
  let inp=null;if(inputValue!==undefined){inp=document.createElement('input');inp.type='text';inp.value=inputValue;inp.maxLength=240;card.append(inp);}
  const row=document.createElement('div');row.className='ark-v14-modal-actions';const focused=document.activeElement;let done=false;
  function finish(v){if(done)return;done=true;document.removeEventListener('keydown',key,true);ov.remove();try{focused?.focus?.();}catch(_){}resolve(v);}
  function key(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(null);}if(e.key==='Enter'&&inp&&document.activeElement===inp){e.preventDefault();finish(inp.value);}}
  document.addEventListener('keydown',key,true);
  for(const o of buttons){const btn=document.createElement('button');btn.type='button';btn.textContent=o.label;btn.className=o.className||'';btn.addEventListener('click',()=>finish(o.value==='input'?inp?.value:o.value));row.append(btn);}
  card.append(row);ov.append(card);document.body.append(ov);ov.addEventListener('click',e=>{if(e.target===ov)finish(null);});if(inp){inp.focus();inp.select();}else row.querySelector('button')?.focus();
});}
// Reuse exactly the same confirm/input toast that Admin uses in other modules.
// dialogShell is fallback ONLY if the current Admin build has no ARKAdminAsk.
const askText=async(title,initial)=>{
  if((window.ARKUIV71?.ask||typeof window.ARKAdminAsk==='function')){
    const v=await (window.ARKUIV71?.ask||window.ARKAdminAsk)('Nhập tên mới cho '+String(title).replace(/^Đổi tên\s*/,'')+'.',
      {input:true,def:initial,ok:'Lưu',label:title});
    return typeof v==='string'?v:null;
  }
  return dialogShell(title,'Nhập tên mới:',[{label:'Hủy',value:null},{label:'Lưu',value:'input',className:'primary'}],initial);
};
const askConfirm=async(title,desc,danger=false)=>{
  if((window.ARKUIV71?.ask||typeof window.ARKAdminAsk==='function'))return (await (window.ARKUIV71?.ask||window.ARKAdminAsk)(title+' '+desc,
    {ok:danger?'Xóa':'Xác nhận',danger,label:danger?'Xác nhận xóa':'Xác nhận'}))===true;
  return (await dialogShell(title,desc,[{label:'Hủy',value:false},
    {label:danger?'Xóa':'Xác nhận',value:true,className:danger?'danger':'primary'}]))===true;
};
async function waitChange(test){for(let i=0;i<8;i++){try{if(test())return true;}catch(_){}await new Promise(r=>setTimeout(r,80));}throw Error('Chưa xác nhận được dữ liệu thay đổi; hãy kiểm tra lại dự án.');}
function makeTree(){if($('arkTreeV14'))return;const aside=root.querySelector('.nb-explorer');if(!aside)return;
  // Do not destroy original Notebook data or tree: only replace its UI presentation.
  for(const id of ['nbTree','nbV7Tree','nbV11Tree']){const old=$(id);if(old)old.style.setProperty('display','none','important');}
  const controls=$('arkNbSelectedActionsV12');if(controls)controls.style.setProperty('display','none','important');
  const container=document.createElement('section');container.id='arkExplorerV14';const top=document.createElement('div');top.className='ark-v14-tree-bar';
  const title=document.createElement('strong');title.textContent='Tệp dự án';summary=document.createElement('small');summary.id='arkTreeV14Count';top.append(title,summary);
  filter=document.createElement('input');filter.id='arkTreeV14Filter';filter.type='search';filter.placeholder='Tìm theo tên hoặc đường dẫn…';filter.setAttribute('aria-label','Lọc file dự án');filter.addEventListener('input',()=>{search=filter.value.trim().toLocaleLowerCase('vi');render(true);});
  filename=document.createElement('div');filename.id='arkTreeV14Selection';filename.textContent='Chọn một file/thư mục';
  const actions=document.createElement('div');actions.className='ark-v14-tree-actions';
  for(const [label,type] of [['Mở','open'],['Đổi tên','rename'],['Xóa','delete'],['Tải file','download']]){const button=document.createElement('button');button.type='button';button.append(arkActionIcon(type),document.createTextNode(label));button.addEventListener('click',()=>{if(!activePath){toast('Chọn file hoặc thư mục trước.','warn');return;}itemAction(type,activePath,activeFolder);});actions.append(button);}
  tree=document.createElement('div');tree.id='arkTreeV14';tree.setAttribute('role','tree');const menu=document.createElement('div');menu.id='arkTreeV14Menu';menu.hidden=true;menu.tabIndex=-1;document.body.append(menu);
  document.addEventListener('click',event=>{if(!menu.contains(event.target)&&!event.target.closest('.ark-v14-tree-more'))menu.hidden=true;});
  // Right-click or click blank Explorer space opens project-root operations.
  tree.addEventListener('contextmenu',event=>{
    if(event.target.closest('.ark-v14-tree-row'))return;
    event.preventDefault();event.stopPropagation();selection('',false);openActions('',true,event.clientX,event.clientY);
  });
  tree.addEventListener('click',event=>{
    if(event.target===tree||event.target.closest('.ark-v14-tree-empty')){
      event.stopPropagation();selection('',false);openActions('',true,event.clientX,event.clientY);
    }
  });
  // Fast actions for the folder/project currently selected; always visible.
  const quick=document.createElement('div');quick.id='arkTreeV17Quick';
  for(const [label,type] of [['+ File','createFile'],['+ Thư mục','createFolder'],['Tải file','uploadFiles'],['Tải thư mục','uploadFolder']]){
    const btn=document.createElement('button');btn.type='button';btn.append(arkActionIcon(type),document.createTextNode(label));
    btn.addEventListener('click',()=>itemAction(type,activePath,activeFolder));quick.append(btn);
  }
  container.append(top,filter,filename,quick,actions,tree);const previous=aside.querySelector('#nbV11Tree,#nbV7Tree,#nbTree');if(previous)previous.before(container);else aside.prepend(container);
  // Previous versions bind a mutation observer to the hidden tree; do not mutate it ourselves.
  document.addEventListener('ark-nb-v7-changed',()=>render());$('nbProject')?.addEventListener('change',()=>{activePath='';render(true);setTimeout(()=>render(true),200);});
  for(const id of ['nbNewFile','nbNewFolder','nbUpload','nbUploadDir','nbRemove','nbRenameProject','nbDeleteProject'])$(id)?.addEventListener('click',()=>setTimeout(()=>render(true),240));
  tree.addEventListener('dragover',e=>{e.preventDefault();});tree.addEventListener('drop',async e=>{e.preventDefault();const uploads=[...e.dataTransfer.files||[]];if(!uploads.length)return;try{const result=await bridge().add(uploads,'');if(Number(result)>0){toast('Đã thêm '+result+' file vào dự án.','ok');audit('notebook.upload',{kind:'file',files:result});render(true);}else toast('Không có file nào được thêm.','info');}catch(err){toast('Tải file thất bại: '+String(err.message||err),'err');}});
  setInterval(()=>{if(root.isConnected&&!root.hidden&&root.getClientRects().length)render();},2500);
  render(true);
}
/* ARK_INLINE_REMOVED_V40 */
function setupInline(){const host=$('arkInlineHostV14');if(host)host.remove();root.classList.remove('ark-v14-compiler-open');}
function setupLanguageGuard(){if(window.ARKProjectRuntimeV94)return;const lang=$('nbLang');if(!lang||lang.dataset.arkGuardV14==='1')return;lang.dataset.arkGuardV14='1';let previous=lang.value,locked=false,lastUserIntent=0;
  const update=()=>{previous=lang.value;};lang.addEventListener('focus',update,true);lang.addEventListener('pointerdown',e=>{if(e.isTrusted)lastUserIntent=Date.now();update();},true);lang.addEventListener('keydown',e=>{if(e.isTrusted)lastUserIntent=Date.now();if(['ArrowUp','ArrowDown','Home','End','Enter',' '].includes(e.key))previous=lang.value;},true);
  lang.addEventListener('change',async e=>{if(locked){previous=lang.value;return;}if(!e.isTrusted&&Date.now()-lastUserIntent>3000){previous=lang.value;return;}const target=lang.value,old=previous;if(target===old)return;
    let files;try{files=read().files||[];}catch(err){toast(String(err.message||err),'warn');return;}
    if(!files.length){previous=target;return;}
    e.preventDefault();e.stopImmediatePropagation();lang.value=old;
    const n=files.length;const choice=await dialogShell('Đổi ngôn ngữ sang '+target,
      `Dự án có ${n} file. Xóa file & chuyển là thao tác không thể hoàn tác. Có thể xuất ZIP trước. Hủy/Giữ nguyên không xóa dữ liệu.`,[
        {label:'Hủy',value:'cancel'},{label:'Giữ nguyên file',value:'keep',className:'primary'},
        {label:'Xuất ZIP rồi chuyển',value:'export'},{label:'Xóa file & chuyển (không hoàn tác)',value:'delete',className:'danger'}]);
    if(!choice||choice==='cancel'){return;}
    if(choice==='export'){
      const b=$('nbExportProject');if(!b){toast('Không tìm thấy nút xuất ZIP. Giữ nguyên ngôn ngữ và file.','err');return;}
      b.click();toast('Đã gửi yêu cầu xuất ZIP. Hãy kiểm tra file tải xuống trước khi xóa dữ liệu.','info');audit('notebook.download',{kind:'project'});
    }
    if(choice==='delete'){
      try{
        const b=bridge();

        if(typeof b?.resetForLanguage!=='function'){
          throw Error('Notebook chưa nạp resetForLanguage V33.');
        }

        b.resetForLanguage(target);
        previous=target;
        render(true);

        audit('notebook.delete',{
          kind:'project',
          files:n
        });

        audit('notebook.change_language',{
          kind:'language'
        });

        toast('Đã thay '+n+' file bằng cấu trúc '+target+'.','ok');
      }catch(err){
        lang.value=old;
        toast('Chưa thay đổi dữ liệu: '+String(err.message||err),'err');
      }
      return;
    }

    locked=true;
    try{
      lang.value=target;
      previous=target;
      lang.dispatchEvent(new Event('change',{bubbles:true}));
      audit('notebook.change_language',{kind:'language'});
    }finally{
      locked=false;
    }
  },true);
}
function boot(){if(window.ARKNotebookV14)return;if(!root.querySelector('.nb-main'))return;
  root.classList.add('ark-v14');setupInline();makeTree();setupLanguageGuard();
  window.ARKNotebookV14=Object.freeze({version:'V14',refresh:()=>render(true),openBrowser:()=>window.ARKBrowserLocalV10?.launch?.(false)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* ARK_PATH_LANG_MENU_V34 */
