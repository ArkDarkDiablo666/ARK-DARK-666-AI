// Hồi quy ý định và ảnh trong Chat. Tất cả phản hồi AI là fixture; không gọi nhà cung cấp.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { classifyDeliverable } from '../lib/gen/deliverable-intent.js';
import { routeIntent, siteIntent } from '../lib/gen/site.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = new URL('../', import.meta.url);
const bado = 'Thiết kế hình ảnh marketing công nghệ hiện đại cho phần mềm quản lý sản phẩm Bado Retail, giao diện dashboard tiếng Việt với danh sách sản phẩm, mã sản phẩm, giá bán, số lượng tồn kho và biểu đồ doanh thu, tông màu xanh dương và trắng, bố cục chuyên nghiệp, màn hình laptop đặt trên bàn làm việc, ánh sáng tự nhiên, phong cách SaaS, không sử dụng logo giả, tỷ lệ 16:9, độ phân giải cao.';
const rows = [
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
];
for (const [prompt, intent, image, imageOnly, ui] of rows) {
  const actual = classifyDeliverable(prompt);
  assert.deepEqual([actual.intent, actual.image, actual.imageOnly, actual.ui], [intent, image, imageOnly, ui], prompt);
}
assert.equal(classifyDeliverable(bado).aspect, '16:9');
assert.equal(classifyDeliverable(rows[1][0]).count, 2);
let modelCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => { modelCalls++; throw Error('Không được gọi mạng trong kiểm thử router'); };
assert.deepEqual(await (await routeIntent({ prompt: bado, current: 'chat', names: [], env: {} })).json(), { intent: 'image' });
assert.deepEqual(await (await siteIntent({ prompt: bado, hasFiles: false, names: [], env: {} })).json(), { intent: 'other' });
assert.equal(modelCalls, 0);
globalThis.fetch = originalFetch;

