import {availableAgents} from '../../lib/gen/agents.js';
import {PROFILES,USER_PROFILES,isPrivate,matchesProfile} from '../../lib/agent-profile-v91.js';
import {requireWorkspaceAdmin,workspaceJSON,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
import {readPolicy} from '../../lib/user-policy-v88.js';
export async function onRequestGet({request,env}){
 let task=new URL(request.url).searchParams.get('task')||'chat';if(task==='ui')task='image-plan';
 if(!PROFILES.includes(task))return workspaceJSON({error:'Chế độ Agent không hợp lệ.'},400);
 if(isPrivate(task)||request.headers.get('x-ark-admin-suite')==='1'){const gate=await requireWorkspaceAdmin(request,env);if(gate.status!==200)return workspaceJSON(workspaceAuthError(gate.status),gate.status);if(USER_PROFILES.includes(task))task='admin-user-'+task;}
 try{let rows;try{rows=await availableAgents(env)}catch(e){if(/no such table.*agents/i.test(String(e?.message)))rows=[];else throw e;}const p=await readPolicy(env);const def=p.teams[task]?.agent||'';return workspaceJSON({agents:rows.filter(a=>a.role!=='worker'&&a.id!=='ark93_default'&&matchesProfile(a,task)).map(a=>({id:a.id,name:a.name,isDefault:def?a.id===def:a.isDefault})),profile:task});}catch{return workspaceJSON({error:'Không tải được danh sách Agent.'},503);}
}
