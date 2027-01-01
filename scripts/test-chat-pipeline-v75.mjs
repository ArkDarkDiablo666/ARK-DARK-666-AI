// Happy DOM + mã sản phẩm thật: dispatch, streamRaw, genChat, liveBubble, formatter,
// renderChat, ảnh và export. Chỉ fixture bootstrap/auth, transport/model và IndexedDB.
// Không gọi provider, không phải browser E2E hay kiểm tra layout pixel.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';

// Bộ nạp module VM ánh xạ URL trình duyệt sang đúng module ESM thật, không thay plan().
if(!process.execArgv.includes('--experimental-vm-modules')){
  const result=spawnSync(process.execPath,['--experimental-vm-modules',fileURLToPath(import.meta.url),...process.argv.slice(2)],{stdio:'inherit',env:process.env});
  if(result.error)throw result.error;process.exit(result.status ?? 1);
}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const modules=process.env.ARK_TEST_NODE_MODULES||join(root,'ark66-worker/node_modules');
const {Window}=await import(pathToFileURL(join(modules,'happy-dom/lib/index.js')));
const nativeFetch=globalThis.fetch;
const code=new Map();
for(const name of ['notify.js','theme.js','chat-format.js','ark-file-export-v64.js','chat-artifacts.js','chat-images.js','chat-media-source-v75.js','chat-scroll.js','chat-memory.js','chat-stream.js','modes.js','code-mode.js']) code.set(name,await readFile(join(root,'js',name),'utf8'));
const html=(await readFile(join(root,'index.html'),'utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const clickBinding=code.get('code-mode.js').split(/\r?\n/).find(line=>line.includes('$("gen").addEventListener("click"')&&line.includes('dispatch(e)'));
assert.ok(clickBinding,'Không tìm thấy listener gửi thật trong code-mode.js.');
const PNG='iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGOUiNrCQApgIkn1qAZaaQAACOYBOI22wZ8AAAAASUVORK5CYII=';
const imageBlob=()=>new Blob([Buffer.from(PNG,'base64')],{type:'image/png'});
const BRIEF='Viết bài marketing Bado Retail kèm 2 ảnh minh họa, chèn trực tiếp vào bài, tỷ lệ 16:9, không sử dụng logo giả.';
const ARTICLE='# Bado Retail — quản lý sản phẩm rõ ràng\n\nTheo dõi mã sản phẩm, giá bán và tồn kho trên cùng một màn hình. Bado Retail giúp cửa hàng đối chiếu số liệu chính xác, giảm thao tác lặp lại và dành thêm thời gian phục vụ khách hàng.\n\n[[ARK_IMAGE_1]]\n\n## Quản lý tồn kho\n\nNhận diện sản phẩm bằng mã riêng, kiểm tra số lượng còn lại và rà soát dữ liệu trước mỗi đợt nhập hàng. Nhân viên và chủ cửa hàng cùng làm việc từ nguồn thông tin thống nhất.\n\n[[ARK_IMAGE_2]]\n\n## Đăng ký tư vấn\n\nLiên hệ đội ngũ Bado Retail để trao đổi quy trình của cửa hàng và tìm phương án quản lý phù hợp với nhu cầu thực tế.';
const ARTICLE_PLAIN=ARTICLE.replace(/^\[\[ARK_IMAGE_\d+\]\]\n/gm,'');
const SCREENSHOT='1. Viết prompt tạo ảnh hoàn chỉnh cho từng hình bằng Midjourney, DALL·E, Gemini hoặc công cụ khác.\n\n2. Tạo một trang HTML có hình minh họa dạng SVG/CSS, có thể xem ngay trong trình duyệt nhưng không phải ảnh chụp giao diện thật của Bado.\n\nNếu muốn ảnh quảng bá đúng thương hiệu Bado, bạn có thể dùng các prompt sau:\n\n### Prompt ảnh giao diện quản lý sản phẩm\nA laptop with a retail dashboard.\n\n### Prompt ảnh quét mã vạch\nBarcode scanning in a modern store.\n\n### Prompt ảnh quản lý tồn kho\nBlue and white inventory dashboard.\n\n### Prompt ảnh quản lý chuỗi cửa hàng\nStore branches.\n\n### Prompt ảnh bán hàng đa kênh\nOnline retail orders.';
const user=text=>({role:'user',text});
const answer=(text,extra={})=>({role:'assistant',text,model:'text-one',...extra});
const descriptor=id=>({kind:'image',id,name:id+'.png',mime:'image/png',model:'image-one',storage:'indexeddb',storageKey:'ark_chat_image_'+id,aspect:'16:9',prompt:'Bado Retail'});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const jsonClone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));

function idbFixture(store){return {open(){
  const opening={};opening.result={objectStoreNames:{contains:()=>true},close(){},transaction(){
    const transaction={};transaction.objectStore=()=>({
      get(key){const request={result:store.get(key)};queueMicrotask(()=>transaction.oncomplete?.());return request;},
      put(value,key){store.set(key,value);const request={result:key};queueMicrotask(()=>transaction.oncomplete?.());return request;}
    });return transaction;
  }};queueMicrotask(()=>opening.onsuccess?.());return opening;
}};}

async function fixture(options={}){
  const window=new Window({url:'https://ark.test/',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
  const document=window.document;document.write(html);document.close();
  // Happy DOM không triển khai constructor Option của browser.
  window.Option=function(text='',value=''){const option=document.createElement('option');option.textContent=text;option.value=value;return option;};
  const calls=[],loads=[],store=new Map(),urls=new Map(),timers=new Set(),live=[];
  for(const artifact of options.seedImages||[])store.set(artifact.storageKey,imageBlob());
  class TestURL extends URL {}
  TestURL.createObjectURL=blob=>{const url='blob:ark-test-'+urls.size;urls.set(url,blob);return url;};TestURL.revokeObjectURL=url=>urls.delete(url);
  const later=(fn,ms,...args)=>{const timer=setTimeout(()=>{timers.delete(timer);fn(...args);},ms);timer.unref?.();timers.add(timer);return timer;};
  const interval=(fn,ms,...args)=>{const timer=setInterval(fn,ms,...args);timer.unref?.();timers.add(timer);return timer;};
  const clear=timer=>{clearTimeout(timer);clearInterval(timer);timers.delete(timer);};
  const sandbox={window,document,console,URL:TestURL,Blob,File:window.File,TextEncoder,TextDecoder,Uint8Array,DataView,Map,Set,WeakMap,
    crypto:webcrypto,AbortController,DOMException,Response,ReadableStream,performance,queueMicrotask,btoa,atob,
    setTimeout:later,clearTimeout:clear,setInterval:interval,clearInterval:clear,
    requestAnimationFrame:fn=>later(()=>fn(performance.now()),0),cancelAnimationFrame:clear,
    matchMedia:window.matchMedia.bind(window),getComputedStyle:window.getComputedStyle.bind(window),
    MutationObserver:window.MutationObserver,ResizeObserver:window.ResizeObserver,Option:window.Option,Event:window.Event,
    navigator:window.navigator,location:window.location,localStorage:window.localStorage,indexedDB:idbFixture(store),
    fetch:async(url,init)=>{if(!String(url).startsWith('data:image/'))throw Error('External network prohibited: '+String(url));return nativeFetch(url,init);},
    __calls:calls,__options:options,__loadModels:async()=>{},__saveBlob(){},
    __fetchModels:async(task,svg)=>{calls.push({type:'models',task,svg});return {models:options.noImageModels?[]:[{id:'image-one',kind:'image'},{id:'image-two',kind:'image'},{id:'vector-one',kind:'text'}],default:'image-one'};}
  };
  window.URL=TestURL;window.requestAnimationFrame=sandbox.requestAnimationFrame;window.cancelAnimationFrame=clear;
  let textCalls=0,imageCalls=0;
  const context=vm.createContext(sandbox);
  const evaluate=source=>new vm.Script(source,{importModuleDynamically:async specifier=>{
    loads.push(specifier);assert.match(specifier,/^\/lib\/gen\/deliverable-intent\.js\?v=78$/);
    return import(pathToFileURL(join(root,'lib/gen/deliverable-intent.js')).href);
  }}).runInContext(context);
  sandbox.__post=async body=>{
    calls.push({type:body.mode,body:jsonClone(body)});
    if(body.mode==='route')return {intent:'chat'};
    if(body.mode==='summarize')throw Error('Không bật tóm tắt trong fixture.');
    assert.equal(body.mode,'image');imageCalls++;
    if(imageCalls>1){const node=document.querySelector('#chatLog .live');live.push({figures:node?.querySelectorAll('figure.chat-image-inline').length||0,text:node?.textContent||''});}
    if(options.cancelImageAt===imageCalls){document.getElementById('pauseBtn').click();throw new DOMException('Stopped by fixture','AbortError');}
    if(options.imageFailureAt===imageCalls)throw Error('Fixture image provider unavailable');
    return body.svg?{svgs:['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="blue"/></svg>'],usedModel:'vector-one'}:{images:['data:image/png;base64,'+PNG],usedModel:body.model};
  };
  sandbox.fetchGen=async(url,init)=>{
    assert.equal(url,'/api/generate');const body=JSON.parse(init.body);calls.push({type:'text',body});textCalls++;
    if(options.backendStatus&&textCalls>=(options.backendStatusFrom||1))return Response.json({code:'CHAT_IMAGE_PIPELINE_REQUIRED',error:'Frontend phải cập nhật pipeline ảnh.'},{status:options.backendStatus});
    const text=typeof options.reply==='function'?options.reply(body,textCalls):(options.replies?.[textCalls-1]||options.reply||ARTICLE);
    const ending=options.streamErrorAt===textCalls?{t:'err',e:'Fixture incomplete upstream stream'}:{t:'end',truncated:options.truncatedAt===textCalls};
    const payload=[{t:'meta',model:body.model},{t:'d',d:text},ending].map(item=>JSON.stringify(item)).join('\n')+'\n';
    if(options.cancelText||options.cancelTextAt===textCalls){const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode(payload));queueMicrotask(()=>document.getElementById('pauseBtn').click());controller.close();}});return new Response(stream,{headers:{'content-type':'application/x-ndjson'}});}
    return new Response(payload,{headers:{'content-type':'application/x-ndjson'}});
  };
  evaluate(`
    const $=id=>document.getElementById(id);
    var mode='chat',files=[],projects=[],attach=[],lastPrompt={},script=null,playing=false,offset=0,requireLoginOn=true;
    const ALL=['Chat','Image','Video','Code'];
    function hasLogin(){return true} function openLogin(){throw Error('Unexpected login')}
    function setMode(value){mode=value} function stop(){} function draw(){}
    function loadModels(){return __loadModels()} function fetchModels(task,svg){return __fetchModels(task,svg)}
    const abortMsg=error=>error?.name==='AbortError'?new Error(PAUSE_MSG):error;
    async function post(body){try{return await __post(body)}catch(error){throw abortMsg(error)}}
    function renderAttach(){} function autoSwitch(){} function saveBlob(blob,name){__saveBlob(blob,name)}
    function genImage(){throw Error('Unexpected image-tab generation')} function genCode(){throw Error('Unexpected code routing')} function genVideo(){throw Error('Unexpected video routing')}
  `);
  for(const name of ['notify.js','theme.js','chat-format.js','ark-file-export-v64.js','chat-artifacts.js','chat-images.js','chat-media-source-v75.js','chat-scroll.js','chat-memory.js','chat-stream.js','modes.js'])evaluate(code.get(name));
  evaluate(clickBinding);
  const $=id=>document.getElementById(id);
  for(const id of ['model','model2']){$(id).replaceChildren();for(const value of ['', 'text-one','text-two','text-three']){const opt=new window.Option(value||'None',value);opt.dataset.kind='text';$(id).append(opt);}}
  $('model').value='text-one';$('model2').value=options.compare?'text-two':'';$('autoSum').checked=options.autoSum===true;
  if(options.savedModel)window.localStorage.setItem('ark_chat_image_model',options.savedModel);
  sandbox.__history=jsonClone(options.history||[]);sandbox.__files=jsonClone(options.files||[]);
  evaluate('conv=newConv();convs=[conv];conv.sides[0].h=__history;attach=__files;renderChat();renderConvList();');
  if(options.missingModule)delete window.ARKChatImages;
  if(options.missingSource)delete window.ARKChatMediaSource;
  async function settled(check,timeout=5000){const started=Date.now();while(!check()){if(Date.now()-started>timeout)throw Error('Fixture timeout: '+$('status').textContent);await delay(5);}}
  async function send(prompt,{enter=false,direct=false,retry=false}={}){
    $('status').textContent='';$('prompt').value=prompt;
    if(direct)await evaluate('genChat()');
    else if(retry)$('regenBtn').click();
    else if(enter)$('prompt').dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    else $('gen').click();
    await settled(()=>$('status').textContent && !$('workspace').classList.contains('busy') && !$('gen').disabled);
    await delay(5);
    return jsonClone(evaluate('({conv,mode})'));
  }
  return {window,document,calls,loads,live,store,urls,send,settled,evaluate,$,
    last:()=>jsonClone(evaluate('conv.sides[0].h.at(-1)')),
    async close(){window.dispatchEvent(new window.Event('pagehide'));for(const timer of timers)clear(timer);await window.happyDOM.abort();}
  };
}