const chatSource = await readFile(new URL('js/chat-stream.js', root), 'utf8');
const genChat = chatSource.slice(chatSource.indexOf('  async function genChat('), chatSource.indexOf('  $("pauseBtn").addEventListener'));
assert.ok(genChat.includes('media.generate'));
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lp8AAAAASUVORK5CYII=';
const fixture = `<!doctype html><html><body>
<div id="workspace"></div><div id="chatOpts"></div><textarea id="prompt"></textarea>
<select id="model"><option value="text-fixture">text-fixture</option></select><select id="model2"><option value="">none</option></select>
<input id="persona"><input id="ires" value="1080"><input id="autoSum" type="checkbox"><div id="chatEmpty"></div><div id="chatLog"></div>
<script>
var $=id=>document.getElementById(id), attach=[], runCtl=null, editReq=false, pendingSum=Promise.resolve(), mode='chat', DEF_TITLE='New';
var conv={title:DEF_TITLE,id:'fixture',sides:[{h:[],s:'',up:0},{h:[],s:'',up:0}]};
var calls=[], saved=0, status='', failureAt=0, sourceOnly=false, PAUSE_MSG='Đã tạm dừng';
function cmpOn(){return false} function keepN(){return 40}
function setBusy(value){$('workspace').classList.toggle('busy',value);if(value)runCtl=new AbortController()}
function setStatus(text){status=text} function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;')}
function macts(...buttons){const e=document.createElement('div');e.append(...buttons);return e}
function msgBtn(t,title,fn){const b=document.createElement('button');b.textContent=t;b.onclick=fn;return b}
function liveBubble(){const el=document.createElement('div');return {el,set(t){el.textContent=t},setThink(){},stop(){}}}
function ctxOf(){return {history:[],summary:'',codeFiles:[]}}
async function streamChat(body,onText){calls.push({type:'text',body});onText('# Bado Retail\\n\\nBài marketing đầy đủ.', '');return {text:'# Bado Retail\\n\\nBài marketing đầy đủ.',model:'text-fixture',truncated:false}}
async function fetchModels(){return {models:[{id:'image-fixture',kind:'image'},{id:'vector-fixture',kind:'text'}],default:'image-fixture'}}
async function post(body){calls.push({type:'image',body});if(failureAt&&calls.filter(x=>x.type==='image').length>=failureAt)throw Error('Fixture image failure');return body.svg?{svgs:['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>'],usedModel:'vector-fixture'}:{images:[${JSON.stringify(png)}],usedModel:'image-fixture'}}
function autoSwitch(){} function renderAttach(){} function autoDemo(){} function hasCode(){return false}
function persist(){saved++} function save(){} function summarize(){return Promise.resolve()}
function renderChat(){$('chatLog').replaceChildren();for(const m of conv.sides[0].h){const d=document.createElement('div');d.textContent=m.text;window.ARKChatImages?.render(d,m.artifacts);$('chatLog').append(d)}}
var Toast={notify(){}}, ARKChatArtifacts={decorate(m){m.decorated=true},sourceForRequest(){return sourceOnly?{}:null}};
function saveBlob(){}
</script><script src="/js/chat-images.js?v=75"></script><script src="/js/chat-media-source-v75.js?v=75"></script><script>${genChat}</script></body></html>`;
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') { response.setHeader('content-type', 'text/html; charset=utf-8'); response.end(fixture); return; }
  if (!['/js/chat-images.js', '/js/chat-media-source-v75.js', '/lib/gen/deliverable-intent.js'].includes(path)) { response.statusCode = 404; response.end(); return; }
  response.setHeader('content-type', 'text/javascript; charset=utf-8');
  response.end(await readFile(new URL(path.slice(1), root)));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const address = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(address);
  const run = async (prompt, fail = 0, exportOnly = false) => page.evaluate(async ({prompt,fail,exportOnly}) => {
    calls=[];failureAt=fail;sourceOnly=exportOnly;conv={title:DEF_TITLE,id:'fixture',sides:[{h:[],s:'',up:0},{h:[],s:'',up:0}]};
    $('prompt').value=prompt;
    await genChat();
    return {calls,history:conv.sides[0].h,status,mode,model:$('model').value,busy:$('workspace').classList.contains('busy')};
  }, {prompt,fail,exportOnly});
  const direct = await run(bado);
  assert.equal(direct.mode, 'chat');
  assert.equal(direct.model, 'text-fixture');
  assert.deepEqual(direct.calls.map(call => call.type), ['image']);
  assert.equal(direct.calls[0].body.model, 'image-fixture');
  assert.equal(direct.calls[0].body.size, '16:9');
  assert.equal(direct.history[1].artifacts.length, 1);
  assert.equal(direct.history[1].artifacts[0].storage, 'indexeddb');
  assert.equal(direct.history[1].decorated, true);
  assert.equal(direct.busy, false);
  const descriptor = direct.history[1].artifacts[0];
  assert.ok(!JSON.stringify(descriptor).includes('base64'));
  await page.reload();
  assert.ok(await page.evaluate(async artifact => (await ARKChatImages.readBlob(artifact)).size, descriptor));

  const article = await run('Viết bài marketing Bado Retail kèm 2 ảnh minh họa, tỷ lệ 16:9');
  assert.deepEqual(article.calls.map(call => call.type), ['text','image','image']);
  assert.equal(article.calls[0].body.chatImage, true);
  assert.ok(article.history[1].text.includes('Bài marketing đầy đủ'));
  assert.equal(article.history[1].artifacts.length, 2);

  const plain = await run('Viết bài marketing Bado Retail');
  assert.deepEqual(plain.calls.map(call => call.type), ['text']);
  assert.ok(!plain.history[1].artifacts);

  const failed = await run('Viết bài marketing Bado Retail kèm 2 ảnh minh họa', 2);
  assert.equal(failed.history[1].artifacts.length, 1);
  assert.ok(failed.history[1].text.includes('Bài marketing đầy đủ'));
  assert.ok(failed.status.includes('Fixture image failure'));
  assert.ok(!failed.status.includes('Đã hoàn tất'));

  const onlyExport = await run('Đóng gói bài viết và ảnh ở trên thành ZIP', 0, true);
  assert.equal(onlyExport.calls.length, 0);
  assert.equal(onlyExport.history[1].decorated, true);
  assert.deepEqual(errors, []);
  console.log(`PASS: ${rows.length} intent cases; server image/site guards (0 model calls); inline image; article + 2 images; plain article; partial image failure; export-only; IndexedDB reload; no browser exceptions.`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
