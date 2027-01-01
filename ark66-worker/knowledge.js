import {reconcile102,adaptiveRetrieve102} from './knowledge-v102.js';
import {str,ident,first,all,run,fail,hash,chunks,lexical,quota,uid,now} from './core.js';
const EMB='@cf/baai/bge-m3', INDEX_VERSION='v97-chunks1000-1200-bge-m3';
async function project(env,o,p){if(!await first(env.DB,'SELECT id FROM ark65_projects WHERE owner=? AND id=?',o,p))fail('Không tìm thấy project.',404)}
const validVector=x=>(Array.isArray(x)||ArrayBuffer.isView(x))&&x.length===1024&&Array.from(x).every(Number.isFinite);
async function embed(env,text){const r=await env.AI.run(EMB,{text});if(!Array.isArray(r?.data)||r.data.length!==text.length||r.data.some(x=>!validVector(x)))fail('Embedding không đúng kích thước 1024.',502);return r.data.map(x=>Array.from(x))}
const ns=async(o,p)=>(await hash(o+'\n'+p)).slice(0,48);
const schemas=new WeakMap(),active=new WeakMap();
async function ensureIndexSchema(db){let pending=schemas.get(db);if(!pending){pending=run(db,'CREATE TABLE IF NOT EXISTS ark97_indexed_files(owner TEXT NOT NULL, project_id TEXT NOT NULL, file_id TEXT NOT NULL, rev INTEGER NOT NULL, signature TEXT NOT NULL, parts INTEGER NOT NULL, PRIMARY KEY(owner,project_id,file_id,rev))').catch(e=>{schemas.delete(db);throw e});schemas.set(db,pending)}await pending;}
const joinRows='SELECT c.id,c.content,c.part,f.name,f.id AS file_id,c.rev FROM ark66_chunks c JOIN ark65_files f ON f.id=c.file_id AND f.owner=c.owner AND f.project_id=c.project_id AND f.rev=c.rev';
export function fuse97(vector,keyword){const rows=new Map();for(const [list,method] of [[vector,'vector'],[keyword,'keyword']]){const seen=new Set();for(let i=0;i<list.length;i++){const row=list[i];if(!row?.id||seen.has(row.id))continue;seen.add(row.id);let hit=rows.get(row.id);if(!hit){hit={...row,score:0,method};rows.set(row.id,hit)}else hit.method='hybrid';hit.score+=1/(60+i+1);}}return [...rows.values()].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,8)}
export async function indexFile(env,o,b){
 if(!env.AI||!env.VECTOR)fail('Thiếu Workers AI hoặc Vectorize.',503);
 const p=ident(b.project),i=ident(b.file);await project(env,o,p);
 const f=await first(env.DB,'SELECT content,rev,name FROM ark65_files WHERE owner=? AND project_id=? AND id=?',o,p,i);if(!f)fail('Không tìm thấy file.',404);
 if(f.content.length>60000)fail('Chỉ lập chỉ mục tối đa 60.000 ký tự/file mỗi lần. Chia file lớn hơn.',413);
 const texts=chunks(f.content);if(!texts.length)fail('File rỗng.');await ensureIndexSchema(env.DB);
 const signature=await hash(INDEX_VERSION+'\n'+f.content),namespace=await ns(o,p),key=JSON.stringify([o,p,i,f.rev,signature]);
 let jobs=active.get(env.DB);if(!jobs){jobs=new Map();active.set(env.DB,jobs)}if(jobs.has(key))return jobs.get(key);
 const work=(async()=>{
  const previous=await all(env.DB,'SELECT id,rev,part,content FROM ark66_chunks WHERE owner=? AND project_id=? AND file_id=? AND rev<=? ORDER BY rev DESC,part',o,p,i,f.rev);
  const stamp=await first(env.DB,'SELECT signature,parts FROM ark97_indexed_files WHERE owner=? AND project_id=? AND file_id=? AND rev=?',o,p,i,f.rev);
  const current=previous.filter(x=>x.rev===f.rev);
  if(b.force!==true&&stamp?.signature===signature&&stamp.parts===texts.length&&current.length===texts.length&&current.every((x,n)=>x.part===n&&x.content===texts[n]))return {chunks:texts.length,revision:f.rev,reused:true,embedded:0,note:'Revision đã được lập chỉ mục. Dùng force để lập chỉ mục lại nếu index ngoài hệ thống bị thay đổi.'};
  await quota(env,o,'index',30);
  // Reuse only vectors from a completed revision using the same chunk/model contract.
  const oldStamp=await first(env.DB,'SELECT rev,signature,parts FROM ark97_indexed_files WHERE owner=? AND project_id=? AND file_id=? AND rev<? ORDER BY rev DESC LIMIT 1',o,p,i,f.rev);
  const old=oldStamp?previous.filter(x=>x.rev===oldStamp.rev):[];
  const cached=new Map();if(b.force!==true&&old.length===oldStamp?.parts&&typeof env.VECTOR.getByIds==='function'){
   // Verify old revision content contract against source chunks. No cross-owner cache.
   const rebuilt=old.map((x,n)=>n===old.length-1?x.content:x.content.slice(0,1000)).join('');
   if(await hash(INDEX_VERSION+'\n'+rebuilt)===oldStamp.signature){
    const need=new Set(texts),ids=old.filter(x=>need.has(x.content)).map(x=>x.id);
    for(let offset=0;offset<ids.length;offset+=12){try{const vectors=await env.VECTOR.getByIds(ids.slice(offset,offset+12));for(const v of vectors||[]){const row=old.find(x=>x.id===v.id);if(row&&v.namespace===namespace&&validVector(v.values))cached.set(row.content,Array.from(v.values))}}catch{/* retrieval failure is a cache miss; re-embed below */}}
   }
  }
  let embedded=0,reused=0;const ids=[];
  for(let offset=0;offset<texts.length;offset+=12){
   const group=texts.slice(offset,offset+12),missing=[...new Set(group.filter(t=>!cached.has(t)))];
   if(missing.length){const vectors=await embed(env,missing);missing.forEach((t,k)=>cached.set(t,vectors[k]));embedded+=missing.length;}
   const batch=[],statements=[];for(let k=0;k<group.length;k++){const n=offset+k,id=await hash([o,p,i,f.rev,n].join('\n'));ids.push(id);batch.push({id,namespace,values:cached.get(group[k])});statements.push(env.DB.prepare('INSERT INTO ark66_chunks(id,owner,project_id,file_id,rev,part,content) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content').bind(id,o,p,i,f.rev,n,group[k]));}reused+=group.length-missing.length;
   // Do not mark completion until both stores have acknowledged every batch.
   await env.VECTOR.upsert(batch);await env.DB.batch(statements);
  }
  const live=await first(env.DB,'SELECT rev,content FROM ark65_files WHERE owner=? AND project_id=? AND id=?',o,p,i);if(!live||live.rev!==f.rev||live.content!==f.content)fail('File đã thay đổi trong lúc lập chỉ mục. Hãy chạy lại revision mới.',409);
  const obsolete=previous.filter(x=>x.rev<f.rev).map(x=>x.id);for(let at=0;at<obsolete.length;at+=100)await env.VECTOR.deleteByIds(obsolete.slice(at,at+100));
  await env.DB.batch([env.DB.prepare('DELETE FROM ark66_chunks WHERE owner=? AND project_id=? AND file_id=? AND rev<?').bind(o,p,i,f.rev),env.DB.prepare('DELETE FROM ark97_indexed_files WHERE owner=? AND project_id=? AND file_id=? AND rev<?').bind(o,p,i,f.rev),env.DB.prepare('INSERT INTO ark97_indexed_files(owner,project_id,file_id,rev,signature,parts) VALUES(?,?,?,?,?,?) ON CONFLICT(owner,project_id,file_id,rev) DO UPDATE SET signature=excluded.signature,parts=excluded.parts').bind(o,p,i,f.rev,signature,texts.length)]);
  return {chunks:ids.length,revision:f.rev,embedded,reused,note:'Vectorize đã nhận cập nhật bất đồng bộ; có thể cần chờ để tìm thấy revision mới.'};
 })();jobs.set(key,work);try{return await work}finally{if(jobs.get(key)===work)jobs.delete(key)}
}
export async function retrieve(env,o,p,q){
 await project(env,o,p);const query=str(q,3000,'Câu hỏi');let vector=[],vectorError=false;
 if(env.AI&&env.VECTOR){try{const [v]=await embed(env,[query]);const r=await env.VECTOR.query(v,{topK:10,namespace:await ns(o,p),returnValues:false});vector=Array.isArray(r.matches)?r.matches.slice(0,10):[]}catch{vectorError=true}}
 const ids=[...new Set(vector.map(x=>x.id).filter(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)))];
 const vectorRows=ids.length?await all(env.DB,joinRows+` WHERE c.owner=? AND c.project_id=? AND c.id IN (${ids.map(()=>'?').join(',')})`,o,p,...ids):[];
 const byId=new Map(vectorRows.map(x=>[x.id,x])),ranked=ids.map(id=>byId.get(id)).filter(Boolean);
 let candidates=[],keyword=[],keywordEngine='bounded-lexical';
 const terms=[...new Set(query.normalize('NFC').match(/[\p{L}\p{N}]{2,}/gu)||[])].slice(0,24);
 if(terms.length){try{const match=terms.map(t=>'"'+t+'"').join(' OR ');candidates=await all(env.DB,joinRows+' JOIN ark97_chunks_fts ON ark97_chunks_fts.rowid=c.rowid WHERE ark97_chunks_fts MATCH ? AND c.owner=? AND c.project_id=? ORDER BY bm25(ark97_chunks_fts),c.id LIMIT 50',match,o,p);keyword=candidates;keywordEngine='fts5';}catch{/* optional migration absent or FTS unavailable: use existing scoped lexical path */}}
 if(keywordEngine!=='fts5'){candidates=await all(env.DB,joinRows+' WHERE c.owner=? AND c.project_id=? ORDER BY c.file_id,c.part LIMIT 200',o,p);keyword=candidates.map(x=>({...x,lexicalScore:lexical(query,x.content)})).filter(x=>x.lexicalScore>0).sort((a,b)=>b.lexicalScore-a.lexicalScore||a.id.localeCompare(b.id));}
 const edges=(await all(env.DB,'SELECT id,subject,relation,object,source FROM ark66_edges WHERE owner=? AND project_id=? LIMIT 300',o,p)).map(x=>({...x,score:lexical(query,x.subject+' '+x.relation+' '+x.object)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,15);
 return {hits:fuse97(ranked,keyword),edges,vector:!!(env.AI&&env.VECTOR)&&!vectorError,...(vectorError?{note:'Vectorize/embedding không khả dụng; kết quả chỉ từ tìm kiếm từ khóa giới hạn.'}:{}),ranking:'rrf',keywordEngine,keywordCandidates:candidates.length};
}
export async function knowledge(env,o,b){const p=ident(b.project);await project(env,o,p);if(b.action==='rag-index')return indexFile(env,o,b);if(b.action==='rag-reconcile')return reconcile102(env,o,b,indexFile);if(b.action==='rag-adaptive')return adaptiveRetrieve102(env,o,b,retrieve);if(b.action==='rag-search'){await quota(env,o,'rag',60);return retrieve(env,o,p,b.query)}if(b.action==='graph-list')return {edges:await all(env.DB,'SELECT id,subject,relation,object,source FROM ark66_edges WHERE owner=? AND project_id=? ORDER BY created DESC LIMIT 300',o,p)};if(b.action==='graph-add'){const triples=b.triples;if(!Array.isArray(triples)||!triples.length||triples.length>40)fail('Nhập 1–40 quan hệ.');await quota(env,o,'graph',30);const statements=triples.map(x=>env.DB.prepare('INSERT OR IGNORE INTO ark66_edges(id,owner,project_id,subject,relation,object,source,created) VALUES(?,?,?,?,?,?,?,?)').bind(uid(),o,p,str(x.subject,160,'Chủ thể').trim(),str(x.relation,100,'Quan hệ').trim(),str(x.object,160,'Đối tượng').trim(),str(x.source||'',300,'Nguồn',false),now()));await env.DB.batch(statements);return {ok:true}}if(b.action==='graph-delete'){await run(env.DB,'DELETE FROM ark66_edges WHERE owner=? AND project_id=? AND id=?',o,p,ident(b.id));return {ok:true}}if(b.action==='rag-clear'){await ensureIndexSchema(env.DB);const rows=await all(env.DB,'SELECT id FROM ark66_chunks WHERE owner=? AND project_id=?',o,p);if(rows.length&&!env.VECTOR)fail('Thiếu Vectorize để xóa index.',503);for(let i=0;i<rows.length;i+=100)await env.VECTOR.deleteByIds(rows.slice(i,i+100).map(x=>x.id));await env.DB.batch([env.DB.prepare('DELETE FROM ark66_chunks WHERE owner=? AND project_id=?').bind(o,p),env.DB.prepare('DELETE FROM ark97_indexed_files WHERE owner=? AND project_id=?').bind(o,p)]);return {ok:true}}fail('Action không hợp lệ')}