function assertInline(node,count){
  assert.ok(node,'Thiếu bong bóng assistant thật.');const md=node.querySelector('.md'),figures=[...md.querySelectorAll('figure.chat-image-inline')];
  assert.equal(figures.length,count);assert.ok(md.textContent.includes('Đăng ký tư vấn'));
  for(const figure of figures){let following='';for(let next=figure.nextElementSibling;next;next=next.nextElementSibling)following+=next.textContent;assert.ok(following.includes('Đăng ký tư vấn'),'Ảnh phải ở trong bài, trước phần cuối.');}
  assert.ok(!md.textContent.includes('[[ARK_IMAGE_'));return figures;
}
function zipEntries(bytes){const entries=new Map();let at=0;const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  while(at+30<=bytes.length&&view.getUint32(at,true)===0x04034b50){assert.equal(view.getUint16(at+8,true),0);const size=view.getUint32(at+18,true),n=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),start=at+30+n+extra;entries.set(new TextDecoder().decode(bytes.subarray(at+30,at+30+n)),bytes.subarray(start,start+size));at=start+size;}return entries;
}
const tests=[];const test=(name,options,run)=>tests.push({name,options,run});

test('Nút Gửi thật: bài + 2 ảnh ở giữa bài, hiện dần và đúng model',{},async f=>{
  const result=await f.send(BRIEF),message=f.last();
  assert.equal(result.mode,'chat');assert.equal(f.calls.filter(x=>x.type==='text').length,1);assert.equal(f.calls.filter(x=>x.type==='image').length,2);
  assert.equal(f.calls.find(x=>x.type==='text').body.chatImageCount,2);assert.equal(message.artifacts.length,2);assert.equal(message.imageLayout.placements.length,2);
  assertInline(f.document.querySelector('#chatLog .assistant'),2);assert.equal(f.live[0].figures,1);assert.ok(f.live[0].text.includes('Đăng ký tư vấn'));
  assert.deepEqual(f.loads,['/lib/gen/deliverable-intent.js?v=78']);assert.equal(f.$('model').value,'text-one');
  assert.ok(f.calls.filter(x=>x.type==='image').every(x=>x.body.model==='image-one'&&x.body.size==='16:9'));
});
test('Enter dùng cùng đường gửi thật',{},async f=>{await f.send(BRIEF,{enter:true});assertInline(f.document.querySelector('#chatLog .assistant'),2);});
test('Nút trả lời lại đi qua genChat thật và thay đúng lượt cũ',{history:[user(BRIEF),answer(ARTICLE_PLAIN)]},async f=>{await f.send('',{retry:true});assert.equal(f.evaluate('conv.sides[0].h.length'),2);assert.equal(f.calls.filter(x=>x.type==='text').length,1);assert.equal(f.calls.filter(x=>x.type==='image').length,2);assertInline(f.document.querySelector('#chatLog .assistant'),2);});
test('Follow-up tìm bài cũ qua screenshot off-task, không gọi text model',{history:[user(BRIEF),answer(ARTICLE_PLAIN),user('Thêm ảnh'),answer(SCREENSHOT)]},async f=>{
  await f.send('Thêm 2 ảnh vào bài viết ở trên');assert.equal(f.calls.filter(x=>x.type==='text').length,0);assert.equal(f.calls.filter(x=>x.type==='image').length,2);
  assert.equal(f.last().text,ARTICLE_PLAIN);assert.equal(f.last().sourcePrompt,BRIEF);
  assertInline(f.document.querySelector('#chatLog .assistant:last-child'),2);assert.ok(f.calls.find(x=>x.type==='image').body.prompt.includes('không sử dụng logo giả'));
  assert.ok(f.calls.filter(x=>x.type==='image').every(x=>x.body.size==='16:9'));assert.equal(f.last().imageAspect,'16:9');
});
test('Tỷ lệ mới 4:3 thắng brief cũ, được giữ qua lịch sử sanitize',{history:[user(BRIEF),answer(ARTICLE_PLAIN)]},async f=>{
  await f.send('Thêm 1 ảnh vào bài viết ở trên, tỷ lệ 4:3');assert.equal(f.calls.find(x=>x.type==='image').body.size,'4:3');assert.equal(f.last().imageAspect,'4:3');
  f.evaluate('(()=>{const saved=JSON.parse(localStorage.getItem("ptv_convs")).find(item=>item.id===conv.id);conv.sides=saved.sides.map(cleanSide);renderChat();})()');
  assert.equal(f.last().imageAspect,'4:3');assert.equal(f.window.ARKChatMediaSource.findArticle(f.evaluate('conv.sides[0].h')).imageAspect,'4:3');
  await f.send('Thêm 1 ảnh vào bài viết ở trên');assert.equal(f.calls.filter(x=>x.type==='text').length,0);assert.equal(f.calls.filter(x=>x.type==='image').length,2);
  assert.ok(f.calls.filter(x=>x.type==='image').every(x=>x.body.size==='4:3'));assert.equal(f.last().imageAspect,'4:3');
});
const previous=descriptor('previous');
test('Chèn ảnh đã tạo dùng byte cũ, không gọi provider',{history:[user(BRIEF),answer(ARTICLE_PLAIN),user('Tạo ảnh'),answer('Đã tạo 1 ảnh theo yêu cầu.',{artifacts:[previous]})],seedImages:[previous]},async f=>{
  await f.send('Chèn ảnh vừa tạo vào bài viết ở trên');assert.equal(f.calls.length,0);assert.equal(f.last().artifacts[0].id,'previous');assertInline(f.document.querySelector('#chatLog .assistant:last-child'),1);
});
test('Yêu cầu reuse nhiều hơn ảnh có sẵn báo lỗi, không tự tạo thêm',{history:[user(BRIEF),answer(ARTICLE_PLAIN),user('Tạo ảnh'),answer('Đã tạo 1 ảnh theo yêu cầu.',{artifacts:[previous]})],seedImages:[previous]},async f=>{
  await f.send('Chèn 2 ảnh vừa tạo vào bài viết ở trên');assert.equal(f.calls.length,0);assert.match(f.$('status').textContent,/yêu cầu chèn 2 ảnh.*chỉ tìm thấy 1/);assert.equal(f.evaluate('conv.sides[0].h.length'),4);
});
test('Chèn ảnh upload dùng file thật, không gọi provider',{history:[user(BRIEF),answer(ARTICLE_PLAIN)],files:[{kind:'image',name:'ảnh-cửa-hàng.png',mime:'image/png',data:PNG}]},async f=>{
  await f.send('Dùng ảnh đính kèm chèn vào bài viết ở trên');assert.equal(f.calls.length,0);assert.equal(f.last().artifacts[0].name,'ảnh-cửa-hàng.png');assert.equal(f.last().artifacts[0].model,'Ảnh đính kèm');assertInline(f.document.querySelector('#chatLog .assistant:last-child'),1);
});
test('Không có bài thì báo lỗi trước khi gọi model',{},async f=>{await f.send('Thêm ảnh vào bài viết ở trên');assert.equal(f.calls.length,0);assert.match(f.$('status').textContent,/Chưa tìm thấy bài viết/);assert.equal(f.last(),undefined);});
test('Thiếu module ảnh chặn nút gửi và gọi trực tiếp',{missingModule:true},async f=>{await f.send(BRIEF);assert.equal(f.calls.length,0);assert.match(f.$('status').textContent,/chưa tải đủ/);await f.send(BRIEF,{direct:true});assert.equal(f.calls.length,0);});
test('Thiếu helper chèn ảnh không rơi xuống text',{missingSource:true},async f=>{await f.send(BRIEF);assert.equal(f.calls.length,0);assert.match(f.$('status').textContent,/chưa cập nhật đầy đủ/);});
test('Không có model ảnh: giữ bài, báo đúng lỗi, không giả ảnh',{noImageModels:true},async f=>{await f.send(BRIEF);assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.ok(f.last().text.includes('Bado Retail'));assert.match(f.last().imageError,/Chưa có model tạo ảnh/);assert.equal(f.document.querySelectorAll('#chatLog figure').length,0);});
test('Model ảnh đã chọn không tồn tại không tự đổi model',{savedModel:'removed-image'},async f=>{await f.send(BRIEF);assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.match(f.last().imageError,/removed-image/);});
test('Ảnh thứ hai lỗi vẫn giữ bài và ảnh đầu',{imageFailureAt:2},async f=>{await f.send(BRIEF);assert.equal(f.last().artifacts.length,1);assert.match(f.last().imageError,/Fixture image provider/);assertInline(f.document.querySelector('#chatLog .assistant'),1);});
test('Nút hủy thật giữ phần bài và ảnh đã hoàn thành',{cancelImageAt:2},async f=>{await f.send(BRIEF);assert.equal(f.last().artifacts.length,1);assert.match(f.$('status').textContent,/tạm dừng/);assertInline(f.document.querySelector('#chatLog .assistant'),1);});
test('Hủy streaming giữ văn bản, không bắt đầu tạo ảnh',{cancelText:true},async f=>{await f.send(BRIEF);assert.ok(f.last().text.includes('Bado Retail'));assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.match(f.$('status').textContent,/tạm dừng/);});
test('Hủy khi sửa câu trả lời lệch việc vẫn giữ bài đang nhận',{replies:[SCREENSHOT,ARTICLE],cancelTextAt:2},async f=>{await f.send(BRIEF);assert.ok(f.last().text.includes('Theo dõi mã sản phẩm'),f.last().text);assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.match(f.$('status').textContent,/tạm dừng/);});
test('Hủy khi viết tiếp giữ cả delta vừa nhận',{replies:[ARTICLE_PLAIN.slice(0,260),'\n\nDÒNG TIẾP TỤC ĐÃ NHẬN: nội dung mới cần được giữ sau khi tạm dừng.'],truncatedAt:1,cancelTextAt:2},async f=>{await f.send(BRIEF);assert.ok(f.last().text.includes('DÒNG TIẾP TỤC ĐÃ NHẬN'),f.last().text);assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.match(f.$('status').textContent,/tạm dừng/);});
test('Backend 409 dừng fallback model của text',{backendStatus:409},async f=>{await f.send(BRIEF);const text=f.calls.filter(x=>x.type==='text');assert.equal(text.length,1);assert.equal(text[0].body.model,'text-one');assert.equal(text[0].body.resume,undefined);assert.match(f.$('status').textContent,/CHAT_IMAGE_PIPELINE_REQUIRED/);assert.equal(f.calls.filter(x=>x.type==='image').length,0);assert.equal(f.last(),undefined);});
test('CONT409 giữ bài trước, dừng tại 2 request và không autosum/ảnh',{backendStatus:409,backendStatusFrom:2,truncatedAt:1,autoSum:true,reply:ARTICLE_PLAIN},async f=>{
  await f.send(BRIEF);assert.equal(f.calls.length,2);assert.ok(f.calls.every(x=>x.type==='text'));assert.ok(f.calls[1].body.prompt.startsWith('[Tự động viết tiếp]'));
  assert.equal(f.calls[0].body.model,'text-one');assert.equal(f.calls[1].body.model,'text-one');assert.ok(f.last().text.startsWith(ARTICLE_PLAIN));
  assert.match(f.last().text,/CHAT_IMAGE_PIPELINE_REQUIRED/);assert.equal(f.last().artifacts,undefined);assert.ok(f.$('status').classList.contains('error'));
});
test('Repair có nội dung dở rồi fatal vẫn giữ bài và dừng tác vụ phụ',{replies:[SCREENSHOT,ARTICLE_PLAIN.slice(0,330)],streamErrorAt:2,backendStatus:409,backendStatusFrom:3,autoSum:true},async f=>{
  await f.send(BRIEF);assert.equal(f.calls.length,3);assert.ok(f.calls.every(x=>x.type==='text'));assert.ok(f.calls[1].body.prompt.startsWith('Viết TOÀN BỘ bài viết hoàn chỉnh'));assert.equal(f.calls[2].body.resume,true);
  assert.ok(f.last().text.startsWith(ARTICLE_PLAIN.slice(0,330)));assert.match(f.last().text,/CHAT_IMAGE_PIPELINE_REQUIRED/);assert.equal(f.last().artifacts,undefined);assert.ok(f.$('status').classList.contains('error'));
});
test('Yêu cầu ảnh rõ tạo ảnh trong Chat, không hỏi model văn bản',{},async f=>{await f.send('Thiết kế hình ảnh marketing Bado Retail trên laptop, dashboard tiếng Việt, 16:9');assert.equal(f.calls.filter(x=>x.type==='text').length,0);assert.equal(f.calls.filter(x=>x.type==='image').length,1);assert.equal(f.evaluate('mode'),'chat');});
test('Prompt-only và không tạo ảnh giữ text, không gọi ảnh',{reply:'Nội dung tư vấn đúng yêu cầu, không tạo ảnh tự động.'},async f=>{
  await f.send('Viết prompt tạo ảnh marketing Bado Retail');await f.send('Viết bài marketing Bado Retail, không tạo ảnh');assert.equal(f.calls.filter(x=>x.type==='image'||x.type==='models').length,0);assert.equal(f.calls.filter(x=>x.type==='text').length,2);
});
test('Không viết prompt vẫn tạo ảnh thật theo yêu cầu',{},async f=>{await f.send('Viết bài marketing Bado Retail có 2 ảnh thật, không viết prompt');assert.equal(f.calls.filter(x=>x.type==='image').length,2);assertInline(f.document.querySelector('#chatLog .assistant'),2);});
test('So sánh 2 model có bố cục riêng, chỉ sinh một bộ ảnh',{compare:true,reply:body=>body.model==='text-two'?ARTICLE.replace('Theo dõi mã sản phẩm','Nội dung bản so sánh của model thứ hai. Theo dõi mã sản phẩm'):ARTICLE},async f=>{
  await f.send(BRIEF);assert.equal(f.calls.filter(x=>x.type==='text').length,2);assert.equal(f.calls.filter(x=>x.type==='image').length,2);
  const bubbles=[...f.document.querySelectorAll('#chatLog .cmprow .assistant')];assert.equal(bubbles.length,2);bubbles.forEach(node=>assertInline(node,2));
  const sides=f.evaluate('conv.sides');assert.notEqual(sides[0].h.at(-1).imageLayout.placements[0].offset,sides[1].h.at(-1).imageLayout.placements[0].offset);
});
test('Sửa một lần câu trả lời prompt-list rồi chèn ảnh',{replies:[SCREENSHOT,ARTICLE]},async f=>{await f.send(BRIEF);assert.equal(f.calls.filter(x=>x.type==='text').length,2);assert.ok(!f.last().text.includes('Midjourney'));assertInline(f.document.querySelector('#chatLog .assistant'),2);});
test('Đóng gói bài đang tạo, không lấy bài hoặc ack cũ',{history:[user('Viết bài cũ'),answer(ARTICLE_PLAIN.replaceAll('Bado Retail','OLD_BRAND')),user('Xuất ZIP'),answer('Đã chuẩn bị nội dung để xuất file.',{packageSource:{text:'OLD_PACKAGE_CONTENT',artifacts:[]}})]},async f=>{
  await f.send('Viết bài marketing Bado Retail mới kèm 2 ảnh và đóng gói thành ZIP');const message=f.last();assert.equal(message.packageSource,undefined);assert.equal(message.exportRequest.requested,true);
  await f.settled(()=>!!f.document.querySelector('#chatLog .assistant:last-child a[download$=".zip"]'));
  const link=f.document.querySelector('#chatLog .assistant:last-child a[download$=".zip"]'),blob=f.urls.get(link.href);assert.ok(blob);
  const entries=zipEntries(new Uint8Array(await blob.arrayBuffer())),markdown=[...entries].find(([name])=>name.endsWith('.md'));
  assert.ok(markdown);const text=new TextDecoder().decode(markdown[1]);assert.ok(text.includes('Bado Retail'));assert.ok(!text.includes('OLD_BRAND')&&!text.includes('OLD_PACKAGE_CONTENT'));assert.equal([...entries.keys()].filter(name=>name.startsWith('images/')).length,2);
});
test('Route fallback thật gửi lịch sử, vẫn dùng Chat',{history:[user('Bado Retail'),answer(ARTICLE_PLAIN)],reply:'Mô tả minh họa theo yêu cầu.'},async f=>{await f.send('Ảnh minh họa trông thế nào?');const route=f.calls.find(x=>x.type==='route');assert.ok(route);assert.equal(route.body.history.length,2);assert.equal(f.evaluate('mode'),'chat');});

