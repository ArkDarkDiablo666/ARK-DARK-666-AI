import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class WorkerEntrypoint {}',shortCircuit:true};return next(specifier,context);}});
const {sandboxFiles74,filePath74,hasFileHelper74}=await import('../ark66-worker/sandbox-files74.js');
import {integrationStatus74} from '../lib/integrations74.js';
import {integrations74} from '../ark66-worker/integrations74.js';

const writes=[],directories=[],fake={};let body='Tiếng Việt ✓';
class FilesFixture{
  constructor(container){assert.equal(container,fake);}
  async mkdir(path,opts){assert.equal(opts.user,'1000:1000');assert.equal(opts.cwd,'/work');directories.push(path);}
  async writeFile(path,text,opts){writes.push({path,text,user:opts.user});}
  async stat(){return {type:'file',size:BigInt(new TextEncoder().encode(body).length)};}
  async readFile(){return new Response(body);}
  async readDirectory(path){return path==='.'?[{name:'child',type:'directory'},{name:'secret-link',type:'symlink'},{name:'one.txt',type:'file'}]:[{name:'two.txt',type:'file'}];}
}
let out=await sandboxFiles74(fake,'write','folder/data.txt','Nội dung',FilesFixture);
assert.equal(out.exitCode,0);assert.equal(out.fileEngine,'cloudflare-files');
assert.deepEqual(directories,['folder']);assert.deepEqual(writes,[{path:'folder/data.txt',text:'Nội dung',user:'1000:1000'}]);
assert.equal((await sandboxFiles74(fake,'read','data.txt',undefined,FilesFixture)).output,body);
out=await sandboxFiles74(fake,'list',undefined,undefined,FilesFixture);
assert.match(out.output,/child\/two.txt/);assert(!out.output.includes('secret-link'));
console.log('[PASS] Sandbox adapter connects file operations using scoped paths, UTF-8 and existing uid/gid');

for(const path of ['../secret','/etc/passwd','a/../../b','a\\b','a//b',''])assert.throws(()=>filePath74(path));
body='x'.repeat(48001);await assert.rejects(sandboxFiles74(fake,'read','large.txt',undefined,FilesFixture));
body='a\0b';await assert.rejects(sandboxFiles74(fake,'read','binary.txt',undefined,FilesFixture));
await assert.rejects(sandboxFiles74(fake,'write','a.txt','x'.repeat(60001),FilesFixture));
assert.equal(await hasFileHelper74({async exec(args){assert.deepEqual(args,['test','-x','/usr/local/bin/sandbox-shim']);return {async output(){return {exitCode:1};}};}}),false);
console.log('[PASS] File bounds, traversal and missing SDK helper produce explicit failures');

const none=await integrationStatus74({},'user@example.test',false);
assert(none.items.some(x=>x.id==='cloud'&&x.state==='missing'));
assert(!JSON.stringify(none).includes('ARK74_DATA_SERVICE_TOKEN'));
const secret='s'.repeat(48);let request;
const configured={DB:{prepare(){return {async all(){return {results:[]};}};}},ANTHROPIC_API_KEY:secret,
  ARK74_DATA_SERVICE_URL:'https://data.example.com',ARK74_DATA_SERVICE_TOKEN:secret,ARK66_SERVICE_SECRET:secret,
  ARK66_CLOUD:{async fetch(url,args){request=JSON.parse(args.body);assert.equal(args.headers['x-ark66-secret'],secret);return Response.json({items:[{id:'sandbox',title:'Sandbox',state:'configured',message:'Đã cấu hình.',missing:[]}]});}}};
const status=await integrationStatus74(configured,'user@example.test',true);
assert.equal(request.owner,'user@example.test');assert.equal(request.body.action,'v74-health');
assert(status.items.some(x=>x.id==='collaboration-session'&&x.state==='configured'));
assert(status.items.some(x=>x.id==='sandbox'));assert(!JSON.stringify(status).includes(secret));
assert(status.items.every(x=>x.liveVerified===false));
console.log('[PASS] Status checks current Pages/Worker configuration, preserves owner and never returns secrets or fake live success');

const cloud=integrations74({DB:{},WORK67:{},ANTHROPIC_API_KEY:secret,AI:{},VECTOR:{}},'user@example.test',true);
assert(cloud.items.some(x=>x.id==='background'&&x.state==='configured'));
assert(cloud.items.some(x=>x.id==='sandbox'&&x.state==='missing'));
assert(!JSON.stringify(cloud).includes(secret));
const failed=await integrationStatus74({...configured,ARK66_CLOUD:{async fetch(){throw Error(secret);}}},'user@example.test');
assert(failed.items.some(x=>x.id==='cloud'&&x.state==='unavailable'));assert(!JSON.stringify(failed).includes(secret));
console.log('[PASS] Cloud failures are isolated and status remains useful without exposing provider errors');
