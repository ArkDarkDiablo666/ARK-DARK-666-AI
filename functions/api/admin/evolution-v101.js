import {requireWorkspaceAdmin,workspaceAuthError,workspaceJSON} from '../../../lib/workspace-admin-v77.js';
import {EvolutionError,status101,list101,get101,create101,advance101,cancel101,attachAudit101,advise101} from '../../../lib/evolution-v101.js';
import {adviseWithModel101} from '../../../lib/evolution-advisor-v101.js';
import {remoteAudit101} from '../../../lib/evolution-audit-bridge-v101.js';
import {boundedBytes} from '../../../lib/ark-data-service-v74.js';
const j=workspaceJSON;
async function gate(request,env,post){if(request.headers.get('sec-fetch-site')==='cross-site'||(post&&request.headers.get('origin')!==new URL(request.url).origin))return {status:403};return requireWorkspaceAdmin(request,env);}
const error=e=>e instanceof EvolutionError?j({error:e.message},e.status):j({error:'Evolution V101 chưa sẵn sàng. Kiểm tra migration 0101 và D1.'},503);
export async function onRequestGet({request,env}){
 const a=await gate(request,env,false);if(a.status!==200)return j(workspaceAuthError(a.status),a.status);
 try{const status=await status101(env),id=new URL(request.url).searchParams.get('id');if(id)return j({job:await get101(env,a.user.email,id)});return j({status,jobs:status.schema?await list101(env,a.user.email):[]});}catch(e){return error(e);}
}
export async function onRequestPost({request,env}){
 const a=await gate(request,env,true);if(a.status!==200)return j(workspaceAuthError(a.status),a.status);
 let b;try{b=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,65536)));}catch{return j({error:'JSON không hợp lệ hoặc vượt 64 KiB.'},400);}
 if(!b||typeof b!=='object'||Array.isArray(b))return j({error:'Body không hợp lệ.'},400);
 const owner=a.user.email;try{switch(b.action){
  case 'create':return j({job:await create101(env,owner,b.id)});
  case 'advance':return j({job:await advance101(env,owner,b.id)});
  case 'cancel':if(b.confirm!==true)throw new EvolutionError('Cần xác nhận hủy.');return j({job:await cancel101(env,owner,b.id)});
  case 'attach-audit':if(b.confirm!==true)throw new EvolutionError('Cần xác nhận lưu audit.');return j({job:await attachAudit101(env,owner,b.id,b.audit)});
  case 'advise':if(b.confirm!==true)throw new EvolutionError('Cần xác nhận gửi số liệu tổng hợp cho model.');return j({job:await advise101(env,owner,b.id,findings=>adviseWithModel101(env,findings))});
  case 'audit-health':return j({audit:await remoteAudit101(env,'health')});
  case 'remote-audit':if(b.confirm!==true)throw new EvolutionError('Cần xác nhận quét snapshot.');{const current=await get101(env,owner,b.id);if(current.status!=='review')throw new EvolutionError('Hoàn thành phân tích trước.',409);return j({job:await attachAudit101(env,owner,b.id,await remoteAudit101(env,'audit'),'server')});}
  default:return j({error:'Action không hợp lệ.'},400);
 }}catch(e){return error(e);}
}
