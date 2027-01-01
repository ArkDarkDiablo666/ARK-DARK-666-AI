// Kiểm thử ngoại tuyến với DOM/IndexedDB fixture; KHÔNG thay thế kiểm thử trình duyệt thật.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { classifyDeliverable } from '../lib/gen/deliverable-intent.js';
import { routeIntent, siteIntent } from '../lib/gen/site.js';

const bado = 'Thiết kế hình ảnh marketing công nghệ hiện đại cho phần mềm quản lý sản phẩm Bado Retail, giao diện dashboard tiếng Việt với danh sách sản phẩm, mã sản phẩm, giá bán, số lượng tồn kho và biểu đồ doanh thu, tông màu xanh dương và trắng, bố cục chuyên nghiệp, màn hình laptop đặt trên bàn làm việc, ánh sáng tự nhiên, phong cách SaaS, không sử dụng logo giả, tỷ lệ 16:9, độ phân giải cao.';
const cases = [
  [bado, 'image', true, true, false],
  ['Viết bài marketing Bado Retail kèm 2 ảnh minh họa', 'chat', true, false, false],
  ['Viết bài marketing Bado Retail', 'chat', false, false, false],
  ['Viết bài marketing Bado Retail, không tạo ảnh', 'chat', false, false, false],
  ['Viết bài marketing Bado Retail, chưa cần tạo ảnh', 'chat', false, false, false],
  ['Viết bài về cách tạo ảnh AI', 'chat', false, false, false],
  ['Viết prompt tạo ảnh marketing Bado Retail', 'chat', false, false, false],
  ['Giải thích cách tạo ảnh dashboard', 'chat', false, false, false],
  ['Tạo website dashboard Bado Retail có ảnh banner marketing', 'code', false, false, false],
  ['Thiết kế giao diện dashboard Figma', 'image', false, false, true],
  ['Đóng gói bài viết và ảnh ở trên thành ZIP', 'chat', false, false, false],
  ['Tạo file Word cho bài viết ở trên', 'chat', false, false, false],
  ['Write a marketing article with an image', 'chat', true, false, false],
  ['Design an image of a dashboard on a laptop', 'image', true, true, false],
  ['Tạo ảnh SVG logo Bado', 'image', true, true, false],
  ['Viết file main.py để tạo ảnh', 'code', false, false, false],
  ['Viết hàm tạo ảnh bằng Python', 'code', false, false, false],
  ['Tạo dashboard bằng React', 'code', false, false, false]
];
for (const [prompt, intent, image, imageOnly, ui] of cases) {
  const got = classifyDeliverable(prompt);
  assert.deepEqual([got.intent, got.image, got.imageOnly, got.ui], [intent, image, imageOnly, ui], prompt);
}
assert.equal(classifyDeliverable(bado).aspect, '16:9');
assert.equal(classifyDeliverable(cases[1][0]).count, 2);
let network = 0;
const nativeFetch = globalThis.fetch;
globalThis.fetch = async () => { network++; throw Error('AI network not allowed'); };
try {
  assert.deepEqual(await (await routeIntent({ prompt: bado, current: 'chat', names: [], env: {} })).json(), { intent: 'image' });
  assert.deepEqual(await (await siteIntent({ prompt: bado, hasFiles: false, names: [], env: {} })).json(), { intent: 'other' });
  assert.equal(network, 0);
} finally { globalThis.fetch = nativeFetch; }

