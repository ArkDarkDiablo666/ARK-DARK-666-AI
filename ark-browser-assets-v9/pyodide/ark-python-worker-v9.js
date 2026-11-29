/* ARK32_PY_FS_RETURN: Pyodide guest worker. Reconciles text files with Browser Compiler after execution. */
let runtime=null;
self.onmessage=async e=>{
 const {id,files,entry,check}=e.data;
 try{
  if(!runtime){importScripts('/ark-browser-assets-v9/pyodide/pyodide.js');runtime=await loadPyodide({indexURL:'/ark-browser-assets-v9/pyodide/'});}
  const lines=[];runtime.setStdout({batched:s=>lines.push(s)});runtime.setStderr({batched:s=>lines.push(s)});
  try{runtime.FS.mkdir('/project');}catch{}
  for(const [path,code] of Object.entries(files||{})){
    if(typeof code!=='string'||!path||path.startsWith('/')||path.includes('\\')||path.split('/').some(s=>!s||s==='.'||s==='..'))continue;
    const parts=path.split('/');let dir='/project';
    for(const p of parts.slice(0,-1)){dir+='/'+p;try{runtime.FS.mkdir(dir);}catch{}}
    runtime.FS.writeFile('/project/'+path,code,{encoding:'utf8'});
  }
  const source=files[entry];if(typeof source!=='string')throw Error('Chưa chọn file Python');
  await runtime.runPythonAsync('import os\nos.chdir("/project")');
  if(check)await runtime.runPythonAsync('import ast\nast.parse('+JSON.stringify(source)+')');
  else await runtime.runPythonAsync(source);
  const updated={};
  if(!check){
    const decoder=new TextDecoder('utf-8',{fatal:true});
    function scan(dir,relative=''){
      for(const name of runtime.FS.readdir(dir)){
        if(name==='.'||name==='..'||name==='__pycache__')continue;
        const rel=relative?relative+'/'+name:name,abs=dir+'/'+name;
        if(rel.split('/').some(s=>s==='.'||s==='..'))continue;
        const st=runtime.FS.stat(abs);
        if(runtime.FS.isDir(st.mode)){scan(abs,rel);continue;}
        if(!runtime.FS.isFile(st.mode))continue;
        try{
          const bytes=runtime.FS.readFile(abs);if(bytes.includes(0))continue;
          const text=decoder.decode(bytes);
          if(!Object.prototype.hasOwnProperty.call(files,rel)||files[rel]!==text)updated[rel]=text;
        }catch{/* binary or unreadable file: leave it within isolated runtime */}
      }
    }
    scan('/project');
  }
  self.postMessage({id,ok:true,output:lines.join('\n')||(check?'Cú pháp Python hợp lệ':'(Không có đầu ra)'),updated});
 }catch(err){self.postMessage({id,ok:false,error:String(err?.stack||err)});}
};
