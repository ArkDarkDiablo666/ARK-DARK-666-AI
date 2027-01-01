/* V77: real API entrypoints + SQLite admin session; no network or AI provider calls. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet as cleanPage, onRequestHead as cleanPageHead, onRequest as cleanPageAny} from '../functions/ark-workspace-v65.js';
import {onRequestGet as htmlPage} from '../functions/ark-workspace-v65.html.js';
import {onRequestPost as work} from '../functions/api/ark-workspace-v65.js';
import {onRequestPost as cloud} from '../functions/api/ark-cloud-v66.js';
import {onRequestPost as data} from '../functions/api/ark-data-v74.js';
import {onRequestPost as integrations} from '../functions/api/ark-integrations-v74.js';
import {onRequestPost as ticket, onRequestGet as socket} from '../functions/api/ark-collab-v69.js';
import {requireWorkspaceAdmin} from '../lib/workspace-admin-v77.js';

const sq = new DatabaseSync(':memory:');
sq.exec('CREATE TABLE ark_admin_sessions(token_hash TEXT PRIMARY KEY,email TEXT,sub TEXT,created_at INTEGER,expires_at INTEGER); CREATE TABLE ark_account_locks(email TEXT PRIMARY KEY,locked INTEGER DEFAULT 0)');
const DB={prepare(sql){return {bind(...args){return {async first(){return sq.prepare(sql).get(...args)||null},async all(){return {results:sq.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(sq.prepare(sql).run(...args).changes)}}}}}}}};
let assets=0,forwarded=null;
const env={DB,ADMIN_EMAILS:'admin@example.test',GOOGLE_CLIENT_ID:'fake-client',ARK66_SERVICE_SECRET:'S'.repeat(33),ARK66_CLOUD:{async fetch(url,init){forwarded={url,init};return Response.json({ok:true})}},ASSETS:{async fetch(r){assets++;assert.equal(new URL(r.url).pathname,'/ark-workspace-v65');return new Response('<!doctype html><html><body>Workspace</body></html>',{headers:{'content-type':'text/html; charset=utf-8'}})}}};
const tokens={admin:'a'.repeat(64),user:'b'.repeat(64),expired:'c'.repeat(64)};
for (const [name,token] of Object.entries(tokens)) {
 sq.prepare('INSERT INTO ark_admin_sessions VALUES(?,?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),name==='admin'?'admin@example.test':name==='user'?'user@example.test':'admin@example.test',name,Date.now(),Date.now()+(name==='expired'?-10000:600000));
}
const base='https://ark.test';const cookie=name=>name?`__Host-ark_admin_sid=${tokens[name]}`:'';
const get=(path,name,method='GET')=>new Request(base+path,{method,headers:{...(name?{cookie:cookie(name)}:{})}});
const post=(path,name,body={action:'__invalid__'},more={})=>new Request(base+path,{method:'POST',headers:{'content-type':'application/json','origin':base,'sec-fetch-site':'same-origin','x-google-id':'ya29.fake-token','x-ark-work-admin':'1',...(name?{cookie:cookie(name)}:{}),...more},body:JSON.stringify(body)});
// A query flag, x-google-id, or x-ark-work-admin alone is never an authorization grant.
for(const path of ['/ark-workspace-v65?admin=1&embed=1','/ark-workspace-v65.html?admin=1']){
 assert.equal((await cleanPage({request:get(path,''),env})).status,401);
 assert.equal((await htmlPage({request:get(path,'user'),env})).status,403);
 assert.equal((await cleanPage({request:get(path,'expired'),env})).status,401);
}
assert.equal((await cleanPageHead({request:get('/ark-workspace-v65', 'user', 'HEAD'),env})).status,403);
assert.equal((await cleanPageAny({request:get('/ark-workspace-v65', '', 'OPTIONS'),env})).status,401);
assert.equal(assets,0,'Private HTML must never be fetched for a non-Admin');
const valid=await cleanPage({request:get('/ark-workspace-v65?admin=1&embed=1','admin'),env});
assert.equal(valid.status,200);assert.equal(valid.headers.get('cache-control'),'private, no-store, max-age=0');assert.equal(valid.headers.get('x-frame-options'),'SAMEORIGIN');assert.match(await valid.text(),/Workspace/);
assert.equal((await htmlPage({request:get('/ark-workspace-v65.html','admin'),env})).status,200);assert.equal(assets,2);assert.equal((await cleanPageHead({request:get('/ark-workspace-v65', 'admin', 'HEAD'),env})).status,405);
console.log('[PASS] Both Workspace page URLs + HEAD/OPTIONS require real Admin cookie; no private HTML or cache for users');

const endpoints=[
 ['/api/ark-workspace-v65',work,{action:'__invalid__'}],
 ['/api/ark-cloud-v66',cloud,{action:'v67-health'}],
 ['/api/ark-data-v74',data,{action:'health'}],
 ['/api/ark-integrations-v74',integrations,{}],
 ['/api/ark-collab-v69',ticket,{id:'invalid'}]
];
for(const [path,fn,body] of endpoints){
 for(const name of ['', 'user', 'expired']){
  const result=await fn({request:post(path,name,body),env});
  assert.equal(result.status,name==='user'?403:401,path+' for '+name);
 }
}
assert.equal((await socket({request:new Request(base+'/api/ark-collab-v69?id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',{headers:{origin:base,upgrade:'websocket'}}),env})).status,401);
console.log('[PASS] Work, Cloud, Data, Integrations, Collab APIs reject normal user and spoofed headers');
assert.equal((await work({request:post('/api/ark-workspace-v65','admin'),env})).status,400);
const cloudOk=await cloud({request:post('/api/ark-cloud-v66','admin',{action:'v67-health'}),env});
assert.equal(cloudOk.status,200);assert.equal(forwarded.url,'https://ark66.internal/api');const forwardedBody=JSON.parse(forwarded.init.body);assert.equal(forwardedBody.owner,'admin@example.test');assert.equal(forwardedBody.admin,true);
assert.equal((await ticket({request:post('/api/ark-collab-v69','admin',{id:'invalid'}),env})).status,400);
assert.equal((await integrations({request:post('/api/ark-integrations-v74','admin'),env})).status,200);
console.log('[PASS] Authenticated Admin reaches real API entrypoints with Admin identity; no Google token forwarding');
sq.prepare('INSERT INTO ark_account_locks VALUES(?,1)').run('admin@example.test');
assert.equal((await requireWorkspaceAdmin(get('/ark-workspace-v65','admin'),env)).status,403);
assert.equal((await cleanPage({request:get('/ark-workspace-v65','admin'),env})).status,403);
sq.close();
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const workspace=readFileSync(new URL('../ark-workspace-v65.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../css/ark-workspace-v77.css',import.meta.url),'utf8');
assert(!index.includes('arkWorkLaunchV65'),'User must not have a Workspace launch button');
for (const relative of ['js/ark-workspace-v65.js','js/ark-cloud-v66.js','js/ark-cloud-v67.js','js/ark-workspace-plus-v69.js','js/ark-collab-client-v69.js','js/ark-data-services-v74.js','js/ark-integrations-v74.js']) {
 const code=readFileSync(new URL('../'+relative,import.meta.url),'utf8');
 assert(!code.includes('x-google-id'),relative+' must not forward normal-User tokens from Workspace');
}

const views=[...workspace.matchAll(/\bdata-view="([^"]+)"/g)].map(x=>x[1]);
assert.equal(new Set(views).size,11,'All 11 Workspace tabs must be present and uniquely keyed');
for (const v of views)assert(workspace.includes(`data-panel="${v}"`),'Missing Workspace panel '+v);
assert(css.includes('repeat(11,minmax(0,1fr))')&&css.includes('@media(max-width:1500px)'));
assert(workspace.indexOf('/js/ark-ui-v71.js')<workspace.indexOf('/js/ark-workspace-v65.js'));
assert(!workspace.includes('prompt('));
console.log('[PASS] 11 Workspace panels, shared toast load order, unified sizing and no User launch/new tab');
console.log('PASS V77 security/layout: real code + SQLite, no network/provider/browser invoked');
