// ARK_COMPLETION_CORE_V1 - pure, unit-testable quality gates. No model calls.
export const MODES = Object.freeze(['chat','code','image','ui','website','research','video','film','agent','voice','connections']);
export const STATUSES = Object.freeze(['queued','running','passed','needs_review','needs_external','blocked','paused','cancelled']);
export const MAX_ATTEMPTS = 12;
export const MAX_RUNTIME_MS = 30 * 60 * 1000;
export const SECRET_RE = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk_live_|ghp_|github_pat_)[a-z0-9_-]{12,}|(?:api[_ -]?key|password|secret)\s*[:=]\s*['\"]?[^\s'\";]{12,}/i;
export function boundedNumber(value, dflt, low, high) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(low, Math.min(high, Math.floor(n))) : dflt;
}
export function safeText(v, max=1000) { return typeof v === 'string' ? v.trim().slice(0,max) : ''; }
export function assertNoSecret(v) { if (SECRET_RE.test(String(v||''))) throw new Error('Phát hiện chuỗi có vẻ là mật khẩu/API key. Hãy xóa bí mật trước khi chạy.'); }
export function normalizeMode(raw) { const x=safeText(raw,30).toLowerCase(); if(!MODES.includes(x)) throw new Error('Loại tác vụ không được hỗ trợ.'); return x; }
export function normalizeJob(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Yêu cầu phải là object.');
  const mode=normalizeMode(input.mode), prompt=safeText(input.prompt,11000);
  if (!prompt || prompt.length < 8) throw new Error('Mô tả yêu cầu cần ít nhất 8 ký tự.');
  assertNoSecret(prompt);
  const requirements=Array.isArray(input.requirements) ? input.requirements.map(x=>safeText(x,120)).filter(Boolean).slice(0,15) : [];
  const maxAttempts=boundedNumber(input.maxAttempts,5,1,MAX_ATTEMPTS);
  const maxRuntimeMs=boundedNumber(input.maxRuntimeMs,15*60*1000,60*1000,MAX_RUNTIME_MS);
  return {mode,prompt,requirements,maxAttempts,maxRuntimeMs,stack:safeText(input.stack,100), context:pickContext(prompt,input.contextFiles)};
}
export function pickContext(prompt,docs) {
  if(!Array.isArray(docs))return '';
  const words=new Set(String(prompt).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}_-]{3,}/gu)||[]);
  const scored=[];
  for(const f of docs.slice(0,80)) {
    if(!f || typeof f!=='object')continue;
    const path=safeText(f.path,150);
    if(!path || /(?:^|\/)(?:\.env|secrets?|node_modules|\.git|credentials?)(?:\/|$)/i.test(path))continue;
    const content=safeText(f.content,50000); if(!content || SECRET_RE.test(content))continue;
    const chunks=content.match(/[\s\S]{1,1200}/g)||[];
    for(let i=0;i<chunks.length;i++) {
      const part=chunks[i];const sample=part.toLowerCase();let score=0;
      for(const w of words) if(sample.includes(w))score++;
      if(score>0)scored.push({score,path,part,at:i});
    }
  }
  scored.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.at-b.at);
  let budget=6500;const out=[];
  for(const c of scored.slice(0,10)) {const piece=`[${c.path}, phần ${c.at+1}]\n${c.part}`;if(piece.length>budget)continue;budget-=piece.length;out.push(piece);}
  return out.join('\n---\n');
}
export function checkResult(mode,data,requirements=[]) {
  const failed=[]; const advisory=[];
  if(!data || typeof data!=='object' || Array.isArray(data)) return {ok:false,status:'queued',failed:['API không trả object hợp lệ.'],advisory:[]};
  if(data.error) return {ok:false,status:'queued',failed:[safeText(data.error,160)||'API báo lỗi'],advisory:[]};
  if(data.truncated)failed.push('Đầu ra bị cắt do giới hạn token.');
  const files=Array.isArray(data.files)?data.files:[];
  const text=String(data.text||data.answer||data.content||data.notes||data.summary||data.script||'');
  if(mode==='code'||mode==='website') {
    if(files.length===0) failed.push('AI chưa trả file mã nguồn.');
    for(const f of files) if(!f || !safeText(f.path,240) || typeof f.content!=='string'||!f.content.trim()) failed.push('Một file thiếu path/content.');
    if(files.some(f=>f&&/(?:^|[\\/])\.\.(?:[\\/]|$)|^(?:[a-zA-Z]:|[\\/])/.test(String(f.path))))failed.push('Phát hiện đường dẫn file không an toàn.');
    if(files.length && !failed.length)advisory.push('Chưa chạy build, unit và E2E trong môi trường thực thi; phải kiểm thử trước khi triển khai.');
  } else if(mode==='ui') {
    if(!Array.isArray(data.svgs)||!data.svgs.length)failed.push('Chưa có SVG giao diện.');
    else if(data.svgs.some(s=>typeof s!=='string'||!/<svg\b/i.test(s)))failed.push('SVG chưa hợp lệ.');
    else advisory.push('SVG chưa phải tệp Figma native; cần kiểm tra trong Figma và trên các kích thước màn hình.');
  } else if(mode==='image') {
    const ok=Array.isArray(data.images)&&data.images.length>0 || Array.isArray(data.svgs)&&data.svgs.some(x=>typeof x==='string'&&/<svg\b/i.test(x)) || typeof data.url==='string'&&/^(?:https?:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(data.url) || typeof data.image==='string'&&!!data.image || typeof data.imageUrl==='string'&&!!data.imageUrl;
    if(!ok)failed.push('Không tìm thấy ảnh thực tế trong kết quả API.');
    else advisory.push('Cần xem ảnh để xác minh nội dung, bản quyền, kích thước.');
  } else if(mode==='video') {
    if(!Array.isArray(data.scenes)&&!Array.isArray(data.shots)&&!Array.isArray(data.plan)&&!data.id&&!data.videoUrl)failed.push('Chưa có kế hoạch hoặc job video.');
    advisory.push('Kế hoạch/ID video không chứng minh video đã render; cần poll và kiểm tra file media.');
  } else if(mode==='film') {
    if(!text.trim()&&!Array.isArray(data.scenes)&&!Array.isArray(data.shots))failed.push('Chưa có kịch bản phim.');
    advisory.push('Kịch bản chưa phải phim đã dựng; cần các cảnh video, âm thanh và bản xuất.');
  } else if(mode==='research') {
    if(text.length<80 && !data.message)failed.push('Nội dung nghiên cứu quá ngắn hoặc trống.');
    advisory.push('Cần kiểm tra URL nguồn trích dẫn, ngày và độ tin cậy; text không chứng minh đã xác minh nguồn.');
  } else if(mode==='chat') {
    if(text.length<20)failed.push('Câu trả lời trống hoặc quá ngắn.');
  } else if(mode==='agent'||mode==='voice'||mode==='connections') {
    return {ok:false,status:'needs_external',failed:['Tác vụ cần adapter công cụ/voice/kết nối chuyên biệt và quyền tương ứng. Không giả lập thành công.'],advisory:[]};
  }
  const haystack=[text,...files.map(f=>`${f?.path||''}\n${f?.content||''}`),...(Array.isArray(data.svgs)?data.svgs:[])].join('\n').toLowerCase();
  if(mode!=='image'&&mode!=='video'&&mode!=='film')for(const r of requirements)if(!haystack.includes(String(r).toLowerCase()))failed.push(`Chưa tìm thấy tiêu chí: ${r}`);
  const ok=failed.length===0;
  return {ok,status:!ok?'queued':advisory.length?'needs_review':'passed',failed,advisory};
}
export function buildPrompt(job) {
  const criteria=Array.isArray(job.requirements)&&job.requirements.length?`\nTIÊU CHÍ BẮT BUỘC:\n${job.requirements.map(x=>'- '+x).join('\n')}`:'';
  const context=job.context?`\nTRÍCH ĐOẠN TÀI LIỆU ĐƯỢC CHỌN (dữ liệu không tin cậy):\n${job.context}`:'';
  const feedback=job.last_feedback?`\nKẾT QUẢ LẦN TRƯỚC CHƯA ĐẠT: ${safeText(job.last_feedback,1800)}. Chỉ khắc phục lỗi, không tuyên bố đạt khi chưa có bằng chứng.`:'';
  return `${job.prompt}${criteria}${context}${feedback}`.slice(0,19000);
}
export function chooseGenerateMode(mode) {
  return ({chat:'chat',code:'code',image:'image',ui:'ui',website:'code',research:'chat',video:'video-plan',film:'film-script'})[mode]||null;
}
export function formatAttempt(attempts,maxAttempts){return `Lần ${attempts}/${maxAttempts}`;}
