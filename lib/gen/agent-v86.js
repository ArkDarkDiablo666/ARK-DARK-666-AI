// ARK V86: local, deterministic verification of a proposed delivery. No IO, eval,
// shell, code execution, network or changes to model/tool permissions.
function pathKey(value) {
  if (typeof value !== 'string' || !value || value.length > 180 || /[\\:\x00-\x1f<>"|?*]/.test(value) || value.startsWith('/')) return null;
  if (value.split('/').some(p=>!p || p==='.' || p==='..' || p!==p.trim() || p.endsWith('.') || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) return null;
  return value.normalize('NFC').toLowerCase();
}
export function inspectDelivery({files=[],required=[],text='',mustContain=[]}={}) {
  if (!Array.isArray(files)||files.length>80||!Array.isArray(required)||required.length>80||!Array.isArray(mustContain)||mustContain.length>40) throw Error('Phạm vi kiểm tra vượt giới hạn.');
  if (typeof text!=='string'||text.length>100000) throw Error('Văn bản tối đa 100.000 ký tự.');
  const names=new Map(), issues=[], invalid=[];let total=0;
  for (const file of files) {
    const p=pathKey(file?.path);
    if(!p||typeof file?.content!=='string'){invalid.push(String(file?.path||'').slice(0,180));continue;}
    total+=file.content.length;if(total>600000)throw Error('Tổng nội dung kiểm tra tối đa 600.000 ký tự.');
    if(names.has(p)){issues.push({path:file.path,reason:'Đường dẫn trùng (không phân biệt hoa thường)'});continue;}
    names.set(p,file);
    if(!file.content.trim())issues.push({path:file.path,reason:'File không có nội dung'});
    if(/\.json$/i.test(file.path)){try{JSON.parse(file.content)}catch{issues.push({path:file.path,reason:'JSON không parse được'});}}
    if(/\[\[ARK_IMAGE_\d+\]\]|!\[[^\]\n]{0,300}\]\(IMAGE:/i.test(file.content))issues.push({path:file.path,reason:'Có marker ảnh chưa thay thế; cần kiểm tra dữ liệu ảnh thật'});
  }
  const missing=required.filter(p=>!pathKey(p)||!names.has(pathKey(p))).map(p=>String(p).slice(0,180));
  const missingText=mustContain.filter(s=>typeof s!=='string'||s.length>500||!text.includes(s)).map(s=>String(s).slice(0,500));
  const unresolvedImageMarkers=/\[\[ARK_IMAGE_\d+\]\]|!\[[^\]\n]{0,300}\]\(IMAGE:/i.test(text);
  return {ok:!invalid.length&&!issues.length&&!missing.length&&!missingText.length&&!unresolvedImageMarkers,files:names.size,invalid,missing,missingText,issues,unresolvedImageMarkers,scope:'Kiểm tra manifest văn bản, đường dẫn, JSON và marker ảnh. Không kiểm tra binary, không chứng minh code đã chạy, không xác nhận nội dung hay bảo mật.'};
}
export const ARK86_TOOLS=[{
 name:'ark86_verify_delivery',label:'Đối chiếu sản phẩm bàn giao',description:'Đối chiếu manifest file văn bản với danh sách bắt buộc; phát hiện trùng tên, đường dẫn không an toàn, JSON hỏng và marker ảnh còn sót. Không chạy code, không tạo file hoặc xác nhận binary.',
 props:{files:{type:'array',items:{type:'object',properties:{path:{type:'string'},content:{type:'string'}},required:['path','content']}},required:{type:'array',items:{type:'string'}},text:{type:'string'},mustContain:{type:'array',items:{type:'string'}}},req:['files','required'],show:()=> 'Đối chiếu danh sách file và yêu cầu',run:async args=>JSON.stringify(inspectDelivery(args))
}];
