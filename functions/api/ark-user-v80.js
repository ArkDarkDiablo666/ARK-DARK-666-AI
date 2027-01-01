import {verifyGoogle} from '../../lib/auth.js';
import {requireWorkspaceAdmin,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
import {researchV65,validateQuery} from '../../lib/gen/ark65-research.js';
import {userToolAllowed,ownerPrefix,artifactId,safeArtifactName,artifactRecord,boundedBytes,artifactFingerprint} from '../../lib/user-tools-v80.js';
const headers={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(value,status=200)=>Response.json(value,{status,headers});
async function rate(db,owner,op,limit){
 await db.prepare('CREATE TABLE IF NOT EXISTS ark80_rate (owner TEXT NOT NULL, op TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(owner,op,bucket))').run();
 const bucket=Math.floor(Date.now()/3600000);
 const row=await db.prepare('INSERT INTO ark80_rate(owner,op,bucket,count) VALUES(?,?,?,1) ON CONFLICT(owner,op,bucket) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count').bind(owner,op,bucket,limit).first();
 // Bounded cleanup (no content stored in this table).
 if(Math.random()<.02)await db.prepare('DELETE FROM ark80_rate WHERE bucket < ?').bind(bucket-48).run().catch(()=>{});
 return !!row;
}
export async function onRequest({request,env}){
 try{
  const url=new URL(request.url),method=request.method,action=url.searchParams.get('action')||'status';
  if(request.headers.get('sec-fetch-site')==='cross-site'||(method!=='GET'&&request.headers.get('origin')!==url.origin))return json({error:'Origin không hợp lệ.'},403);
  const adminSuite=request.headers.get('x-ark-admin-suite')==='1';
  let me;
  if(adminSuite){
   const auth=await requireWorkspaceAdmin(request,env);
   if(!auth.user)return json(workspaceAuthError(auth.status),auth.status);
   me=auth.user;
  }else{
   me=await verifyGoogle(request.headers.get('x-google-id'),env).catch(()=>null);
   if(!me?.email)return json({error:'Cần đăng nhập Google để dùng chức năng này.'},401);
  }
  const tab=action==='research'?'research':'library';if(!adminSuite&&!await userToolAllowed(env,tab))return json({error:'Chức năng chưa được Admin bật.'},403);
  const prefix=await ownerPrefix(me.email);
  if(action==='research'&&method==='POST'){
   const bytes=await boundedBytes(request,8192),b=JSON.parse(new TextDecoder().decode(bytes));validateQuery(b.query);if(!adminSuite&&!await rate(env.DB,prefix,'research',30))return json({error:'Đã đạt giới hạn 30 lượt tìm kiếm/giờ.'},429);
   return json(await researchV65(env,b));
  }
  if(action==='status'&&method==='GET')return json({cloud:!!env.ARK80_FILES});
  if(!env.ARK80_FILES)return json({error:'Chưa gắn R2 ARK80_FILES. Có thể dùng thư viện cục bộ.',code:'R2_NOT_CONFIGURED'},503);
  const bucket=env.ARK80_FILES;
  if(action==='list'&&method==='GET'){
    const cursor=url.searchParams.get('cursor');if(cursor&&cursor.length>2048)return json({error:'Cursor không hợp lệ.'},400);
    const result=await bucket.list({prefix,limit:50,include:['customMetadata'],...(cursor?{cursor}:{})});return json({items:result.objects.map(o=>artifactRecord(o,prefix)),cursor:result.truncated?result.cursor:null});
  }
  if(action==='upload'&&method==='POST'){
    const name=safeArtifactName(url.searchParams.get('name'));const bytes=await boundedBytes(request),{id,sha}=await artifactFingerprint(name,bytes),key=prefix+id;
    const prior=await bucket.head(key);if(prior){if(prior.size!==bytes.byteLength||prior.customMetadata?.sha256!==sha||prior.customMetadata?.name!==name)return json({error:'Xung đột định danh file. Hãy đổi tên file.'},409);return json({item:artifactRecord(prior,prefix),deduplicated:true});}
    if(!adminSuite&&!await rate(env.DB,prefix,'upload',20))return json({error:'Giới hạn 20 file tải lên/giờ.'},429);
    if(!adminSuite){const listed=await bucket.list({prefix,limit:100});if(listed.truncated||listed.objects.length>=100)return json({error:'Thư viện cloud tối đa 100 file/tài khoản; xóa bớt trước khi tải lên.'},409);}
    const object=await bucket.put(key,bytes,{httpMetadata:{contentType:'application/octet-stream'},customMetadata:{name,sha256:sha}});if(!object)return json({error:'R2 chưa lưu file.'},503);return json({item:artifactRecord(object,prefix),deduplicated:false},201);
  }
  if(action==='download'&&method==='GET'){
    const object=await bucket.get(prefix+artifactId(url.searchParams.get('id')));if(!object)return json({error:'Không tìm thấy file.'},404);
    return new Response(object.body,{headers:{...headers,'content-type':'application/octet-stream','content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(safeArtifactName(object.customMetadata?.name||'ARK-file')).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),'content-security-policy':"default-src 'none'; sandbox"}});
  }
  if(action==='delete'&&method==='DELETE'){
    const key=prefix+artifactId(url.searchParams.get('id'));if(!await bucket.head(key))return json({error:'Không tìm thấy file.'},404);await bucket.delete(key);return json({ok:true});
  }
  return json({error:'Thao tác không hợp lệ.'},405);
 }catch(e){const m=String(e?.message||'');if(e instanceof SyntaxError)return json({error:'JSON không hợp lệ.'},400);if(/^(Tên file|ID file|File vượt|File rỗng|Không có dữ liệu|Từ khóa|Không gửi token|Tối đa 3|Nguồn không hợp lệ|Chưa cấu hình Tavily)/.test(m))return json({error:m.slice(0,240)},400);return json({error:'Không xử lý được yêu cầu. Kiểm tra cấu hình D1, R2 hoặc dịch vụ tìm kiếm.'},503)}
}
