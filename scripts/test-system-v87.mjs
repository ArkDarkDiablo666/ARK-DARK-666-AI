/* V87 regression tests: production functions, isolated VM, deterministic fixtures. No network or deployment. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {resolve} from 'node:path';
import {webcrypto} from 'node:crypto';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const ctx={window:{},AbortController,AbortSignal,Error,Map,Promise,setTimeout,clearTimeout,TextEncoder,TextDecoder,Blob,Uint8Array,DataView,crypto:webcrypto,console};
runInNewContext(read('js/ark-task-v87.js'),ctx);
const T=ctx.window.ARKTaskV87;
let finish;const wait=new Promise(r=>finish=r);const a=T.run('data',()=>wait);assert(T.busy('data'));assert.equal(await T.run('research',async()=>42),42);await assert.rejects(T.run('data',async()=>0),/đang chạy/);finish(7);assert.equal(await a,7);assert(!T.busy('data'));
const pending=T.run('data',signal=>new Promise((res,rej)=>signal.addEventListener('abort',()=>rej(signal.reason),{once:true})),{cancellable:true});assert(T.stop('data'));await assert.rejects(pending,e=>e.arkCancelled);assert(!T.busy('data'));
const timeout=T.run('read',signal=>new Promise((res,rej)=>signal.addEventListener('abort',()=>rej(signal.reason),{once:true})),{timeout:10});await assert.rejects(timeout,/quá thời gian/);assert(!T.busy('read'));
let calls=0;assert.equal(await T.readRetry(()=>{if(++calls===1)throw Object.assign(Error('transient'),{retryable:true});return 9;}),9);assert.equal(calls,2);await assert.rejects(T.readRetry(()=>{throw Error('permanent');}),/permanent/);
const locked=T.run('write',async()=>11);assert(!T.stop('write'));assert.equal(await locked,11);console.log('PASS V87 tasks: independent scopes, duplicate guard, cooperative cancel/timeout, bounded read retry, no write retry.');
const suite=read('js/ark-user-suite-v80.js'),attachSource=read('js/attachments.js');
const attachmentApi=attachSource.slice(attachSource.indexOf('  window.ARKAttachmentAPI={'),attachSource.indexOf('  $("attBtn")'));
const attached=[];const attachmentCtx={...ctx,window:{},attach:attached,libKey:s=>s.trim(),renderAttach(){},addFiles:async()=>{},Error};
runInNewContext(attachSource.slice(attachSource.indexOf("  const limits88"),attachSource.indexOf("  // Máy chủ báo")),attachmentCtx);
runInNewContext(attachmentApi,attachmentCtx);const A=attachmentCtx.window.ARKAttachmentAPI;
const long='Nội dung tiếng Việt. '.repeat(13000)+'\nhttps://example.test/final?x=1&y=2';assert(long.length<300000);
assert.equal(A.stageText('ARK-source.txt',long),'ARK-source.txt');assert.equal(attached[0].data,long);assert.throws(()=>A.stageText('ARK-source.txt',long),/tồn tại/);assert.throws(()=>A.stageText('../x.txt',long),/hợp lệ/);assert.throws(()=>A.stageText('ARK-too.txt','x'.repeat(300001)),/300/);attached.length=0;
// V95: run actual V80/V91 routing declarations, not a dummy active() or no-op draft.
let owner='a',ask=true,epoch=0,denied='',closed=0,clicked=0;const draftCalls=[];
const root={dataset:{ark80Tab:'documents'}};
const el={mChat:{hidden:false,click(){clicked++}},workspace:{classList:{contains:()=>false}},prompt:{value:'old draft',dispatchEvent(){},focus(){}}};
const transferCtx={...ctx,root,window:{ARKAttachmentAPI:A,ARK91Draft:{set:(...args)=>draftCalls.push(args)}},$:id=>el[id],policy:key=>key!==denied,ensureAccount:async()=>owner,account:()=>owner,epoch,close(){closed++;delete root.dataset.ark80Tab;},ui:()=>({ask:async()=>ask}),cancel:()=>Object.assign(Error('cancel'),{arkCancelled:true}),Event:class{},crypto:webcrypto};
const routing=suite.slice(suite.indexOf('const tabs='),suite.indexOf('const notice='));
assert(routing.includes('const active=')&&routing.includes('ark80Tab'));
const transfer=suite.slice(suite.indexOf('async function toChat('),suite.indexOf('// Local library:'));
runInNewContext(routing+'\n'+transfer,transferCtx);
await transferCtx.toChat('Soạn bài theo tài liệu đính kèm.',long);assert.equal(attached[0].data,long);assert.match(el.prompt.value,/ARK-context-/);assert(el.prompt.value.length<4000);
assert.deepEqual(draftCalls,[['documents','Tài liệu']]);assert.equal(clicked,1);assert.equal(closed,1);
root.dataset.ark80Tab='research';ask=false;await assert.rejects(transferCtx.toChat('Dịch',long),e=>e.arkCancelled);assert.equal(attached.length,1);assert.equal(draftCalls.length,1);ask=true;
transferCtx.ui=()=>({ask:async()=>{owner='b';return true}});await assert.rejects(transferCtx.toChat('Dịch',long),/thay đổi/);assert.equal(attached.length,1);assert.equal(draftCalls.length,1);owner='a';
transferCtx.ui=()=>({ask:async()=>{root.dataset.ark80Tab='marketing';return true}});await assert.rejects(transferCtx.toChat('Tổng hợp',long),/thay đổi/);assert.equal(attached.length,1);assert.equal(draftCalls.length,1);
root.dataset.ark80Tab='research';transferCtx.ui=()=>({ask:async()=>{denied='research';return true}});await assert.rejects(transferCtx.toChat('Tổng hợp',long),/thay đổi/);assert.equal(attached.length,1);assert.equal(draftCalls.length,1);denied='';
transferCtx.ui=()=>({ask:async()=>true});const bridge=transferCtx.window.ARK91Draft;delete transferCtx.window.ARK91Draft;await assert.rejects(transferCtx.toChat('Tổng hợp',long),/cấu hình Agent/);assert.equal(attached.length,1);transferCtx.window.ARK91Draft=bridge;
await transferCtx.toChat('Tổng hợp nguồn',long);assert.deepEqual(draftCalls[1],['research','Research']);assert.equal(attached[1].data,long);assert.equal(clicked,2);assert.equal(closed,2);
assert(!suite.includes('sourceText().slice(0,3600)'));assert(suite.includes('sourceText())'));console.log('PASS V87/V95 transfer: real routing declarations, full attachment, exact URL, origin profile preserved, canceled/account/tab/policy change and missing bridge blocked.');
// Exercise real Data Worker cancellation adapter without a live worker.
const workers=[];class W{constructor(){this.events=new Map();this.terminated=false;workers.push(this)}addEventListener(k,f){this.events.set(k,f)}removeEventListener(k,f){if(this.events.get(k)===f)this.events.delete(k)}postMessage(v){this.request=v}terminate(){this.terminated=true}}
const nodes=new Map(),dctx={...ctx,window:{},Worker:W,worker:null,reqId:0,dataset:null,preview:null,tasks:()=>T,currentSignal:()=>dctx.signal,signal:new AbortController().signal,cancel:()=>Error('cancel'),$:id=>{if(!nodes.has(id))nodes.set(id,{replaceChildren(){}});return nodes.get(id)},text:(e,t)=>e.textContent=t};
runInNewContext(suite.slice(suite.indexOf('function dataRequest('),suite.indexOf('async function showData')),dctx);
const ctrl=new AbortController();dctx.signal=ctrl.signal;const query=dctx.dataRequest('sql',{query:'SELECT 1'});ctrl.abort(Object.assign(Error('cancelled'),{arkCancelled:true}));await assert.rejects(query,e=>e.arkCancelled);assert(workers[0].terminated);assert.equal(workers[0].events.size,0);assert.equal(dctx.worker,null);
dctx.signal=new AbortController().signal;const req=dctx.dataRequest('text',{text:'x'});workers[1].events.get('message')({data:{id:workers[1].request.id,result:{ok:true}}});assert.deepEqual(await req,{ok:true});assert.equal(workers[1].events.size,0);console.log('PASS V87 Data: abort terminates worker and removes listeners; next load recovers.');
// Generate the actual PDF writer with independent JPEG fixture and verify the PDF xref.
const pdf=read('js/ark-file-tools-v1.js');const jpeg=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAFf/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=','base64'));
const pctx={...ctx,toBytes:b=>b instanceof Uint8Array?b:new Uint8Array(b),imageConvert:async()=>new Blob([jpeg],{type:'image/jpeg'}),fileToImage:async()=>({naturalWidth:1240,naturalHeight:1754})};
runInNewContext(pdf.slice(pdf.indexOf('async function imagesToPDF('),pdf.indexOf('async function officeText(')),pctx);
const vietnamese='Tiếng Việt: Quản lý hàng hóa — 123';const layer={text:vietnamese,x:90,y:104,width:500,size:27,pageWidth:1240,pageHeight:1754};const blob=await pctx.imagesToPDF([{}],.9,1754,[[layer]]);const bytes=Buffer.from(await blob.arrayBuffer());assert.equal(blob.type,'application/pdf');const pdfText=bytes.toString('latin1');assert(pdfText.includes('/ActualText <FEFF'+Array.from({length:vietnamese.length},(_,i)=>vietnamese.charCodeAt(i).toString(16).padStart(4,'0')).join('')+'>'));assert(pdfText.includes('/F1 << /Type /Font'));const xref=Number(pdfText.match(/startxref\n(\d+)/)[1]);assert.equal(pdfText.slice(xref,xref+4),'xref');await assert.rejects(pctx.imagesToPDF([{}],.9,1754,[]),/khớp/);
const outputIndex=process.argv.indexOf('--output');if(outputIndex>=0){const p=resolve(process.argv[outputIndex+1]);mkdirSync(p,{recursive:true});writeFileSync(resolve(p,'v87-searchable.pdf'),bytes)}console.log('PASS V87 PDF: actual Unicode text layer, valid xref, mismatch rejection; independent extraction in browser/PDF QA.');
// Studio uses existing ZIP engine; validate bytes and labels without executing a model proposal.
const zipCtx={...ctx,window:{},document:{getElementById:()=>null},btoa,atob};runInNewContext(read('js/ark-file-export-v64.js'),zipCtx);
const studio=read('js/ark-admin-studio-v28.js');let saved;const sctx={...zipCtx,draft:'Bản đề xuất\n```python\nprint("xin chào")\n```',proposalMeta:{url:'https://github.com/a/b',truncated:false},proposalOwner:'admin-fixture',gid:()=> 'admin-fixture',$:()=>({}),withActivity:async(btn,label,fn)=>fn(()=>({finish(){}})),requireAdmin:async()=>{},saveBlob:(b,n)=>{saved={b,n}}};
runInNewContext(studio.slice(studio.indexOf('  async function downloadProposal('),studio.indexOf('  async function copy()')),sctx);await sctx.downloadProposal();assert.equal(saved.n,'ARK-studio-proposal.zip');const z=Buffer.from(await saved.b.arrayBuffer());assert.equal(z.readUInt32LE(0),0x04034b50);for(const word of ['PROPOSAL.md','manifest.json','proposal.py','proposed_not_executed'])assert(z.includes(Buffer.from(word)));assert(studio.includes("['arkStProposalZip', downloadProposal]"));console.log('PASS V87 Studio: real ZIP bytes, manifest not-executed, optional Python, handler bound.');
for(const f of ['ark-memory-panel-v13.js','ark-notebook-v2.js','ark-self-review-fix-packages-v2.js','ark-completion-ui-v1.js','figma-live-panel.js'])assert(!/\bwindow\.confirm\s*\(|\bconfirm\s*\(/.test(read('js/'+f)),f+' native confirm');assert(!read('js/ark-ui-unified.js').includes('requestAnimationFrame(spin);\n  }\n\n  requestAnimationFrame(spin)'));assert(read('js/history.js').includes("'ark87:'+encodeURIComponent(owner)+':'+k"));console.log('PASS V87 static guard: shared confirmation, no legacy permanent spin, owner-scoped browser storage.');
