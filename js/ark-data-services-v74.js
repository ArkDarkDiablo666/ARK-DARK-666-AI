// V74: UI dùng auth, Project và toast chung; file chỉ gửi khi user duyệt thao tác.
import {safeCSV} from './ark-data-core-v69.js';
const MAX_FILE=20*1024*1024, MAX_MARKDOWN=1000000;
const $=id=>document.getElementById(id);
const base=()=>window.ARKWorkspaceV65;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const cancelled=()=>Object.assign(Error('Đã hủy thao tác.'),{arkCancelled:true});
const field=(title,input)=>{const label=node('label',title);label.append(input);return label};
const button=text=>{const b=node('button',text);b.type='button';return b};
function input(type='text'){const e=node('input');e.type=type;return e}
function select(items){const s=node('select');s.append(...items.map(([v,t])=>new Option(t,v)));return s}
async function confirm(text){if(!await window.ARKUIV71.requireAsk(text))throw cancelled()}
function authHeaders(){return {'x-ark-work-admin':'1'};}
export async function callDataService(action,{file,options={},signal}={}){
 const headers=authHeaders();let body;
 if(action==='health')headers['x-ark-data-action']='health';
 else{if(!file||!file.size||file.size>MAX_FILE)throw Error('Chọn file không rỗng, tối đa 20 MB.');body=new FormData();body.set('action',action);body.set('confirm','true');body.set('file',file,file.name||'data.json');for(const [key,value]of Object.entries(options))body.set(key,String(value))}
 const controller=new AbortController(),cancel=()=>controller.abort(signal?.reason);signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 const timer=setTimeout(()=>controller.abort(),110000);
 try{const response=await fetch('/api/ark-data-v74',{method:'POST',credentials:'same-origin',cache:'no-store',headers,body,signal:controller.signal});
 const result=await response.json().catch(()=>null);if(!response.ok||!result)throw Error(result?.error||'Service dữ liệu HTTP '+response.status);return result;
 }catch(error){if(signal?.aborted)throw cancelled();if(error.name==='AbortError')throw Error('Service xử lý quá lâu. Hãy giảm kích thước file.');throw error}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
function panelActions(panel,status){
 let busy=false,controller=null;
 const cancel=button('Hủy chờ');cancel.disabled=true;cancel.onclick=()=>{controller?.abort();status.textContent='Đã hủy chờ. Service có thể hoàn tất tác vụ đang chạy.'};
 function bind(btn,label,fn){btn.onclick=async()=>{
  if(btn.disabled)return;if(busy){base().toast('Đang có thao tác xử lý. Bạn có thể hủy chờ.','info');return}busy=true;btn.disabled=true;controller=new AbortController();cancel.disabled=false;panel.setAttribute('aria-busy','true');
  const locked=[...panel.querySelectorAll('input,select,textarea')].map(element=>({element,disabled:element.disabled}));for(const item of locked)item.element.disabled=true;
  const toast=base().toast(label,'run',0);status.textContent=label;
  try{const outcome=await fn(controller.signal);const aborted=controller.signal.aborted;const text=aborted?'Đã dừng chờ. '+(outcome?.message||'Thao tác đã gửi có thể đã hoàn tất.'):outcome?.message||'Hoàn tất.';status.textContent=text;toast.finish(text,aborted?'info':outcome?.kind||'ok')}
  catch(error){const text=String(error.message||error);status.textContent=text;toast.finish(text,error.arkCancelled?'info':'err')}
  finally{busy=false;btn.disabled=false;cancel.disabled=true;controller=null;for(const item of locked)item.element.disabled=item.disabled;panel.removeAttribute('aria-busy')}
 }}
 return {bind,cancel,get busy(){return busy}};
}
function serviceStatus(result){return result.configured===false?result.message:'Polars: '+(result.polars?'sẵn sàng':'chưa cài')+' · Docling: '+(result.docling?'sẵn sàng':'chưa cài')+' · OCR Tesseract eng/vie: '+(result.ocr?'sẵn sàng':'chưa đủ')+' · Cache model PDF: '+(result.modelCachePresent?'đã có, cần kiểm tra khi chuyển đổi':'chưa chuẩn bị')}
export function splitMarkdown(text,limit=58000){
 if(typeof text!=='string'||!text.trim()||text.length>MAX_MARKDOWN)throw Error('Markdown cần có nội dung và tối đa 1 triệu ký tự.');
 const chunks=[];let rest=text;
 while(rest.length>limit){let end=rest.lastIndexOf('\n',limit);if(end<limit/2)end=limit;else end++;
 const code=rest.charCodeAt(end-1);if(code>=0xd800&&code<=0xdbff)end--;chunks.push(rest.slice(0,end));rest=rest.slice(end)}
 if(rest)chunks.push(rest);return chunks;
}
function documentPanel(){
 const host=document.querySelector('[data-panel="knowledge"]');if(!host||!base()||$('ark74Docling'))return;
 const panel=node('article',null,'ark69');panel.id='ark74Docling';
 const file=input('file');file.accept='.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.tif,.tiff';
 const ocr=input('checkbox');
 const text=node('textarea');text.rows=12;text.maxLength=MAX_MARKDOWN;text.spellcheck=false;
 const status=node('p','Chọn file để chuyển thành Markdown. Dữ liệu chưa được gửi.','muted');status.setAttribute('role','status');
 const health=button('Kiểm tra service'),convert=button('Chuyển tài liệu'),download=button('Tải Markdown'),save=button('Lưu vào Project đã chọn'),index=input('checkbox');convert.className='primary';
 download.disabled=save.disabled=true;
 const controls=node('div',null,'actions'),saveActions=node('div',null,'actions'),helpers=panelActions(panel,status);
 controls.append(health,convert,helpers.cancel);saveActions.append(download,save);
 panel.append(node('h2','Nhập tài liệu với Docling'),node('p','PDF, DOCX, PPTX, XLSX và ảnh → Markdown để xem lại, tải xuống và lưu vào Project đang chọn ở Auto Index. Tối đa 20 MB, 50 trang PDF, ảnh 16 triệu pixel. OCR tiếng Việt/Anh chạy cục bộ bằng Tesseract khi bạn bật.','muted'),field('Tài liệu cần chuyển',file),field('Bật OCR tiếng Việt/Anh cho PDF scan hoặc ảnh (xử lý lâu hơn)',ocr),controls,status,field('Markdown trích xuất · có thể sửa trước khi lưu',text),field('Lập chỉ mục các phần ngay sau khi lưu (Workers AI, có thể tính phí)',index),saveActions);
 host.prepend(panel);
 let result=null,sourceName='document',savedState=null;
 file.addEventListener('change',()=>{if(helpers.busy)return;result=null;savedState=null;text.value='';download.disabled=save.disabled=true;status.textContent=file.files[0]?'Đã chọn '+file.files[0].name+'. Chưa gửi file.':'Chưa chọn file.'});
 helpers.bind(health,'Đang kiểm tra service…',async signal=>{const info=await callDataService('health',{signal});return {message:serviceStatus(info),kind:info.configured===false||!info.docling?'warn':'ok'}});
 helpers.bind(convert,'Đang chuyển tài liệu bằng Docling…',async signal=>{
  const selected=file.files[0];if(!selected)throw Error('Chọn tài liệu.');if(selected.size>MAX_FILE)throw Error('Tối đa 20 MB.');
  await confirm('Gửi đúng file '+selected.name+' đến service Docling do Admin cấu hình? File tạm sẽ được xóa sau khi xử lý.');if(signal.aborted)throw cancelled();
  const output=await callDataService('document',{file:selected,options:{ocr:ocr.checked?'true':'false'},signal});
  if(typeof output.markdown!=='string'||output.markdown.length>MAX_MARKDOWN||!output.markdown.trim())throw Error('Service không trả Markdown hợp lệ.');
  result=output;sourceName=selected.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,80)||'document';
  savedState=null;text.value=output.markdown;download.disabled=save.disabled=false;
  return {message:`Đã trích ${output.markdown.length.toLocaleString('vi-VN')} ký tự. Kiểm tra bản nháp trước khi lưu.`+(output.warnings?.length?' '+output.warnings.join(' '):''),kind:output.warnings?.length?'warn':'ok'};
 });
 helpers.bind(download,'Đang xuất Markdown…',async()=>{if(!result)throw Error('Chuyển tài liệu trước.');splitMarkdown(text.value);base().save(sourceName+'.md',text.value,'text/markdown;charset=utf-8');return {message:'Đã yêu cầu tải Markdown.'}});
 helpers.bind(save,'Đang lưu tài liệu vào Project…',async signal=>{
  if(!result)throw Error('Chuyển tài liệu trước.');const project=$('k69Project')?.value;if(!project)throw Error('Chọn Project ở khối Auto Index, dùng nút Tải Project nếu danh sách trống.');
  const content=text.value,chunks=splitMarkdown(content),indexNow=index.checked;
  await confirm(`Lưu ${chunks.length} phần vào Project đang chọn? `+(indexNow?'Sau đó gửi từng phần tới Workers AI để lập chỉ mục.':'Nếu Project đang bật Auto Index, Worker sẽ lập chỉ mục theo cấu hình hiện có.'));
  if(signal.aborted)throw cancelled();
  if(!savedState||savedState.project!==project||savedState.content!==content)savedState={project,content,files:new Map(),indexed:new Set(),stamp:Date.now()};
  const state=savedState,existing=await base().api('project-get',{id:project});
  if(existing.files.length+chunks.length-state.files.size>100)throw Error('Project không đủ chỗ cho các phần mới (giới hạn 100 file).');
  try{for(let i=0;i<chunks.length;i++){
   if(signal.aborted)throw cancelled();
   if(!state.files.has(i)){const name=`${sourceName}-${state.stamp}${chunks.length>1?'-part-'+String(i+1).padStart(2,'0'):''}.md`;const saved=await base().api('file-create',{project,name,content:chunks[i]});state.files.set(i,{id:saved.id,name})}
   if(signal.aborted)throw cancelled();
   status.textContent=`Đã lưu ${state.files.size}/${chunks.length} phần.`;
   if(indexNow&&!state.indexed.has(i)){if(signal.aborted)throw cancelled();if(!window.ARK69?.cloud)throw Error('Cloud Engine chưa sẵn sàng; các file đã lưu vẫn được giữ.');await window.ARK69.cloud('rag-index',{project,file:state.files.get(i).id});state.indexed.add(i);if(signal.aborted)throw cancelled()}
  }}catch(error){error.message+=' Đã lưu '+state.files.size+'/'+chunks.length+' phần, đã lập chỉ mục '+state.indexed.size+' phần; các phần đã lưu vẫn được giữ. Chạy lại với cùng nội dung/Project để tiếp tục.';throw error}
  if($('k66Project')?.value===project)await window.ARKCloudMetadata74?.refreshFiles?.();
  const first=state.files.get(0);if($('k66Project')?.value===project&&first){const files=$('k66File');if(files&&!Array.from(files.options).some(option=>option.value===first.id))files.add(new Option(first.name+' · v1',first.id));}
  return {message:`Đã lưu ${state.files.size} phần vào Project.`+(indexNow?` Đã lập chỉ mục ${state.indexed.size} phần.`:'')};
 });
}

