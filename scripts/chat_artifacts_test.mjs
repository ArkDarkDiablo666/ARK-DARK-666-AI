// Kiểm thử bằng Node VM; Python xác minh độc lập dữ liệu ZIP/DOCX tạo ra.
// Chạy: node scripts/chat_artifacts_test.mjs --output /absolute/test-output
import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const option = process.argv.indexOf('--output');
const output = option >= 0 ? resolve(process.argv[option + 1] || '') : null;
if (option >= 0 && !process.argv[option + 1]) throw Error('--output requires a directory');
if (output) await mkdir(output, {recursive:true});

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGOUiNrCQApgIkn1qAZaaQAACOYBOI22wZ8AAAAASUVORK5CYII=';
const png = new Uint8Array(Buffer.from(PNG_BASE64, 'base64'));
const imageBlob = new Blob([png], {type:'image/png'});
const binaryPayload = new Uint8Array(Array.from({length:1024}, (_,i) => i % 256));
const codeText = 'console.log("Quản lý sản phẩm — Bado Retail");\n';
const fixtureText = '# Bado Retail\n\n**Quản lý sản phẩm** & doanh thu — tiếng Việt.\n\nMã SP-001: 150.000₫; tồn kho 42.\n\n```js src/ứng_dụng.js\n' + codeText + '```';
const fixture = () => ({role:'assistant',text:fixtureText,model:'mock-text',artifacts:[{id:'fixture-image',kind:'image',name:'anh.png',model:'mock-image',mime:'image/png'}]});

class Element {
  constructor(tag) { this.tagName=tag.toUpperCase(); this.children=[]; this.parentNode=null; this.textContent=''; this.attributes={}; this.listeners=new Map(); this.disabled=false; this.connected=false; }
  get isConnected() { return this.connected || !!this.parentNode?.isConnected; }
  append(...items) { for (const item of items) { this.children.push(item); if(item && typeof item==='object') item.parentNode=this; } }
  setAttribute(name, value) { this.attributes[name]=String(value); }
  addEventListener(name, callback) { if(!this.listeners.has(name))this.listeners.set(name,[]); this.listeners.get(name).push(callback); }
  replaceWith(next) { const parent=this.parentNode; assert.ok(parent,'replacement requires parent'); const index=parent.children.indexOf(this); assert.ok(index>=0); parent.children[index]=next; next.parentNode=parent; this.parentNode=null; }
  remove() { if(this.parentNode){const p=this.parentNode;p.children=p.children.filter(x=>x!==this);this.parentNode=null;} }
  click() { for(const fn of this.listeners.get('click')||[])fn({target:this}); }
  descendants() { return [this,...this.children.flatMap(x=>x instanceof Element?x.descendants():[])]; }
}

const windowEvents = new Map(), urls = new Map();
const control = {failDecode:false};
const body = new Element('body'); body.connected=true;
const document = {
  body,
  getElementById(){return null;},
  createElement(tag){
    const el=new Element(tag);
    if(tag==='canvas'){
      el.getContext=()=>({drawImage(){}});
      el.toBlob=fn=>fn(imageBlob);
    }
    return el;
  }
};
const URLStub = class extends URL {};
URLStub.createObjectURL = blob => { assert.ok(blob instanceof Blob); const id='blob:test-'+urls.size; urls.set(id,blob); return id; };
URLStub.revokeObjectURL = id => urls.delete(id);
const sandbox = {
  TextEncoder, TextDecoder, Blob, Uint8Array, DataView, Map, Set, WeakMap,
  URL:URLStub, crypto:webcrypto, btoa, atob, console, setTimeout, clearTimeout,
  queueMicrotask, requestAnimationFrame:fn=>setTimeout(fn,0), document,
  createImageBitmap:async () => {
    if(control.failDecode)throw Error('Mock decoder failure');
    return {width:16,height:9,close(){}};
  },
  window:{addEventListener(name, callback){windowEvents.set(name,callback);}}
};
vm.createContext(sandbox);
for(const file of ['ark-file-export-v64.js','chat-artifacts.js']) {
  vm.runInContext(await readFile(resolve(root,'js',file),'utf8'),sandbox,{filename:file});
}
sandbox.window.ARKChatImages = {
  clean(values){return (Array.isArray(values)?values:[]).slice(0,8).filter(x=>x?.kind==='image').map(x=>({id:String(x.id||'').slice(0,90),kind:'image',name:String(x.name||'anh.png').slice(0,120),mime:'image/png',model:String(x.model||'').slice(0,120)}));},
  async readBlob(value){if(value.id!=='fixture-image')throw Error('Không còn dữ liệu ảnh');return imageBlob;}
};
const A = sandbox.window.ARKChatArtifacts, E = sandbox.window.ARKFileExportV64;
const tests=[];
const test=(name,run)=>tests.push({name,run});
const host=()=>{const h=new Element('div');body.append(h);return h;};
const settle=()=>new Promise(resolve=>setTimeout(resolve,15));
const save=async(name,blob)=>{if(output)await writeFile(resolve(output,name),new Uint8Array(await blob.arrayBuffer()));};

