import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {SPECIALISTS,suggestions} from '../lib/agent-catalog-v92.js';
import {installSpecialists,listAll,delegatesFor} from '../lib/gen/agents.js';
import {onRequestGet,onRequestPost} from '../functions/api/admin/agent-catalog-v92.js';
import {defaultPolicy} from '../lib/user-policy-v88.js';
import {defaultTeam,newState,reserveCall,PROFILES} from '../lib/agent-profile-v91.js';
import {configureTeam,configuredAdminEnv,prepareAdminTeam92} from '../lib/agent-runtime-v91.js';
import {readOnlyTeamMember} from '../lib/gen/team.js';
import {allModels} from '../lib/gen/models.js';
import {generateImage} from '../lib/gen/image.js';
import {startVideo} from '../lib/gen/video.js';
import {callClaude} from '../lib/gen/client.js';
import {cloudProfile92} from '../ark66-worker/ai.js';
const makeDB=()=>{
 const sq=new DatabaseSync(':memory:');for(const file of ['0001_agents.sql','0002_agents_v2.sql','0003_team_mode.sql'])sq.exec(readFileSync(new URL('../db/'+file,import.meta.url),'utf8'));
 sq.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE events(ts INTEGER,kind TEXT,actor TEXT,detail TEXT);CREATE TABLE ark_admin_sessions(token_hash TEXT PRIMARY KEY,email TEXT,sub TEXT,created_at INTEGER,expires_at INTEGER);CREATE TABLE ark_account_locks(email TEXT PRIMARY KEY,locked INTEGER DEFAULT 0)');
 let reads=0;const DB={prepare(sql){const stmt=()=>sq.prepare(sql);const bind=(...args)=>({async all(){reads++;return {results:stmt().all(...args)}},async first(){return stmt().get(...args)||null},async run(){return {meta:{changes:Number(stmt().run(...args).changes)}}}});return {...bind(),bind};},async batch(stmts){sq.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sq.exec('COMMIT');return out}catch(e){sq.exec('ROLLBACK');throw e;}}};return {sq,DB,reads:()=>reads};
};
const A=makeDB(),B=makeDB();const e={DB:A.DB,ADMIN_EMAILS:'admin@example.test',MODEL_LIST:'openai:gpt-fixture,image:img-a,image:img-b,video:vid-a,video:vid-b',ANTHROPIC_API_KEY:'fixture',LOG_DISABLE:'1'};
const rows=await Promise.all(Array.from({length:8},()=>listAll(e)));assert(rows.every(r=>r.length===0));assert.equal(A.reads(),1);assert.equal(SPECIALISTS.length,18);assert.equal(new Set(SPECIALISTS.map(s=>s.id)).size,18);assert(PROFILES.every(p=>suggestions(SPECIALISTS)[p].length>0));
const result=await installSpecialists(e);assert.equal(result.created,18);assert.equal((await installSpecialists(e)).created,0);assert.equal((await listAll(e)).length,18);assert.equal((await listAll({DB:B.DB})).length,0);A.sq.prepare('UPDATE agents SET persona=?,enabled=0 WHERE id=?').run('CUSTOM','ark92_code');assert.equal((await installSpecialists(e)).created,0);assert.equal(A.sq.prepare('SELECT persona FROM agents WHERE id=?').get('ark92_code').persona,'CUSTOM');
const token='a'.repeat(64),normal='b'.repeat(64),expired='c'.repeat(64);for(const [t,em,expiry] of [[token,'admin@example.test',Date.now()+60000],[normal,'user@example.test',Date.now()+60000],[expired,'admin@example.test',Date.now()-1]])A.sq.prepare('INSERT INTO ark_admin_sessions VALUES (?,?,?,?,?)').run(createHash('sha256').update(t).digest('hex'),em,'sub',Date.now(),expiry);
const req=(t,post=false,confirm=true,origin='https://ark.test')=>new Request('https://ark.test/api/admin/agent-catalog-v92',{method:post?'POST':'GET',headers:{origin,'sec-fetch-site':'same-origin',...(t?{cookie:`__Host-ark_admin_sid=${t}`}:{})},...(post?{body:JSON.stringify({confirm})}:{})});
for(const [t,status] of [[null,401],[normal,403],[expired,401]]){assert.equal((await onRequestGet({request:req(t),env:e})).status,status);assert.equal((await onRequestPost({request:req(t,true),env:e})).status,status)}assert.equal((await onRequestPost({request:req(token,true,false),env:e})).status,400);assert.equal((await onRequestPost({request:req(token,true,true,'https://evil.test'),env:e})).status,403);assert.equal((await onRequestPost({request:req(token,true),env:e})).status,200);A.sq.prepare('INSERT INTO ark_account_locks VALUES (?,1)').run('admin@example.test');assert.equal((await onRequestGet({request:req(token),env:e})).status,403);A.sq.exec('DELETE FROM ark_account_locks');
console.log('PASS V92: 18 specialists, suggestions for all 48 profiles, atomic insert-only, existing custom values untouched, concurrent DB reads coalesced, DB/auth isolation.');
const policy=defaultPolicy();policy.teams['admin-analysis']={...defaultTeam(),members:['ark92_security','ark92_test'],strategy:'parallel'};A.sq.prepare('INSERT INTO settings VALUES (?,?)').run('ark88_user_policy',JSON.stringify(policy));const team=await configureTeam({...e,_ark88Policy:policy,_ark91Admin:true},'admin-analysis');assert.equal(team.role,'orchestrator');assert.equal(team.delegates,'ark92_security,ark92_test');assert.equal((await delegatesFor({...e,_ark88Profile:'workspace-voice'},'ark92_security,ark92_audio')).map(x=>x.id).join(','),'ark92_audio');const safe=readOnlyTeamMember({tools:'calculate,figma_edit,x_webhook',skills:'all'});assert.equal(safe.tools,'calculate');assert.equal(safe.skills,'');assert.equal(readOnlyTeamMember({tools:'figma_edit'}).tools,'ark92_no_tools');assert.equal(cloudProfile92('ark69-analysis'),'workspace-data');assert.equal(cloudProfile92('ark66-rag'),'workspace-knowledge');
let calls=[];const oldFetch=globalThis.fetch;try{
 globalThis.fetch=async(url,opts)=>{const h=new Headers(opts.headers),id=h.get('x-api-key')||h.get('authorization')?.replace('Bearer ','');calls.push({url:String(url),id});return Response.json({data:[{id:`gpt-${id}`} ]});};
 const cc={API_BASE_URL:'https://gateway.test/v1',ANTHROPIC_API_KEY:'a'};const modelRows=await Promise.all(Array.from({length:7},()=>allModels(cc)));assert.equal(calls.length,2);assert.equal(modelRows[0][0].id,'gpt-a');assert.equal((await allModels({...cc,ANTHROPIC_API_KEY:'b'}))[0].id,'gpt-b');assert.equal(calls.length,4);
 console.log('PASS V92: model cache isolates gateway credentials and coalesces concurrent discovery.');
 policy.models.image={ids:['img-a'],default:'img-a'};policy.models.video={ids:['vid-a'],default:'vid-a'};
 const imageEnv={...e,_ark88Policy:policy,_ark88Profile:'image',CLAUDE_MODEL:'img-a',MODEL_KIND:'image',_ark91State:newState(defaultTeam())};const im=()=>generateImage({env:imageEnv,prompt:'test',style:'',size:'1:1',files:[]});
 calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({error:'not found'},{status:404})};assert.equal((await im()).status,502);assert.deepEqual(calls.map(x=>x.model),['img-a']);
 calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));throw Error('network unknown')};assert.equal((await im()).status,502);assert.equal(calls.length,1);
 calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({data:[{b64_json:'YWJj'}]})};const pic=await im();assert.equal(pic.status,200);assert.equal((await pic.json()).images.length,1);assert.equal(calls.length,1);
 const videoEnv={...e,_ark88Policy:policy,_ark88Profile:'video',CLAUDE_MODEL:'vid-a',_ark91State:newState(defaultTeam())};calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({error:'not found'},{status:404})};const vid=await startVideo({env:videoEnv,prompt:'test',aspect:'16:9',seconds:0,image:''});assert.equal(vid.status,502);assert.deepEqual(calls.map(x=>x.model),['vid-a']);
 const capEnv={...imageEnv,_ark91State:newState({...defaultTeam(),maxCalls:2})};reserveCall(capEnv,'img-a','image');reserveCall(capEnv,'img-a','image');assert.throws(()=>reserveCall(capEnv,'img-a','image'),/hạn mức/);const adminEnv={...capEnv,_ark91State:newState({...defaultTeam(),maxCalls:2},true)};for(let i=0;i<100;i++)reserveCall(adminEnv,'img-a','image');
 const ctrl=new AbortController();ctrl.abort();calls=[];const cr=await callClaude({...e,_ark92Signal:ctrl.signal,CLAUDE_MODEL:'gpt-fixture'},{system:'test',user:'test',maxTokens:300});assert.equal(cr.status,499);assert.equal(calls.length,0);
 console.log('PASS V92: real image/video route functions reject disallowed fallback, unknown image status avoids duplicate request, media budget User only, cancellation blocks provider calls.');
 // Native admin team: use actual stream/nonstream provider fixture, no external tools or calls to a real service.
 const ep={...e,AGENT:'0',_ark91Admin:true};let n=0;globalThis.fetch=async(url,opts)=>{n++;return Response.json({choices:[{message:{content:'Kết quả chuyên gia được kiểm thử.'},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1}})};
 const configured=await configuredAdminEnv(ep,'admin-analysis');const prepared=await prepareAdminTeam92(configured,'Kiểm tra lỗi test');assert.equal(n,2);assert(prepared.AGENT_PERSONA.includes('Kết quả chuyên gia'));assert.equal(prepared.AGENT_DELEGATES,'');
 console.log('PASS V92: native Admin explicit team executes two actual worker paths with mocked provider, restricted local tools and no User cap.');
}finally{globalThis.fetch=oldFetch;}
