import {requireWorkspaceAdmin,workspaceAuthError,workspaceJSON as j} from '../../../lib/workspace-admin-v77.js';
import {boundedBytes} from '../../../lib/ark-data-service-v74.js';
import {AutonomyError} from '../../../lib/autonomy-v102.js';
import {operations104,learn104,releaseEvent104} from '../../../lib/operations-v104.js';
async function gate(r,e,post){if(r.headers.get('sec-fetch-site')==='cross-site'||post&&r.headers.get('origin')!==new URL(r.url).origin)return {status:403};return requireWorkspaceAdmin(r,e);}
const error=x=>x instanceof AutonomyError?j({error:x.message},x.status):j({error:'Kiểm tra migration 0104 và D1.'},503);
export async function onRequestGet({request,env}){const a=await gate(request,env,false);if(a.status!==200)return j(workspaceAuthError(a.status),a.status);try{return j(await operations104(env,a.user.email));}catch(x){return error(x);}}
export async function onRequestPost({request,env}){const a=await gate(request,env,true);if(a.status!==200)return j(workspaceAuthError(a.status),a.status);let b;try{b=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,8192)));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();}catch{return j({error:'JSON không hợp lệ.'},400);}try{switch(b.action){case 'learn':return j(await learn104(env,a.user.email,b));case 'release':return j(await releaseEvent104(env,a.user.email,b));default:return j({error:'Action không hợp lệ.'},400);}}catch(x){return error(x);}}
