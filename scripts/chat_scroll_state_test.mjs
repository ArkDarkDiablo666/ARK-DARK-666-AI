// Kiểm tra hợp đồng giữ cuộn bằng DOM mô phỏng; kiểm tra bố cục thật nằm ở chat_scroll_regression.py.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frames = [], observers = [], events = new Map();
class Element {
  constructor(name, height = 0) {
    this.name = name; this.children = []; this.parentElement = null; this.clientHeight = height;
    this.height = height; this.clientTop = 0; this.scrollLeft = 0; this._top = 0;
    this.dataset = {}; this.style = { overflowY: 'visible' }; this.listeners = new Map();
    this.isConnected = true; this.hidden = false; this._scrollHeight = null;
    const classes = new Set(); this.classList = { contains: value => classes.has(value), add: value => classes.add(value), remove: value => classes.delete(value) };
    this.value = '';
  }
  get scrollHeight() { return this._scrollHeight ?? Math.max(this.clientHeight, this.children.reduce((sum, row) => sum + row.height, 0)); }
  set scrollHeight(value) { this._scrollHeight = value; }
  get scrollTop() { return this._top; }
  set scrollTop(value) { this._top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight)); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
  getBoundingClientRect() {
    let top = this.parentElement ? this.parentElement.getBoundingClientRect().top - this.parentElement.scrollTop : 0;
    if (this.parentElement) for (const row of this.parentElement.children) { if (row === this) break; top += row.height; }
    return { top, bottom: top + this.height, height: this.height };
  }
  closest(selector) { if (selector === '[hidden]') return this.hidden ? this : this.parentElement?.closest(selector); return null; }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  appendChild(row) { if (row.parentElement) row.remove(); row.parentElement = this; this.children.push(row); return row; }
  append(...rows) { rows.forEach(row => this.appendChild(row)); }
  insertBefore(row, target) {
    if (!target) return this.appendChild(row);
    if (row.parentElement) row.remove();
    const index = this.children.indexOf(target); assert(index >= 0);
    row.parentElement = this; this.children.splice(index, 0, row); return row;
  }
  remove() { if (this.parentElement) this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1); this.parentElement = null; }
}
const html = new Element('html', 850), body = new Element('body', 850), outer = new Element('workspace', 600), log = new Element('chatLog', 400);
html.style.overflowY = 'hidden'; html.append(body); body.append(outer); outer.append(log);
outer.style.overflowY = log.style.overflowY = 'auto'; outer.scrollHeight = 850;
const ids = new Map([['chatLog', log], ['workspace', outer], ['chatEmpty', new Element('chatEmpty')], ['prompt', new Element('prompt')]]);
const document = { documentElement: html, body, scrollingElement: html,
  getElementById: id => ids.get(id), createElement: name => new Element(name, 100),
  addEventListener: (name, handler) => events.set(name, handler) };
const context = vm.createContext({ document, window: {}, getComputedStyle: el => el.style,
  requestAnimationFrame: callback => frames.push(callback),
  ResizeObserver: class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} unobserve() {} },
  MutationObserver: class { observe() {} }, TextEncoder, console });
vm.runInContext(fs.readFileSync(path.join(root, 'js/chat-scroll.js'), 'utf8'), context);
const scroll = context.window.ARKChatScroll;
const flush = () => { while (frames.length) frames.shift()(); };
const userScroll = top => { log.scrollTop = top; events.get('scroll')({ target: log }); };
const resize = () => observers.forEach(observer => observer.callback());
const checks = [];
const pass = label => { checks.push(label); console.log('[PASS]', label); };
for (let i = 0; i < 12; i++) { const row = new Element('row', 100); row.dataset.chatIndex = String(i); log.append(row); }
outer.scrollTop = 60;
scroll.restore(scroll.capture('a')); flush();
assert.equal(log.scrollTop, 800); assert.equal(outer.scrollTop, 60);
pass('Opening a conversation follows the end and preserves the outer panel');

let saved = scroll.capture('a'); log.lastElementChild.height += 300;
scroll.restore(saved); flush(); assert.equal(log.scrollTop, 1100);
pass('A streaming update follows the end while pinned');

userScroll(520); saved = scroll.capture('a'); log.lastElementChild.height += 300;
scroll.restore(saved); flush(); assert.equal(log.scrollTop, 520);
pass('Streaming preserves an earlier reading position');

scroll.toEnd('a'); flush(); saved = scroll.capture('a');
log.lastElementChild.height += 200; scroll.restore(saved);
log.listeners.get('wheel')({ deltaY: -40 }); userScroll(log.scrollTop - 40);
const readTop = log.scrollTop; flush(); assert.equal(log.scrollTop, readTop);
pass('A pending animation frame cannot undo a user scroll of 40px');

scroll.toEnd('a'); flush(); log.lastElementChild.height += 500; resize();
assert.equal(log.scrollHeight - log.clientHeight - log.scrollTop, 0);
userScroll(340); log.lastElementChild.height += 500; resize(); assert.equal(log.scrollTop, 340);
pass('Late artifact growth follows only a pinned reader');

saved = scroll.capture('empty'); while (log.children.length) log.lastElementChild.remove();
scroll.restore(saved); flush(); assert.equal(log.scrollTop, 0); assert.equal(outer.scrollTop, 0);
pass('A new empty conversation resets panel scrolling');

