import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit' });
  process.exit(child.status ?? 1);
}
const root = new URL('../', import.meta.url), owner = 'owner@example.com', outsider = 'other@example.com';
const id = '11111111-1111-4111-8111-111111111111', otherId = '22222222-2222-4222-8222-222222222222';
const db = new DatabaseSync(':memory:');
db.exec(await readFile(new URL('migrations/0069_workspace_plus.sql', root), 'utf8'));
const env = { DB: { prepare(sql) { return { bind(...args) { const statement = db.prepare(sql); return {
  async run() { return { meta: statement.run(...args) }; }, async first() { return statement.get(...args) ?? null; }, async all() { return { results: statement.all(...args) }; }
}; } }; } } };
let researchCalls = 0, researchOverride;
const unexpected = () => { throw new Error('Không được gọi dịch vụ bên ngoài trong bài kiểm tra xóa lịch.'); };
const context = vm.createContext({ crypto, TextEncoder, TextDecoder, URL, Date, JSON, setTimeout, clearTimeout, AbortSignal, fetch: unexpected });
const source = await readFile(new URL('ark66-worker/plus69.js', root), 'utf8');
const main = new vm.SourceTextModule(source, { context });
const core = new vm.SourceTextModule(await readFile(new URL('ark66-worker/core.js', root), 'utf8'), { context });
const stubs = {
  './ai.js': { ask: unexpected }, './knowledge.js': { indexFile: unexpected, retrieve: unexpected },
  './sandbox67.js': { sandbox67: unexpected, safePath: unexpected, LANG: {} },
  '../lib/gen/ark65-research.js': { validateQuery: value => value, researchV65: async () => { researchCalls++; return researchOverride ? researchOverride() : { sources: [], errors: [] }; } },
  './browser67.js': { browser67: unexpected, browserUrl: unexpected }, './browser69.js': { browserDynamic69: unexpected }
};
await main.link(specifier => {
  if (specifier === './core.js') return core;
  const values = stubs[specifier]; assert.ok(values, 'Dependency ngoài phạm vi fixture: ' + specifier);
  return new vm.SyntheticModule(Object.keys(values), function () { for (const [name, value] of Object.entries(values)) this.setExport(name, value); }, { context });
});
await main.evaluate();
const { plus69, cron69 } = main.namespace;
const get = value => db.prepare('SELECT * FROM ark69_automations WHERE id=?').get(value);
function seed({ rowId = id, user = owner, status = 'ready', lease = null, result = '{"kept":"result"}' } = {}) {
  db.prepare('INSERT INTO ark69_automations(id,owner,name,query,kinds,interval_ms,channel,next_at,status,lease,updated,result) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(rowId, user, 'Lịch nghiên cứu', 'Câu hỏi công khai', '["web"]', 86400000, 'none', 0, status, lease, 1, result);
}
const remove = (user = owner, extra = {}) => plus69(env, user, { action: 'v69-auto-delete', id, confirm: true, ...extra });
let passed = 0;
async function test(name, run) {
  db.exec('DELETE FROM ark69_automations'); researchCalls = 0; researchOverride = null;
  await run(); passed++; console.log('PASS', name);
}

class Element {
  constructor(tag = 'div') { this.tagName = tag; this.children = []; this.attributes = {}; this.disabled = false; this.value = ''; this.dataset = {}; this.hidden = false; this.textContent = ''; }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; }
  querySelectorAll() { return []; }
  addEventListener() {}
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); }
}
async function ui() {
  const elements = new Map(), calls = [], notifications = [], changes = [];
  const node = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  let confirm = async () => true;
  const w = { show() {}, changed(action, body) { changes.push({ action, body }); }, toast(message, type) {
    notifications.push({ message, type }); return { finish(text, kind) { notifications.push({ message: text, type: kind }); } };
  } };
  const window = { ARKWorkspaceV65: w, ARKUIV71: { requireAsk: message => confirm(message) } };
  const document = { getElementById: node, createElement: tag => new Element(tag), querySelectorAll: () => [], querySelector: () => null };
  const runtime = vm.createContext({ window, document, location: { search: '?admin=1' }, URLSearchParams, Date, console,
    fetch: async (_url, options) => { const body = JSON.parse(options.body); calls.push(body); try { return { ok: true, status: 200, json: async () => await plus69(env, owner, body) }; } catch (error) { return { ok: false, status: error.status || 500, json: async () => ({ error: error.message }) }; } }
  });
  // Lỗi handler backend phải thành HTTP như bridge thật, không thành Promise reject của json().
  runtime.fetch = async (_url, options) => { const body = JSON.parse(options.body); calls.push(body); try { const result = await plus69(env, owner, body); return { ok: true, status: 200, json: async () => result }; } catch (error) { return { ok: false, status: error.status || 500, json: async () => ({ error: error.message }) }; } };
  vm.runInContext(await readFile(new URL('js/ark-workspace-plus-v69.js', root), 'utf8'), runtime);
  await window.ARK69.refreshAutomations();
  return { node, calls, notifications, changes, window, setConfirm(fn) { confirm = fn; }, row() { return node('a69List').children.find(child => child.className === 'entry'); } };
}

