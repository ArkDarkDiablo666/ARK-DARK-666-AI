// ARK_AGENT_VERIFICATION_TOOLS_V14
// Deterministic checks, never claim code was executed or an image was verified.
const str = (description) => ({type: 'string', description});
const normalize = value => String(value ?? '');
function parseJson(src) {
  try { return {ok:true, value:JSON.parse(normalize(src))}; }
  catch(e) { return {ok:false,error:normalize(e?.message || 'JSON không hợp lệ').slice(0,240)}; }
}
export function inspectJson(text) {
  const result = parseJson(text);
  if (!result.ok) return {valid:false,error:result.error};
  const root = result.value;
  const typ = Array.isArray(root) ? 'array' : root === null ? 'null' : typeof root;
  const report = {valid:true,rootType:typ};
  if (Array.isArray(root)) report.items = root.length;
  if (typ === 'object') report.keys = Object.keys(root).slice(0,60);
  if (root && typ === 'object' && (Array.isArray(root.cells) || Object.hasOwn(root,'nbformat'))) {
    if (!Array.isArray(root.cells) || !Number.isInteger(root.nbformat)) {
      return {...report,notebookValid:false,notebookError:'Thiếu cells[] hoặc nbformat'};
    }
    const cells = root.cells;
    const code = cells.filter(c=>c?.cell_type === 'code');
    const invalidCells = cells.reduce((n,c) => n + (c == null || !['code','markdown','raw'].includes(c.cell_type) || !Array.isArray(c.source) && typeof c.source !== 'string' ? 1 : 0),0);
    const executed = code.filter(c=>Number.isInteger(c.execution_count));
    const outputs = code.filter(c=>Array.isArray(c.outputs) && c.outputs.length);
    report.notebookValid = invalidCells === 0;
    report.cells = cells.length;
    report.codeCells = code.length;
    report.executedCells = executed.length;
    report.outputCells = outputs.length;
    report.invalidCells = invalidCells;
    report.executionVerified = false; // Metadata is not proof of successful execution.
  }
  return report;
}
export function verifyTextRequirements({text, required=[], forbidden=[], minChars, maxChars}={}) {
  const raw = normalize(text), hay=raw.toLocaleLowerCase('vi');
  const req = (Array.isArray(required)?required:[]).slice(0,40).map(normalize).filter(Boolean);
  const bad = (Array.isArray(forbidden)?forbidden:[]).slice(0,40).map(normalize).filter(Boolean);
  const missing=req.filter(v=>!hay.includes(v.toLocaleLowerCase('vi')));
  const forbiddenFound=bad.filter(v=>hay.includes(v.toLocaleLowerCase('vi')));
  const count=[...raw].length;
  const min = Number.isFinite(Number(minChars)) && minChars!=='' && minChars!=null ? Math.max(0,Number(minChars)) : null;
  const max = Number.isFinite(Number(maxChars)) && maxChars!=='' && maxChars!=null ? Math.max(0,Number(maxChars)) : null;
  return {ok:!missing.length&&!forbiddenFound.length&&(min===null||count>=min)&&(max===null||count<=max),chars:count,missing,forbiddenFound,minChars:min,maxChars:max,scope:'Chỉ kiểm tra văn bản; không chứng minh tính đúng của nội dung'};
}
export const AGENT_VERIFICATION_TOOLS = [
  { name:'verify_json_structure', label:'Kiểm tra JSON/Notebook',
    props:{text:str('Nội dung JSON hoặc .ipynb dạng văn bản')},req:['text'],
    description:'Kiểm tra JSON parse được và thống kê cấu trúc notebook/cell/output. Không thực thi notebook.',
    show:a=>`${String(a.text||'').length} ký tự`,
    run: async a=>JSON.stringify(inspectJson(a.text)) },
  { name:'verify_text_requirements', label:'Đối chiếu điều kiện văn bản',
    props:{text:str('Nội dung cần kiểm tra'),required:{type:'array',items:{type:'string'},description:'Các cụm từ bắt buộc'},forbidden:{type:'array',items:{type:'string'},description:'Các cụm từ không được có'},minChars:{type:'number'},maxChars:{type:'number'}},req:['text'],
    description:'Kiểm tra sự hiện diện cụm từ và độ dài một cách xác định, không tự đánh giá chất lượng ngữ nghĩa.',
    show:a=>`${String(a.text||'').length} ký tự`,
    run: async a=>JSON.stringify(verifyTextRequirements(a)) }
];
