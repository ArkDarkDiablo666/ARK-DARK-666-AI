/* V91: select only enabled, compatible Agents; reuse existing tool/skill pipeline. */
import {defaultTeam,matchesProfile,newState,LABELS,isPrivate,profileKind,baseProfile} from './agent-profile-v91.js';
import {availableAgents,SYSTEM_DEFAULT_ID} from './gen/agents.js';
import {suggestMembers} from './agent-catalog-v92.js';
import {readPolicy} from './user-policy-v88.js';
import {resolveModel} from './gen/models.js';
import {effectiveToolIds} from './gen/agent-default-functions.js';
import {runTeam} from './gen/team.js';
export async function configureTeam(env,profile,requested=''){
 const r=env._ark88Policy?.teams?.[profile]||defaultTeam(),admin=!!env._ark91Admin;
 let rows;try{rows=await availableAgents(env)}catch(e){if(/no such table.*agents/i.test(String(e?.message)))rows=[];else throw e;}const eligible=rows.filter(x=>matchesProfile(x,profile));
 const chosen=requested||r.agent||'';
 let main=chosen?eligible.find(x=>x.id===chosen&&x.role!=='worker'):eligible.find(x=>x.isDefault&&x.role!=='worker');
 if(chosen&&!main)throw Object.assign(Error('Agent không còn được phép hoặc không phù hợp với chế độ này. Chọn lại Agent hoặc sửa đội trong Admin → Cài đặt.'),{ark88Model:true});
 main=main||(()=>{const d=eligible.find(x=>x.id===SYSTEM_DEFAULT_ID);return d?{...d,id:d.installed?d.id:''}:null;})()||{id:'',name:'ARK Agent',role:'solo',persona:'',tools:'',skills:'',model:'',params:{},maxSteps:0,delegates:'',teamMode:'parallel'};
 const explicit=r.members.length>0,byId=new Map(eligible.filter(x=>x.role==='worker'&&x.id!==main.id).map(x=>[x.id,x]));
 let members=[];if(r.strategy!=='solo'&&(admin||r.maxDelegates>0)){const ids=explicit?r.members:main.role==='orchestrator'?(main.delegates==='all'?[...byId.keys()]:String(main.delegates||'').split(',')):(r.strategy==='auto'&&(!main.id||main.id===SYSTEM_DEFAULT_ID)?suggestMembers(profile,eligible):[]);members=[...new Set(ids)].filter(id=>byId.has(id));if(!admin)members=members.slice(0,r.maxDelegates);}
 if(r.strategy==='dag'&&members.length!==r.members.length)throw Object.assign(Error('Đội DAG có Agent bị tắt, không phù hợp hoặc vượt hạn mức User. Hãy kiểm tra cấu hình.'),{ark88Model:true});
 const tools=effectiveToolIds(main.tools); // Explicit tool whitelist is authoritative. Empty uses safe preset.
 // No monetary/call/step budget on Admin. Depth and concurrency are structural protections.
 return {...main,role:members.length?'orchestrator':'solo',delegates:members.join(','),teamMode:r.strategy==='sequential'?'sequential':'parallel',tools:tools.join(','),maxSteps:admin?0:Math.min(r.maxSteps,Number(main.maxSteps)||r.maxSteps),_ark91Strategy:r.strategy,_ark91Rule:r};
}
export function runtimeEnv(env,profile,agent){const rule=env._ark88Policy?.teams?.[profile]||defaultTeam();return {...env,_ark88Profile:profile,_ark91State:env._ark91State||newState(rule,!!env._ark91Admin),AGENT_PERSONA:purpose(agent?.persona,profile),AGENT_ID:agent?.id||'',AGENT_NAME:agent?.name||'ARK Agent',AGENT_TOOLS:agent?.tools||'',AGENT_PARAMS:JSON.stringify(agent?.params||{}),AGENT_SKILLS:agent?.skills||'',AGENT_DELEGATES:agent?.delegates||'',AGENT_MAX_STEPS:env._ark91Admin?0:agent?.maxSteps||rule.maxSteps};}
export function purpose(persona,p){return `${persona||''}\n\nChế độ ARK: ${LABELS[p]||p}. Chỉ sử dụng công cụ được cấp quyền. Ưu tiên engine cục bộ, chỉ giao việc độc lập khi có lợi; không giao lại nhiệm vụ giống nhau. Tự kiểm tra đầu ra, không tự nhận đã tạo file/ảnh hoặc đổi cấu hình nếu chưa có dữ liệu thật.`;}
export async function configuredAdminEnv(env,p,requested=''){
 const policy=await readPolicy(env);let e={...env,_ark91Admin:true,_ark88Policy:policy,_ark88Profile:p};
 delete e.MAX_OUTPUT_CAP;const a=await configureTeam(e,p);const m=await resolveModel(e,requested||a.model||'', 'chat');
 return {...runtimeEnv({...e,CLAUDE_MODEL:m.id,MODEL_FORMAT:m.format},p,a),_ark92AdminAgent:a};
}
export async function prepareAdminTeam92(env,prompt){
 const a=env._ark92AdminAgent;if(!env._ark91Admin||!a?.delegates||!['parallel','sequential','dag'].includes(a._ark91Strategy)||!String(prompt||'').trim())return env;
 const team=await runTeam({env,agent:a,task:env._ark88Profile,prompt:String(prompt),files:[],localReview:true});
 return {...env,AGENT_DELEGATES:'',AGENT_PERSONA:env.AGENT_PERSONA+'\n\n'+(team?.block||'Đội chuyên trách chưa trả kết quả usable. Tự đánh giá, không giả định đã được kiểm chứng.')};
}
export function adminSystem(system,env){const extra=env.AGENT_PERSONA?{text:'Chỉ dẫn chuyên môn (không thay schema đầu ra/quyền):\n'+env.AGENT_PERSONA}:null;return extra?[...(Array.isArray(system)?system:[{text:String(system)}]),extra]:system;}
