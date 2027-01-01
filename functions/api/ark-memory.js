// ARK_MEMORY_API_V13 — authenticated same-origin API.
import { verifyGoogle } from '../../lib/auth.js';
import { saveConversation,listConversations,deleteConversation,remember,forget,saveProject,getProject,taskUpdate,searchMemory,listMemories,deleteAll,indexVector,indexRecentVectors,archiveText,readArchive } from '../../lib/gen/ark-memory.js';
const response=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
function fail(e){const message=String(e?.message||e).slice(0,500); const code=/đăng nhập|xác thực|token/i.test(message)?401:/không hợp lệ|Thiếu|quá lớn|trống/i.test(message)?400:500; return response({error:code===500?"Lỗi máy chủ khi xử lý bộ nhớ.":message},code);}
export async function onRequest({request,env,waitUntil}){
 if(!env.DB) return response({error:'D1 binding DB chưa được cấu hình'},503);
 if(!['GET','POST'].includes(request.method)) return response({error:'Method not allowed'},405);
 if(request.method==='POST' && request.headers.get('origin')!==new URL(request.url).origin) return response({error:'Origin không hợp lệ'},403);
 const user=await verifyGoogle(request.headers.get('x-google-id')||'',env).catch(()=>null);
 if(!user?.email) return response({error:'Cần đăng nhập Google để sử dụng bộ nhớ'},401);
 const owner=user.email.toLowerCase(); const memoryEnv={...env,_user:owner}; const url=new URL(request.url);
 let body={};
 if(request.method==='POST'){
  const len=Number(request.headers.get('content-length')||0);
  if(len>1500000) return response({error:'Payload quá lớn'},413);
  try{body=await request.json();}catch{return response({error:'JSON không hợp lệ'},400);}
  if(JSON.stringify(body).length>1500000) return response({error:'Payload quá lớn'},413);
 }
 const op=request.method==='GET'?url.searchParams.get('op'):body?.op;
 if(request.method==='GET'&&!['conversations','project','search','memories','export','read_archive','identity'].includes(op))return response({error:'Thao tác yêu cầu POST'},405);
 if(op==='identity')return response({owner});
 try{
  if(op==='sync'){const r=await saveConversation(memoryEnv,owner,body.conversation,{fullIndex:body.fullIndex===true});if(env.AI&&env.ARK_MEMORY_VECTOR&&waitUntil)waitUntil(indexRecentVectors(memoryEnv,owner,4));return response(r);}
  if(op==='conversations') return response({conversations:await listConversations(memoryEnv,owner)});
  if(op==='delete_conversation') return response(await deleteConversation(memoryEnv,owner,body.convId));
  if(op==='remember'){
   const r=await remember(memoryEnv,owner,body);
   // Vectorize optional. D1 commit is authoritative even if vector indexing fails.
   if(env.AI&&env.ARK_MEMORY_VECTOR){
    const row=await env.DB.prepare('SELECT id FROM ark_mem_docs WHERE owner=? AND doc_key=?').bind(owner,'memory:'+r.id).first();
    if(row) await indexVector(memoryEnv,owner,row.id,body.content).catch(e=>console.warn('Vector index',String(e)));
   }
   return response(r);
  }
  if(op==='forget') return response(await forget(memoryEnv,owner,body.id));
  if(op==='project') return response(await getProject(memoryEnv,owner,body.project||url.searchParams.get('project')));
  if(op==='project_save') return response(await saveProject(memoryEnv,owner,body));
  if(op==='task_update') return response(await taskUpdate(memoryEnv,owner,body));
  if(op==='search') return response({matches:await searchMemory(memoryEnv,owner,body.query||url.searchParams.get('q'),{project:body.project||'',limit:body.limit||8})});
  if(op==='index'){if(!env.AI||!env.ARK_MEMORY_VECTOR)return response({error:'Cần AI và ARK_MEMORY_VECTOR binding'},400);return response(await indexRecentVectors(memoryEnv,owner,8));}
  if(op==='memories') return response({memories:await listMemories(memoryEnv,owner)});
  if(op==='archive') return response(await archiveText(memoryEnv,owner,body));
  if(op==='read_archive') return response(await readArchive(memoryEnv,owner,body));
  if(op==='export') return response({conversations:await listConversations(memoryEnv,owner,80),memories:await listMemories(memoryEnv,owner,200)});
  if(op==='delete_all') {
   if(body.confirm!=='DELETE MY ARK MEMORY') return response({error:'Yêu cầu xác nhận xóa'},400);
   return response(await deleteAll(memoryEnv,owner));
  }
  return response({error:'Operation không hỗ trợ'},400);
 }catch(e){return fail(e)}
}
