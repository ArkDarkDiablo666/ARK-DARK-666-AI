import {cron103} from '../lib/platform-v103.js';
import {cron102} from '../lib/autonomy-v102.js';
import {cron101} from '../lib/evolution-v101.js';
import {integrations74} from './integrations74.js';
// ARK_WORKSPACE_PLUS_V69
import {plus69,cron69} from './plus69.js';
import {ArkCollab69} from './collab69.js';
export {ArkCollab69};
import {Bad,j,email,str,quota,parseJson,ident,first,hash} from './core.js';
import {ArkWork66,jobs} from './work.js';
import {knowledge,retrieve} from './knowledge.js';
import {artifact} from './artifacts.js';
import {ArkSandbox66,browse,sandbox,voice} from './tools.js';
import {ask} from './ai.js';
import {tick} from '../ark65-worker/worker.js';
// ARK_CLOUD_RUNTIME_V67
import {extension67} from './extension67.js';
import {ArkAgent67} from './agent67.js';
import {ArkSandbox67,sandbox67} from './sandbox67.js';
export {ArkWork66,ArkSandbox66,ArkAgent67,ArkSandbox67};
export default {scheduled(event,env,ctx){ctx.waitUntil(Promise.allSettled([tick(env),cron69(env),cron101(env),cron102(env),cron103(env)]))},async fetch(request,env,ctx){if(ctx?.waitUntil)env={...env,_arkWaitUntil74:ctx.waitUntil.bind(ctx)};try{if(new URL(request.url).pathname==='/collab69'){
 const secret=request.headers.get('x-ark66-secret')||'';if(request.method!=='GET'||!env.COLLAB69||String(env.ARK66_SERVICE_SECRET||'').length<32||!secret||await hash(secret)!==await hash(env.ARK66_SERVICE_SECRET))return new Response('Forbidden',{status:403});const id=ident(request.headers.get('x-ark-document'));return env.COLLAB69.getByName(id).fetch(new Request('https://ark69.internal/ws',{headers:{upgrade:'websocket','x-ark-owner':email(request.headers.get('x-ark-owner')),'x-ark-document':id,'x-ark-collab-expiry':request.headers.get('x-ark-collab-expiry')||''}}));
 }if(request.method!=='POST'||new URL(request.url).pathname!=='/api'||String(env.ARK66_SERVICE_SECRET||'').length<32)return j({error:'Không được phép.'},403);const key=request.headers.get('x-ark66-secret')||'';if(!key||await hash(key)!==await hash(env.ARK66_SERVICE_SECRET))return j({error:'Không được phép.'},403);const raw=await request.text();if(raw.length>230000)return j({error:'Body quá lớn.'},413);const x=JSON.parse(raw),o=email(x.owner),b=x.body;if(!b||typeof b!=='object'||Array.isArray(b))return j({error:'Body không hợp lệ.'},400);
 if(b.action==='health'){let schema=false;try{await first(env.DB,'SELECT COUNT(*) AS n FROM ark66_jobs');schema=true}catch{}return j({schema,work:!!env.WORK&&!!env.ANTHROPIC_API_KEY,vector:!!env.AI&&!!env.VECTOR,graph:schema,artifacts:schema,browser:!!env.BROWSER&&!!env.ARK66_BROWSER_ORIGINS,sandbox:!!env.SANDBOX&&env.ARK66_ENABLE_SANDBOX==='1',voice:!!env.OPENAI_REALTIME_API_KEY&&!!env.ARK66_VOICE_MODELS,voiceModels:String(env.ARK66_VOICE_MODELS||'').split(',').filter(Boolean),note:'Đây là kiểm tra binding/cấu hình, không phải kiểm tra live provider.'})}
 if(b.action==='v74-health')return j(integrations74(env,o,x.admin===true));
 if(!env.DB)return j({error:'Thiếu D1.'},503);
 if(typeof b.action==='string'&&b.action.startsWith('v69-'))return j(await plus69(env,o,b));
 if(typeof b.action==='string'&&b.action.startsWith('v67-'))return j(await extension67(env,o,b));
 if(b.action?.startsWith('cloud-'))return j(await jobs(env,o,b));
 if(b.action==='artifact-ai'){if(b.confirm!==true)return j({error:'Cần xác nhận gửi nội dung cho model.'},400);const a=(await artifact(env,o,{action:'artifact-get',id:b.id})).artifact;if(a.role==='read')return j({error:'Chỉ có quyền đọc.'},403);await quota(env,o,'artifact-ai',10);const r=await ask(env,o,b.model,JSON.stringify({instruction:str(b.instruction,2000,'Yêu cầu'),content:str(b.content,20000,'Nội dung',false)}),'chat','ark66-artifact','Chỉ trả nội dung tài liệu đã chỉnh sửa; giữ định dạng gốc, không thêm lời dẫn.');if(r.truncated||r.text.length>180000)return j({error:'Đầu ra bị cắt hoặc quá lớn. Hãy chia nhỏ tài liệu.'},413);return j({draft:r.text,model:r.model})}
 if(b.action?.startsWith('artifact-'))return j(await artifact(env,o,b));
 if(b.action==='graph-extract'){if(b.confirm!==true)return j({error:'Cần xác nhận gửi văn bản cho AI.'},400);const p=ident(b.project),f=ident(b.file);const row=await first(env.DB,'SELECT name,content,rev FROM ark65_files WHERE owner=? AND project_id=? AND id=?',o,p,f);if(!row)return j({error:'Không tìm thấy file.'},404);if(row.content.length>30000)return j({error:'Chia file nhỏ hơn 30.000 ký tự để trích quan hệ.'},413);await quota(env,o,'graph-extract',6);const r=await ask(env,o,b.model,JSON.stringify({file:row.name,text:row.content}),'chat','ark66-graph','Trả JSON array tối đa 30 đối tượng subject,relation,object. Chỉ quan hệ có chứng cứ trực tiếp trong file. Không lưu tự động.');const t=parseJson(r.text);return j({triples:Array.isArray(t)?t.slice(0,30).filter(v=>v&&['subject','relation','object'].every(k=>typeof v[k]==='string')).map(v=>({subject:v.subject.slice(0,160),relation:v.relation.slice(0,100),object:v.object.slice(0,160),source:row.name+' v'+row.rev})):[],note:'Quan hệ AI đề xuất, kiểm duyệt trước khi lưu.'})}
 if(b.action==='rag-answer'){if(b.confirm!==true)return j({error:'Cần xác nhận gửi đoạn liên quan đến model.'},400);await quota(env,o,'rag-answer',20);const q=str(b.query,3000,'Câu hỏi'),r=await retrieve(env,o,ident(b.project),q);if(!r.hits.length&&!r.edges.length)return j({error:'Không tìm thấy dữ liệu đã lập chỉ mục.'},404);const a=await ask(env,o,b.model,JSON.stringify({query:q,sources:r.hits,graph:r.edges}),'chat','ark66-rag','Dẫn tên file, phiên bản, đoạn. Quan hệ graph là dữ liệu tham khảo; nêu rõ thiếu bằng chứng.');return j({answer:a.text,model:a.model,...r})}
 if(b.action?.startsWith('rag-')||b.action?.startsWith('graph-'))return j(await knowledge(env,o,b));
 if(b.action==='browser-run')return j(await browse(env,o,b));
 if(b.action==='sandbox-run'){
  if(b.confirm!==true||!['python','node'].includes(b.language))return j({error:'Cần xác nhận Python/Node.'},400);
  const code=str(b.code,40000,'Mã nguồn');const session=await sandbox67(env,o,{op:'open',language:b.language,confirm:true});
  try{const path=b.language==='python'?'main.py':'main.js';const w=await sandbox67(env,o,{op:'write',id:session.id,path,content:code,confirm:true});if(w.exitCode!==0)return j({error:'Không ghi được mã nguồn.'},502);const r=await sandbox67(env,o,{op:'run',id:session.id,path,confirm:true});return j({...r,language:b.language});}
  finally{await sandbox67(env,o,{op:'close',id:session.id,confirm:true}).catch(()=>{})}
 }
 if(b.action==='voice-token')return j(await voice(env,o,b));
 return j({error:'Action không hợp lệ.'},400);
 }catch(e){if(e instanceof Bad)return j({error:e.message},e.status);console.warn('ARK66',e?.name||'Error');return j({error:'Cloud Engine lỗi; kiểm tra binding, migration và log Worker.'},503)}}};
