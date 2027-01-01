// Bridge duy nhất tới service Polars/Docling đã được Admin cấu hình; không nhận URL/key từ user.
export const MAX_DATA_UPLOAD = 20 * 1024 * 1024;
const MAX_RESPONSE = 4 * 1024 * 1024;
const fail = (message, status = 400) => {throw Object.assign(Error(message), {status});};
export async function boundedBytes(body, limit) {
  if (!body) return new Uint8Array();
  const reader = body.getReader(), chunks = [];let length = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();if (done) break;
      length += value.length;if (length > limit) {await reader.cancel();fail('Nội dung vượt giới hạn.',413);}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes = new Uint8Array(length);let offset=0;for (const chunk of chunks) {bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export function serviceConfig(env) {
  const endpoint = String(env.ARK74_DATA_SERVICE_URL || '').trim(), token = String(env.ARK74_DATA_SERVICE_TOKEN || '');
  if (!endpoint || token.length < 32) return null;
  let url;try {url = new URL(endpoint);} catch {fail('URL service dữ liệu không hợp lệ.',503);}
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) fail('Service dữ liệu cần URL HTTPS không chứa thông tin đăng nhập/query.',503);
  return {url:url.href.replace(/\/$/,''), token};
}
export async function dataService(env, action, form = null, fetcher = fetch) {
  if (!['health','analyze','document'].includes(action)) fail('Action dữ liệu không hợp lệ.');
  const config = serviceConfig(env);
  if (!config) {
    if (action === 'health') return {configured:false, polars:false, docling:false, message:'Admin chưa cấu hình ARK74_DATA_SERVICE_URL và ARK74_DATA_SERVICE_TOKEN.'};
    fail('Service Docling/Polars chưa được cấu hình. Liên hệ Admin.',503);
  }
  const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),action==='health'?10000:100000);
  try {
    const response = await fetcher(config.url + (action==='health'?'/health':'/v1/'+action), {
      method:action==='health'?'GET':'POST', redirect:'error', signal:controller.signal,
      headers:{authorization:'Bearer '+config.token,accept:'application/json'}, ...(form?{body:form}:{})
    });
    const bytes=await boundedBytes(response.body,MAX_RESPONSE);let result;
    try {result=JSON.parse(new TextDecoder().decode(bytes));}catch {fail('Service dữ liệu trả phản hồi không hợp lệ.',502);}
    if (!response.ok) fail(typeof result?.error==='string'?result.error.slice(0,400):'Service dữ liệu chưa sẵn sàng.',[400,413,422,429,503,504].includes(response.status)?response.status:502);
    if (!result || typeof result!=='object' || Array.isArray(result)) fail('Phản hồi service không hợp lệ.',502);
    return action==='health'?{...result,configured:true}:result;
  } catch (error) {
    if (error.status) throw error;
    fail(error.name==='AbortError'?'Service dữ liệu quá thời gian xử lý. Hãy giảm kích thước file.':'Không kết nối được service Docling/Polars.',error.name==='AbortError'?504:503);
  } finally {clearTimeout(timer);}
}
export async function prepareDataForm(request) {
  const type=request.headers.get('content-type')||'';
  if (!type.startsWith('multipart/form-data;')) fail('Cần gửi form chứa file.');
  const size=Number(request.headers.get('content-length')||0);if(size>MAX_DATA_UPLOAD+65536)fail('Tối đa 20 MB/file.',413);
  const bytes=await boundedBytes(request.body,MAX_DATA_UPLOAD+65536);
  let source;try{source=await new Request(request.url,{method:'POST',headers:{'content-type':type},body:bytes}).formData();}catch{fail('Form upload không hợp lệ.');}
  const action=String(source.get('action')||''), file=source.get('file');
  if (!['analyze','document'].includes(action)) fail('Action dữ liệu không hợp lệ.');
  if (!file || typeof file.arrayBuffer!=='function' || !file.size || file.size>MAX_DATA_UPLOAD) fail('Cần file không rỗng, tối đa 20 MB.',413);
  if (source.get('confirm')!=='true') fail('Cần xác nhận gửi file đến service dữ liệu.',403);
  const name=String(file.name||'data').replace(/[\\/\x00-\x1f]/g,'_').slice(-160), ext=name.split('.').pop().toLowerCase();
  const allowed=action==='document'?['pdf','docx','pptx','xlsx','png','jpg','jpeg','tif','tiff']:['csv','tsv','json','jsonl','ndjson','parquet'];
  if(!allowed.includes(ext))fail('Định dạng file chưa hỗ trợ.');
  const result=new FormData();result.set('file',file,name);
  if(action==='document'){const ocr=String(source.get('ocr')||'false');if(!['true','false'].includes(ocr))fail('Tùy chọn OCR không hợp lệ.');result.set('ocr',ocr);}
  if(action==='analyze')for(const key of ['group_by','value_column','aggregate','separator']){
    const value=source.get(key);if(value!==null){if(typeof value!=='string'||value.length>160)fail('Tùy chọn phân tích không hợp lệ.');result.set(key,value);}
  }
  return {action,form:result};
}