const generated = [], notifications = [];
Object.assign(context, { $: id => ids.get(id), cmp: false, cmpOn: () => context.cmp,
  genChat: options => generated.push(options), Toast: { notify: (message, kind) => notifications.push({message, kind}) },
  conv: { id: 'render', sides: [{ h: [{ role: 'user', text: 'Question' }, { role: 'assistant', text: 'Answer' }] }, { h: [] }] },
  esc: text => text, msgBtn: (label, title, action) => { const button = new Element('button'); button.label = label; button.title = title; button.action = action; return button; },
  macts: (...buttons) => { const actions = new Element('actions'); actions.append(...buttons); return actions; },
  bubble: () => new Element('assistant', 500), chatRewind() {}, renderMemInfo() {} });
const memory = fs.readFileSync(path.join(root, 'js/chat-memory.js'), 'utf8');
// V79: renderChat now depends on recoverableDraft. Load its REAL implementation and
// image/source modules, not a stub that hides the recovery path from this regression.
for (const file of ['js/chat-images.js', 'js/chat-media-source-v75.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
function sourceSection(start, end) {
  const from = memory.indexOf(start), to = memory.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `Missing product source section: ${start}`);
  return memory.slice(from, to);
}
vm.runInContext(sourceSection('  const recoverableDraft =', '  const bubble ='), context, { filename: 'chat-memory:recoverableDraft' });
vm.runInContext(sourceSection('  function renderChat() {', '  function renderConvList()'), context, { filename: 'chat-memory:renderChat' });
context.renderChat(); flush(); const oldRows = [...log.children];
context.conv.sides[0].h.push({ role: 'user', text: 'Second question' }, { role: 'assistant', text: 'Second answer' });
context.renderChat(); flush();
assert.equal(log.children.length, 4); assert.equal(log.children[0], oldRows[0]); assert.equal(log.children[1], oldRows[1]);
pass('Completion preserves unchanged DOM rows instead of clearing the chat');

const before = log.children[3]; context.conv.sides[0].h[3].artifacts = [{ type: 'image' }];
context.renderChat(); flush(); assert.notEqual(log.children[3], before); assert.equal(log.children[1], oldRows[1]);
pass('Changed artifacts rebuild only their own reply');
// Re-render an older reply with exactly the pseudo-image syntax from V78.
const legacy = '# Bado Retail: quản lý hàng hóa\n\nTheo dõi tồn kho, giá bán và đơn hàng trên cùng một màn hình.\n\n![Dashboard](IMAGE: Giao diện xanh trắng, tỷ lệ 16:9)\n\n## Quét mã vạch\n\nKiểm tra thông tin sản phẩm và giảm thao tác thủ công.\n\n![Mã vạch](IMAGE: Nhân viên quét mã, tỷ lệ 1:1)\n';
const user = text => ({role:'user', text});
const reply = (text, extra={}) => ({role:'assistant', text, ...extra});
const recoverButton = row => row.children.flatMap(child => child.children).find(button => button.label?.startsWith('Tạo ảnh trong bài'));
const oldDraft = reply(legacy);
context.conv = {id:'recovery', sides:[{h:[user('Viết bài marketing Bado Retail kèm ảnh'), oldDraft, user('Tiếp theo'), reply('Another reply')]},{h:[]}]};
context.renderChat(); flush();
const draftRow = log.children[1], button = recoverButton(draftRow);
assert.equal(button?.label, 'Tạo ảnh trong bài (2)');
assert.equal(generated.length, 0); assert.equal(oldDraft.text, legacy);
pass('Legacy IMAGE directives expose the actual recovery button without generating on render');
userScroll(250); const recoveryTop = log.scrollTop;
context.renderChat(); flush();
assert.equal(log.children[1], draftRow); assert.equal(recoverButton(log.children[1]), button); assert.equal(log.scrollTop, recoveryTop);
pass('Recovery button and reading position survive an unchanged Chat render');
outer.classList.add('busy'); button.action(); outer.classList.remove('busy');
assert.equal(generated.length, 0); assert.equal(notifications.at(-1)?.kind, 'warn');
ids.get('prompt').value = 'Unsaved input'; button.action();
assert.equal(generated.length, 0); assert.equal(ids.get('prompt').value, 'Unsaved input'); assert.equal(notifications.at(-1)?.kind, 'warn');
ids.get('prompt').value = ''; button.action();
assert.equal(generated.length, 1); assert.equal(generated[0].articleIndex, 1); assert.match(ids.get('prompt').value, /giữ nguyên nội dung/);
pass('Recovery blocks concurrent work, preserves unsent input, and sends the selected article index only on click');
context.conv = {id:'opt-out', sides:[{h:[user('Viết bài marketing, không cần tạo ảnh'), reply(legacy), user('Viết prompt tạo ảnh'), reply(legacy), user('Viết bài kèm ảnh'), reply(legacy,{artifacts:[{kind:'image',id:'completed'}]})]},{h:[]}]};
context.renderChat(); flush();
for (const index of [1,3,5]) assert.equal(recoverButton(log.children[index]), undefined);
assert.equal(generated.length, 1);
pass('No recovery button for opt-out, prompt-only request or existing artifacts');
console.log(JSON.stringify({ scope: 'Node VM with explicit DOM geometry; browser layout requires the separate Chromium suite', passed: checks.length, checks }, null, 2));
