import {langfuseStatus74} from './observability74.js';

export async function integrationStatus74(env,owner,admin=false){
  const items=[];
  const add=(id,title,missing,message)=>items.push({id,title,state:missing.length?'missing':'configured',
    liveVerified:false,message:missing.length?'Chưa đủ cấu hình để sử dụng.':message,...(admin?{missing}:{} )});
  add('chat','Chat và tạo ảnh',[
    ...(!env.ANTHROPIC_API_KEY?['ANTHROPIC_API_KEY']:[])
  ],'Dùng gateway hiện tại. Model ảnh được chọn riêng trong Chat.');
  add('document-data','Docling và Polars',[
    ...(!env.ARK74_DATA_SERVICE_URL?['ARK74_DATA_SERVICE_URL']:[]),
    ...(!env.ARK74_DATA_SERVICE_TOKEN?['ARK74_DATA_SERVICE_TOKEN']:[])
  ],'Đã cấu hình dịch vụ tài liệu/dữ liệu; dùng nút kiểm tra dịch vụ để xác minh trực tiếp.');
  const trace=langfuseStatus74(env);
  if(admin)items.push({id:'langfuse-pages',title:'Theo dõi Chat và ảnh',state:trace.state,
    liveVerified:false,message:trace.message,...(admin?{missing:trace.missing||[]}:{} )});
  let ticketSchema=false;
  if(env.DB)try{await env.DB.prepare('SELECT token_hash FROM ark74_collab_tickets LIMIT 0').all();ticketSchema=true;}catch{}
  items.push({id:'collaboration-session',title:'Phiên cộng tác của người dùng',state:ticketSchema?'configured':'pending',
    liveVerified:false,message:ticketSchema?'Đã có kho phiên cộng tác.':'Kho phiên sẽ được khởi tạo khi mở tài liệu cộng tác.',
    ...(admin?{missing:ticketSchema?[]:['migrations/0074_collab_tickets.sql']}:{} )});
  const cloudReady=!!env.ARK66_CLOUD&&String(env.ARK66_SERVICE_SECRET||'').length>=32;
  if(!cloudReady){
    add('cloud','Kết nối Workspace cloud',[
      ...(!env.ARK66_CLOUD?['ARK66_CLOUD']:[]),
      ...(String(env.ARK66_SERVICE_SECRET||'').length<32?['ARK66_SERVICE_SECRET']:[])
    ],'');
  }else{
    try{
      const r=await env.ARK66_CLOUD.fetch('https://ark66.internal/api',{
        method:'POST',headers:{'content-type':'application/json','x-ark66-secret':env.ARK66_SERVICE_SECRET},
        signal:AbortSignal.timeout(8000),body:JSON.stringify({owner,admin,body:{action:'v74-health'}})
      });
      if(!r.ok)throw Error('HTTP '+r.status);
      const x=await r.json();
      if(!Array.isArray(x.items)||x.items.length>30)throw Error('Invalid response');
      items.push(...x.items.map(v=>({id:String(v.id).slice(0,60),title:String(v.title).slice(0,100),state:String(v.state).slice(0,30),
        message:String(v.message||'').slice(0,500),liveVerified:false,...(admin?{missing:Array.isArray(v.missing)?v.missing.slice(0,20).map(String):[]}:{} )})));
    }catch{
      items.push({id:'cloud',title:'Kết nối Workspace cloud',state:'unavailable',liveVerified:false,
        message:'Chưa nhận được trạng thái V74. Kiểm tra Worker đã cập nhật và service binding.'});
    }
  }
  return {version:74,admin,items,note:'Trạng thái cấu hình khác với kết quả chạy thực tế. Không gọi model và không hiển thị khóa.'};
}
