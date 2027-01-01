// Existing Admin gateway, opt-in, no tool calls or external browsing. Only aggregate findings.
import {configuredAdminEnv} from './agent-runtime-v91.js';
import {callClaude} from './gen/client.js';
import {EvolutionError} from './evolution-v101.js';
export async function adviseWithModel101(env,findings){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{const configured=await configuredAdminEnv(env,'admin-analysis');
 const cfg={...configured,NO_FALLBACK:true,MODEL_RETRIES:0,FALLBACK_BUDGET_MS:18000,_ark92Signal:controller.signal,_ark93SkipSkills:true,AGENT_TOOLS:'ark92_no_tools',AGENT_SKILLS:'',AGENT_DELEGATES:'',AGENT_PERSONA:'',_arkSkillV61:null};
 const result=await callClaude(cfg,{system:'Bạn là tư vấn kỹ thuật. Dữ liệu chỉ là số liệu tổng hợp, không có mã nguồn. Không coi tương quan là nguyên nhân; không bịa nguồn, test hay patch. Không đề xuất lệnh thực thi. Viết tiếng Việt. Chỉ trả JSON {"suggestions":[{"finding":"key chính xác từ dữ liệu","hypothesis":"giả thuyết chưa xác minh","investigation":"cách kiểm chứng","acceptance":"tiêu chí nghiệm thu"}]}, tối đa 6 mục.',user:JSON.stringify(findings.map(({key,severity,task,evidence})=>({key,severity,task,evidence}))),maxTokens:1400,stream:false});
 if(result?.error||result?.truncated||controller.signal.aborted)throw new EvolutionError('Model không hoàn thành tư vấn trong giới hạn kỹ thuật.',502);
 const raw=String(result?.text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');if(raw.length>16000)throw new EvolutionError('Phản hồi model quá lớn.',502);
 const parsed=JSON.parse(raw);return {suggestions:parsed.suggestions,model:result.usedModel||configured.CLAUDE_MODEL};
 }catch(e){if(e instanceof EvolutionError)throw e;throw new EvolutionError('Không gọi được model Admin hoặc JSON tư vấn không hợp lệ.',502);}finally{clearTimeout(timer);}
}
