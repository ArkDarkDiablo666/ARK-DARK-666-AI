import {requireWorkspaceAdmin,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
import {integrationStatus74} from '../../lib/integrations74.js';

const json=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}){
  try{
    const u=new URL(request.url);
    if(request.headers.get('origin')!==u.origin||request.headers.get('sec-fetch-site')==='cross-site')
      return json({error:'Origin không hợp lệ.'},403);
    const gate=await requireWorkspaceAdmin(request,env);
    if(gate.status!==200)return json(workspaceAuthError(gate.status),gate.status);
    return json(await integrationStatus74(env,gate.user.email.toLowerCase(),true));
  }catch{return json({error:'Không tải được trạng thái tích hợp.'},503);}
}
