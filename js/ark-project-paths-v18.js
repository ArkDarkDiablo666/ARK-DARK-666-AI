/* ARK_PROJECT_PATHS_V18_20261117 — file path actions, same-origin browser compiler. */
(()=>{
  'use strict';
  if(window.ARKProjectPathsV18)return;
  const $=id=>document.getElementById(id);
  const ROOT='/project/'; // Pyodide V9 mounts text project files here.
  const toast=(message,type='info')=>{
    if(typeof window.ARKToastSyncV33?.notify==='function')window.ARKToastSyncV33.notify(message,type,'ark-paths-v18:'+type+':'+message);
    else if(typeof window.ARKAdminToast==='function')window.ARKAdminToast(message,type);
    else console[type==='err'?'error':'info']('[ARK PATHS]',message);
  };
  function clean(path){
    const parts=String(path||'').replace(/\\/g,'/').split('/');
    if(!parts.length||parts.some(s=>!s||s==='.'||s==='..'||/\x00/.test(s)))throw Error('Đường dẫn file/thư mục không hợp lệ.');
    return parts.join('/');
  }
  function virtualPath(path){return ROOT+clean(path);}
  function relativeTo(current,target){
    const from=String(current||'').split('/').slice(0,-1),to=clean(target).split('/');
    while(from.length&&to.length&&from[0]===to[0]){from.shift();to.shift();}
    return './'+[...from.map(()=> '..'),...to].join('/');
  }
  function pythonCode(path,folder){
    const name=virtualPath(path),q=JSON.stringify(name),suffix=path.split('.').pop().toLowerCase();
    if(folder)return `from pathlib import Path\nfolder = Path(${q})`;
    if(suffix==='csv')return `import csv\nwith open(${q}, newline="", encoding="utf-8") as f:\n    rows = list(csv.DictReader(f))`;
    if(suffix==='json')return `import json\nwith open(${q}, encoding='utf-8') as f:\n    data = json.load(f)`;
    if(suffix==='txt'||suffix==='md'||suffix==='html'||suffix==='css'||suffix==='js'||suffix==='py'||suffix==='ts')
      return `with open(${q}, encoding='utf-8') as f:\n    text = f.read()`;
    return `# Chỉ dùng được khi runtime đã mount file thực tế.\nfile_path = ${q}`;
  }
  async function clipboard(text){
    if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);return;}catch(_){}}
    const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;left:-9999px;top:-9999px';
    document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();
    if(!ok)throw Error('Trình duyệt không cho sao chép. Hãy dùng HTTPS và cấp quyền Clipboard.');
  }
  function insertAtCursor(text){
    const area=$('nbCode');if(!(area instanceof HTMLTextAreaElement))throw Error('Không tìm thấy vùng soạn thảo Notebook.');
    const start=area.selectionStart,end=area.selectionEnd;
    const insert=String(text);
    area.focus();area.setRangeText(insert,start,end,'end');
    area.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  }
  async function act(kind,path,folder=false){
    try{
      const p=clean(path),abs=virtualPath(p);
      const bridge=window.ARKNotebookBridgeV7;
      const source=bridge?.get?.(false);
      const target=(source?.files||[]).find(x=>String(x.path||'')===p);
      const exists=folder ? !!(source?.folders||[]).includes(p)||(source?.files||[]).some(x=>String(x.path||'').startsWith(p+'/'))
        : !!target;
      if(!exists)throw Error('Không tìm thấy '+(folder?'thư mục':'file')+' trong dự án: '+p);
      if(target?.binary && kind!=='copyRelative'){
        toast('V9 chưa chuyển file nhị phân vào filesystem Python. Đường dẫn /project/ cho file này chưa đọc được; hãy dùng file văn bản CSV/JSON/TXT hoặc nâng cấp mount binary.','warn');
      }
      if(kind==='copyPath'){
        await clipboard(abs);toast('Đã sao chép đường dẫn ảo: '+abs,'ok');
      }else if(kind==='copyRelative'){
        await clipboard(p);toast('Đã sao chép đường dẫn tương đối: '+p,'ok');
      }else if(kind==='copyPythonRead'){
        const kit=window.ARKPathSnippetsV34;
        if(!kit)
          throw Error('Chưa nạp bộ lệnh đọc file V34');
        const mode=kit.lang(
          $('nbLang')?.value||'python',p
        );
        await clipboard(kit.code(mode,p,folder));
        toast(
          'Đã sao chép lệnh đọc · '+kit.title(mode),
          'ok'
        );
      }else if(kind==='insertPath'){
        const lang=String($('nbLang')?.value||'').toLowerCase();
        const currentFile=source?.selection?.type==='file'?source.selection.id:'';
        if(!window.ARKPathSnippetsV34)
          throw Error('Chưa nạp bộ lệnh đọc file V34');
        insertAtCursor(
          window.ARKPathSnippetsV34.literal(
            lang,p,currentFile
          )
        );
        toast('Đã chèn đường dẫn vào editor.','ok');
      }else throw Error('Thao tác không được hỗ trợ: '+kind);
      document.dispatchEvent(new CustomEvent('ark-notebook-path-action',{detail:{kind,folder}}));
    }catch(e){toast('Đường dẫn: '+String(e.message||e),'err');}
  }
  function attachHelp(){
    if(!$('arkNotebookV2')||$('arkPathHelpV18'))return;
    const host=document.querySelector('#arkExplorerV14')||$('nbTree')?.parentElement;
    if(!host)return;
    const tip=document.createElement('div');tip.id='arkPathHelpV18';
    const head=document.createElement('span');head.textContent='Đường dẫn runtime: /project/';
    const hint=document.createElement('small');hint.textContent='Chọn file → ⋯ → Sao chép đường dẫn / Chèn vào code. Python trong Browser Compiler V9 đọc file văn bản qua /project/.';
    tip.append(head,hint);host.append(tip);
  }
  document.addEventListener('DOMContentLoaded',attachHelp,{once:true});
  if(document.readyState!=='loading')attachHelp();
  window.ARKProjectPathsV18=Object.freeze({act,virtualPath,pythonCode});
})();

/* ARK_PATH_LANG_MENU_V34 */
