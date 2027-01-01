import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../js/ark-notebook-v2.js',import.meta.url),'utf8');
const runtime=readFileSync(new URL('../js/ark-project-runtime-v94.js',import.meta.url),'utf8');
const slice=(a,b)=>{const i=code.indexOf(a),j=code.indexOf(b,i+1);assert(i>=0&&j>i,a);return code.slice(i,j)};
const els={nbLang:{value:'python'},nbNewFileLang98:{value:''}};
const ctx=vm.createContext({TextEncoder,TextDecoder,console,Blob,Event:class{constructor(type){this.type=type}},window:{},document:{getElementById:id=>els[id],dispatchEvent(){}},els});
vm.runInContext(runtime,ctx);
vm.runInContext(`const $=id=>els[id];\n${slice('const EXT=','const esc=')}\n${slice('const langOf=','const DEFAULT =')}\n${slice('const fileLang94=','const readonlyActions=')}\n${slice('const ARK_TEMPLATES =','const IDB_NAME=')}\nlet project,selection,busy=false,notices=[],answer=true,confirmMessage='',onAsk=null,editorText='',saves=0;
const rev=p=>p.revision;const notify=(m,k)=>notices.push([m,k]);
function saveEditor(){if(selection?.type==='file'){const f=project.files.find(f=>f.path===selection.id);if(f&&!f.binary)f.content=editorText;}}
function editActive(type,id){saveEditor();selection={type,id};const f=project.files.find(f=>f.path===id);editorText=f?.content||'';selectLang(fileLang94(f));}
function selectLang(v){els.nbLang.value=v;}function modeFor(){}function markDirty(){project.revision++}function renderTree(){}async function saveNow(){saves++}
async function nbConfirm33(m){confirmMessage=m;if(onAsk)onAsk();return answer===true;}
window.ARKAdminAsk=async()=>{if(onAsk)onAsk();return answer};
function reset(){project={id:'p',revision:1,folders:['src','css'],files:[{path:'main.py',content:'original'},{path:'src/extra.py',content:'extra'},{path:'css/style.css',content:'style'},{path:'app.js',content:'js'},{path:'requirements.txt',content:'numpy'},{path:'asset.png',binary:true},{path:'README.md',content:'notes'}],cells:[],ark94Entry:'main.py'};selection={type:'file',id:'main.py'};editorText='edited python';notices=[];answer=true;onAsk=null;els.nbNewFileLang98.value='';selectLang('python');saves=0;}
reset();`,ctx);
const exec=s=>vm.runInContext(s,ctx);const state=()=>JSON.parse(exec('JSON.stringify({project,selection,notices,confirmMessage,saves,language:els.nbLang.value})'));
await exec("answer=false;scaffoldLanguage('java')");let s=state();assert.equal(s.project.files.length,7);assert.equal(s.language,'python');assert.equal(s.saves,0);assert.match(s.confirmMessage,/main\.py/);assert.match(s.confirmMessage,/src\/extra\.py/);assert(!s.confirmMessage.includes('app.js'));assert.equal(s.project.files[0].content,'edited python');
await exec("answer=true;scaffoldLanguage('java')");s=state();assert.deepEqual(s.project.files.map(x=>x.path).sort(),['README.md','app.js','asset.png','css/style.css','requirements.txt','src/Main.java'].sort());assert.equal(s.selection.id,'src/Main.java');assert.equal(s.project.ark94Entry,'');assert.equal(s.saves,1);assert.match(s.project.files.find(x=>x.path==='src/Main.java').content,/public class Main/);
exec('reset()');await exec("onAsk=()=>{project.revision++};scaffoldLanguage('java')");assert.equal(state().project.files.length,7);assert.equal(state().notices.at(-1)[1],'err');
exec('reset()');await exec("onAsk=()=>{editorText='changed during confirmation'};scaffoldLanguage('java')");assert.equal(state().project.files.length,7);assert.equal(state().notices.at(-1)[1],'err');
exec('reset()');await exec("project.files.push({path:'src/Main.java',binary:true});scaffoldLanguage('java')");assert.equal(state().project.files.length,8);assert.equal(state().saves,0);
exec('reset()');await exec("els.nbNewFileLang98.value='cpp';answer='math';createFile98('src')");s=state();assert(s.project.files.some(x=>x.path==='src/math.cpp'));assert.equal(s.selection.id,'main.py');assert.equal(s.language,'python');assert.equal(s.project.files.find(x=>x.path==='main.py').content,'edited python');assert.equal(s.saves,1);
await exec("els.nbNewFileLang98.value='html';answer='page.html';createFile98() ");assert(state().project.files.some(x=>x.path==='page.html'));assert.equal(state().selection.id,'main.py');
await exec("answer='main.py';createFile98() ");assert.equal(state().notices.at(-1)[1],'err');
await exec("answer='../bad.js';createFile98() ");assert.equal(state().notices.at(-1)[1],'err');
await exec("answer=null;createFile98() ");assert.equal(state().notices.at(-1)[1],'info');
exec("reset();project.files.push({path:'Program.cs',content:'code',language:'csharp'});selection.id='Program.cs';editorText='class Program{}'");await exec("scaffoldLanguage('csharp.net')");assert(state().project.files.some(x=>x.path==='main.py'));assert.equal(state().project.files.find(x=>x.path==='Program.cs').language,'csharp.net');
assert(!code.includes("o.textContent+=' · trình duyệt'"));assert(!code.includes("o.textContent+=' · cần runner'"));
const admin=readFileSync(new URL('../admin.html',import.meta.url),'utf8');assert(admin.includes('id="nbNewFileLang98"'));assert(/js\/ark-notebook-v2\.js(?:\?v=[^"]+)?"/.test(admin));
for(const p of ['ark-notebook-layout-v20.js','ark-notebook-inline-v14.js'])assert(readFileSync(new URL('../js/'+p,import.meta.url),'utf8').includes('b.createFile98'));
// V99: drive the production mutation helpers using a controllable storage promise.
exec(`reset();let finishes99=[],pendingStore99=null;window.ARKUIV71={ask:async()=>answer,notify:(message,kind)=>{finishes99.push(['begin',message,kind]);return {finish:(message,kind)=>finishes99.push(['finish',message,kind])}}};window.ARKAdminAsk=async()=>{throw Error('Unexpected legacy dialog')};saveNow=()=>new Promise((resolve,reject)=>{pendingStore99={resolve,reject}});answer='new.cpp';els.nbNewFileLang98.value='cpp';`);
let operation99=exec('createFile98()');await new Promise(resolve=>setImmediate(resolve));
assert.equal(exec('els.nbLang.disabled'),true);assert.equal(exec('els.nbNewFileLang98.disabled'),true);
assert.equal(exec("finishes99.filter(x=>x[0]==='finish').length"),0);
exec("pendingStore99.reject(Error('QuotaExceededError'))");assert.equal(await operation99,false);
assert.equal(exec('els.nbLang.disabled'),false);assert.equal(exec("finishes99.at(-1)[2]"),'err');assert.equal(exec("finishes99.some(x=>x[2]==='ok')"),false);
exec("reset();finishes99=[];answer='module.cpp';els.nbNewFileLang98.value='cpp'");operation99=exec('createFile98()');await new Promise(resolve=>setImmediate(resolve));exec('pendingStore99.resolve()');assert.equal(await operation99,'module.cpp');assert.equal(exec("finishes99.at(-1)[2]"),'ok');assert.equal(exec("finishes99.filter(x=>x[0]==='finish').length"),1);
exec("reset();finishes99=[];answer=null");assert.equal(await exec('createFile98()'),false);assert.equal(exec('finishes99.length'),0);assert.equal(state().notices.at(-1)[1],'info');
const legacyToast=readFileSync(new URL('../js/ark-notebook-toast-v13.js',import.meta.url),'utf8');assert(!legacyToast.includes('addEventListener'));assert(!legacyToast.includes('setTimeout'));
const css20=readFileSync(new URL('../css/ark-notebook-layout-v20.css',import.meta.url),'utf8');assert(!css20.includes('#toasts'));
console.log('PASS V99: shared confirmation, controls locked during save, one terminal toast, canceled creation, storage failure never reports success, legacy inferred toast retired.');
console.log('PASS V98 compiler: confirmed scoped delete, cancel, stale confirmation, collision, mixed-language creation, alias switch, clean language labels and shared UI routing (VM).');