class Element {
  constructor() {
    this.children = []; this.value = ''; this.textContent = ''; this.innerHTML = ''; this.hidden = false;
    this.scrollTop = 0; this.scrollHeight = 100; this.clientHeight = 80; this.isConnected = true;
    const classes = new Set();
    this.classList = { contains: name => classes.has(name), toggle(name, value) { value ? classes.add(name) : classes.delete(name); } };
  }
  append(...values) { this.children.push(...values); }
  appendChild(value) { this.children.push(value); return value; }
  replaceChildren(...values) { this.children = values; }
  addEventListener() {}
  focus() {}
}
const persisted = new Map();
function indexedDBFixture() {
  return { open() {
    const opening = {};
    opening.result = {
      objectStoreNames: { contains: () => true }, close() {},
      transaction() {
        const transaction = {};
        transaction.objectStore = () => ({
          get(key) { const request = { result: persisted.get(key) }; queueMicrotask(() => transaction.oncomplete?.()); return request; },
          put(value, key) { persisted.set(key, value); const request = { result: key }; queueMicrotask(() => transaction.oncomplete?.()); return request; }
        });
        return transaction;
      }
    };
    queueMicrotask(() => opening.onsuccess?.());
    return opening;
  } };
}
const local = new Map(), elements = new Map();
const context = vm.createContext({
  console, URL, Blob, Promise, AbortController, TextEncoder, TextDecoder, crypto: webcrypto, setTimeout, clearTimeout,
  document: { readyState: 'loading', addEventListener() {}, createElement: () => new Element(), getElementById(id) { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); } },
  indexedDB: indexedDBFixture(),
  localStorage: { getItem: key => local.get(key) || '', setItem: (key,value) => local.set(key,value) },
  fetch: async url => { if (!String(url).startsWith('data:image/')) throw Error('External fetch prohibited'); return nativeFetch(url); }
});
context.window = context;
const setup = `
var $=id=>document.getElementById(id), attach=[], runCtl=null, editReq=false, pendingSum=Promise.resolve(), summaryRunning86=false, mode='chat', DEF_TITLE='New';
var conv={title:DEF_TITLE,id:'fixture',sides:[{h:[],s:'',up:0},{h:[],s:'',up:0}]};
var fixtureReply="", calls=[], saved=0, status='', failureAt=0, sourceOnly=false, cancelImage=false, PAUSE_MSG='Đã tạm dừng';
$('model').value='text-fixture';$('ires').value='1080';
function cmpOn(){return false} function keepN(){return 40}
function setBusy(value){$('workspace').classList.toggle('busy',value);if(value)runCtl=new AbortController()}
function setStatus(text){status=text} function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;')}
function macts(...buttons){const e=document.createElement('div');e.append(...buttons);return e}
function msgBtn(t,title,fn){const b=document.createElement('button');b.textContent=t;b.onclick=fn;return b}
function liveBubble(){const el=document.createElement('div');return {el,set(t){el.textContent=t},setThink(){},stop(){}}}
function ctxOf(){return {history:[],summary:'',codeFiles:[]}}
async function streamChat(body,onText){calls.push({type:'text',body});const text=fixtureReply||'# Bado Retail\\n\\nBài marketing đầy đủ.';onText(text, '');return {text,model:'text-fixture',truncated:false}}
async function fetchModels(){return {models:[{id:'image-fixture',kind:'image'},{id:'vector-fixture',kind:'text'}],default:'image-fixture'}}
async function post(body){calls.push({type:'image',body});if(cancelImage)runCtl.abort();if(failureAt&&calls.filter(x=>x.type==='image').length>=failureAt)throw Error('Fixture image failure');return body.svg?{svgs:['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>'],usedModel:'vector-fixture'}:{images:['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lp8AAAAASUVORK5CYII='],usedModel:'image-fixture'}}
function autoSwitch(){} function renderAttach(){} function autoDemo(){} function hasCode(){return false}
function persist(){saved++} function save(){} function summarize(){calls.push({type:'summarize'});return Promise.resolve()}
function renderChat(){$('chatLog').replaceChildren();for(const m of conv.sides[0].h){const d=document.createElement('div');d.textContent=m.text;window.ARKChatImages?.render(d,m.artifacts);$('chatLog').append(d)}}
var Toast={notify(){}}, ARKChatArtifacts={decorate(m){m.decorated=true},sourceForRequest(){return sourceOnly?{}:null}};
function saveBlob(){}
`;
vm.runInContext(setup, context);
vm.runInContext(await readFile(new URL('../js/chat-images.js', import.meta.url), 'utf8'), context);
vm.runInContext(await readFile(new URL('../js/chat-media-source-v75.js', import.meta.url), 'utf8'), context);
// Chỉ thay bộ nạp module của browser bằng module thật đã import ở trên; logic sinh/lưu ảnh giữ nguyên.
context.ARKChatImages.plan = async (prompt,options) => classifyDeliverable(prompt,options);
const source = await readFile(new URL('../js/chat-stream.js', import.meta.url), 'utf8');
vm.runInContext(source.slice(source.indexOf('  async function genChat('), source.indexOf('  $("pauseBtn").addEventListener')), context);
async function run(prompt, fail = 0, exportOnly = false, cancel = false) {
  context.calls = []; context.failureAt = fail; context.sourceOnly = exportOnly; context.cancelImage = cancel;
  context.conv = { title: 'New', id: 'fixture', sides: [{h:[],s:'',up:0},{h:[],s:'',up:0}] };
  elements.get('prompt') || context.document.getElementById('prompt');
  elements.get('prompt').value = prompt;
  await context.genChat();
  return JSON.parse(JSON.stringify({ calls:context.calls, history:context.conv.sides[0].h, status:context.status, mode:context.mode, model:elements.get('model').value, busy:elements.get('workspace').classList.contains('busy') }));
}
const direct = await run(bado);
assert.deepEqual(direct.calls.map(call => call.type), ['image']);
assert.equal(direct.mode, 'chat'); assert.equal(direct.model, 'text-fixture'); assert.equal(direct.busy, false);
assert.equal(direct.calls[0].body.model, 'image-fixture'); assert.equal(direct.calls[0].body.size, '16:9');
assert.equal(direct.history[1].artifacts.length, 1); assert.equal(direct.history[1].artifacts[0].storage, 'indexeddb');
assert.equal(direct.history[1].decorated, true);
const descriptor = direct.history[1].artifacts[0];
assert.ok(!JSON.stringify(descriptor).includes('base64'));
assert.ok((await context.ARKChatImages.readBlob(descriptor)).size > 0);
const article = await run('Viết bài marketing Bado Retail kèm 2 ảnh minh họa, tỷ lệ 16:9');
assert.deepEqual(article.calls.map(call => call.type), ['text','image','image']);
assert.equal(article.calls[0].body.chatImage, true); assert.equal(article.history[1].artifacts.length, 2);
assert.ok(article.history[1].text.includes('Bài marketing đầy đủ'));
const plain = await run('Viết bài marketing Bado Retail');
assert.deepEqual(plain.calls.map(call => call.type), ['text']); assert.ok(!plain.history[1].artifacts);
const partial = await run('Viết bài marketing Bado Retail kèm 2 ảnh minh họa', 2);
assert.equal(partial.history[1].artifacts.length, 1); assert.ok(partial.history[1].text.includes('Bài marketing đầy đủ'));
assert.ok(partial.status.includes('Fixture image failure')); assert.ok(!partial.status.includes('Đã hoàn tất'));
const cancelled = await run('Viết bài marketing Bado Retail kèm ảnh minh họa', 0, false, true);
assert.ok(cancelled.status.includes('Đã tạm dừng')); assert.ok(cancelled.history[1].text.includes('Bài marketing đầy đủ')); assert.ok(!cancelled.history[1].artifacts);
const exported = await run('Đóng gói bài viết và ảnh ở trên thành ZIP', 0, true);
assert.equal(exported.calls.length, 0); assert.equal(exported.history[1].decorated, true);
elements.get('autoSum').checked = true;
const exportWithSummary = await run('Đóng gói bài viết và ảnh ở trên thành ZIP', 0, true);
assert.equal(exportWithSummary.calls.length, 0);
elements.get('autoSum').checked = false;
context.attach = [{name:'new.txt',kind:'text',data:'new content'}];
const exportWithAttachment = await run('Đóng gói bài viết và ảnh ở trên thành ZIP', 0, true);
assert.deepEqual(exportWithAttachment.calls.map(call => call.type), ['text']);
console.log('PASS: 18 intent cases + 2 server guards (0 AI calls); direct image, text + 2 images, plain text, partial image failure, cancel preservation, export-only without summarize, new attachments, IndexedDB fixture readback. Browser E2E remains separate.');

