/* ARK_FILE_TOOLS_V1 — private, browser-side conversion + compression.
   No eval, no hidden uploads. Server formats require explicit same-origin backend.
*/
(() => {
'use strict';
if (window.ARKFileToolsV1) return;
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16v13H4zM8 4h8v3M7 12h10M7 16h7"/></svg>';
const $ = id => document.getElementById(id);
const fmt = n => (Number(n)||0).toLocaleString('vi-VN');
const size = n => n >= 1048576 ? (n/1048576).toFixed(2)+' MB' : n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
const ext = n => String(n||'').split('.').pop().toLowerCase();
const noext = n => String(n).replace(/\.[^/.]+$/,'');
const safeName = n => String(n||'tep').replace(/[\\\x00-\x1f:*?"<>|]/g,'_').replace(/(^\/+|\.\.\/)/g,'').slice(0,220)||'tep';
const xmlEsc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const state = {files:[],running:false,urls:[],open:false};
function notice(msg,kind='info'){
  const bridge=window.ARKToastSyncV33;
  if (bridge?.notify) return bridge.notify(msg,kind,'ark-file-tools-'+kind+':'+String(msg).slice(0,55));
  if (typeof window.ARKAdminToast==='function') return window.ARKAdminToast(msg,kind==='progress'?'run':kind);
  if (window.Toast?.notify) return window.Toast.notify(msg,kind==='err'?'err':kind);
  console.info('[ARK File Tools]',msg); return null;
}
function busy(msg){$('aftStatus').textContent=msg; if(window.ARKToastSyncV33?.begin) window.ARKToastSyncV33.begin('ark-file-process',msg); else notice(msg,'progress');}
function settled(msg,ok=true){$('aftStatus').textContent=msg; if(window.ARKToastSyncV33?.settle) window.ARKToastSyncV33.settle('ark-file-process',msg,ok?'ok':'err');else notice(msg,ok?'ok':'err');}
function urlClean(){for(const u of state.urls)URL.revokeObjectURL(u);state.urls=[];}
function download(data,name,type){const blob=data instanceof Blob?data:new Blob([data],{type:type||'application/octet-stream'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.download=safeName(name);a.href=u;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6000);}
function textDownload(v,name){return {name,blob:new Blob([v],{type:'text/plain;charset=utf-8'})};}
function toBytes(buffer){return buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);}
const encoder=new TextEncoder();
async function deflate(raw,kind){const compressor=new CompressionStream(kind);const out=new Blob([raw]).stream().pipeThrough(compressor);return new Uint8Array(await new Response(out).arrayBuffer());}
async function inflate(raw,kind){const decompressor=new DecompressionStream(kind);const out=new Blob([raw]).stream().pipeThrough(decompressor);return new Uint8Array(await new Response(out).arrayBuffer());}
const crcTable=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[i]=c>>>0;}return t;})();
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function makeHeader(n){const b=new Uint8Array(n);return {buf:b,d:new DataView(b.buffer)};}
async function asyncZip(entries){
 if(entries.length>60000)throw new Error('Quá nhiều file trong ZIP (giới hạn định dạng ZIP cổ điển).');
 let at=0;const locals=[],centrals=[];let count=0;
 for(const entry of entries){
   const name=encoder.encode(safeName(entry.name).replace(/^\/+/g,''));
   const raw=entry.bytes?toBytes(entry.bytes):new Uint8Array(await entry.blob.arrayBuffer());
   if(!name.length||name.length>65535||raw.length>0xffffffff)throw new Error('File không hợp lệ với ZIP');
   let compressed=raw,method=0;
   try{const candidate=await deflate(raw,'deflate-raw');if(candidate.length<raw.length){compressed=candidate;method=8;}}catch{/* uncompressed ZIP is valid */}
   const crc=crc32(raw);const start=at;
   const lh=makeHeader(30+name.length);const l=lh.d;
   l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(8,method,true);
   l.setUint32(14,crc,true);l.setUint32(18,compressed.length,true);l.setUint32(22,raw.length,true);
   l.setUint16(26,name.length,true);lh.buf.set(name,30);
   at+=lh.buf.length+compressed.length;
   if(at>0xffffffff)throw new Error('ZIP vượt giới hạn 4GB của định dạng ZIP cổ điển');
   locals.push(lh.buf,compressed);
   const ch=makeHeader(46+name.length);const d=ch.d;
   d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);
   d.setUint16(10,method,true);d.setUint32(16,crc,true);d.setUint32(20,compressed.length,true);
   d.setUint32(24,raw.length,true);d.setUint16(28,name.length,true);d.setUint32(42,start,true);ch.buf.set(name,46);
   centrals.push(ch.buf);count++;
 }
 const centralSize=centrals.reduce((n,x)=>n+x.length,0),end=makeHeader(22);
 end.d.setUint32(0,0x06054b50,true);end.d.setUint16(8,count,true);end.d.setUint16(10,count,true);
 end.d.setUint32(12,centralSize,true);end.d.setUint32(16,at,true);
 return new Blob([...locals,...centrals,end.buf],{type:'application/zip'});
}
async function unzip(file){
 const a=new Uint8Array(await file.arrayBuffer()),v=new DataView(a.buffer);let eocd=-1;
 for(let i=a.length-22;i>=Math.max(0,a.length-65558);i--){if(v.getUint32(i,true)===0x06054b50){eocd=i;break;}}
 if(eocd<0)throw Error('Không tìm thấy bảng mục lục ZIP.');
 const count=v.getUint16(eocd+10,true),off=v.getUint32(eocd+16,true);
 if(count>2000)throw Error('ZIP có quá nhiều mục để giải nén trong trình duyệt.');
 let pos=off,expanded=0;const out=[];
 for(let k=0;k<count;k++){
   if(pos+46>a.length||v.getUint32(pos,true)!==0x02014b50)throw Error('ZIP bị hỏng bảng mục lục.');
   const method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),original=v.getUint32(pos+24,true);
   const nl=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true);
   const filename=new TextDecoder().decode(a.slice(pos+46,pos+46+nl));pos+=46+nl+extra+comment;
   if(filename.endsWith('/'))continue;
   if(filename.startsWith('/')||filename.includes('\\')||filename.split('/').some(s=>!s||s==='..'||s==='.'))throw Error('ZIP chứa đường dẫn không an toàn: '+filename);
   if(original>150*1048576||expanded+original>350*1048576||original>compressed*250+1048576)throw Error('ZIP quá lớn hoặc nghi ngờ ZIP bomb.');
   if(local+30>a.length||v.getUint32(local,true)!==0x04034b50)throw Error('Header ZIP không hợp lệ.');
   const dataStart=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);
   if(dataStart+compressed>a.length)throw Error('ZIP chứa dữ liệu không đầy đủ.');
   const packed=a.slice(dataStart,dataStart+compressed);
   const raw=method===0?packed:method===8?await inflate(packed,'deflate-raw'):null;
   if(!raw)throw Error('Kiểu nén ZIP chưa hỗ trợ: '+method);
   if(raw.length!==original||crc32(raw)!==v.getUint32(pos-46-nl-extra-comment+16,true))throw Error('CRC hoặc kích thước ZIP không khớp.');
   expanded+=raw.length;out.push({name:filename,bytes:raw});
 }
 return out;
}
function parseCSV(text,delimiter){
 const out=[];let row=[],cell='',quote=false;
 for(let i=0;i<text.length;i++){
   const c=text[i];
   if(quote){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quote=false;else cell+=c;}
   else if(c==='"')quote=true;else if(c===delimiter){row.push(cell);cell='';}
   else if(c==='\n'){row.push(cell.replace(/\r$/,''));out.push(row);row=[];cell='';}
   else cell+=c;
 }
 if(quote)throw Error('CSV có dấu ngoặc kép chưa đóng.');
 if(cell||row.length){row.push(cell.replace(/\r$/,''));out.push(row);}
 if(out[0]?.[0])out[0][0]=out[0][0].replace(/^\ufeff/,'');
 return out;
}
function escapeCSV(s,d){const v=String(s==null?'':typeof s==='object'?JSON.stringify(s):s);return /["\r\n]/.test(v)||v.includes(d)?'"'+v.replace(/"/g,'""')+'"':v;}
function rowsCSV(rows,d){return rows.map(r=>r.map(x=>escapeCSV(x,d)).join(d)).join('\r\n')+'\r\n';}
function jsonRows(raw){const array=Array.isArray(raw)?raw:[raw];if(!array.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw Error('Chuyển JSON sang bảng yêu cầu mảng các object hoặc một object.');
 const heads=[...new Set(array.flatMap(Object.keys))];return [heads,...array.map(x=>heads.map(k=>x[k]==null?'':x[k]))];}
function rowsJSON(rows){if(!rows.length)return '[]';const head=rows[0];return JSON.stringify(rows.slice(1).filter(r=>r.some(x=>x!=='')).map(r=>Object.fromEntries(head.map((k,i)=>[k||'column'+(i+1),r[i]??'']))),null,2);}
async function fileToImage(f){const src=URL.createObjectURL(f);try{const img=new Image();img.decoding='async';img.src=src;await img.decode();return img;}finally{URL.revokeObjectURL(src);}}
async function imageConvert(f,to,quality,maxSide){
 const img=await fileToImage(f),originalW=img.naturalWidth,originalH=img.naturalHeight;
 if(!originalW||!originalH)throw Error('Không đọc được kích thước ảnh');
 const scale=maxSide>0?Math.min(1,maxSide/Math.max(originalW,originalH)):1;
 const w=Math.max(1,Math.round(originalW*scale)),h=Math.max(1,Math.round(originalH*scale));
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;
 if(w*h>80000000)throw Error('Ảnh vượt giới hạn canvas của trình duyệt. Hãy thu nhỏ ảnh.');
 const ctx=cv.getContext('2d',{alpha:to!=='jpeg'});if(!ctx)throw Error('Trình duyệt không hỗ trợ canvas');
 if(to==='jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);}ctx.drawImage(img,0,0,w,h);
 const mime='image/'+to;const blob=await new Promise(r=>cv.toBlob(r,mime,quality));
 if(!blob||blob.type!==mime)throw Error('Trình duyệt không hỗ trợ xuất định dạng '+to);
 return blob;
}
function changeExt(name,target){return noext(name)+'.'+target;}
async function imagesToPDF(files,quality,maxSide,textLayers=null){
 if(!files.length)throw Error('Chưa có ảnh để tạo PDF.');
 if(textLayers&&(!Array.isArray(textLayers)||textLayers.length!==files.length))throw Error('Lớp văn bản PDF không khớp số trang.');
 const pdfEncode=new TextEncoder();const chunks=[];let length=0;const offsets=[0];
 const push=b=>{const x=typeof b==='string'?pdfEncode.encode(b):toBytes(b);chunks.push(x);length+=x.length;};
 const start=id=>{offsets[id]=length;push(id+' 0 obj\n');};const end=()=>push('\nendobj\n');
 push('%PDF-1.4\n%ARK AI\n');
 const num=2+3*files.length;
 start(1);push('<< /Type /Catalog /Pages 2 0 R >>');end();
 start(2);push('<< /Type /Pages /Count '+files.length+' /Kids ['+files.map((_,i)=>(3+3*i)+' 0 R').join(' ') +'] >>');end();
 for(let i=0;i<files.length;i++){
   const f=files[i],jpg=await imageConvert(f,'jpeg',quality,maxSide),img=await fileToImage(f);
   const scale=maxSide>0?Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight)):1;
   const width=Math.max(1,Math.round(img.naturalWidth*scale)),height=Math.max(1,Math.round(img.naturalHeight*scale));
   const fit=Math.min(543/width,790/height),dw=+(width*fit).toFixed(2),dh=+(height*fit).toFixed(2);
   const x=+((595-dw)/2).toFixed(2),y=+((842-dh)/2).toFixed(2);
   const pageId=3+3*i,contentId=pageId+1,imageId=pageId+2;
   start(pageId);push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+imageId+' 0 R >> '+(textLayers?'/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> ':'')+'>> /Contents '+contentId+' 0 R >>');end();
   let commands='q\n'+dw+' 0 0 '+dh+' '+x+' '+y+' cm\n/Im0 Do\nQ\n';
   // Marked content ActualText stores exact UTF-16BE independently of the visual font.
   // Invisible glyphs establish selection geometry; no model text becomes PDF commands.
   if(textLayers){const rows=textLayers[i];if(!Array.isArray(rows)||rows.length>1000)throw Error('Lớp văn bản PDF không hợp lệ.');for(const line of rows){
     if(!line||typeof line.text!=='string'||line.text.length>4096||![line.x,line.y,line.width,line.size,line.pageWidth,line.pageHeight].every(Number.isFinite)||line.pageWidth<=0||line.pageHeight<=0||line.size<=0||line.width<0)throw Error('Dòng PDF không hợp lệ.');
     if(!line.text)continue;const hex='FEFF'+Array.from({length:line.text.length},(_,n)=>line.text.charCodeAt(n).toString(16).padStart(4,'0')).join('');
     const count=Math.max(1,line.text.length),font=Math.max(1,line.size*dh/line.pageHeight),px=x+line.x*dw/line.pageWidth,py=y+dh-line.y*dh/line.pageHeight;
     const stretch=Math.max(1,Math.min(1000,100*line.width*dw/line.pageWidth/(count*font*0.667)));
     commands+='/Span << /ActualText <'+hex+'> >> BDC\nBT /F1 '+font.toFixed(4)+' Tf 3 Tr '+stretch.toFixed(4)+' Tz 1 0 0 1 '+px.toFixed(4)+' '+py.toFixed(4)+' Tm ('+'X'.repeat(count)+') Tj ET\nEMC\n';
   }}
   start(contentId);push('<< /Length '+pdfEncode.encode(commands).length+' >>\nstream\n'+commands+'endstream');end();
   const bytes=new Uint8Array(await jpg.arrayBuffer());
   start(imageId);push('<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n');push(bytes);push('\nendstream');end();
 }
 const xref=length;push('xref\n0 '+(num+1)+'\n0000000000 65535 f \n');
 for(let i=1;i<=num;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 push('trailer\n<< /Size '+(num+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
async function officeText(f){
 const parts=await unzip(f);
 const content=name=>parts.find(x=>x.name===name);
 const decode=p=>new TextDecoder().decode(p.bytes);
 const parse=p=>{const doc=new DOMParser().parseFromString(decode(p),'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Office XML không hợp lệ.');return doc;};
 const nodes=(node,local)=>[...node.getElementsByTagNameNS('*',local)];
 const suffix=ext(f.name);
 if(suffix==='docx'){
   const file=content('word/document.xml');if(!file)throw Error('DOCX thiếu word/document.xml');
   const xml=parse(file);const texts=nodes(xml,'p').map(p=>nodes(p,'t').map(x=>x.textContent).join('')).filter(Boolean);
   return {kind:'text',text:texts.join('\n')+'\n'};
 }
 if(suffix==='pptx'){
   const slides=parts.filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x.name)).sort((a,b)=>Number(a.name.match(/slide(\d+)/)[1])-Number(b.name.match(/slide(\d+)/)[1]));
   if(!slides.length)throw Error('PPTX không có slide XML.');
   return {kind:'text',text:slides.map((p,i)=>'Slide '+(i+1)+'\n'+nodes(parse(p),'t').map(x=>x.textContent).join('\n')).join('\n\n')+'\n'};
 }
 if(suffix==='xlsx'){
   const ws=content('xl/worksheets/sheet1.xml');if(!ws)throw Error('XLSX không có sheet1.xml.');
   const ss=content('xl/sharedStrings.xml');const strings=ss?nodes(parse(ss),'si').map(x=>nodes(x,'t').map(t=>t.textContent).join('')):[];
   const xml=parse(ws),rows=[];
   for(const row of nodes(xml,'row')){
     const arr=[];let next=0;
     for(const c of [...row.childNodes].filter(x=>x.nodeType===1&&x.localName==='c')){
       const ref=c.getAttribute('r')||'';const letters=ref.match(/^[A-Z]+/i)?.[0]?.toUpperCase()||'';
       const index=letters?[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1:next;
       if(index<0||index>10000)throw Error('Bảng tính có quá nhiều cột.');
       let v=nodes(c,'v')[0]?.textContent||'';
       if(c.getAttribute('t')==='s')v=strings[Number(v)]||'';
       else if(c.getAttribute('t')==='inlineStr')v=nodes(c,'t').map(t=>t.textContent).join('');
       arr[index]=v;next=index+1;
     }
     rows.push(Array.from({length:arr.length},(_,i)=>arr[i]??''));
   }
   return {kind:'table',rows};
 }
 throw Error('Định dạng Office không hỗ trợ.');
}
async function convertFile(f,target,quality,maxSide){
 const suffix=ext(f.name);const textSet=['txt','md','html','htm','json','csv','tsv','xml'];
 if(['docx','xlsx','pptx'].includes(suffix)){
   const data=await officeText(f);
   let result;
   if(data.kind==='table'){
     if(target==='csv'||target==='tsv')result=rowsCSV(data.rows,target==='csv'?',':'\t');
     else if(target==='json')result=rowsJSON(data.rows);
     else if(target==='txt'||target==='md')result=data.rows.map(r=>r.join('\t')).join('\n');
     else throw Error('XLSX chỉ trích xuất sang CSV, TSV, JSON, TXT, Markdown.');
   } else if(['txt','md'].includes(target))result=data.text;
   else if(target==='html')result='<!doctype html><html lang="vi"><head><meta charset="utf-8"></head><body><pre>'+xmlEsc(data.text)+'</pre></body></html>';
   else throw Error('DOCX/PPTX chỉ trích xuất văn bản sang TXT, Markdown hoặc HTML.');
   return textDownload(result,changeExt(f.name,target));
 }
 if(['png','jpeg','webp'].includes(target) && (f.type.startsWith('image/')||['svg','jpg','jpeg','png','webp','gif','bmp','avif'].includes(suffix))){
   return {name:changeExt(f.name,target==='jpeg'?'jpg':target),blob:await imageConvert(f,target,quality,maxSide)};
 }
 if(target==='wav' && (f.type.startsWith('audio/')||['mp3','m4a','wav','ogg','flac','aac','webm'].includes(suffix))){
   const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)throw Error('AudioContext không khả dụng.');
   const audio=new Ctx();try{const buffer=await audio.decodeAudioData(await f.arrayBuffer());const wav=encodeWav(buffer);return {name:changeExt(f.name,'wav'),blob:new Blob([wav],{type:'audio/wav'})};}finally{await audio.close();}
 }
 if(!textSet.includes(suffix))throw Error('Định dạng này cần bộ chuyển đổi server hoặc codec chuyên dụng.');
 const raw=await f.text();let result='',outTarget=target;
 if(['csv','tsv'].includes(suffix)&&['json','csv','tsv'].includes(target)){
   const rows=parseCSV(raw,suffix==='csv'?',':'\t');
   result=target==='json'?rowsJSON(rows):rowsCSV(rows,target==='csv'?',':'\t');
 } else if(suffix==='json'&&['csv','tsv','json'].includes(target)){
   const parsed=JSON.parse(raw);
   result=target==='json'?JSON.stringify(parsed,null,2)+'\n':rowsCSV(jsonRows(parsed),target==='csv'?',':'\t');
 } else if(['txt','md'].includes(suffix)&&['txt','md','html'].includes(target)){
   result=target==='html'?'<!doctype html>\n<html lang="vi"><head><meta charset="utf-8"></head><body><pre>'+xmlEsc(raw)+'</pre></body></html>':raw;
 } else if(['html','htm','xml'].includes(suffix)&&['txt','md'].includes(target)){
   const type=suffix==='xml'?'application/xml':'text/html';const doc=new DOMParser().parseFromString(raw,type);
   if(doc.querySelector('parsererror'))throw Error('XML không hợp lệ.');
   result=(doc.body?.textContent||doc.documentElement?.textContent||'').trim()+'\n';
 } else if(target==='txt'||target==='md'){
   result=raw;
 } else throw Error('Không hỗ trợ cặp chuyển đổi '+suffix.toUpperCase()+' → '+target.toUpperCase()+'.');
 if(target==='html')outTarget='html';
 return textDownload(result,changeExt(f.name,outTarget));
}
function encodeWav(buffer){
 const channels=Math.min(2,buffer.numberOfChannels),frames=buffer.length,sr=buffer.sampleRate;
 const out=new ArrayBuffer(44+frames*channels*2),dv=new DataView(out);let p=0;
 const put=s=>{for(const c of s)dv.setUint8(p++,c.charCodeAt(0));};
 put('RIFF');dv.setUint32(p,36+frames*channels*2,true);p+=4;put('WAVEfmt ');
 dv.setUint32(p,16,true);p+=4;dv.setUint16(p,1,true);p+=2;dv.setUint16(p,channels,true);p+=2;
 dv.setUint32(p,sr,true);p+=4;dv.setUint32(p,sr*channels*2,true);p+=4;
 dv.setUint16(p,channels*2,true);p+=2;dv.setUint16(p,16,true);p+=2;
 put('data');dv.setUint32(p,frames*channels*2,true);p+=4;
 const waves=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
 for(let i=0;i<frames;i++)for(let k=0;k<channels;k++){const s=Math.max(-1,Math.min(1,waves[k][i]));dv.setInt16(p,s<0?s*32768:s*32767,true);p+=2;}
 return out;
}
const dialogHTML = `<div id="arkFileToolsV1" class="aft-overlay" hidden><div class="aft-modal" role="dialog" aria-modal="true" aria-labelledby="aftTitle">
 <div class="aft-titlebar"><div><strong id="aftTitle">Nén & chuyển đổi tệp</strong><p>Xử lý cục bộ trong trình duyệt; chỉ gửi lên server khi bạn chọn rõ.</p></div><button type="button" class="aft-close" id="aftClose" aria-label="Đóng công cụ">×</button></div>
 <div class="aft-toolbar"><label>Chức năng<select id="aftAction"><option value="zip">Nén ZIP nhiều file</option><option value="gzip">Nén GZIP từng file</option><option value="unzip">Giải nén ZIP / GZIP</option><option value="image">Tối ưu ảnh</option><option value="convert">Chuyển đổi định dạng</option><option value="server">Chuyển đổi nâng cao (server)</option></select></label>
 <label id="aftTargetRow">Định dạng đích<select id="aftTarget"><optgroup label="Ảnh"><option value="png">PNG</option><option value="jpeg">JPG / JPEG</option><option value="webp">WebP</option><option value="pdf">PDF từ ảnh (nhiều trang)</option></optgroup><optgroup label="Âm thanh"><option value="wav">WAV (từ âm thanh trình duyệt đọc được)</option></optgroup><optgroup label="Dữ liệu"><option value="json">JSON</option><option value="csv">CSV</option><option value="tsv">TSV</option></optgroup><optgroup label="Văn bản"><option value="txt">TXT</option><option value="md">Markdown</option><option value="html">HTML</option></optgroup></select></label>
 <label id="aftQualityRow">Chất lượng ảnh <span id="aftQualityNum">80%</span><input id="aftQuality" type="range" min="20" max="100" value="80" /></label>
 <label id="aftDimensionRow">Cạnh dài tối đa (px; 0 = giữ gốc)<input id="aftDimension" type="number" min="0" step="1" value="0" /></label></div>
 <div class="aft-picker"><button type="button" id="aftChoose">Chọn tệp</button><button type="button" id="aftFolder">Thêm thư mục</button><button type="button" id="aftClear">Xóa danh sách</button><span id="aftSelected">Chưa chọn tệp</span></div>
 <input type="file" id="aftFiles" multiple hidden /><input type="file" id="aftFolderFiles" multiple webkitdirectory directory hidden />
 <div id="aftDrop" class="aft-drop" tabindex="0">Kéo thả tệp vào đây hoặc sử dụng nút Chọn tệp</div><div id="aftList" class="aft-list" aria-live="polite"></div>
 <div class="aft-footer"><div><p id="aftStatus" role="status">Sẵn sàng.</p><small id="aftSupport">ZIP/GZIP, PNG/JPG/WebP, ảnh→PDF, WAV, CSV/TSV/JSON, TXT/Markdown/HTML; DOCX/PPTX→văn bản, XLSX→bảng (không giữ định dạng). PDF, MP4, MP3 nâng cao cần engine.</small></div><button type="button" id="aftRun" class="aft-primary">Bắt đầu xử lý</button></div>
 </div></div>`;
function render(){
 const total=state.files.reduce((s,f)=>s+f.size,0);
 $('aftSelected').textContent=fmt(state.files.length)+' tệp · '+size(total);
 const area=$('aftList');area.replaceChildren();
 state.files.forEach((f,i)=>{const line=document.createElement('div');line.className='aft-file';const label=document.createElement('span');label.textContent=(f.webkitRelativePath||f.name)+' · '+size(f.size);const remove=document.createElement('button');remove.type='button';remove.textContent='Xóa';remove.addEventListener('click',()=>{state.files.splice(i,1);render();notice('Đã bỏ '+f.name+' khỏi danh sách.','info');});line.append(label,remove);area.append(line);});
 if(!state.files.length)area.textContent='Chưa có file trong danh sách.';
}
function add(files){
 const seen=new Set(state.files.map(f=>[f.name,f.size,f.lastModified,f.webkitRelativePath].join('|')));
 let count=0;for(const f of files){if(!(f instanceof File))continue;const sig=[f.name,f.size,f.lastModified,f.webkitRelativePath].join('|');if(!seen.has(sig)){seen.add(sig);state.files.push(f);count++;}}
 render();if(count)notice('Đã thêm '+count+' tệp.','info');
}
let lastAction='';
function updateAction(){const v=$('aftAction').value; if(v==='image'&&lastAction!=='image')$('aftTarget').value='webp';lastAction=v;const target=v==='convert'||v==='image';$('aftTargetRow').hidden=!target;$('aftQualityRow').hidden=!(v==='image'||(v==='convert'&&['jpeg','webp'].includes($('aftTarget').value)));$('aftDimensionRow').hidden=!(v==='image'||(v==='convert'&&['png','jpeg','webp','pdf'].includes($('aftTarget').value)));}
async function execute(){
 if(state.running)return;if(!state.files.length){notice('Hãy chọn ít nhất một tệp.','warn');return;}
 const mode=$('aftAction').value,target=$('aftTarget').value,quality=Number($('aftQuality').value)/100,dim=Math.max(0,Number($('aftDimension').value)||0);
 state.running=true;$('aftRun').disabled=true;busy('Đang xử lý '+fmt(state.files.length)+' tệp…');
 try{
   if(mode==='convert'&&target==='pdf'){
     if(!state.files.every(f=>f.type.startsWith('image/')||['png','jpg','jpeg','webp','gif','bmp','svg','avif'].includes(ext(f.name))))throw Error('Xuất PDF cục bộ chỉ hỗ trợ ảnh; PDF từ Office cần engine chuyên dụng.');
     const blob=await imagesToPDF(state.files,quality,dim);download(blob,'ark-images-'+new Date().toISOString().slice(0,10)+'.pdf');settled('Đã xuất PDF '+state.files.length+' trang · '+size(blob.size));
   } else if(mode==='zip'){
     const src=state.files.map(f=>({name:f.webkitRelativePath||f.name,blob:f}));const blob=await asyncZip(src);
     download(blob,'ark-files-'+new Date().toISOString().slice(0,10)+'.zip');
     settled('Đã tạo ZIP '+size(blob.size)+' từ '+size(state.files.reduce((n,f)=>n+f.size,0))+'.');
   } else if(mode==='server'){
     // Do not transmit user data without a working, explicitly configured backend.
     const r=await fetch('/api/file-tools/capabilities',{credentials:'same-origin',cache:'no-store'}).catch(()=>null);
     if(!r?.ok)throw Error('Chưa có engine chuyển đổi server. Cần cài sandbox cho PDF/Office/Video/MP3. Không tệp nào được tải lên.');
     const cap=await r.json();if(!cap?.available)throw Error('Engine server chưa sẵn sàng.');
     throw Error('Chuyển đổi server cần giao diện xác nhận gửi tệp riêng. Phiên bản này không tự tải dữ liệu cá nhân lên máy chủ.');
   } else {
     const outputs=[],failed=[];
     for(const f of state.files){
       $('aftStatus').textContent='Đang xử lý: '+f.name;
       try{
         if(mode==='gzip')outputs.push({name:safeName(f.name)+'.gz',blob:new Blob([await deflate(await f.arrayBuffer(),'gzip')],{type:'application/gzip'})});
         else if(mode==='unzip'){
           if(ext(f.name)==='gz'){
             const out=await inflate(await f.arrayBuffer(),'gzip');outputs.push({name:safeName(f.name.replace(/\.gz$/i,'')),bytes:out});
           } else if(ext(f.name)==='zip')outputs.push(...await unzip(f));
           else throw Error('Chỉ hỗ trợ ZIP và GZIP.');
         } else if(mode==='image'){
           const to=['png','jpeg','webp'].includes(target)?target:'webp';
           outputs.push({name:changeExt(f.name,to==='jpeg'?'jpg':to),blob:await imageConvert(f,to,quality,dim)});
         } else if(mode==='convert')outputs.push(await convertFile(f,target,quality,dim));
       }catch(e){failed.push(f.name+': '+String(e?.message||e));}
     }
     if(!outputs.length)throw Error(failed.slice(0,3).join('; ')||'Không có tệp nào chuyển đổi được.');
     if(outputs.length===1){const x=outputs[0];download(x.blob||x.bytes,x.name);}
     else download(await asyncZip(outputs),'ark-converted-'+new Date().toISOString().slice(0,10)+'.zip');
     if(failed.length){settled('Đã xử lý '+outputs.length+' tệp, lỗi '+failed.length+' tệp. Xem chi tiết.',false);$('aftSupport').textContent=failed.slice(0,5).join(' | ');}
     else settled('Hoàn thành '+outputs.length+' tệp. Đã yêu cầu trình duyệt tải kết quả.');
   }
 }catch(e){settled('Không xử lý được: '+String(e.message||e),false);}
 finally{state.running=false;$('aftRun').disabled=false;}
}
const NOTEBOOK_ICONS={
 nbNewProject:'<path d="M3 7h18v13H3zM7 7V4h6M12 11v6m-3-3h6"/>',
 nbRenameProject:'<path d="m5 19 4-.6L19 8a2 2 0 0 0-3-3L6 15z"/>',
 nbDeleteProject:'<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>',
 nbNewFolder:'<path d="M3 7h7l2 2h9v11H3zM12 13v5m-2.5-2.5h5"/>',
 nbNewFile:'<path d="M5 3h10l4 4v14H5zM14 3v5h5M12 12v6m-3-3h6"/>',
 nbAddCell:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4"/>',
 nbUpload:'<path d="M12 17V4m-5 5 5-5 5 5M4 18v3h16v-3"/>',
 nbUploadDir:'<path d="M3 9V5h7l2 3h9v12H3zM12 17v-7m-3 3 3-3 3 3"/>',
 nbExportProject:'<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
 nbExportAll:'<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
 nbExportIpynb:'<path d="M6 3h9l4 4v14H6zM14 3v5h5m-9 4 3 3 3-3"/>',
 nbCloseWorkspace:'<path d="M9 4H4v16h5m4-12 4 4-4 4m-7-4h11"/>',
 nbRun:'<path d="m8 5 11 7-11 7z"/>',
 nbRunAll:'<path d="m4 5 9 7-9 7zM15 5v14m4-14v14"/>',
 nbCheck:'<path d="m4 12 5 5L20 6"/>',
 nbStop:'<rect x="5" y="5" width="14" height="14" rx="2"/>',
 nbSave:'<path d="M4 4h13l3 3v13H4zM8 4v6h8V4m-8 16v-7h8v7"/>',
 nbDownloadFile:'<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
 nbRemove:'<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>'
};
function decorateNotebook(){
 const nb=$('arkNotebookV2');if(!nb)return;
 for(const [id,shape] of Object.entries(NOTEBOOK_ICONS)){
   const button=$(id);if(!button||!nb.contains(button)||button.querySelector('.ark-nb-icon'))continue;
   const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
   node.setAttribute('class','ark-nb-icon');node.setAttribute('viewBox','0 0 24 24');
   node.setAttribute('fill','none');node.setAttribute('stroke','currentColor');
   node.setAttribute('stroke-width','1.8');node.setAttribute('stroke-linecap','round');node.setAttribute('stroke-linejoin','round');
   node.setAttribute('aria-hidden','true');node.innerHTML=shape;
   const text=[...button.childNodes].find(x=>x.nodeType===Node.TEXT_NODE);
   if(text)text.textContent=text.textContent.replace(/^\s*[+↑↓▶■]\s*/, '');
   button.insertBefore(node,button.firstChild);
 }
}
function mount(){
 if($('arkFileToolsV1'))return;
 document.body.insertAdjacentHTML('beforeend',dialogHTML);
 const root=$('arkFileToolsV1');
 function close(){if(state.running){notice('Đang xử lý tệp, hãy đợi hoàn thành.','warn');return;}root.hidden=true;state.open=false;urlClean();}
 function open(){root.hidden=false;state.open=true;$('aftChoose').focus();}
 $('aftClose').onclick=close;
 root.addEventListener('click',e=>{if(e.target===root)close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.open){e.preventDefault();close();}});
 $('aftFiles').onchange=e=>{add([...e.target.files]);e.target.value='';};
 $('aftFolderFiles').onchange=e=>{add([...e.target.files]);e.target.value='';};
 $('aftChoose').onclick=()=>$('aftFiles').click();$('aftFolder').onclick=()=>$('aftFolderFiles').click();
 $('aftClear').onclick=()=>{state.files=[];render();notice('Đã xóa danh sách tệp đã chọn.','info');};
 $('aftAction').onchange=updateAction;$('aftTarget').onchange=updateAction;
 $('aftQuality').oninput=()=>$('aftQualityNum').textContent=$('aftQuality').value+'%';
 $('aftRun').onclick=execute;
 const drop=$('aftDrop');drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag');});drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
 drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');add([...e.dataTransfer.files]);});
 drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('aftChoose').click();}});
 const button=$('arkFileToolsOpen');if(button)button.addEventListener('click',open);
 updateAction();render();decorateNotebook();
 const nb=$('arkNotebookV2');if(nb){let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;decorateNotebook();});}).observe(nb,{subtree:true,childList:true});}
 window.ARKFileToolsV1=Object.freeze({open,close,addFiles:add,imagesToPDF,officeText,version:'ARK_FILE_TOOLS_V1'});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
