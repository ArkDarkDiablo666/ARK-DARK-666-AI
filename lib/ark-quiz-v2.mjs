import seed from './ark-quiz-seed.mjs';
const MAX=900000;
const empty=()=>({history:[],bookmarks:[],session:null});
export const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(message,status=400)=>json({error:message},status);
const validInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const norm=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
const str=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
export function validateBank(b){
 if(!Array.isArray(b)||b.length<1||b.length>1000)throw Error('Ngân hàng phải có 1–1000 câu.');
 const ids=new Set(),qs=new Set();
 return b.map((q,i)=>{
  if(!q||!str(q.id,64)||!/^[-\w]+$/.test(q.id)||!validInt(q.chapter,1,7)||!validInt(q.page,1,10000)||!str(q.topic,200)||!str(q.question,4000)||!Array.isArray(q.options)||q.options.length!==4||!q.options.every(x=>str(x,2000))||new Set(q.options.map(norm)).size!==4||!validInt(q.answer,0,3)||!str(q.explanation,5000)||!str(q.origin,200)||!str(q.level,100))throw Error(`Câu ${i+1}: dữ liệu không hợp lệ.`);
  if(ids.has(q.id)||qs.has(norm(q.question)))throw Error(`Câu ${i+1}: ID hoặc nội dung trùng.`);ids.add(q.id);qs.add(norm(q.question));
  if(q.image&&!['vector.png','threshold.png','histogram.png'].includes(q.image))throw Error(`Câu ${i+1}: ảnh không được hỗ trợ.`);
  const clean={id:q.id,chapter:q.chapter,page:q.page,topic:q.topic,question:q.question,options:q.options,answer:q.answer,explanation:q.explanation,origin:q.origin,level:q.level};if(q.image)clean.image=q.image;return clean;
 });
}
async function body(req){const r=req.body?.getReader();if(!r)throw Error('Thiếu nội dung.');const decoder=new TextDecoder();let n=0,s='';try{while(true){const {done,value}=await r.read();if(done)break;n+=value.byteLength;if(n>MAX){await r.cancel();throw Error('Dữ liệu vượt giới hạn 900 KB.');}s+=decoder.decode(value,{stream:true});}s+=decoder.decode();return JSON.parse(s);}finally{r.releaseLock();}}
const cfg=db=>db.prepare('SELECT * FROM ark_quiz_v2_config WHERE id=1').first();
async function bankAt(db,v){if(v===1)return seed;const r=await db.prepare('SELECT bank_json FROM ark_quiz_v2_versions WHERE version=?').bind(v).first();return r?JSON.parse(r.bank_json):null;}
function sameOrigin(req){const o=req.headers.get('Origin');return o===new URL(req.url).origin&&req.headers.get('Content-Type')?.split(';')[0].trim()==='application/json';}
async function audit(db,user,action,revision){await db.prepare('INSERT INTO ark_quiz_v2_audit(actor,action,revision,ts) VALUES(?,?,?,?)').bind(user.email,action,revision,Date.now()).run();}
export async function handleQuiz(ctx,auth,admin=false){
 const {request:req,env}=ctx;const method=req.method;
 if(!['GET','PUT','POST'].includes(method))return error('Phương thức không hỗ trợ.',405);
 let user;
 try{
  if(admin){user=await auth.adminCookie(req,env);if(!user){const token=req.headers.get('x-google-id');if(token)user=await auth.verify(token,env);}}
  else {const token=req.headers.get('x-google-id');if(token)user=await auth.verify(token,env);}
 }catch{return error('Không xác thực được phiên.',401);}
 if(!user?.email)return error('Vui lòng đăng nhập.',401);
 if(admin&&!auth.isAdmin(user,env))return error('Không có quyền quản trị Quiz.',403);
 if(method!=='GET'&&!sameOrigin(req))return error('Yêu cầu khác nguồn hoặc sai kiểu nội dung.',403);
 if(!env.DB)return error('Quiz chưa có binding D1 DB.',503);
 const db=env.DB;
 try{
  const c=await cfg(db);if(!c)return error('Chưa khởi tạo migration Quiz.',503);
  if(admin){
   if(method==='GET'){
    const p=await db.prepare('SELECT COUNT(*) AS profiles,COUNT(DISTINCT owner) AS users FROM ark_quiz_v2_progress').first();
    return json({draft:c.draft_json?JSON.parse(c.draft_json):await bankAt(db,c.published_rev),hasDraft:!!c.draft_json,draftRev:c.draft_rev,publishedRev:c.published_rev,enabled:!!c.enabled,stats:p});
   }
   const b=await body(req);if(!validInt(b?.expectedRev,0,Number.MAX_SAFE_INTEGER))return error('Thiếu phiên bản bản nháp.');
   if(b.expectedRev!==c.draft_rev)return error('Bản nháp đã thay đổi. Tải lại trước khi ghi.',409);
   if(method==='PUT'){
    let clean;try{clean=validateBank(b.bank);}catch(e){return error(e.message);}
    const r=await db.prepare('UPDATE ark_quiz_v2_config SET draft_json=?,draft_rev=draft_rev+1,updated_at=? WHERE id=1 AND draft_rev=?').bind(JSON.stringify(clean),Date.now(),b.expectedRev).run();
    if(!r.meta.changes)return error('Xung đột bản nháp.',409);await audit(db,user,'draft-save',b.expectedRev+1).catch(()=>{});return json({ok:true,draftRev:b.expectedRev+1});
   }
   if(b.action==='publish'){
    if(!c.draft_json)return error('Hãy lưu bản nháp trước khi xuất bản.');
    validateBank(JSON.parse(c.draft_json));
    const now=Date.now();const result=await db.batch([
     db.prepare('INSERT INTO ark_quiz_v2_versions(version,bank_json,published_at) SELECT published_rev+1,draft_json,? FROM ark_quiz_v2_config WHERE id=1 AND draft_rev=? AND draft_json IS NOT NULL').bind(now,b.expectedRev),
     db.prepare('UPDATE ark_quiz_v2_config SET published_rev=published_rev+1,draft_rev=draft_rev+1,draft_json=NULL,updated_at=? WHERE id=1 AND draft_rev=? AND draft_json IS NOT NULL').bind(now,b.expectedRev)
    ]);
    if(!result[1].meta.changes)return error('Xung đột xuất bản.',409);await audit(db,user,'publish',c.published_rev+1).catch(()=>{});return json({ok:true,publishedRev:c.published_rev+1,draftRev:b.expectedRev+1});
   }
   if(b.action==='enabled'&&typeof b.enabled==='boolean'){
    const r=await db.prepare('UPDATE ark_quiz_v2_config SET enabled=?,draft_rev=draft_rev+1,updated_at=? WHERE id=1 AND draft_rev=?').bind(+b.enabled,Date.now(),b.expectedRev).run();if(!r.meta.changes)return error('Xung đột cấu hình.',409);await audit(db,user,b.enabled?'enable':'disable',b.expectedRev+1).catch(()=>{});return json({ok:true,draftRev:b.expectedRev+1});
   }
   if(b.action==='discard'){
    const r=await db.prepare('UPDATE ark_quiz_v2_config SET draft_json=NULL,draft_rev=draft_rev+1,updated_at=? WHERE id=1 AND draft_rev=?').bind(Date.now(),b.expectedRev).run();if(!r.meta.changes)return error('Xung đột bản nháp.',409);await audit(db,user,'discard',b.expectedRev+1).catch(()=>{});return json({ok:true,draftRev:b.expectedRev+1});
   }
   return error('Thao tác không hỗ trợ.');
  }
  if(!c.enabled)return error('Quiz đang tạm đóng bởi quản trị viên.',403);
  const u=new URL(req.url);const v=u.searchParams.has('version')?Number(u.searchParams.get('version')):c.published_rev;
  if(!validInt(v,1,c.published_rev))return error('Phiên bản không tồn tại.',404);
  const owner=String(user.email).trim().toLowerCase();const bank=await bankAt(db,v);if(!bank)return error('Phiên bản không tồn tại.',404);
  if(method==='GET'){
   const p=await db.prepare('SELECT revision,state_json FROM ark_quiz_v2_progress WHERE owner=? AND version=?').bind(owner,v).first();
   const vs=await db.prepare('SELECT version FROM ark_quiz_v2_versions ORDER BY version DESC').all();
   return json({owner,version:v,latest:c.published_rev,versions:[...vs.results.map(x=>x.version),1],bank,revision:p?.revision||0,state:p?JSON.parse(p.state_json):empty()});
  }
  if(method!=='PUT')return error('Phương thức không hỗ trợ.',405);
  const b=await body(req);if(!validInt(b?.expectedRev,0,Number.MAX_SAFE_INTEGER)||!b.state||typeof b.state!=='object'||!Array.isArray(b.state.history)||b.state.history.length>30||!Array.isArray(b.state.bookmarks)||b.state.bookmarks.length>1000||!(b.state.session===null||typeof b.state.session==='object'))return error('Tiến độ không hợp lệ.');
  const allowed=new Set(bank.map(x=>x.id));const ids=b.state.bookmarks;if(ids.some(x=>!allowed.has(x)))return error('Câu lưu không thuộc phiên bản.');
  const s=b.state.session;
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const item=x=>obj(x)&&allowed.has(x.id)&&Array.isArray(x.order)&&x.order.length===4&&new Set(x.order).size===4&&x.order.every(a=>validInt(a,0,3));
  if(s&&(!obj(s)||!Array.isArray(s.items)||!s.items.length||s.items.length>500||!s.items.every(item)||new Set(s.items.map(x=>x.id)).size!==s.items.length||!validInt(s.index,0,s.items.length-1)||!['practice','challenge','exam'].includes(s.mode)||!str(s.id,100)||!Number.isFinite(s.deadline)||!Number.isFinite(s.pauseUntil)||!Number.isFinite(s.started)||typeof s.finished!=='boolean'||!['answers','checked','flags','assisted','effects'].every(k=>obj(s[k]))||!Array.isArray(s.hand)||!Array.isArray(s.used)||s.hand.length>3||s.used.length>5))return error('Phiên làm bài không hợp lệ.');
  const validHistory=h=>obj(h)&&str(h.id,100)&&['practice','challenge','exam'].includes(h.mode)&&Number.isFinite(h.ended)&&validInt(h.total,1,500)&&validInt(h.correct,0,h.total)&&validInt(h.assisted,0,h.total)&&Array.isArray(h.items)&&h.items.length===h.total&&h.items.every(x=>obj(x)&&allowed.has(x.id)&&(x.selected===null||validInt(x.selected,0,3))&&typeof x.correct==='boolean'&&typeof x.assisted==='boolean');
  if(!b.state.history.every(validHistory))return error('Lịch sử không hợp lệ.');
  if(s){const idset=new Set(s.items.map(x=>x.id));if(Object.entries(s.answers).some(([k,v])=>!idset.has(k)||!validInt(v,0,3))||['checked','flags','assisted'].some(k=>Object.entries(s[k]).some(([id,v])=>!idset.has(id)||typeof v!=='boolean'))||Object.entries(s.effects).some(([id,v])=>!idset.has(id)||!obj(v)||!['removed','spot'].every(k=>Array.isArray(v[k])&&v[k].every(a=>validInt(a,0,3)))||!Array.isArray(v.notes)||v.notes.some(n=>!str(n,5000))))return error('Dữ liệu câu trả lời không hợp lệ.');}

  const state={history:b.state.history,bookmarks:ids,session:s};const val=JSON.stringify(state);if(new TextEncoder().encode(val).length>MAX-1000)return error('Tiến độ quá lớn.',413);
  const now=Date.now();let r;if(b.expectedRev===0)r=await db.prepare('INSERT OR IGNORE INTO ark_quiz_v2_progress(owner,version,revision,state_json,updated_at) VALUES(?,?,1,?,?)').bind(owner,v,val,now).run();else r=await db.prepare('UPDATE ark_quiz_v2_progress SET revision=revision+1,state_json=?,updated_at=? WHERE owner=? AND version=? AND revision=?').bind(val,now,owner,v,b.expectedRev).run();
  if(!r.meta.changes)return error('Tiến độ đã được sửa trên thiết bị khác. Tải lại.',409);return json({ok:true,revision:b.expectedRev+1});
 }catch(e){if(e instanceof SyntaxError||String(e.message).includes('900 KB')||String(e.message).includes('Thiếu nội dung'))return error('JSON không hợp lệ hoặc quá lớn.');return error('Quiz chưa sẵn sàng hoặc lỗi lưu trữ. Kiểm tra migration và D1.',503);}
}
