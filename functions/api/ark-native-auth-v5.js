// ARK_APP_NATIVE_V5
import { verifyGoogle, isAdmin } from '../../lib/auth.js';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequest({request,env}){
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Origin hoặc Content-Type không hợp lệ'},403);
 const token=request.headers.get('x-google-id')||'';
 if(token.length<10||token.length>6000||token.startsWith('ark7d.'))return reply({error:'Cần đăng nhập Google'},401);
 const raw=await request.text();if(raw.length>100)return reply({error:'Dữ liệu không hợp lệ'},400);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'JSON không hợp lệ'},400)}
 if(!['admin','user'].includes(b?.role))return reply({error:'Vai trò không hợp lệ'},400);
 const u=await verifyGoogle(token,env).catch(()=>null);
 if(!u?.email)return reply({error:'Phiên Google không hợp lệ hoặc tài khoản bị khóa'},401);
 if(b.role==='admin'&&!isAdmin(u,env))return reply({error:'Không có quyền quản trị'},403);
 return reply({ok:true,role:b.role,email:u.email,name:u.name||u.email});
}
