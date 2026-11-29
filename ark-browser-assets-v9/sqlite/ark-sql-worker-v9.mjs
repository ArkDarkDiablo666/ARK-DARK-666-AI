import sqlite3InitModule from './index.mjs';
let sqlite=null;
self.onmessage=async e=>{const {id,files,entry,check}=e.data;
 try{if(!sqlite)sqlite=await sqlite3InitModule({locateFile:f=>'/ark-browser-assets-v9/sqlite/'+f});
 const db=new sqlite.oo1.DB('/ark-v9.sqlite','ct');try{
 const script=files[entry];if(typeof script!=='string')throw Error('Chưa chọn file SQL');
 if(check){db.exec('EXPLAIN '+script.replace(/;+\s*$/,''));self.postMessage({id,ok:true,output:'SQL đã được phân tích bằng SQLite EXPLAIN (chỉ câu lệnh được hỗ trợ)'});return;}
 const rows=[];db.exec({sql:script,rowMode:'object',callback:r=>{if(rows.length<150)rows.push(r);}});
 self.postMessage({id,ok:true,output:rows.length?JSON.stringify(rows,null,2):'Đã thực thi SQL. Không có dòng kết quả.'});
 }finally{db.close();}
 }catch(err){self.postMessage({id,ok:false,error:String(err?.stack||err)});}}
