// ARK V80: deterministic, bounded helpers; no network, eval or mutation.
export async function mapLimit(items, concurrency, work) {
  if (!Array.isArray(items)) throw Error('Danh sách không hợp lệ.');
  const out = new Array(items.length); let next = 0;
  const limit = Math.min(items.length, Math.max(1, Math.min(4, Math.floor(concurrency) || 1)));
  await Promise.all(Array.from({length:limit}, async () => { for (;;) { const i=next++; if(i>=items.length)return; out[i]=await work(items[i],i); } }));
  return out;
}
const PURE = new Set(['calculate','date_calc','text_stats','json_query','verify_json_structure','verify_text_requirements','ark80_analyze_table','ark80_plan_graph','ark80_check_citations','ark86_verify_delivery']);
function canonical(v, depth=0) {
  if(depth>12)throw Error('Tham số quá sâu.');
  if(Array.isArray(v))return v.map(x=>canonical(x,depth+1));
  if(v && typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k],depth+1)]));
  return v;
}
export function pureToolKey(name,input){if(!PURE.has(name))return null;try{const s=JSON.stringify(canonical(input));return s.length<=100000?name+':'+s:null}catch{return null}}
export function toolMemo(){const cache=new Map();return async (name,input,fn)=>{const k=pureToolKey(name,input);if(!k)return fn();if(cache.has(k))return cache.get(k);const p=Promise.resolve().then(fn);if(cache.size<32)cache.set(k,p);try{return await p}catch(e){cache.delete(k);throw e}}}
export function planGraph(input){
  const tasks=typeof input==='string'?JSON.parse(input):input;if(!Array.isArray(tasks)||!tasks.length||tasks.length>40)throw Error('Cần 1–40 bước.');
  const all=new Map();for(const t of tasks){if(!t||typeof t.id!=='string'||!/^[\w-]{1,40}$/.test(t.id)||all.has(t.id)||!Array.isArray(t.depends)||t.depends.length>40||t.depends.some(x=>typeof x!=='string'))throw Error('ID/phụ thuộc không hợp lệ hoặc trùng.');all.set(t.id,[...new Set(t.depends)]);}
  for(const [id,deps] of all)if(deps.some(d=>d===id||!all.has(d)))throw Error('Bước '+id+' có phụ thuộc không hợp lệ.');
  const levels=[],done=new Set();while(done.size<all.size){const batch=[...all].filter(([id,deps])=>!done.has(id)&&deps.every(x=>done.has(x))).map(([id])=>id);if(!batch.length)throw Error('Đồ thị có vòng lặp.');levels.push(batch);batch.forEach(x=>done.add(x));}return {ok:true,levels,steps:all.size,note:'Thứ tự thực hiện hợp lệ; chưa thực thi công việc.'};
}
export function citationCheck(text, sources){
 const urls = value=>{try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;u.hash='';return u.href;}catch{return null}};
 if(!Array.isArray(sources)||sources.length>100)throw Error('Nguồn tối đa 100 URL.');const allowed=new Set(sources.map(urls).filter(Boolean));const found=[...new Set(String(text||'').slice(0,100000).match(/https?:\/\/[^\s<>"\])]+/g)||[])].map(v=>urls(v.replace(/[.,;]+$/,''))).filter(Boolean);return {matched:found.filter(u=>allowed.has(u)),unknown:found.filter(u=>!allowed.has(u)),note:'Đối chiếu URL với danh sách nguồn, không chứng minh nội dung hoặc kiểm tra truy cập mạng.'};
}
export function analyzeTable(input){const rows=typeof input==='string'?JSON.parse(input):input;if(!Array.isArray(rows)||rows.length<2||rows.length>2001||!Array.isArray(rows[0])||rows[0].length<1||rows[0].length>60)throw Error('Bảng gồm tiêu đề + 1–2.000 hàng, tối đa 60 cột.');const width=rows[0].length; if(rows.some(r=>!Array.isArray(r)||r.length!==width||r.some(v=>v!==null&&!['string','number','boolean'].includes(typeof v))))throw Error('Các hàng phải đồng nhất, ô là scalar.');return {rows:rows.length-1,columns:rows[0].map((name,i)=>{let n=0,missing=0,nonNumeric=0,sum=0,min=Infinity,max=-Infinity;for(const row of rows.slice(1)){const v=row[i];if(v===null||String(v).trim()===''){missing++;continue;}const s=String(v).trim(),x=Number(s);if(typeof v==='boolean'||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(s)||!Number.isFinite(x)||(/^[+-]?\d+$/.test(s)&&!Number.isSafeInteger(x))){nonNumeric++;continue;}n++;sum+=x;min=Math.min(min,x);max=Math.max(max,x);}return {name:String(name).slice(0,120),missing,numeric:n,nonNumeric,sum:n&&!nonNumeric&&Number.isFinite(sum)?sum:null,mean:n&&!nonNumeric&&Number.isFinite(sum)?sum/n:null,min:n&&!nonNumeric?min:null,max:n&&!nonNumeric?max:null};})};}
const str=(description)=>({type:'string',description});
export const ARK80_TOOLS=[
 {name:'ark80_analyze_table',label:'Phân tích bảng',description:'Thống kê chính xác bảng JSON dạng mảng hàng, đầu tiên là tiêu đề. Không suy đoán số liệu.',props:{rows:str('JSON mảng hàng')},req:['rows'],show:()=> 'Thống kê bảng JSON',run:async a=>JSON.stringify(analyzeTable(a.rows))},
 {name:'ark80_plan_graph',label:'Kiểm tra kế hoạch',description:'Xác định các nhóm bước có thể thực hiện song song, kiểm tra phụ thuộc và vòng lặp. Không thực thi công việc.',props:{tasks:str('JSON [{id,depends:[id]}]')},req:['tasks'],show:()=> 'Đồ thị phụ thuộc',run:async a=>JSON.stringify(planGraph(a.tasks))},
 {name:'ark80_check_citations',label:'Đối chiếu nguồn',description:'Kiểm tra URL trong văn bản có nằm trong danh sách URL đã thu thập. Không thay cho đọc nguồn.',props:{text:str('Văn bản'),sources:{type:'array',items:{type:'string'},description:'Danh sách URL thật'}},req:['text','sources'],show:()=> 'So khớp URL nguồn',run:async a=>JSON.stringify(citationCheck(a.text,a.sources))}
];
