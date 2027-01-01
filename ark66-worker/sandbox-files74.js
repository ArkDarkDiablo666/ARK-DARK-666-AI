import {Files} from '@cloudflare/sandbox';

// Dùng cùng Container và quyền user với Sandbox V67; không tạo bản sao lưu.
const MAX_READ=48000, MAX_ENTRIES=200, MAX_DEPTH=5;
const options=()=>({cwd:'/work',user:'1000:1000',signal:AbortSignal.timeout(25000)});

export function filePath74(value){
  if(typeof value!=='string'||value.length>140||!value||!value.split('/').every(x=>/^[a-zA-Z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..'))
    throw Error('Đường dẫn tương đối không hợp lệ.');
  return value;
}

export async function hasFileHelper74(container){
  const p=await container.exec(['test','-x','/usr/local/bin/sandbox-shim'],{signal:AbortSignal.timeout(5000)});
  return (await p.output()).exitCode===0;
}

export async function sandboxFiles74(container,operation,path,content,FilesClass=Files){
  const files=new FilesClass(container),opt=options();
  if(operation==='list')return listFiles74(files,opt);
  const safe=filePath74(path);
  if(operation==='write'){
    if(typeof content!=='string'||content.length>60000)throw Error('Nội dung tối đa 60.000 ký tự.');
    const parent=safe.split('/').slice(0,-1).join('/');
    if(parent)await files.mkdir(parent,{...opt,recursive:true});
    await files.writeFile(safe,content,opt);
    return {exitCode:0,output:'',stderr:'',fileEngine:'cloudflare-files'};
  }
  if(operation!=='read')throw Error('Thao tác file chưa hỗ trợ.');
  const stat=await files.stat(safe,opt);
  if(stat.type!=='file'||BigInt(stat.size)>BigInt(MAX_READ))throw Error('Chỉ đọc file văn bản tối đa 48.000 byte.');
  const response=await files.readFile(safe,opt);
  const output=await readText74(response,MAX_READ);
  return {exitCode:0,output,stderr:'',fileEngine:'cloudflare-files'};
}

async function readText74(response,max){
  if(!response.body)return '';
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0,text='';
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>max)throw Error('File vượt giới hạn đọc.');
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    if(text.includes('\0'))throw Error('Chỉ đọc file văn bản UTF-8.');
    return text;
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}

async function listFiles74(files,opt){
  const found=[],queue=[{path:'.',depth:0}];
  while(queue.length&&found.length<MAX_ENTRIES){
    const current=queue.shift();
    const entries=await files.readDirectory(current.path,opt);
    for(const entry of entries){
      if(found.length>=MAX_ENTRIES)break;
      // Không đi theo symlink; giữ danh sách trong phạm vi workspace hiện tại.
      if(typeof entry.name!=='string'||entry.name.includes('/')||entry.name==='.'||entry.name==='..')continue;
      const path=current.path==='.'?entry.name:current.path+'/'+entry.name;
      if(entry.type==='file')found.push('./'+path);
      else if(entry.type==='directory'&&current.depth+1<MAX_DEPTH&&queue.length<MAX_ENTRIES)
        queue.push({path,depth:current.depth+1});
    }
  }
  return {exitCode:0,output:found.join('\n'),stderr:'',fileEngine:'cloudflare-files',limited:found.length>=MAX_ENTRIES||queue.length>0};
}
