// ARK_MEMORY_V13 — Always enforce owner on the server. D1 is source of truth.
const clean = (v, n=16000) => String(v ?? '').slice(0,n);
const safeId = (s, max=100) => {s=clean(s,max); if(!/^[\w.:/-]{1,100}$/.test(s)) throw new Error('ID không hợp lệ'); return s;};
const now = () => Date.now();
const uuid = () => crypto.randomUUID();
const dbOf = env => {if(!env.DB) throw new Error('D1 DB chưa được gắn'); return env.DB;};
export const ownerOf = env => {const email=env._user; if(!email || typeof email!=='string') throw new Error('Cần tài khoản đã xác thực'); return email.toLowerCase();};
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);

// ARK_MEMORY_OWNER_GUARD_V1 - defense in depth on every public owner-scoped operation.
function assertOwner(env, owner) {
  if (typeof owner !== 'string' || owner.toLowerCase() !== ownerOf(env))
    throw new Error('Không có quyền truy cập dữ liệu chủ sở hữu khác');
}
function sanitizeSnapshot(snapshot){
  if(!plain(snapshot) || !Array.isArray(snapshot.sides) || snapshot.sides.length!==2) throw new Error('Snapshot không hợp lệ');
  const projectId=/^[\w.:/-]{1,100}$/.test(String(snapshot.projectId||'')) ? String(snapshot.projectId) : '';
  return {id:safeId(snapshot.id,90),title:clean(snapshot.title,150),at:(Number.isFinite(Number(snapshot.at))&&Number(snapshot.at)>0&&Number(snapshot.at)<=now()+60000?Number(snapshot.at):now()),projectId,conversationRules:clean(snapshot.conversationRules,2000),sides:snapshot.sides.map(s=>{
    const original=Array.isArray(s?.h)?s.h:[], offset=Math.max(0,original.length-400), h=original.slice(-400).map(m=>({role:m?.role==='assistant'?'assistant':'user',text:clean(m?.text,35000),model:clean(m?.model||'',128)}));
    return {s:clean(s?.s,13000),up:Math.max(0,Math.min(h.length,Math.floor(Number(s?.up)||0)-offset)),h};
  })};
}
async function putDoc(env,owner,{docKey,kind,project='',conv='',content}){
 const db=dbOf(env); const time=now();
 const row=await db.prepare(`INSERT INTO ark_mem_docs(owner,project_id,conv_id,doc_key,kind,content,updated_at)
 VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,doc_key) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at,project_id=excluded.project_id,conv_id=excluded.conv_id,kind=excluded.kind,vector_indexed_at=CASE WHEN ark_mem_docs.content<>excluded.content THEN 0 ELSE ark_mem_docs.vector_indexed_at END RETURNING id`).bind(owner,project,conv,docKey,kind,clean(content,35000),time).first();
 return row.id;
}
export async function saveConversation(env, owner, raw, options={}){
 assertOwner(env,owner);
 const db=dbOf(env), snap=sanitizeSnapshot(raw), json=JSON.stringify(snap);
 if(json.length>1050000) throw new Error('Hội thoại quá lớn để đồng bộ một lần; hãy rút gọn tài liệu đính kèm');
 const old=await db.prepare('SELECT updated_at FROM ark_mem_conversations WHERE owner=? AND conv_id=?').bind(owner,snap.id).first();
 if(old && old.updated_at>snap.at) return {ok:true,ignoredStale:true};
 await db.prepare(`INSERT INTO ark_mem_conversations(owner,conv_id,title,snapshot_json,updated_at) VALUES(?,?,?,?,?)
 ON CONFLICT(owner,conv_id) DO UPDATE SET title=excluded.title,snapshot_json=excluded.snapshot_json,updated_at=excluded.updated_at`).bind(owner,snap.id,snap.title,json,snap.at).run();
 // Update the project association for prior indexed turns too. Owner isolation remains mandatory.
 await db.prepare("UPDATE ark_mem_docs SET project_id=? WHERE owner=? AND conv_id=? AND kind='message' AND project_id<>?").bind(snap.projectId,owner,snap.id,snap.projectId).run();
 // Index recent turns incrementally. Full transcript remains in the snapshot.
 for(let side=0;side<2;side++){
  const msgs=snap.sides[side].h;
  const begin=options.fullIndex?0:Math.max(0,msgs.length-60);
  const stmts=[];
  for(let i=begin;i<msgs.length;i++){
   const m=msgs[i]; if(!m.text.trim()) continue;
   stmts.push(db.prepare(`INSERT INTO ark_mem_docs(owner,project_id,conv_id,doc_key,kind,content,updated_at)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,doc_key) DO UPDATE SET content=excluded.content,project_id=excluded.project_id,updated_at=excluded.updated_at,vector_indexed_at=0 WHERE ark_mem_docs.content<>excluded.content OR ark_mem_docs.project_id<>excluded.project_id`).bind(owner,snap.projectId,snap.id,`msg:${snap.id}:${side}:${i}`,'message',m.role+': '+m.text,snap.at));
  }
  for(let i=0;i<stmts.length;i+=30) await db.batch(stmts.slice(i,i+30));
  // Rewound/deleted turns must not reappear in retrieval.
  await db.prepare(`DELETE FROM ark_mem_docs WHERE owner=? AND conv_id=? AND kind='message' AND doc_key LIKE ? AND CAST(SUBSTR(doc_key,?) AS INTEGER)>=?`).bind(owner,snap.id,`msg:${snap.id}:${side}:%`,`msg:${snap.id}:${side}:`.length+1,msgs.length).run();
 }
 return {ok:true,convId:snap.id,updatedAt:snap.at};
}
export async function listConversations(env,owner,limit=60){
 assertOwner(env,owner);
 const r=await dbOf(env).prepare('SELECT snapshot_json FROM ark_mem_conversations WHERE owner=? ORDER BY updated_at DESC LIMIT ?').bind(owner,Math.min(80,Math.max(1,Number(limit)||60))).all();
 return (r.results||[]).map(x=>{try{return JSON.parse(x.snapshot_json)}catch{return null}}).filter(Boolean);
}
export async function deleteConversation(env,owner,convId){
 assertOwner(env,owner);
 const id=safeId(convId),db=dbOf(env);
 if(env.ARK_MEMORY_VECTOR){
  const r=await db.prepare('SELECT id FROM ark_mem_docs WHERE owner=? AND conv_id=?').bind(owner,id).all();
  for(let i=0;i<(r.results||[]).length;i+=500){
   await env.ARK_MEMORY_VECTOR.deleteByIds(r.results.slice(i,i+500).map(x=>String(x.id)));
  }
 }
 await db.batch([
 db.prepare('DELETE FROM ark_mem_conversations WHERE owner=? AND conv_id=?').bind(owner,id),
 db.prepare('DELETE FROM ark_mem_docs WHERE owner=? AND conv_id=?').bind(owner,id)
 ]);
 return {ok:true};
}
export async function remember(env,owner,body){
 assertOwner(env,owner);
 const kind=['fact','decision','issue','preference','note'].includes(body.kind)?body.kind:'note';
 const project=clean(body.project||'',100), content=clean(body.content,16000).trim();
 if(!content) throw new Error('Nội dung ghi nhớ trống');
 if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_|xoxb-)[A-Za-z0-9_-]{14,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{30,}\b|\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(content))
   throw new Error('Phát hiện khóa/token nhạy cảm; không lưu vào Memory');
 const id=safeId(body.id||uuid(),100);
 await putDoc(env,owner,{docKey:`memory:${id}`,kind,project,content});
 return {ok:true,id,kind,project};
}
export async function forget(env,owner,id){
 assertOwner(env,owner);
 const db=dbOf(env);const row=await db.prepare('SELECT id FROM ark_mem_docs WHERE owner=? AND doc_key=?').bind(owner,`memory:${safeId(id)}`).first();
 if(row && env.ARK_MEMORY_VECTOR)await env.ARK_MEMORY_VECTOR.deleteByIds([String(row.id)]);
 await db.prepare('DELETE FROM ark_mem_docs WHERE owner=? AND doc_key=?').bind(owner,`memory:${safeId(id)}`).run();
 return {ok:true};
}
export async function getProject(env,owner,project){
 assertOwner(env,owner);
 const id=safeId(project);
 const row=await dbOf(env).prepare('SELECT state_json,updated_at FROM ark_mem_projects WHERE owner=? AND project_id=?').bind(owner,id).first();
 const tasks=await dbOf(env).prepare('SELECT task_id,title,status,details,result,updated_at FROM ark_mem_tasks WHERE owner=? AND project_id=? ORDER BY updated_at DESC LIMIT 60').bind(owner,id).all();
 return {project:id,state:row?JSON.parse(row.state_json):{},updatedAt:row?.updated_at||null,tasks:tasks.results||[]};
}
export async function saveProject(env,owner,body){
 assertOwner(env,owner);
 const project=safeId(body.project),state=body.state;
 if(!plain(state)) throw new Error('Project state phải là object');
 const json=JSON.stringify(state);
 if(json.length>45000) throw new Error('Project state quá lớn');
 const time=now();
 await dbOf(env).prepare(`INSERT INTO ark_mem_projects(owner,project_id,state_json,updated_at) VALUES(?,?,?,?)
 ON CONFLICT(owner,project_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at`).bind(owner,project,json,time).run();
 await putDoc(env,owner,{docKey:`project:${project}`,kind:'project',project,content:json.slice(0,16000)});
 return {ok:true,project};
}
export async function taskUpdate(env,owner,body){
 assertOwner(env,owner);
 const project=safeId(body.project), taskId=safeId(body.taskId||uuid());
 const status=['todo','running','blocked','waiting_approval','done','failed'].includes(body.status)?body.status:'todo';
 const title=clean(body.title,200),details=clean(body.details,12000),result=clean(body.result,12000),time=now();
 if(!title) throw new Error('Thiếu tên nhiệm vụ');
 await dbOf(env).prepare(`INSERT INTO ark_mem_tasks(owner,project_id,task_id,title,status,details,result,updated_at) VALUES(?,?,?,?,?,?,?,?)
 ON CONFLICT(owner,project_id,task_id) DO UPDATE SET title=excluded.title,status=excluded.status,details=excluded.details,result=excluded.result,updated_at=excluded.updated_at`).bind(owner,project,taskId,title,status,details,result,time).run();
 await putDoc(env,owner,{docKey:`task:${project}:${taskId}`,kind:'task',project,content:`${title}\nTrạng thái: ${status}\nChi tiết: ${details}\nKết quả: ${result}`});
 return {ok:true,project,taskId,status};
}
function ftsQuery(s){
 const words=String(s||'').normalize('NFKC').match(/[\p{L}\p{N}_-]{2,}/gu)||[];
 return words.slice(0,9).map(w=>'"'+w.replace(/"/g,'')+'"').join(' OR ');
}
async function embed(env,text){
 const out=await env.AI.run('@cf/baai/bge-m3',{text:[clean(text,2400)]});
 const values=out?.data?.[0];
 if(!Array.isArray(values)||values.length!==1024) throw Error('Embedding không đúng 1024 chiều');
 return values;
}
async function namespace(owner){
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner));
 return [...new Uint8Array(h)].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function indexVector(env,owner,docId,content){
 assertOwner(env,owner);
 if(!env.AI || !env.ARK_MEMORY_VECTOR) return {indexed:false};
 const values=await embed(env,content);
 await env.ARK_MEMORY_VECTOR.upsert([{id:String(docId),namespace:await namespace(owner),values,metadata:{kind:'memory'}}]);
 await env.DB.prepare('UPDATE ark_mem_docs SET vector_indexed_at=1 WHERE id=? AND owner=?').bind(docId,owner).run();
 return {indexed:true};
}
export async function searchMemory(env,owner,query,{project='',limit=8,vector=true}={}){
 assertOwner(env,owner);
 const db=dbOf(env), q=clean(query,600), n=Math.min(15,Math.max(1,Number(limit)||8));
 const items=new Map(); const fts=ftsQuery(q);
 if(fts){
  try{
   const r=await db.prepare(`SELECT d.id,d.kind,d.project_id,d.conv_id,d.content,d.updated_at,bm25(ark_mem_fts) AS rank
    FROM ark_mem_fts JOIN ark_mem_docs d ON d.id=ark_mem_fts.rowid
    WHERE ark_mem_fts MATCH ? AND d.owner=? AND (?='' OR d.project_id=?)
    ORDER BY rank LIMIT ?`).bind(fts,owner,project,project,n*2).all();
   for(const x of r.results||[]) items.set(x.id,{...x,source:'fts'});
  }catch(e){console.warn('ARK FTS failed',String(e));}
 }
 if(vector && env.AI && env.ARK_MEMORY_VECTOR){
  try{
   const v=await embed(env,q);
   const r=await env.ARK_MEMORY_VECTOR.query(v,{topK:n*2,namespace:await namespace(owner),returnMetadata:'none'});
   const ids=(r.matches||[]).map(x=>Number(x.id)).filter(Number.isSafeInteger);
   for(const id of ids){
    const row=await db.prepare('SELECT id,kind,project_id,conv_id,content,updated_at FROM ark_mem_docs WHERE id=? AND owner=?').bind(id,owner).first();
    if(row && (!project||row.project_id===project)) items.set(id,{...row,source:'vector'});
   }
  }catch(e){console.warn('ARK vector recall unavailable',String(e));}
 }
 if(!items.size){
  const token=q.split(/\s+/).filter(x=>x.length>=3)[0]?.slice(0,80);
  if(token){const r=await db.prepare('SELECT id,kind,project_id,conv_id,content,updated_at FROM ark_mem_docs WHERE owner=? AND content LIKE ? AND (?=\'\' OR project_id=?) ORDER BY updated_at DESC LIMIT ?').bind(owner,`%${token.replace(/[%_]/g,'')}%`,project,project,n).all();
   for(const row of r.results||[]) items.set(row.id,{...row,source:'keyword'});
  }
 }
 const rows=[...items.values()].sort((a,b)=>Number(b.updated_at)-Number(a.updated_at));
 return rows.slice(0,n).map(r=>({id:r.id,kind:r.kind,project:r.project_id,conversation:r.conv_id,text:clean(r.content,3200),source:r.source,updatedAt:r.updated_at}));
}
export async function indexRecentVectors(env,owner,limit=4){
 assertOwner(env,owner);
 if(!env.AI||!env.ARK_MEMORY_VECTOR)return {indexed:0};
 const rows=await dbOf(env).prepare("SELECT id,content FROM ark_mem_docs WHERE owner=? AND kind='message' AND vector_indexed_at=0 ORDER BY id DESC LIMIT ?").bind(owner,limit).all();
 let n=0;
 for(const row of rows.results||[]){
  try{await indexVector(env,owner,row.id,row.content);n++;}catch(e){console.warn('ARK index failed',String(e));break;}
 }
 return {indexed:n};
}
export async function listMemories(env,owner,limit=100){
 assertOwner(env,owner);
 const r=await dbOf(env).prepare("SELECT id,doc_key,project_id,kind,content,updated_at FROM ark_mem_docs WHERE owner=? AND (doc_key LIKE 'memory:%' OR kind IN ('task','project')) ORDER BY updated_at DESC LIMIT ?").bind(owner,Math.min(200,Math.max(1,Number(limit)||100))).all();
 return r.results||[];
}
export async function archiveText(env,owner,body){
 assertOwner(env,owner);
 if(!env.ARK_MEMORY_R2)throw new Error('Chưa cấu hình R2 binding ARK_MEMORY_R2');
 const project=safeId(body.project),name=safeId(body.name,100),content=clean(body.content,180000);
 if(!content) throw new Error('File trống');
 const userNamespace=await namespace(owner);
 const key=`${userNamespace}/${project}/${name}`;
 await env.ARK_MEMORY_R2.put(key,content,{httpMetadata:{contentType:'text/plain; charset=utf-8'}});
 await putDoc(env,owner,{docKey:`archive:${project}:${name}`,kind:'archive',project,content:`Lưu trữ file ${name} thuộc ${project}. Độ dài ${content.length} ký tự.`});
 return {ok:true,project,name};
}
export async function readArchive(env,owner,body){
 assertOwner(env,owner);
 if(!env.ARK_MEMORY_R2) throw new Error('Chưa cấu hình R2');
 const project=safeId(body.project),name=safeId(body.name);
 const object=await env.ARK_MEMORY_R2.get(`${await namespace(owner)}/${project}/${name}`);
 if(!object)throw new Error('Không tìm thấy file');
 return {project,name,content:clean(await object.text(),180000)};
}
export async function deleteAll(env,owner){
 assertOwner(env,owner);
 const db=dbOf(env);
 if(env.ARK_MEMORY_VECTOR){
  let after=0;
  while(true){
   const r=await db.prepare('SELECT id FROM ark_mem_docs WHERE owner=? AND id>? ORDER BY id LIMIT 500').bind(owner,after).all();
   const ids=(r.results||[]).map(x=>x.id);
   if(!ids.length)break;
   await env.ARK_MEMORY_VECTOR.deleteByIds(ids.map(String));
   after=ids[ids.length-1];
  }
 }
 if(env.ARK_MEMORY_R2){
  const ns=await namespace(owner);let cursor;
  do{
   const r=await env.ARK_MEMORY_R2.list({prefix:ns+'/',limit:500,...(cursor?{cursor}:{})});
   if(r.objects.length) await env.ARK_MEMORY_R2.delete(r.objects.map(x=>x.key));
   cursor=r.truncated?r.cursor:null;
  }while(cursor);
 }
 await db.batch([
  db.prepare('DELETE FROM ark_mem_docs WHERE owner=?').bind(owner),
  db.prepare('DELETE FROM ark_mem_conversations WHERE owner=?').bind(owner),
  db.prepare('DELETE FROM ark_mem_projects WHERE owner=?').bind(owner),
  db.prepare('DELETE FROM ark_mem_tasks WHERE owner=?').bind(owner)
 ]);
 return {ok:true,vectorCleanup:env.ARK_MEMORY_VECTOR?'done':'not_bound',r2Cleanup:env.ARK_MEMORY_R2?'done':'not_bound'};
}
