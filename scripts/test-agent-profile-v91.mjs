import assert from 'node:assert/strict';
import {USER_TABS,PROFILES,profileFor,defaultTeam,newState,reserveCall,reserveDelegate,exhausted,modelAllowed} from '../lib/agent-profile-v91.js';
import {defaultPolicy,validatePolicy,publicPolicy} from '../lib/user-policy-v88.js';
import {getModels,resolveModel} from '../lib/gen/models.js';
assert.equal(Object.keys(USER_TABS).length,11);assert.equal(PROFILES.length,48);
const p=defaultPolicy();const old={...p,models:Object.fromEntries(['chat','image','video','code','film'].map(k=>[k,p.models[k]]))};delete old.teams;old.models.chat={ids:['alpha'],default:'alpha'};
const migrated=validatePolicy(old);assert.equal(Object.keys(migrated.models).length,48);assert.equal(migrated.models.documents.default,'alpha');assert.equal(migrated.models['admin-user-documents'].default,'');
assert.equal(Object.keys(publicPolicy(p).models).length,13);assert(!('teams' in publicPolicy(p)));
for(const k of ['documents','data','marketing','audio','research','library']){assert.equal(profileFor({mode:'chat',ark91Profile:k}),k);assert.equal(profileFor({mode:'chat',ark91Profile:k},true),'admin-user-'+k);}
assert.throws(()=>profileFor({mode:'chat',ark91Profile:'admin-analysis'}));assert.equal(profileFor({mode:'chat',ark91Profile:'admin-analysis'},true),'admin-analysis');assert.equal(profileFor({mode:'models',task:'image',svg:true}),'image-plan');
const rule={...defaultTeam(),maxCalls:2,maxDelegates:1};const u={_ark91State:newState(rule)};reserveCall(u,'alpha');reserveCall(u,'beta');assert(exhausted(u));assert.throws(()=>reserveCall(u,'alpha'),/hạn mức/);
const a={_ark91State:newState(rule,true),_ark91Admin:true};for(let i=0;i<400;i++)reserveCall(a,'alpha');assert(!exhausted(a));
const rel=reserveDelegate(a,{id:'x'},'test');assert(rel);assert.equal(reserveDelegate(a,{id:'x'},'test'),null);rel();assert.equal(a._ark91State.active,0);for(let i=0;i<40;i++){const r=reserveDelegate(a,{id:'x'},'step'+i);assert(r);r();}
const env={MODEL_LIST:'openai:alpha,openai:beta,image:img-alpha,video:vid-alpha',_ark88Policy:p};p.models.documents={ids:['alpha'],default:'alpha'};p.models['admin-user-documents']={ids:['beta'],default:'beta'};
assert.deepEqual((await getModels(env,'documents')).models.map(x=>x.id),['alpha']);assert.deepEqual((await getModels({...env,_ark91Admin:true},'admin-user-documents')).models.map(x=>x.id),['beta']);await assert.rejects(resolveModel({...env,_ark88Profile:'documents'},'beta','chat'),/không được Admin/);assert.equal(modelAllowed({...env,_ark88Profile:'documents'},'beta'),false);
console.log('PASS V91: 48 profiles, V88 migration, public/private separation, User call budget, Admin exemption, delegation guards and model allowlists.');
