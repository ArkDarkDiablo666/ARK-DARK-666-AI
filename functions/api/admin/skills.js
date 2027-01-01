// ARK V93: explicit approval for disabled imports; new local skills default to Auto.
import {verifyGoogle,isAdmin} from '../../../lib/auth.js';
import {listSkills,createSkill,updateSkill,deleteSkill,getSkillTabs,setSkillTabs,validateSkillScope93} from '../../../lib/gen/agents.js';
import {validateSkill} from '../../../lib/ark-v45-guard.js';
const J=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
export async function onRequest({request,env}){
 const u=await verifyGoogle(request.headers.get('x-google-id'),env).catch(()=>null);if(!isAdmin(u,env))return J({error:'Chỉ admin được dùng'},403);
 try{
  if(request.method==='GET')return J({skills:await listSkills(env),tabs:await getSkillTabs(env)});
  if(!['POST','PUT','DELETE'].includes(request.method))return J({error:'Method not allowed'},405);
  if(request.method==='DELETE'){const id=new URL(request.url).searchParams.get('id')||'';if(!id)return J({error:'Thiếu ID'},400);await deleteSkill(env,id);return J({ok:true});}
  const b=await request.json();let tabs;try{if(b.tabs!==undefined||request.method==='POST')tabs=validateSkillScope93(b.tabs);}catch(e){return J({error:e.message},400);}
  if(request.method==='POST'){
   const invalid=validateSkill(b);if(invalid)return J({error:invalid},400);
   const id=await createSkill(env,{...b,enabled:false});await setSkillTabs(env,id,tabs);if(b.enabled!==false&&b.enabled!==0&&b.enabled!=='0')await updateSkill(env,id,{enabled:true});return J({id,routing:tabs});
  }
  const id=String(b.id||'');if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))return J({error:'ID không hợp lệ'},400);
  const prior=(await listSkills(env)).find(x=>x.id===id);if(!prior)return J({error:'Không tìm thấy Skill'},404);
  if(b.action==='activate'){
   if(b.reviewed!==true||b.rights!==true)return J({error:'Cần xác nhận đã kiểm tra và có quyền sử dụng Skill.'},400);
   tabs=tabs||((await getSkillTabs(env))[id]||'auto');await setSkillTabs(env,id,tabs);await updateSkill(env,id,{enabled:true});return J({ok:true,routing:tabs});
  }
  const invalid=validateSkill(b);if(invalid)return J({error:invalid},400);
  if(!prior.enabled&&(b.enabled===true||b.enabled===1||b.enabled==='1')&&(b.reviewed!==true||b.rights!==true))return J({error:'Cần xác nhận trước khi bật Skill đang tắt.'},400);
  if(tabs!==undefined)await setSkillTabs(env,id,tabs);await updateSkill(env,id,b);return J({ok:true,routing:tabs});
 }catch(e){console.error('[ARK admin skills]',e?.name);return J({error:/Skill chưa nhập xong/.test(String(e?.message))?e.message:'Không thể xử lý Skill. Kiểm tra nội dung, trùng tên và kết nối D1.'},400);}
}
