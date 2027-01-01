/* V81: real bridge scripts in a deterministic DOM/message fixture, real API authorization in SQLite. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {onRequest} from '../functions/api/ark-user-v80.js';
import {onRequestGet as session} from '../functions/api/admin/session.js';
import {ownerPrefix} from '../lib/user-tools-v80.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const modes=['chat','image','video','code','film','documents','data','marketing','audio','research','library'];
const admin=read('admin.html'),index=read('index.html');
assert.deepEqual([...admin.matchAll(/data-us-mode="([^"]+)"/g)].map(m=>m[1]),modes);
for(const m of modes){assert(index.includes('id="m'+m[0].toUpperCase()+m.slice(1)+'"'));if(modes.indexOf(m)>=5)assert(index.includes('id="ark80-'+m+'"'));}
assert(!index.includes('id="arkWorkLaunchV65"'));assert(!admin.match(/data-us-mode="(?:workspace|connections)"/));
// Independent DOM fixture for both sides, synchronous cross-frame delivery, deterministic timer queue.
const origin='https://ark.test';
function emitter(){const ls=new Map();return{addEventListener(k,f){if(!ls.has(k))ls.set(k,[]);ls.get(k).push(f);},emit(k,e={}){for(const f of ls.get(k)||[])f(e);}};}
let seq=0,queue=new Map();const schedule=fn=>{queue.set(++seq,fn);return seq;};const clear=n=>queue.delete(n);const flush=()=>{let n=0;while(queue.size){const [k,f]=queue.entries().next().value;queue.delete(k);f();if(++n>100)throw Error('Timer loop');}};
const parent=emitter(),child=emitter(),pd=emitter(),cd=emitter(),buttons=modes.map(m=>({...emitter(),dataset:{usMode:m},attrs:{},setAttribute(k,v){this.attrs[k]=v},focus(){pd.activeElement=this}}));
const nav={...emitter(),dataset:{},contains:b=>buttons.includes(b),querySelectorAll:()=>buttons};
const frame={...emitter(),hidden:false,src:'',getAttribute(k){return this[k]||null},contentWindow:child};
const root={dataset:{mode:'chat',arkAdminSessionVerified:'0'},classList:{add(){}}};let current='chat',observer=null;const clickMode=m=>{current=m;if(modes.indexOf(m)>=5)root.dataset.ark80Tab=m;else{delete root.dataset.ark80Tab;root.dataset.mode=m;}observer?.();};
const childNodes=new Map(modes.map(m=>['m'+m[0].toUpperCase()+m.slice(1),{hidden:false,disabled:false,querySelector:()=>true,click:()=>clickMode(m)}]));
for(const id of ['shell','ark80Suite',...modes.slice(0,5).map(m=>m+'Pane'),...modes.slice(5).map(m=>'ark80-'+m)]){
 const visible=()=>id==='shell'?modes.indexOf(current)<5:id==='ark80Suite'?modes.indexOf(current)>=5:id===current+'Pane'||id==='ark80-'+current;
 childNodes.set(id,{get hidden(){return !visible()},getClientRects:()=>visible()?[{}]:[]});
}
Object.assign(pd,{readyState:'complete',getElementById:id=>id==='arkUsTabs'?nav:id==='arkUsFrame'?frame:null,querySelectorAll:()=>buttons});
Object.assign(cd,{readyState:'complete',documentElement:root,getElementById:id=>childNodes.get(id)});
parent.location={origin,pathname:'/admin'};child.location={origin,search:'?ark_admin_embed=1&ark_mode=chat'};child.parent=parent;child.frameElement={id:'arkUsFrame'};child.ARKUserTabPolicyV2={loaded:true,tabs:Object.fromEntries(modes.map(m=>[m,true]))};
const notices=[];parent.ARKToastSyncV33={notify:(...a)=>notices.push(a)};
parent.postMessage=(data,to)=>{assert.equal(to,origin);parent.emit('message',{source:child,origin,data});};child.postMessage=(data,to)=>{assert.equal(to,origin);child.emit('message',{source:parent,origin,data});};
const common={URLSearchParams,setTimeout:schedule,clearTimeout:clear,requestAnimationFrame:schedule,getComputedStyle:e=>({display:e.hidden?'none':'block'}),MutationObserver:class{constructor(cb){observer=cb}observe(){}}};
runInNewContext(read('js/ark-admin-user-suite-v1.js'),{...common,window:parent,document:pd,location:parent.location});
runInNewContext(read('js/ark-index-mode-icons-v1.js'),{...common,window:child,document:cd,location:child.location});
const selected=()=>buttons.find(b=>b.attrs['aria-selected']==='true')?.dataset.usMode;
parent.ARKAdminUserSuiteV1.activate();assert.match(frame.src,/ark_admin_embed=1/);const fixedSrc=frame.src;frame.emit('load');root.dataset.arkAdminSessionVerified='1';cd.emit('ark-admin-embed-ready');
// Execute short ACK timers before the parent timeout (our fixture does not use wall-clock timing).
function drain(){let tries=0;while(queue.size){const entries=[...queue];const [k,f]=entries[entries.length-1];queue.delete(k);f();if(++tries>100)throw Error('Timer loop');}}
drain();assert.equal(selected(),'chat');
for(const m of modes){parent.ARKAdminUserSuiteV1.select(m);drain();assert.equal(selected(),m);assert.equal(current,m);assert.equal(frame.src,fixedSrc);}
parent.ARKAdminUserSuiteV1.select('marketing');drain();clickMode('chat');drain();assert.equal(selected(),'chat');
parent.emit('message',{source:{},origin,data:{type:'ARK_ADMIN_USER_MODE_CHANGED_V81',seq:100,actual:'library'}});assert.equal(selected(),'chat');assert.equal(notices.length,0);
console.log('[PASS] V81: 11 Admin tabs, one iframe, ACK, child route sync, wrong source rejected.');
// Real session verification against SQLite (no provider or remote D1/R2 needed).
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE ark_admin_sessions(token_hash TEXT PRIMARY KEY,email TEXT,sub TEXT,created_at INTEGER,expires_at INTEGER); CREATE TABLE ark_account_locks(email TEXT PRIMARY KEY,locked INTEGER DEFAULT 0); CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);');
const DB={prepare(sql){const wrap=args=>({async first(){return db.prepare(sql).get(...args)||null},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}});return {...wrap([]),bind(...a){return wrap(a)}}}};
const tokens={admin:'a'.repeat(64),user:'b'.repeat(64),expired:'c'.repeat(64)};for(const [k,t] of Object.entries(tokens))db.prepare('INSERT INTO ark_admin_sessions VALUES(?,?,?,?,?)').run(createHash('sha256').update(t).digest('hex'),k==='user'?'user@example.test':'admin@example.test',k,Date.now(),Date.now()+(k==='expired'?-1000:60000));
db.prepare('INSERT INTO settings VALUES(?,?)').run('user_tabs',JSON.stringify({library:false,research:false}));let prefix='';const env={DB,ADMIN_EMAILS:'admin@example.test',GOOGLE_CLIENT_ID:'fixture',ARK80_FILES:{async list(opts){prefix=opts.prefix;return {objects:[],truncated:false}}}};
const req=(kind,action='list',site='same-origin')=>new Request(origin+'/api/ark-user-v80?action='+action,{headers:{'x-ark-admin-suite':'1','x-google-id':'unrelated-user-token','sec-fetch-site':site,...(kind?{cookie:'__Host-ark_admin_sid='+tokens[kind]}:{})}});
for(const [k,status] of [['',401],['user',403],['expired',401]])assert.equal((await onRequest({request:req(k),env})).status,status);
assert.equal((await onRequest({request:req('admin','list','cross-site'),env})).status,403);
assert.equal((await onRequest({request:req('admin'),env})).status,200);assert.equal(prefix,await ownerPrefix('admin@example.test'));
assert.equal((await session({request:req('admin'),env})).status,200);db.prepare('INSERT INTO ark_account_locks VALUES(?,1)').run('admin@example.test');assert.equal((await onRequest({request:req('admin'),env})).status,403);assert.equal((await session({request:req('admin'),env})).status,403);db.close();
console.log('[PASS] V81: real API rejects forged, non-admin, expired, locked, cross-site sessions; correct account R2 prefix.');
console.log('PASS V81 Admin user suite: DOM/message fixture + SQLite, not live browser/provider.');