export function mountPolarsPanel(host,data){
 if(!host||$('ark74Polars'))return;
 const panel=node('section',null,'ark69');panel.id='ark74Polars';
 const source=select([['current','Bảng đang phân tích'],['file','File riêng (CSV/TSV/JSON/JSONL/Parquet)']]),file=input('file');file.accept='.csv,.tsv,.json,.jsonl,.ndjson,.parquet';
 const fileLabel=field('File gửi tới Polars',file);fileLabel.hidden=true;
 const group=input(),value=input(),aggregate=select([['count','Đếm dòng'],['sum','Tổng'],['mean','Trung bình'],['min','Nhỏ nhất'],['max','Lớn nhất']]),separator=select([[',','Dấu phẩy'],[';','Chấm phẩy'],['tab','Tab']]);
 const list=node('datalist');list.id='ark74PolarsColumns';group.setAttribute('list',list.id);value.setAttribute('list',list.id);group.placeholder='Để trống: chỉ thống kê';value.placeholder='Cột số dùng cho phép gộp';
 const status=node('p','Polars xử lý trên service do Admin cấu hình. Chưa gửi dữ liệu.','muted');status.setAttribute('role','status');
 const output=node('pre'),run=button('Phân tích bằng Polars'),health=button('Kiểm tra service'),load=button('Nạp kết quả xem trước vào Data'),report=button('Tải báo cáo JSON'),csv=button('Tải CSV kết quả xem trước');run.className='primary';
 const controls=node('div',null,'actions'),exports=node('div',null,'actions'),row=node('div',null,'row3'),helpers=panelActions(panel,status);
 row.append(field('Cột nhóm (tùy chọn)',group),field('Cột giá trị',value),field('Phép gộp',aggregate));controls.append(health,run,helpers.cancel);exports.append(load,report,csv);
 panel.append(node('h2','Polars · Thống kê và gộp dữ liệu'),node('p','Phân tích tối đa 20 MB, 100.000 dòng, 150 cột bằng engine Rust của Polars. Thống kê dùng toàn bộ file; kết quả xem trước/tải CSV tối đa 1.000 dòng, ghi rõ nếu bị giới hạn.','muted'),field('Nguồn dữ liệu',source),fileLabel,field('Dấu phân cách CSV',separator),row,list,controls,status,output,exports);host.append(panel);
 let result=null;load.disabled=report.disabled=csv.disabled=true;
 const headers=()=>{list.replaceChildren(...(data.snapshot()?.headers||[]).map(name=>new Option(name,name)))};headers();window.addEventListener('ark:data-changed',headers);
 source.onchange=()=>{fileLabel.hidden=source.value!=='file'};
 helpers.bind(health,'Đang kiểm tra service…',async signal=>{const info=await callDataService('health',{signal});return {message:serviceStatus(info),kind:info.configured===false||!info.polars?'warn':'ok'}});
 helpers.bind(run,'Đang phân tích bằng Polars…',async signal=>{
  let selected;
  if(source.value==='file'){selected=file.files[0];if(!selected)throw Error('Chọn file cho Polars.');}
  else{if(!data.snapshot())throw Error('Nạp dữ liệu trước.');const json=await data.exportJSON();selected=new File([json],'ark-data.json',{type:'application/json'});}
  if(selected.size>MAX_FILE)throw Error('Dữ liệu vượt 20 MB cho service. Hãy lọc bằng SQL hoặc chọn file nhỏ hơn.');
  await confirm('Gửi '+selected.name+' và các cột đã chọn tới service Polars do Admin cấu hình?');if(signal.aborted)throw cancelled();
  const converted=await callDataService('analyze',{file:selected,options:{group_by:group.value,value_column:value.value,aggregate:aggregate.value,separator:separator.value},signal});
  if(!converted.dataset||!Array.isArray(converted.dataset.headers)||!Array.isArray(converted.dataset.rows)||converted.dataset.rows.length>1000||converted.dataset.headers.length>150)throw Error('Service trả bảng không hợp lệ.');
  result=converted;output.textContent=JSON.stringify({engine:result.engine,sourceRows:result.sourceRows,resultRows:result.resultRows,previewRows:result.previewRows,columns:result.columns},null,2);load.disabled=report.disabled=csv.disabled=false;
  return {message:`Đã phân tích ${result.sourceRows} dòng. Kết quả ${result.resultRows} dòng; xem trước ${result.previewRows} dòng.`+(result.truncated?' Kết quả xem trước đã giới hạn.':''),kind:result.truncated?'warn':'ok'};
 });
 helpers.bind(load,'Đang nạp kết quả…',async signal=>{if(signal.aborted)throw cancelled();if(!result)throw Error('Chạy Polars trước.');await data.loadDataset(result.dataset);return {message:`Đã nạp ${result.previewRows} dòng kết quả xem trước vào Data.`}});
 helpers.bind(report,'Đang xuất báo cáo…',async()=>{if(!result)throw Error('Chạy Polars trước.');base().save('ark-polars-report.json',JSON.stringify(result,null,2),'application/json');return {message:'Đã yêu cầu tải báo cáo Polars.'}});
 helpers.bind(csv,'Đang xuất CSV…',async()=>{if(!result)throw Error('Chạy Polars trước.');base().save('ark-polars-preview.csv',safeCSV(result.dataset),'text/csv;charset=utf-8');return {message:`Đã yêu cầu tải CSV ${result.previewRows} dòng xem trước.`}});
}
if(typeof document!=='undefined')documentPanel();
