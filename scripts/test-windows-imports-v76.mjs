// Kiểm tra đối số import() thật trong suite data; không cần máy Windows hoặc network.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const source=await readFile(new URL('./data_v74_test.mjs',import.meta.url),'utf8');
const imports=[...source.matchAll(/\bawait\s+import\(([^;\n]+)\)/g)].map(match=>match[1]);
const packages=['hyparquet','hyparquet-compressors'];
const windowsPath='F:\\ARK AI tiếng Việt #100%\\mô-đun #%.mjs';
const directory=await mkdtemp(join(tmpdir(),'ark-v76 tiếng Việt #100%-'));
let checks=0;
try{
 // Tái hiện đúng loại lỗi log Windows trước khi kiểm tra cách sửa.
 await assert.rejects(()=>import(windowsPath),error=>error.code==='ERR_UNSUPPORTED_ESM_URL_SCHEME'&&/f:/i.test(error.message));
 checks++;
 const nativePath=join(directory,'mô-đun #100%.mjs'),expected='Nạp đúng tệp: khoảng trắng, tiếng Việt, # và %';
 await writeFile(nativePath,'export const marker='+JSON.stringify(expected)+';\n','utf8');
 for(const name of packages){
  const argumentsFound=imports.filter(argument=>argument.includes("require.resolve('"+name+"')"));
  assert.equal(argumentsFound.length,1,'Phải kiểm tra đúng một import() của '+name+' trong suite data.');
  // Chạy chính biểu thức của source, vì chỉ kiểm tra pathToFileURL riêng lẻ sẽ bỏ lọt hồi quy.
  const evaluate=new Function('require','pathToFileURL','return ('+argumentsFound[0]+');');
  const requireFor=path=>({resolve(specifier){assert.equal(specifier,name);return path;}});
  const windowsURL=new URL(evaluate(requireFor(windowsPath),path=>pathToFileURL(path,{windows:true})));
  assert.equal(windowsURL.protocol,'file:');
  assert.match(windowsURL.href,/^file:\/\/\/F:\//);
  assert.equal(windowsURL.hash,'');assert.equal(windowsURL.search,'');
  assert.ok(windowsURL.href.includes('%20')&&windowsURL.href.includes('%23')&&windowsURL.href.includes('%25'));
  assert.equal(fileURLToPath(windowsURL,{windows:true}),windowsPath);
  checks++;
  const nativeURL=evaluate(requireFor(nativePath),pathToFileURL);
  assert.equal(fileURLToPath(nativeURL),nativePath);
  assert.equal((await import(nativeURL)).marker,expected);
  checks++;
  console.log('PASS '+name+': đường dẫn ổ Windows và import thật từ đường dẫn có dấu/ký tự đặc biệt.');
 }
 console.log(`OK ${checks}/${checks} kiểm tra Windows ESM V76. URL Windows được mô phỏng; import file thật chạy trên hệ điều hành hiện tại.`);
}finally{
 await rm(directory,{recursive:true,force:true});
}
