/* V91 extends V88 settings in place, migrates old five-profile records on read. */
import {PROFILES,USER_PROFILES,defaultTeam,validateTeam,isPrivate,profileKind,profileFor,effectiveProfile} from './agent-profile-v91.js';
export {PROFILES};
export const POLICY_KEY='ark88_user_policy';
const defaults={batchFiles:20,pendingFiles:60,fileMiB:8,requestMiB:64,outputCap:0,agentSteps:0};
const bounds={batchFiles:[1,60],pendingFiles:[1,60],fileMiB:[1,16],requestMiB:[1,64],outputCap:[0,128000],agentSteps:[0,8]};
export function defaultPolicy(){return {...defaults,models:Object.fromEntries(PROFILES.map(k=>[k,{ids:[],default:''}])),teams:Object.fromEntries(PROFILES.map(k=>[k,defaultTeam()]))};}
const validId=x=>typeof x==='string'&&x.length>=1&&x.length<=160&&!/[\x00-\x20\x7f]/.test(x);
export function validatePolicy(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!(k in defaults)&&!['models','teams'].includes(k)))throw Error('Cấu hình không hợp lệ.');
 const p=defaultPolicy();for(const [k,[min,max]] of Object.entries(bounds)){const n=v[k];if(!Number.isSafeInteger(n)||n<min||n>max||(k==='outputCap'&&n>0&&n<256))throw Error('Giá trị không hợp lệ: '+k);p[k]=n;}
 if(p.batchFiles>p.pendingFiles)throw Error('Số file mỗi lần chọn không được lớn hơn số file chờ gửi.');if(p.fileMiB>p.requestMiB)throw Error('Giới hạn mỗi file không được lớn hơn tổng dung lượng.');
 if(!v.models||typeof v.models!=='object'||Array.isArray(v.models)||Object.keys(v.models).some(k=>!PROFILES.includes(k)))throw Error('Danh sách model không hợp lệ.');
 if(v.teams!=null&&(!v.teams||typeof v.teams!=='object'||Array.isArray(v.teams)||Object.keys(v.teams).some(k=>!PROFILES.includes(k))))throw Error('Danh sách Agent không hợp lệ.');
 for(const k of PROFILES){const m=v.models[k]??(!isPrivate(k)&&profileKind(k)==='text'?v.models.chat??p.models[k]:p.models[k]);if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(x=>!['ids','default'].includes(x))||!Array.isArray(m.ids)||m.ids.length>200||!m.ids.every(validId)||typeof m.default!=='string'||(m.default&&!validId(m.default)))throw Error('Model không hợp lệ: '+k);const ids=[...new Set(m.ids)];if(ids.length!==m.ids.length||m.default&&ids.length&&!ids.includes(m.default))throw Error('Model mặc định phải thuộc danh sách: '+k);p.models[k]={ids,default:m.default};p.teams[k]=validateTeam(v.teams?.[k]??defaultTeam());}
 return p;
}
export async function readPolicy(env){if(!env.DB)return defaultPolicy();try{const r=await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(POLICY_KEY).first();return r?.value?validatePolicy(JSON.parse(r.value)):defaultPolicy();}catch(e){if(/no such table.*settings/i.test(String(e?.message||e)))return defaultPolicy();throw e;}}
export function publicPolicy(p){return {...Object.fromEntries(Object.keys(defaults).map(k=>[k,p[k]])),models:Object.fromEntries(USER_PROFILES.map(k=>[k,p.models[k]]))};}
export {profileFor,effectiveProfile};
export function filterModels(env,task,models,def){const rule=env._ark88Policy?.models?.[effectiveProfile(env,task)];if(!rule)return {models,default:def};const filtered=rule.ids.length?models.filter(m=>rule.ids.includes(m.id)):models;return {models:filtered,default:filtered.some(m=>m.id===rule.default)?rule.default:filtered.some(m=>m.id===def)?def:filtered[0]?.id||''};}
// Text counts UTF-8 bytes, binary fields count decoded bytes. Includes PDF text copy.
const bytes=s=>new TextEncoder().encode(String(s??'')).byteLength;
export function fileBytes(f){if(!f||typeof f!=='object'||typeof f.data!=='string')throw Error('Tệp đính kèm không hợp lệ.');const k=f.kind;if(k==='image'||k==='pdf'){const s=f.data;if(s.length%4===1||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Dữ liệu ảnh/PDF không hợp lệ.');return Math.floor(s.length*3/4)-(s.endsWith('==')?2:s.endsWith('=')?1:0)+(k==='pdf'?bytes(f.text):0);}return bytes(f.data);}
export function checkFiles(body,p){const fs=body.files==null?[]:body.files;if(!Array.isArray(fs))throw Error('Danh sách file không hợp lệ.');if(fs.length>p.pendingFiles)throw Error(`Tối đa ${p.pendingFiles} file đính kèm cho một yêu cầu.`);let sum=0;for(const f of fs){const n=fileBytes(f);if(n>p.fileMiB*1048576)throw Error(`File vượt giới hạn ${p.fileMiB} MiB.`);sum+=n;if(sum>p.requestMiB*1048576)throw Error(`Tổng tệp vượt giới hạn ${p.requestMiB} MiB.`);} }
export function applyCaps(env,p){const e={...env};if(p.outputCap)e.MAX_OUTPUT_CAP=String(Math.min(p.outputCap,Number(e.MAX_OUTPUT_CAP)||p.outputCap));return e;}