// V78 exact syntax from the reported OmniStock reply; actual generate/store/layout code.
const screenshotDraft = `# OmniStock: Ứng dụng quản lý sản phẩm bán lẻ

Quản lý tồn kho thủ công gây sai lệch dữ liệu và tăng thời gian kiểm kê.

![Quản lý tồn kho thủ công](IMAGE: Nhân viên kiểm kê (sổ tay và giấy tờ), ánh đèn vàng ấm, tỷ lệ 4:3)

*Tên file gợi ý: quan-ly-ton-kho-thu-cong.webp*

## Dashboard

OmniStock kết nối hoạt động cửa hàng và theo dõi doanh thu hàng ngày.

![Giao diện dashboard](IMAGE: Mockup điện thoại và máy tính bảng, tông xanh trắng, tỷ lệ 16:9)

*Tên file gợi ý: dashboard.webp*

## Quét mã vạch

Nhân viên tra cứu mã và số lượng hàng hóa tại kệ.

![Quét mã vạch](IMAGE: Cận cảnh bàn tay quét tem,
ánh sáng rõ, tỷ lệ 1:1)

*Tên file gợi ý: quet-ma-vach.webp*

## Liên hệ

Tìm hiểu giải pháp quản lý sản phẩm phù hợp với cửa hàng.`;
const scan=context.ARKChatImages.scanImageDirectives(screenshotDraft);
assert.equal(scan.length,3);assert.deepEqual(Array.from(scan,x=>x.aspect),['4:3','16:9','1:1']);
const mixedCode='```md\n![Example](IMAGE: keep me)\n```\n\n'+screenshotDraft;
assert.equal(context.ARKChatImages.scanImageDirectives(mixedCode).length,3);
assert.equal(context.ARKChatImages.scanImageDirectives('![real](https://example.com/real.png)\n> ![quoted](IMAGE: example)\n    ![code](IMAGE: example)').length,0);
const parsed=context.ARKChatImages.prepareArticle(screenshotDraft,3);
assert(!parsed.text.includes('IMAGE:'));assert(!parsed.text.includes('Tên file gợi ý'));assert(parsed.slots[0].offset<parsed.text.indexOf('## Dashboard'));
context.fixtureReply=screenshotDraft;
const legacy=await run('Viết bài chuẩn SEO về OmniStock. Hình ảnh minh họa trực tiếp trong từng phần.');
assert.equal(legacy.calls.filter(x=>x.type==='image').length,3);
assert.deepEqual(legacy.calls.filter(x=>x.type==='image').map(x=>x.body.size),['4:3','16:9','1:1']);
assert.equal(legacy.history[1].imageLayout.placements.length,3);assert(!legacy.history[1].text.includes('IMAGE:'));
assert(legacy.calls.find(x=>x.type==='image').body.prompt.includes('sổ tay'));
assert(legacy.calls.filter(x=>x.type==='image').every(x=>x.body.chatRaster));
const explicit=await run('Viết bài marketing OmniStock kèm 2 ảnh, tỷ lệ 16:9');
assert.deepEqual(explicit.calls.filter(x=>x.type==='image').map(x=>x.body.size),['16:9','16:9']);
const noConsent=await run('Viết bài marketing OmniStock');
assert.equal(noConsent.calls.filter(x=>x.type==='image').length,0);
assert(noConsent.status.includes('chưa yêu cầu tạo ảnh'));
const optOut=await run('Viết bài marketing OmniStock, không cần ảnh');
assert.equal(optOut.calls.filter(x=>x.type==='image').length,0);
const failedLegacy=await run('Viết bài marketing OmniStock kèm ảnh minh họa',2);
assert.equal(failedLegacy.history[1].artifacts.length,1);assert(failedLegacy.status.includes('Fixture image failure'));
context.calls=[];context.failureAt=0;context.conv={title:'Draft',id:'old',sides:[{h:[{role:'user',text:'Viết bài marketing OmniStock'},{role:'assistant',text:screenshotDraft,model:'text-fixture'}],s:'',up:0},{h:[],s:'',up:0}]};
elements.get('prompt').value='vẫn chưa có ảnh được tạo';await context.genChat();
assert.deepEqual(Array.from(context.calls,x=>x.type),['image','image','image']);
assert.equal(context.conv.sides[0].h.at(-1).imageLayout.placements.length,3);
assert(!context.conv.sides[0].h.at(-1).text.includes('IMAGE:'));
assert(context.conv.sides[0].h[1].text.includes('IMAGE:'));
assert.equal(classifyDeliverable('Viết bài chuẩn SEO về phần mềm quản lý sản phẩm, ảnh minh họa trực tiếp').image,true);
assert.equal(classifyDeliverable('Viết bài marketing. Ảnh: mỗi mục một ảnh, tỷ lệ 16:9').image,true);
console.log('PASS V78: screenshot syntax, per-image ratios, actual raster calls, placement, explicit count, no consent, opt-out, partial failure, legacy draft recovery. No provider network.');
