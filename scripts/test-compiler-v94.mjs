import assert from 'node:assert/strict';
import {prepareFiles,selectRuntime,validPath,languageList} from '../lib/compiler-project-v94.js';
const rt=[{language:'c++',version:'10.2.0',aliases:['cpp']},{language:'csharp',version:'6.12.0',aliases:['cs']},{language:'csharp.net',version:'8.0.0',aliases:[]}];
assert.equal(selectRuntime('cpp',rt).language,'c++');assert.equal(selectRuntime('csharp.net',rt).version,'8.0.0');assert.equal(selectRuntime('cpp',rt,'1.0.0'),null);
assert(languageList.includes('zig')&&languageList.includes('fortran')&&languageList.includes('powershell'));
for(const p of ['../x','x/../../secret','/etc/passwd','-arg','src/-arg','a\\b','.env','x/.env.local','private.key','.git/config','x\0y'])assert(!validPath(p),p);
const src=[{name:'src/main.cpp',content:'#include "sum.hpp"\nint main(){return sum(1,2)!=3;}'},{name:'src/sum.cpp',content:'#include "sum.hpp"\nint sum(int a,int b){return a+b;}'},{name:'src/sum.hpp',content:'int sum(int,int);'},{name:'config.json',content:'{"x":1}'}];
const cpp=prepareFiles('cpp',src,'src/main.cpp',true);assert.equal(cpp.filter(f=>f.encoding==='utf8').length,2);assert(cpp[0].content.includes('src/main.cpp'));assert.equal(Buffer.from(cpp.find(f=>f.name==='src/sum.hpp').content,'base64').toString(),src[2].content);
const flat=prepareFiles('cpp',[{name:'main.cpp',content:'int main(){}'},{name:'x.cpp',content:'int x=1;'},{name:'x.h',content:'extern int x;'}],'main.cpp',true);assert.deepEqual(flat.filter(f=>f.encoding==='utf8').map(f=>f.name),['main.cpp','x.cpp']);
const cs=prepareFiles('csharp',[{name:'src/Program.cs',content:'class Program { static void Main(){} }'},{name:'src/Helper.cs',content:'class Helper {}'},{name:'readme.md',content:'demo'}],'src/Program.cs',true);assert.deepEqual(cs.filter(f=>f.encoding==='utf8').map(f=>f.name),['Program.cs','Helper.cs']);
assert.throws(()=>prepareFiles('python',[{name:'main.py',content:''},{name:'main.py/x',content:''}],'main.py'));assert.throws(()=>prepareFiles('python',[{name:'main.py',content:''},{name:'.env',content:'x'}],'main.py'));assert.throws(()=>prepareFiles('python',[{name:'a.py',content:''},{name:'a.py',content:''}],'a.py'));
const py=prepareFiles('python',[{name:'src/main.py',content:'import lib'},{name:'src/lib.py',content:'x=1'}],'src/main.py',true);assert.equal(py[0].name,'src/main.py');assert.equal(Buffer.from(py[1].content,'base64').toString(),'x=1');
console.log('PASS V94: runtime aliases/version, source/data separation, nested C++, C#, Python, path validation.');

// Compile the exact prepared project files with native GCC if available. Only trusted fixtures.
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
for(const [lang,compiler,fixture,main] of [
 ['cpp','g++',src,'src/main.cpp'],
 ['c','gcc',[{name:'src/main.c',content:'#include "sum.h"\nint main(void){return sum(3,4)!=7;}'},{name:'src/sum.c',content:'int sum(int a,int b){return a+b;}'},{name:'src/sum.h',content:'int sum(int,int);'}],'src/main.c']
]){if(spawnSync(compiler,['--version']).error){console.log('SKIP native '+compiler+': not installed');continue;}
 const dir=mkdtempSync(join(tmpdir(),'ark94-fixture-'));try{const files=prepareFiles(lang,fixture,main,true);for(const f of files){const path=join(dir,f.name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,Buffer.from(f.content,f.encoding));}const output=join(dir,process.platform==='win32'?'fixture.exe':'fixture');const build=spawnSync(compiler,[...files.filter(f=>f.encoding==='utf8').map(f=>f.name),'-o',output],{cwd:dir,encoding:'utf8',timeout:15000});assert.equal(build.status,0,build.stderr);assert.equal(spawnSync(output,[],{cwd:dir,timeout:3000}).status,0);console.log('PASS native '+compiler+' multi-file fixture');}finally{rmSync(dir,{recursive:true,force:true});}}

// Actual Pages handler, mock only D1 session rows and remote runner transport.
import {onRequestGet,onRequestPost} from '../functions/api/admin/notebook-run.js';
let calls=[],locked=false;
const env={ADMIN_EMAILS:'admin@example.com',ARK_CODE_RUNNER_URL:'https://runner.example.com',ARK_CODE_RUNNER_TOKEN:'test-only-token',DB:{prepare(sql){return {bind(){return {async first(){return sql.includes('ark_admin_sessions')?{email:'admin@example.com',sub:'test',expires_at:Date.now()+600000}:{locked:locked?1:0};}};}};}}};
const origin='https://ark.example.com',path=origin+'/api/admin/notebook-run',cookie='__Host-ark_admin_sid='+'a'.repeat(64);
const oldFetch=globalThis.fetch;
try{globalThis.fetch=async(url,init)=>{calls.push({url,init});if(url.endsWith('/runtimes'))return Response.json(rt);if(url.endsWith('/execute'))return Response.json({language:'c++',version:'10.2.0',compile:{output:'',code:0},run:{output:'3',code:0}});throw Error('unexpected URL');};
 const get=await onRequestGet({env,request:new Request(path,{headers:{cookie}})});assert.equal(get.status,200);assert((await get.json()).available.includes('cpp'));
 const post=async(data,opts={})=>onRequestPost({env,request:new Request(path,{method:'POST',headers:{'content-type':'application/json','x-ark-notebook':'1',origin,cookie,...opts},body:JSON.stringify({language:'cpp',main:'src/main.cpp',stdin:'',files:src,project:true,...data})})});
 const a=await post({});assert.equal(a.status,200);assert.equal((await a.json()).run.output,'3');const req=JSON.parse(calls.find(x=>x.url.endsWith('/execute')).init.body);assert.equal(req.files[0].encoding,'utf8');assert.equal(req.language,'c++');
 const count=calls.filter(x=>x.url.endsWith('/execute')).length;
 assert.equal((await post({check:true})).status,501);assert.equal((await post({version:'99.0'})).status,422);assert.equal((await post({},{origin:'https://evil.example'})).status,403);assert.equal((await post({},{cookie:''})).status,403);locked=true;assert.equal((await post({})).status,403);assert.equal(calls.filter(x=>x.url.endsWith('/execute')).length,count);console.log('PASS Pages adapter: real auth/route, mock Piston, version, locked admin, origin, no execution for check.');
}finally{globalThis.fetch=oldFetch;}
