import {mcpCatalog} from './mcp67.js';
import {langfuseStatus74} from '../lib/observability74.js';

export function integrations74(env,owner,admin=false){
  const list=[];
  function add(id,title,requirements,message){
    const missing=requirements.filter(([name,ready])=>!ready).map(([name])=>name);
    list.push({id,title,state:missing.length?'missing':'configured',liveVerified:false,
      message:missing.length?'Chưa đủ cấu hình để sử dụng.':message,
      ...(admin?{missing}:{} )});
  }
  add('background','Work nền',[
    ['DB',!!env.DB],['WORK67',!!env.WORK67],['ANTHROPIC_API_KEY',!!env.ANTHROPIC_API_KEY]
  ],'Đã có cấu hình; chạy một công việc để kiểm tra.');
  add('knowledge','Knowledge',[
    ['DB',!!env.DB],['AI',!!env.AI],['VECTOR',!!env.VECTOR]
  ],'Đã có cấu hình tìm kiếm tài liệu.');
  add('browser','Browser cloud',[
    ['BROWSER',!!env.BROWSER],['ARK66_BROWSER_ORIGINS',!!env.ARK66_BROWSER_ORIGINS]
  ],'Đã có cấu hình đọc các website được phép.');
  add('sandbox','Cloudflare Sandbox',[
    ['SANDBOX67',!!env.SANDBOX67],['ARK67_ENABLE_SANDBOX=1',env.ARK67_ENABLE_SANDBOX==='1']
  ],'Đã có cấu hình; phiên sandbox sẽ báo engine file thực tế.');
  add('collaboration','Cộng tác trực tiếp',[
    ['DB',!!env.DB],['COLLAB69',!!env.COLLAB69]
  ],'Đã có cấu hình; phiên kết nối vẫn kiểm tra quyền tài liệu.');
  let catalog=[];try{catalog=mcpCatalog(env,owner);}catch{}
  add('mcp','MCP và GitHub',[
    ['ARK67_MCP_SERVERS',catalog.length>0]
  ],'Có '+catalog.length+' kết nối được cấp quyền cho tài khoản.');
  const trace=langfuseStatus74(env);
  if(admin)list.push({id:'langfuse-worker',title:'Theo dõi tác vụ cloud',state:trace.state,
    liveVerified:false,message:trace.message,...(admin?{missing:trace.missing||[]}:{} )});
  return {version:74,scope:'cloud-worker',items:list,note:'Kiểm tra cấu hình, chưa gọi dịch vụ bên ngoài.'};
}