try {
  await test('API xác nhận/UUID/owner: không xóa lịch của tài khoản khác', async () => {
    seed();
    await assert.rejects(remove(owner, { confirm: false }), error => error.status === 400);
    await assert.rejects(remove(owner, { id: '../bad' }), error => error.status === 400);
    await assert.rejects(remove(outsider), error => error.status === 404);
    assert.equal(get(id).owner, owner);
  });
  await test('Xóa trạng thái đã dừng và kết quả: list/get không còn, owner khác giữ nguyên', async () => {
    seed({ rowId: otherId, user: outsider });
    for (const status of ['ready', 'done', 'failed', 'uncertain']) {
      seed({ status });
      const result = await remove(); assert.equal(result.ok, true); assert.equal(result.id, id);
      assert.equal(get(id), undefined);
      await assert.rejects(plus69(env, owner, { action: 'v69-auto-get', id }), error => error.status === 404);
      assert.equal((await plus69(env, owner, { action: 'v69-auto-list' })).rows.length, 0);
    }
    assert.ok(get(otherId));
  });
  await test('DELETE có guard lease: không thay đổi lịch đang chạy hoặc lease còn giữ', async () => {
    for (const state of [{ status: 'running', lease: null }, { status: 'running', lease: 'active' }, { status: 'done', lease: 'active' }]) {
      seed(state); const before = { ...get(id) };
      await assert.rejects(remove(), error => error.status === 409);
      assert.deepEqual({ ...get(id) }, before); db.prepare('DELETE FROM ark69_automations WHERE id=?').run(id);
    }
  });
  await test('Cron thật giữ kết quả đang chạy; xóa sau kết thúc không tái tạo lịch', async () => {
    seed(); let started, release;
    const ready = new Promise(resolve => { started = resolve; });
    researchOverride = () => { started(); return new Promise(resolve => { release = resolve; }); };
    const cron = cron69(env); await ready;
    assert.equal(get(id).status, 'running'); assert.ok(get(id).lease);
    await assert.rejects(remove(), error => error.status === 409);
    release({ sources: [{ url: 'https://example.com/source', title: 'Nguồn fixture' }], errors: [] }); await cron;
    assert.equal(get(id).status, 'done'); assert.equal(get(id).lease, null);
    assert.equal(JSON.parse(get(id).result).notification.status, 'none');
    await remove(); await cron69(env); assert.equal(get(id), undefined); assert.equal(researchCalls, 1);
  });
  await test('UI Xóa lịch: hủy không gửi DELETE và hiển thị toast thông tin', async () => {
    seed(); const view = await ui(); view.setConfirm(async () => false);
    const button = view.row().children.find(child => child.textContent === 'Xóa lịch'); assert.ok(button);
    await button.onclick(); assert.ok(get(id)); assert.equal(button.disabled, false);
    assert.equal(view.calls.filter(item => item.action === 'v69-auto-delete').length, 0);
    assert.equal(view.notifications.at(-1).type, 'info');
  });
  await test('UI xóa đúng một lần, clear kết quả, refresh và gửi sync hook', async () => {
    seed(); const view = await ui(), row = view.row();
    await row.children.find(child => child.textContent === 'Xem kết quả').onclick();
    let approve; view.setConfirm(() => new Promise(resolve => { approve = resolve; }));
    const button = row.children.find(child => child.textContent === 'Xóa lịch');
    const pending = button.onclick(); assert.equal(button.disabled, true); await button.onclick(); approve(true); await pending;
    assert.equal(view.calls.filter(item => item.action === 'v69-auto-delete').length, 1);
    assert.equal(get(id), undefined); assert.match(view.node('a69Out').textContent, /Đã xóa lịch/);
    assert.equal(view.row(), undefined); assert.equal(view.notifications.at(-1).type, 'ok');
    assert.equal(view.changes.filter(item => item.action === 'v69-auto-delete').length, 1);
    assert.equal(view.changes.find(item => item.action === 'v69-auto-delete').body.id, id);
  });
  await test('UI trạng thái running khóa xóa; race sau khi tải danh sách trả lỗi không thành công giả', async () => {
    seed({ status: 'running', lease: 'active' }); let view = await ui();
    assert.equal(view.row().children.find(child => child.textContent === 'Xóa lịch').disabled, true);
    db.prepare("UPDATE ark69_automations SET status='ready',lease=NULL WHERE id=?").run(id); view = await ui();
    db.prepare("UPDATE ark69_automations SET status='running',lease='cron-lease' WHERE id=?").run(id);
    await view.row().children.find(child => child.textContent === 'Xóa lịch').onclick();
    assert.ok(get(id)); assert.equal(get(id).lease, 'cron-lease'); assert.equal(view.notifications.at(-1).type, 'err');
    assert.equal(view.changes.filter(item => item.action === 'v69-auto-delete').length, 0);
  });
  console.log(`\n${passed} kiểm tra xóa Automation V69 đạt, SQLite thật + module backend/UI thực; không mạng ngoài.`);
} finally { db.close(); }