// V78: the same pseudo-image markup reported in the user's screenshot.
const LEGACY_ARTICLE=ARTICLE.replace('[[ARK_IMAGE_1]]','![Quản lý tồn kho](IMAGE: Nhân viên kiểm kê (sổ tay), tỷ lệ 4:3)\n\n*Tên file gợi ý: ton-kho.webp*').replace('[[ARK_IMAGE_2]]','![Dashboard](IMAGE: Giao diện xanh trắng, tỷ lệ 16:9)\n\n*Tên file gợi ý: dashboard.webp*');
test('V78 legacy directives call image provider and appear inline',{reply:LEGACY_ARTICLE},async f=>{
  await f.send('Viết bài chuẩn SEO Bado Retail, ảnh minh họa trực tiếp từng phần.');
  const calls=f.calls.filter(x=>x.type==='image');assert.deepEqual(calls.map(x=>x.body.size),['4:3','16:9']);assert(calls.every(x=>x.body.chatRaster));
  assertInline(f.document.querySelector('#chatLog .assistant'),2);assert(!f.last().text.includes('IMAGE:'));assert(!f.last().text.includes('Tên file gợi ý'));
});
test('V78 old draft button recovers exact reply without text model',{history:[user('Viết bài marketing Bado Retail'),answer(LEGACY_ARTICLE)]},async f=>{
  const button=[...f.document.querySelectorAll('#chatLog button')].find(b=>b.textContent.startsWith('Tạo ảnh trong bài'));
  assert.ok(button);assert(!f.document.querySelector('#chatLog .assistant .md').textContent.includes('IMAGE:'));
  button.click();await f.settled(()=>f.calls.filter(x=>x.type==='image').length===2&&!f.$('workspace').classList.contains('busy'));
  assert.equal(f.calls.filter(x=>x.type==='text').length,0);assertInline(f.document.querySelector('#chatLog .assistant:last-child'),2);assert(!f.last().text.includes('IMAGE:'));
});
let failed=0;
for(const {name,options,run} of tests){let f;try{f=await fixture(options);await run(f);console.log('PASS '+name);}catch(error){failed++;console.error('FAIL '+name+'\n'+error.stack);}finally{await f?.close();}}
console.log(`${tests.length-failed}/${tests.length} nhóm Chat V75: Happy DOM, nguồn sản phẩm thật; không browser/provider live.`);
if(failed)process.exitCode=1;
