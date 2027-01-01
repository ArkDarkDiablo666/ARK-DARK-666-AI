// Hàm thuần dùng chung cho Worker và kiểm thử, không truy cập DOM/mạng.
import {csv, records, normalize, MAX_ROWS, MAX_COLS} from './ark-data-core-v69.js';
export function parseDataText(text, format = 'csv', separator = ',') {
  if (typeof text !== 'string' || text.length > 12000000) throw Error('Văn bản tối đa 12 triệu ký tự.');
  text = text.replace(/^\ufeff/, '');
  if (format === 'json') return records(JSON.parse(text));
  if (format === 'jsonl' || format === 'ndjson') return records(text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)));
  if (!['csv','tsv'].includes(format)) throw Error('Định dạng văn bản không hỗ trợ.');
  const delimiter = format === 'tsv' || separator === 'tab' ? '\t' : separator;
  if (![',',';','\t'].includes(delimiter)) throw Error('Dấu phân cách không hợp lệ.');
  return csv(text, delimiter);
}
export function checkDataset(value) {
  if (!value || !Array.isArray(value.headers) || !value.headers.length || value.headers.length > MAX_COLS || !Array.isArray(value.rows) || value.rows.length > MAX_ROWS) throw Error('Bảng dữ liệu không hợp lệ hoặc vượt giới hạn.');
  if (!value.rows.length) return {headers:value.headers.map(x => String(x).slice(0,1000)), rows:[]};
  return normalize([value.headers, ...value.rows]);
}
export function readOnlyQuery(value) {
  if (typeof value !== 'string' || value.length > 20000) throw Error('SQL tối đa 20.000 ký tự.');
  const query = value.trim().replace(/;\s*$/, '');
  // Che chuỗi/identifier/comment trước khi kiểm tra để dấu ; trong chuỗi vẫn hợp lệ.
  let plain = '', quote = '', line = false, block = false;
  for (let i=0;i<query.length;i++) {
    const char=query[i], next=query[i+1];
    if (line) {if (char==='\n') {line=false; plain+=' ';} continue;}
    if (block) {if (char==='*'&&next==='/') {block=false;i++;plain+=' ';} continue;}
    if (quote) {if (char===quote) {if (next===quote) i++; else quote='';} plain+=' '; continue;}
    if (char==='-'&&next==='-') {line=true;i++;continue;}
    if (char==='/'&&next==='*') {block=true;i++;continue;}
    if (char==="'"||char==='"') {quote=char;plain+=' ';continue;}
    plain+=char;
  }
  if (quote || block || !/^\s*(SELECT|WITH)\b/i.test(plain) || /;/.test(plain) || /\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|COPY|ATTACH|DETACH|INSTALL|LOAD|EXPORT|IMPORT|PRAGMA|CALL|SET|RESET)\b/i.test(plain)) throw Error('Chỉ hỗ trợ một truy vấn SELECT hoặc WITH chỉ đọc.');
  return query;
}
