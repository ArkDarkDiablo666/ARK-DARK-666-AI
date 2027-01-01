import {requireWorkspaceAdmin,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
import {dataService,prepareDataForm} from '../../lib/ark-data-service-v74.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}) {
  try {
    const url=new URL(request.url);
    if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'Origin không hợp lệ.'},403);
    const gate=await requireWorkspaceAdmin(request,env);
    if(gate.status!==200)return json(workspaceAuthError(gate.status),gate.status);
    // Data Analysis thuộc Workspace Admin; gateway không được nhận token người dùng thường.
    if(request.headers.get('x-ark-data-action')==='health')return json(await dataService(env,'health'));
    const {action,form}=await prepareDataForm(request);
    return json(await dataService(env,action,form));
  } catch(error) {return json({error:error.status?error.message:'Không xử lý được yêu cầu dữ liệu.'},error.status||503);}
}