test('Recognizes requested ZIP, Word and Markdown formats',()=>{
  assert.ok(A.request('Viết bài marketing Bado Retail kèm 1 ảnh và xuất file zip').formats.includes('zip'));
  assert.ok(A.request('Xuất thành Word và Markdown').formats.includes('docx'));
  assert.ok(A.request('Xuất thành Word và Markdown').formats.includes('md'));
});
test('Does not export questions, negations or incidental file/Word mentions',()=>{
  for(const text of ['Không xuất file ZIP','Đừng đóng gói file','Chưa cần xuất Word','Cách xuất file ZIP','How to export a file','Viết bài giới thiệu Word','Viết bài dựa trên file','Viết bài marketing Bado Retail']) {
    assert.equal(A.request(text).requested,false,text);
  }
});
test('Reuses preceding content for explicit and short export followups',()=>{
  for(const text of ['Đóng gói thành ZIP','Xuất file Word','Tải toàn bộ file','Đóng gói bài viết và ảnh ở trên thành ZIP','Xuất bài viết trên thành DOCX']){
    assert.equal(A.sourceForRequest(text,[fixture()])?.text,fixtureText,text);
  }
});
test('New writing and revisions do not silently reuse old content',()=>{
  for(const text of ['Viết bài marketing mới và xuất file ZIP','Viết lại bài ở trên và xuất Word','Chỉnh sửa bài ở trên và đóng gói ZIP']){
    assert.equal(A.sourceForRequest(text,[fixture()]),null,text);
  }
});
test('Repeat export uses original content instead of acknowledgement',()=>{
  const first={role:'assistant',text:'Đã chuẩn bị nội dung để xuất file.'};
  A.decorate(first,'Đóng gói thành ZIP',[fixture()]);
  const source=A.sourceForRequest('Xuất file Word',[fixture(),first,{role:'user',text:'Xuất file Word'}]);
  assert.equal(source.text,fixtureText); assert.equal(source.artifacts.length,1);
});
test('Malformed imported export metadata cannot crash rendering',async()=>{
  for(const value of [{formats:{}},{formats:'zip'},null,{requested:true,formats:[{},null,'unknown']},{requested:true,formats:{zip:true}}]){
    const message={role:'assistant',text:'Nội dung',exportRequest:value,packageSource:'invalid'};
    assert.doesNotThrow(()=>A.cleanMetadata(message));
    assert.doesNotThrow(()=>A.render(host(),message));
  }
  await settle();
});
test('Import sanitizer bounds format list, model, files and source fields',()=>{
  const sanitized=A.cleanMetadata({exportRequest:{requested:true,formats:['zip','zip','md',{},'unknown']},packageSource:{text:'Bài',model:'m'.repeat(200),secret:'do-not-copy',artifacts:[],files:[{path:'src/a.js',content:'hello',extra:'drop'}]}});
  assert.deepEqual(Array.from(sanitized.exportRequest.formats),['zip','md']);
  assert.equal(sanitized.packageSource.model.length,120);
  assert.equal(sanitized.packageSource.secret,undefined);
  assert.equal(sanitized.packageSource.files[0].extra,undefined);
  for(const files of [[{path:'../a',content:'x'}],[{path:'a.txt',content:'x'},{path:'A.txt',content:'y'}],Array(181).fill({path:'a',content:'x'}),{}]){
    assert.equal(A.cleanMetadata({packageSource:{text:'Bài',files}}).packageSource,undefined);
  }
  assert.equal(A.cleanMetadata({packageSource:{text:'x'.repeat(8*1024*1024+1)}}).packageSource,undefined);
});
test('Markdown and text retain unsafe-path examples without extracting files',async()=>{
  const text='Giải thích đường dẫn:\n```txt ../example.txt\nhello\n```';
  for(const format of ['md','txt']){
    const result=await A.build({role:'assistant',text},format);
    assert.equal(await result.blob.text(),text+'\n');
  }
});
test('ZIP rejects unsafe paths, reserved members and duplicate names',async()=>{
  for(const path of ['../x.txt','x/../y','/etc/passwd','C:/x','a\\b','nul.txt','con','dir/COM1.log','a/','a.']){
    assert.equal(E.validPath(path),false,path);
    assert.throws(()=>E.zipEntries([[path,'x']]),/an toàn|trùng/);
  }
  assert.throws(()=>E.zipEntries([['a.txt','one'],['A.txt','two']]),/trùng/);
  await assert.rejects(A.build({text:'```txt ../example.txt\nhello\n```'},'zip'),/an toàn/);
});
test('ZIP enforces entry and byte limits',()=>{
  assert.throws(()=>E.zipEntries([]),/1–200/);
  assert.throws(()=>E.zipEntries(Array.from({length:201},(_,i)=>['f'+i,''])),/1–200/);
  assert.throws(()=>E.zipEntries([['a.txt','123']],{maxBytes:2}),/vượt/);
  assert.throws(()=>E.zipEntries([['a.txt','1']],{maxBytes:64*1024*1024+1}),/Giới hạn/);
});
test('Top-level download names avoid Windows reserved devices',async()=>{
  for(const title of ['CON','PRN','AUX','NUL','COM1','LPT9']){
    const result=await A.build({text:'# '+title},'txt');
    assert.ok(!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(result.name),result.name);
  }
});
test('ZIP outputs actual images, UTF-8 source names and manifest for independent validation',async()=>{
  const result=await A.build(fixture(),'zip');
  assert.equal(result.blob.type,'application/zip');
  assert.ok(result.blob.size>png.length);
  await save('marketing.zip',result.blob);
});
test('V64 binary ZIP preserves all byte values and UTF-8 names',async()=>{
  const blob=E.zipEntries([['dữ_liệu.bin',binaryPayload],['ghi_chú.txt','Tiếng Việt: tồn kho 42; 150.000₫']]);
  await save('binary-fixture.zip',blob);
});
test('DOCX has real PNG payload; image dimensions are mocked at 16 by 9',async()=>{
  const result=await A.build(fixture(),'docx');
  assert.equal(result.blob.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  await save('marketing.docx',result.blob);
});
test('HTML escapes model markup and embeds the real image bytes',async()=>{
  const message=fixture();message.text='<script>globalThis.pwned=true</script>\n<img src=x onerror=alert(1)> & tiếng Việt';
  const result=await A.build(message,'html'),text=await result.blob.text();
  assert.ok(!text.includes('<script>'));assert.ok(text.includes('&lt;script&gt;'));
  assert.ok(text.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(text.includes('data:image/png;base64,'+PNG_BASE64));
  assert.ok(text.includes('Content-Security-Policy'));
  await save('marketing.html',result.blob);
});
test('Missing image is a clear error, never a silent partial ZIP',async()=>{
  await assert.rejects(A.build({text:'Bài viết',artifacts:[{id:'missing',kind:'image'}]},'zip'),/Không còn dữ liệu ảnh/);
});
test('Unsupported formats return a specific error rather than disguised text',async()=>{
  for(const format of ['pdf','xlsx','pptx','unknown'])await assert.rejects(A.build(fixture(),format),new RegExp('chưa xuất trực tiếp \\.'+format));
});
test('Requested downloads become actual blob links in mocked DOM',async()=>{
  const h=host(),message=fixture();A.decorate(message,'Xuất file ZIP',[]);A.render(h,message);await settle();
  const anchors=h.descendants().filter(el=>el.tagName==='A'&&el.download);
  assert.equal(anchors.length,1);assert.ok(anchors[0].download.endsWith('.zip'));assert.ok(urls.get(anchors[0].href) instanceof Blob);
});
test('Concurrent format status retains DOCX failure beside ZIP success',async()=>{
  const h=host(),message=fixture();message.exportRequest={requested:true,formats:['docx','zip']};
  control.failDecode=true;A.render(h,message);await settle();control.failDecode=false;
  const status=h.descendants().find(el=>el.className==='chat-artifact-status')?.textContent||'';
  assert.match(status,/docx/);assert.match(status,/Mock decoder failure/);assert.match(status,/zip/);assert.match(status,/sẵn sàng/);
});

let failed=0;
for(const {name,run} of tests){try{await run();console.log('[PASS]',name);}catch(error){failed++;console.error('[FAIL]',name+'\n  '+(error.stack||error.message));}}
if(output){
  await writeFile(resolve(output,'expected-artifacts.json'),JSON.stringify({text:fixtureText,image_base64:PNG_BASE64,code_path:'src/ứng_dụng.js',code_content:codeText,binary_base64:Buffer.from(binaryPayload).toString('base64')},null,2));
}
windowEvents.get('pagehide')?.();
console.log(`Node VM tests: ${tests.length-failed}/${tests.length} passed. Browser layout/decoding/network were not tested.`);
if(output)console.log('Artifact bytes saved for independent validation:',output);
process.exitCode=failed?1:0;
