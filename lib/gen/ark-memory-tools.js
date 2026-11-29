// ARK_MEMORY_TOOLS_V13 — tools for model-driven agent recall and checkpointing.
import { ownerOf,searchMemory,remember,saveProject,getProject,taskUpdate } from './ark-memory.js';
const field=d=>({type:'string',description:d});
// ARK_MEMORY_SECRET_FILTER_V1 - reject known credential shapes before saving long-term memory.
function validRemember(a) {
  if (!a || typeof a!== 'object' || Array.isArray(a)) throw new Error('Dữ liệu ghi nhớ không hợp lệ');
  const content=String(a.content ?? '').trim();
  if (!content || content.length>16000) throw new Error('Nội dung ghi nhớ trống hoặc vượt giới hạn');
  if (/-----BEGIN (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_|xoxb-)[A-Za-z0-9_-]{14,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{30,}\b|\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(content))
    throw new Error('Phát hiện thông tin xác thực trong nội dung ghi nhớ; không lưu');
  const kind=String(a.kind || 'note');
  if (!['fact','decision','issue','preference','note'].includes(kind)) throw new Error('kind không hợp lệ');
  return {content,kind,project:String(a.project ?? '').slice(0,100)};
}

export const ARK_MEMORY_TOOLS=[
 {name:'ark_memory_search',label:'Tìm ký ức cũ',props:{query:field('Nội dung cần tìm trong các cuộc hội thoại, lỗi, quyết định'),project:field('Project ID tùy chọn')},req:['query'],description:'Tra cứu D1 FTS5 và Vectorize (nếu có), chỉ dữ liệu của user hiện tại. Dùng khi người dùng nhắc việc trước đây.',show:a=>a?.query || '',run:async(a,ctx)=>searchMemory(ctx.env,ownerOf(ctx.env),a.query,{project:a.project||'',limit:8})},
 {name:'ark_memory_remember',label:'Lưu quyết định',props:{content:field('Thông tin đã được xác minh, quyết định hoặc lỗi quan trọng'),project:field('ID dự án'),kind:field('decision|issue|fact|note|preference')},req:['content'],description:'Lưu ký ức có ích lâu dài. Chỉ ghi sự thật đã được xác minh; không lưu mật khẩu hoặc token.',show:a=>String(a?.content ?? "").slice(0,70),run:async(a,ctx)=>remember(ctx.env,ownerOf(ctx.env),validRemember(a))},
 {name:'ark_project_read',label:'Đọc tiến độ dự án',props:{project:field('Project ID, ví dụ ARK-DARK-666-AI')},req:['project'],description:'Đọc trạng thái, các bước và công việc đã làm của dự án.',show:a=>a?.project || '',run:async(a,ctx)=>getProject(ctx.env,ownerOf(ctx.env),a.project)},
 {name:'ark_project_save',label:'Lưu trạng thái dự án',props:{project:field('Project ID'),state: {type:'object',description:'JSON trạng thái dự án: goals,decisions,verified,next_steps'}},req:['project','state'],description:'Lưu project state có cấu trúc. Chỉ ghi kết quả đã biết, phân biệt chưa xác minh.',show:a=>a?.project || '',run:async(a,ctx)=>saveProject(ctx.env,ownerOf(ctx.env),a)},
 {name:'ark_task_update',label:'Lưu checkpoint Agent',props:{project:field('Project ID'),taskId:field('Task ID nếu cập nhật bước cũ'),title:field('Tên bước'),status:field('todo|running|blocked|waiting_approval|done|failed'),details:field('Bằng chứng, lệnh đã chạy, lỗi'),result:field('Kết quả thật')},req:['project','title','status'],description:'Lưu tiến độ công việc nhiều bước. Không đánh dấu done trước khi có xác nhận từ công cụ.',show:a=>a?.title || '',run:async(a,ctx)=>taskUpdate(ctx.env,ownerOf(ctx.env),a)}
];
