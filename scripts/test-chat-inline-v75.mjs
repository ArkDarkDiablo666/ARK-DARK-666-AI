// Happy DOM + formatter/export thật; không gọi nhà cung cấp ảnh hoặc mạng bên ngoài.
import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const JSZip = require('../ark66-worker/node_modules/jszip');
const domModule = process.env.ARK_TEST_NODE_MODULES ? pathToFileURL(path.join(process.env.ARK_TEST_NODE_MODULES, 'happy-dom/lib/index.js')).href : new URL('../ark66-worker/node_modules/happy-dom/lib/index.js', import.meta.url).href;
const {Window} = await import(domModule);
const files = ['chat-format.js', 'ark-file-export-v64.js', 'chat-artifacts.js', 'chat-images.js'];
const source = Object.fromEntries(await Promise.all(files.map(async name => [name, await readFile(new URL('../js/' + name, import.meta.url), 'utf8')])));
const memorySource = await readFile(new URL('../js/chat-memory.js', import.meta.url), 'utf8');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGOUiNrCQApgIkn1qAZaaQAACOYBOI22wZ8AAAAASUVORK5CYII=';
const picture = new Blob([Buffer.from(PNG, 'base64')], {type:'image/png'});
const ARTICLE = '# Bado Retail\n\nINTRO_TEXT: Quản lý sản phẩm bằng tiếng Việt.\n\n```js src/a.js\nconsole.log("đầu");\n```\n\n[[ARK_IMAGE_1]]\n\n## Doanh thu\n\nMIDDLE_TEXT: Biểu đồ doanh thu và tồn kho.\n\n```js src/b.js\nconsole.log("giữa");\n```\n\n[[ARK_IMAGE_2]]\n\n## Bắt đầu\n\nEND_TEXT: Liên hệ để được tư vấn.\n';
const persisted = new Map(), windows = [], tests = [];
const test = (name, run) => tests.push({name, run});
const wait = () => new Promise(resolve => setTimeout(resolve, 15));
const plain = value => JSON.parse(JSON.stringify(value));
function idb() {
  return {open() {
    const request = {};
    request.result = {objectStoreNames:{contains:()=>true},close(){},transaction() {
      const transaction = {};
      transaction.objectStore = () => ({
        put(value,key) { persisted.set(key,value); const result={result:key};queueMicrotask(()=>transaction.oncomplete?.());return result; },
        get(key) { const result={result:persisted.get(key)};queueMicrotask(()=>transaction.oncomplete?.());return result; }
      });
      return transaction;
    }};
    queueMicrotask(()=>request.onsuccess?.());return request;
  }};
}
function environment() {
  const window = new Window({url:'https://ark.test/'}); windows.push(window);
  const calls = [], toasts = [], downloads = [], urls = new Map(); let nextUrl = 0;
  Object.assign(window, {Blob, Uint8Array, TextEncoder, TextDecoder, indexedDB:idb(), PAUSE_MSG:'Đã tạm dừng',
    fetch:async url=>{assert.match(String(url),/^data:image\//,'Không cho phép mạng trong fixture');return fetch(url);},
    fetchModels:async()=>({models:[{id:'image-fixture',kind:'image'}],default:'image-fixture'}),
    post:async body=>{calls.push(body);return {images:['data:image/png;base64,'+PNG],usedModel:body.model};},
    saveBlob:(blob,name)=>downloads.push({blob,name}),Toast:{notify:(message,kind)=>toasts.push({message,kind})},
    createImageBitmap:async()=>({width:16,height:9,close(){}})
  });
  window.URL.createObjectURL = blob => { const url='blob:ark-fixture-'+(++nextUrl);urls.set(url,blob);return url; };
  window.URL.revokeObjectURL = url => urls.delete(url);
  window.$ = id => window.document.getElementById(id);
  // Window.eval không giữ lexical const như các script thường trong browser.
  for (const name of files) window.eval(source[name] + (name === 'chat-format.js' ? '\nwindow.Fmt=Fmt;window.esc=esc;' : ''));
  return {window,document:window.document,images:window.ARKChatImages,exports:window.ARKChatArtifacts,calls,toasts,downloads,urls};
}
const env = environment(), I = env.images, A = env.exports;
let prepared, generated, message;
test('A failed classifier import retries on the next request and forwards conversation context',async()=>{
  let attempts=0;
  const start=source['chat-images.js'].indexOf('  async function plan('),end=source['chat-images.js'].indexOf('  function safeUrl(',start);
  const code=source['chat-images.js'].slice(start,end);assert(code.includes('/lib/gen/deliverable-intent.js?v=78'));
  const plan=vm.runInNewContext('let classifier;'+code.replace(/import\("\/lib\/gen\/deliverable-intent\.js\?v=78"\)/,'loader()')+';plan',{
    loader:async()=>{if(++attempts===1)throw Error('temporary import failure');return {classifyDeliverable:(prompt,options)=>({prompt,history:options.history})};}
  });
  const history=[{role:'assistant',text:'Bài đã viết'}];
  await assert.rejects(plan('Chèn ảnh',{history}),/temporary import failure/);
  assert.equal((await plan('Chèn ảnh',{history})).history,history);
  await plan('Lần sau',{history});assert.equal(attempts,2);
});
test('Markers produce stable block positions; code examples and no-image text remain untouched',()=>{
  prepared=I.prepareArticle(ARTICLE,2);
  assert(!prepared.text.includes('[[ARK_IMAGE_'));
  assert.equal(prepared.slots.length,2);
  assert(prepared.slots[0].offset<prepared.text.indexOf('MIDDLE_TEXT'));
  assert(prepared.slots[1].offset>prepared.text.indexOf('MIDDLE_TEXT'));
  assert(prepared.slots[1].offset<prepared.text.indexOf('END_TEXT'));
  const sample='```md\n[[ARK_IMAGE_1]]\n```\n\nBài viết.\n\n[[ARK_IMAGE_1]]\n';
  const kept=I.prepareArticle(sample,1);assert.equal(kept.text.match(/\[\[ARK_IMAGE_1\]\]/g).length,1);
  const nested='    ```md\n[[ARK_IMAGE_1]]\n    ```\n\nNội dung.\n';
  assert(I.prepareArticle(nested,1).text.includes('[[ARK_IMAGE_1]]'));
  assert.deepEqual(plain(I.prepareArticle(sample,0)),{text:sample,slots:[]});
  const fallback=I.prepareArticle('# Bài\n\nĐoạn mở đầu.\n\n## Giữa\n\nĐoạn giữa.\n\n## Cuối\n\nĐoạn kết.',2);
  assert.equal(fallback.slots.length,2);assert(fallback.slots.every(slot=>slot.offset>0&&slot.offset<fallback.text.length));
  assert.notEqual(fallback.slots[0].offset,fallback.slots[1].offset);
});
test('Generated images retain slot context and arrive progressively after durable storage',async()=>{
  const progress=[];
  generated=await I.generate({prompt:'Viết bài Bado Retail kèm 2 ảnh',plan:{count:2,aspect:'16:9',svg:false},context:prepared.text,slots:prepared.slots,
    onArtifact:async(artifact,artifacts)=>{assert.equal(artifacts.length,progress.length+1);assert.equal((await I.readBlob(artifact)).size,picture.size);progress.push(artifact.slot);assert.equal(env.calls.length,progress.length);}});
  assert.equal(generated.error,'');assert.deepEqual(progress,[1,2]);assert.equal(generated.artifacts.length,2);
  assert(generated.artifacts.every(artifact=>artifact.storage==='indexeddb'&&artifact.aspect==='16:9'));
  assert(env.calls[0].prompt.includes('VỊ TRÍ MINH HỌA TRONG BÀI'));
  assert.notEqual(env.calls[0].prompt,env.calls[1].prompt);
  assert(!JSON.stringify(generated.artifacts).includes(PNG));
  message={role:'assistant',model:'text-fixture',text:prepared.text,artifacts:generated.artifacts,sourcePrompt:'Viết bài Bado Retail kèm 2 ảnh'};
  I.attachArticle(message,prepared.slots);assert.equal(message.imageLayout.placements.length,2);
});
test('Article DOM interleaves figures and keeps real formatter code-button indexes',async()=>{
  const host=env.document.createElement('div');host.className='md';env.document.body.append(host);
  const rendered=I.renderArticle(host,message);
  assert.equal(rendered.codes.length,2);
  assert.deepEqual([...host.children].map(node=>node.tagName),['DIV','FIGURE','DIV','FIGURE','DIV']);
  assert(host.children[0].textContent.includes('INTRO_TEXT'));assert(host.children[2].textContent.includes('MIDDLE_TEXT'));assert(host.children[4].textContent.includes('END_TEXT'));
  assert.deepEqual([...host.querySelectorAll('.cb[data-i]')].map(node=>node.dataset.i),['0','1']);
  assert.equal(host.querySelectorAll('.chat-images').length,0);
  await wait();assert([...host.querySelectorAll('img')].every(image=>image.src.startsWith('blob:ark-fixture-')));
  host.querySelector('button.ghost').click();await wait();assert.equal(env.downloads.length,1);assert(env.toasts.some(toast=>toast.kind==='ok'));
  for(const image of host.querySelectorAll('img'))image.dispatchEvent(new env.window.Event('load'));
  assert.equal([...host.querySelectorAll('.chat-image-state')].filter(state=>!state.hidden).length,0);
});
test('Layout and captions are sanitized without parsing model HTML or splitting fenced code',()=>{
  const bad={version:1,placements:[
    {id:generated.artifacts[0].id,offset:prepared.text.indexOf('console.log')+3,caption:'bad'},
    {id:generated.artifacts[0].id,offset:prepared.slots[0].offset,caption:'<img src=x onerror="alert(1)">'},
    {id:generated.artifacts[0].id,offset:prepared.slots[1].offset,caption:'duplicate'},
    {id:'unknown',offset:0,caption:'unknown'},
    {id:generated.artifacts[1].id,offset:-1,caption:'negative'}
  ]};
  const clean=I.cleanLayout(bad,prepared.text,generated.artifacts);assert.equal(clean.placements.length,1);
  const host=env.document.createElement('div');env.document.body.append(host);
  I.renderArticle(host,{...message,imageLayout:clean});
  assert.equal(host.querySelectorAll('img').length,2);assert.equal(host.querySelectorAll('script,[onerror]').length,0);
  assert(host.querySelector('figcaption').textContent.includes('<img src=x'));
  assert.equal(I.renderArticle(env.document.createElement('div'),{text:'Bài không ảnh'}),false);
  const single=I.prepareArticle('Bài một đoạn.',1),endMessage={text:single.text,artifacts:[generated.artifacts[0]]};
  I.attachArticle(endMessage,single.slots);endMessage.text+='\n\n> Phần ảnh chưa hoàn tất: lỗi ảnh thứ hai.';
  const order=I.articleParts(endMessage);assert.deepEqual(plain(order.map(part=>part.type)),['text','image','text']);
  assert(order[2].text.includes('Phần ảnh chưa hoàn tất'));
});
test('Missing selected model never silently switches; partial generation/cancellation retain completed slots',async()=>{
  const isolated=environment();isolated.window.localStorage.setItem('ark_chat_image_model','removed-image-model');
  const missing=await isolated.images.generate({prompt:'Tạo ảnh',plan:{count:1,svg:false}});
  assert.equal(missing.artifacts.length,0);assert.match(missing.error,/đã chọn/);assert.equal(isolated.calls.length,0);
  isolated.window.localStorage.removeItem('ark_chat_image_model');let attempts=0;
  isolated.window.post=async()=>{if(++attempts===2)throw Error('Ảnh thứ hai lỗi');return {images:['data:image/png;base64,'+PNG]};};
  const partial=await isolated.images.generate({prompt:'Tạo 2 ảnh',plan:{count:2,svg:false},slots:prepared.slots});
  assert.equal(partial.artifacts.length,1);assert.match(partial.error,/Ảnh thứ hai lỗi/);
  const partialMessage={text:prepared.text,artifacts:partial.artifacts};isolated.images.attachArticle(partialMessage,prepared.slots);
  const host=isolated.document.createElement('div');isolated.document.body.append(host);isolated.images.renderArticle(host,partialMessage);
  assert.equal(host.querySelectorAll('figure').length,1);assert(host.textContent.includes('END_TEXT'));assert(!host.textContent.includes('[[ARK_IMAGE_'));
  attempts=0;const abort=new AbortController();
  const cancelled=await isolated.images.generate({prompt:'Tạo 2 ảnh',plan:{count:2,svg:false},signal:abort.signal,onArtifact:()=>abort.abort()});
  assert.equal(attempts,1);assert.equal(cancelled.artifacts.length,1);assert.match(cancelled.error,/tạm dừng/);
  isolated.window.post=async()=>({images:['<svg xmlns="http://www.w3.org/2000/svg"/>']});
  const wrongKind=await isolated.images.generate({prompt:'Tạo ảnh chụp',plan:{count:1,svg:false}});
  assert.equal(wrongKind.artifacts.length,0);assert.match(wrongKind.error,/API trả SVG/);
});
test('Uploaded images insert without provider calls and keep safe names, bytes and partial cancellation',async()=>{
  const isolated=environment();const input={kind:'image',mime:'image/png',data:PNG,name:'ảnh Bado.png'};
  const upload=await isolated.images.fromFiles([input]);assert.equal(upload.error,'');assert.equal(upload.artifacts[0].name,input.name);
  assert.deepEqual(Buffer.from(await (await isolated.images.readBlob(upload.artifacts[0])).arrayBuffer()),Buffer.from(PNG,'base64'));
  assert.equal(isolated.calls.length,0);
  const bad=await isolated.images.fromFiles([{...input,name:'NUL.png'}, {...input,data:'not-base64!!'}]);
  assert.equal(bad.artifacts.length,1);assert.equal(bad.artifacts[0].name,'anh_NUL.png');assert.match(bad.error,/định dạng/);
  const ctl=new AbortController(),stopped=await isolated.images.fromFiles([input,input],{signal:ctl.signal,onArtifact:()=>ctl.abort()});
  assert.equal(stopped.artifacts.length,1);assert.match(stopped.error,/tạm dừng/);assert.equal(isolated.calls.length,0);
});
test('Adding new images preserves existing placements and a JSON/IndexedDB reload restores them',async()=>{
  const added=await I.fromFiles([{kind:'image',mime:'image/png',data:PNG,name:'bổ sung.png'}]);
  const combined={...message,artifacts:[...message.artifacts,...added.artifacts]};
  I.attachArticle(combined,[{...prepared.slots[0],offset:prepared.text.length}],{artifacts:added.artifacts,preserveExisting:true});
  assert.equal(combined.imageLayout.placements.length,3);
  assert.deepEqual(plain(combined.imageLayout.placements.slice(0,2)),plain(message.imageLayout.placements));
  const restored=environment(),copy=plain(message),meta=restored.exports.cleanMetadata({...copy,sourcePrompt:'x'.repeat(5000)});
  assert.equal(meta.sourcePrompt.length,4000);assert.deepEqual(plain(meta.imageLayout),plain(message.imageLayout));
  assert.equal((await restored.images.readBlob(copy.artifacts[1])).size,picture.size);
  const packaged={role:'assistant',text:'Đã chuẩn bị file.',packageSource:{...copy,secret:'DROP_ME'}};
  const next=restored.exports.sourceForRequest('Xuất bài viết trên thành Word',[packaged]);
  assert.deepEqual(plain(next.imageLayout),plain(message.imageLayout));assert.equal(next.secret,undefined);
  assert.equal(next.sourcePrompt,message.sourcePrompt);
});
test('ZIP, standalone HTML/Markdown and DOCX preserve the same article/image sequence',async()=>{
  const zipResult=await A.build(message,'zip'),archive=await JSZip.loadAsync(await zipResult.blob.arrayBuffer());
  const md=await archive.file('noi_dung.md').async('string'),html=await archive.file('noi_dung.html').async('string');
  for(const text of [md,html]){
    assert(text.indexOf('INTRO_TEXT')<text.indexOf('images/anh_01.png'));
    assert(text.indexOf('images/anh_01.png')<text.indexOf('MIDDLE_TEXT'));
    assert(text.indexOf('MIDDLE_TEXT')<text.indexOf('images/anh_02.png'));
    assert(text.indexOf('images/anh_02.png')<text.indexOf('END_TEXT'));
    assert(!text.includes('[[ARK_IMAGE_'));
  }
  const manifest=JSON.parse(await archive.file('manifest.json').async('string'));
  assert.equal(manifest.imageLayout.placements.length,2);assert(!JSON.stringify(manifest).includes('sourcePrompt'));
  assert.deepEqual(await archive.file('images/anh_01.png').async('nodebuffer'),Buffer.from(PNG,'base64'));
  const word=await A.build(message,'docx'),doc=await JSZip.loadAsync(await word.blob.arrayBuffer()),xml=await doc.file('word/document.xml').async('string');
  assert(xml.indexOf('INTRO_TEXT')<xml.indexOf('r:embed="rId1"'));
  assert(xml.indexOf('r:embed="rId1"')<xml.indexOf('MIDDLE_TEXT'));
  assert(xml.indexOf('MIDDLE_TEXT')<xml.indexOf('r:embed="rId2"'));
  assert(xml.indexOf('r:embed="rId2"')<xml.indexOf('END_TEXT'));
  assert.deepEqual(await doc.file('word/media/image2.png').async('nodebuffer'),Buffer.from(PNG,'base64'));
  const standalone=await A.build(message,'html'),markdown=await A.build(message,'md');
  for(const text of [await standalone.blob.text(),await markdown.blob.text()]){
    const first=text.indexOf('data:image/png;base64,'),second=text.indexOf('data:image/png;base64,',first+1);
    assert(first>text.indexOf('INTRO_TEXT')&&first<text.indexOf('MIDDLE_TEXT'));
    assert(second>text.indexOf('MIDDLE_TEXT')&&second<text.indexOf('END_TEXT'));
  }
  const txt=await (await A.build(message,'txt')).blob.text();assert(txt.indexOf('[Ảnh minh họa:')<txt.indexOf('MIDDLE_TEXT'));
  const option=process.argv.indexOf('--output');
  if(option>=0){const directory=path.resolve(process.argv[option+1]);await mkdir(directory,{recursive:true});for(const [name,file]of [['inline.zip',zipResult],['inline.docx',word],['inline.html',standalone],['inline.md',markdown]])await writeFile(path.join(directory,name),new Uint8Array(await file.blob.arrayBuffer()));}
});
test('Exports escape captions/model markup and fail clearly when required image bytes are unavailable',async()=>{
  const unsafe={...message,text:message.text+'\n<script>window.owned=1</script>',imageLayout:{version:1,placements:message.imageLayout.placements.map(item=>({...item,caption:'<img src=x onerror=alert(1)>'}))}};
  const html=await (await A.build(unsafe,'html')).blob.text();assert(!html.includes('<script>'));assert(html.includes('&lt;script&gt;'));assert(!html.includes('<img src=x'));
  const missing={...message,artifacts:message.artifacts.map(artifact=>({...artifact,storageKey:'ark_chat_image_missing',url:undefined}))};
  await assert.rejects(A.build(missing,'zip'),/Không còn bản ảnh/);
  persisted.set('ark_chat_image_empty',new Blob([],{type:'image/png'}));
  await assert.rejects(I.readBlob({...message.artifacts[0],storageKey:'ark_chat_image_empty',url:undefined}),/Không còn bản ảnh/);
  for(const format of ['md','txt'])assert.equal(await (await A.build({text:'Bài viết không có ảnh.'},format)).blob.text(),'Bài viết không có ảnh.\n');
});
test('Chat restoration sanitizes layout and preserves unchanged DOM rows/scroll hooks',async()=>{
  const restored=environment(),w=restored.window,d=restored.document;
  d.body.innerHTML='<input id="memKeep"><input id="autoSum" type="checkbox"><div id="workspace"></div><select id="model"><option value="text-fixture">text</option></select><select id="model2"><option value="">none</option></select><div id="chatLog"></div><div id="chatEmpty"></div><div id="memInfo"></div><div id="convList"></div>';
  let captured=0,restores=0;w.ARKChatScroll={capture(){captured++;return {fixture:true}},restore(){restores++}};
  const stored={id:'inline-test',title:'Bado Retail',at:1,sides:[{h:[{role:'user',text:'Viết bài kèm ảnh'},message],s:'',up:0},{h:[],s:'',up:0}]};
  w.localStorage.setItem('ptv_convs',JSON.stringify([stored]));w.localStorage.setItem('ptv_cur',JSON.stringify('inline-test'));
  w.eval(memorySource+'\nwindow.__getInlineConv=()=>conv;');w.eval('renderChat()');const row=d.getElementById('chatLog').lastElementChild,figure=row.querySelector('figure');
  w.eval('renderChat()');assert.equal(d.getElementById('chatLog').lastElementChild,row);assert.equal(row.querySelector('figure'),figure);assert.equal(captured,2);assert.equal(restores,2);
  const current=w.__getInlineConv().sides[0].h[1];current.imageLayout={...current.imageLayout,placements:current.imageLayout.placements.map(p=>({...p,caption:'Mới'}))};w.eval('renderChat()');
  assert.notEqual(d.getElementById('chatLog').lastElementChild,row);assert.equal(restores,3);
  w.ARKMemoryImport([{...stored,at:2,sides:[{h:[{role:'assistant',text:'Bài nhập',sourcePrompt:'a'.repeat(5001),imageLayout:{version:1,placements:[{id:'missing',offset:0,caption:'bad'}]}}],s:'',up:0},{h:[],s:'',up:0}]}]);
  const imported=w.__getInlineConv().sides[0].h[0];assert.equal(imported.imageLayout,undefined);assert.equal(imported.sourcePrompt.length,4000);
});

let failed=0;
try {
  for(const {name,run}of tests){try{await run();console.log('[PASS]',name);}catch(error){failed++;console.error('[FAIL]',name,error.stack||error);}}
} finally {for(const window of windows){window.dispatchEvent(new window.Event('pagehide'));await window.happyDOM.abort();}}
console.log(`PASS ${tests.length-failed}/${tests.length} inline-image groups (Happy DOM + actual formatter + JSZip byte inspection; no real browser/image provider).`);
process.exitCode=failed?1:0;
