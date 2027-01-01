import {requireWorkspaceAdmin,workspaceAuthError,workspaceJSON as j} from '../../../lib/workspace-admin-v77.js';
import {status105} from '../../../lib/upgrade-status-v105.js';
export async function onRequestGet({request,env}){if(request.headers.get('sec-fetch-site')==='cross-site')return j({error:'Forbidden'},403);const a=await requireWorkspaceAdmin(request,env);if(a.status!==200)return j(workspaceAuthError(a.status),a.status);try{return j(await status105(env,a.user.email));}catch{return j({error:'Chưa đọc được trạng thái; kiểm tra D1 và migration 0105.'},503);}}
