// Tests Node: parser/bridge thực và DuckDB-Wasm thật qua binding Node; không phải browser E2E.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {parseDataText,checkDataset,readOnlyQuery} from '../js/ark-data-worker-core-v74.js';
import {stats} from '../js/ark-data-core-v69.js';
import {splitMarkdown} from '../js/ark-data-services-v74.js';
import {boundedBytes,serviceConfig,dataService,prepareDataForm,MAX_DATA_UPLOAD} from '../lib/ark-data-service-v74.js';
const checks=[];
async function test(name,fn){await fn();checks.push(name);console.log('PASS',name)}
await test('CSV/TSV/JSONL parse và thống kê tiếng Việt',()=>{
 const d=parseDataText('\ufeffnhóm,giá\n"A, B",10\nC,20\n','csv',',');assert.deepEqual(d.headers,['nhóm','giá']);assert.equal(d.rows[0][0],'A, B');assert.equal(stats(d)[1].sum,30);
 assert.deepEqual(parseDataText('tên\tgiá\nA\t3','tsv').rows,[['A','3']]);
 assert.deepEqual(parseDataText('{"x":1}\n{"x":2}','jsonl').rows,[['1'],['2']]);
});
await test('Parser từ chối dữ liệu sai/vượt giới hạn',()=>{
 assert.throws(()=>parseDataText('x\n"open','csv'));assert.throws(()=>parseDataText('x\n1','csv','|'));
 assert.throws(()=>parseDataText('x'.repeat(12000001),'csv'));assert.throws(()=>checkDataset({headers:['a'],rows:Array(100001).fill(['1'])}));
 assert.throws(()=>checkDataset({headers:['a'],rows:[['1','2']]}));
});
await test('SQL SELECT/WITH: giữ chuỗi, chặn nhiều lệnh/ghi',()=>{
 for(const q of ['SELECT * FROM data;','WITH x AS (SELECT 1) SELECT * FROM x',"SELECT ';DROP TABLE x' AS value",'/* chú thích */ SELECT "drop" FROM data'])assert.equal(typeof readOnlyQuery(q),'string');
 for(const q of ['DROP TABLE data','SELECT 1; SELECT 2','WITH x AS (DELETE FROM data RETURNING *) SELECT * FROM x','SELECT 1; --ok\nDROP TABLE data','SELECT \'open','SELECT 1 /*open'])assert.throws(()=>readOnlyQuery(q));
});
await test('Markdown chia file giữ nguyên dấu và emoji',()=>{
 const text=('Dòng tiếng Việt 😀\n').repeat(9000),parts=splitMarkdown(text);
 assert.ok(parts.length>1);assert.equal(parts.join(''),text);assert.ok(parts.every(x=>x.length<=58000));
 assert.throws(()=>splitMarkdown(' '));assert.throws(()=>splitMarkdown('a'.repeat(1000001)));
});
await test('Bridge mặc định tắt và không lộ token',async()=>{
 assert.equal(serviceConfig({}),null);assert.equal((await dataService({},'health')).configured,false);
 await assert.rejects(()=>dataService({},'analyze'),e=>e.status===503);
 assert.throws(()=>serviceConfig({ARK74_DATA_SERVICE_URL:'http://example.test',ARK74_DATA_SERVICE_TOKEN:'t'.repeat(32)}));
 const result=await dataService({ARK74_DATA_SERVICE_URL:'https://data.example.test/base',ARK74_DATA_SERVICE_TOKEN:'fixture-token-not-real-'.repeat(3)},'health',null,async(url,options)=>{
  assert.equal(url,'https://data.example.test/base/health');assert.equal(options.redirect,'error');assert.ok(options.headers.authorization.startsWith('Bearer '));return Response.json({polars:true,docling:false});
 });assert.deepEqual(result,{polars:true,docling:false,configured:true});assert.equal(JSON.stringify(result).includes('fixture-token'),false);
});
await test('Bridge giới hạn streaming và xử lý lỗi upstream',async()=>{
 await assert.rejects(()=>boundedBytes(new Response('12345').body,4),e=>e.status===413);
 const env={ARK74_DATA_SERVICE_URL:'https://data.example.test',ARK74_DATA_SERVICE_TOKEN:'t'.repeat(32)};
 await assert.rejects(()=>dataService(env,'health',null,async()=>new Response('oops')),e=>e.status===502);
 await assert.rejects(()=>dataService(env,'health',null,async()=>Response.json({error:'Service bận.'},{status:429})),e=>e.status===429);
});
function upload(overrides={}){const form=new FormData();form.set('action','analyze');form.set('confirm','true');form.set('file',new File(['a,b\n1,2'],'a.csv'));for(const [k,v]of Object.entries(overrides))form.set(k,v);return new Request('https://ark.test/api/ark-data-v74',{method:'POST',body:form})}
await test('Multipart đúng file/confirm/allowlist và bỏ trường lạ',async()=>{
 const scan=await prepareDataForm(upload({action:'document',file:new File(['fixture'],'scan.png'),ocr:'true'}));assert.equal(scan.form.get('ocr'),'true');
 await assert.rejects(()=>prepareDataForm(upload({action:'document',file:new File(['fixture'],'scan.pdf'),ocr:'yes'})));
 const prepared=await prepareDataForm(upload({group_by:'a',upstream:'https://evil.invalid'}));assert.equal(prepared.action,'analyze');assert.equal(prepared.form.get('group_by'),'a');assert.equal(prepared.form.has('upstream'),false);
 await assert.rejects(()=>prepareDataForm(upload({confirm:'false'})),e=>e.status===403);
 await assert.rejects(()=>prepareDataForm(upload({file:new File(['echo nope'],'x.sh')})));
 await assert.rejects(()=>prepareDataForm(upload({file:new File([new Uint8Array(MAX_DATA_UPLOAD+1)],'large.csv')})),e=>e.status===413);
});
await test('Parquet ZSTD qua API Blob browser thật',async()=>{
 const require=createRequire(new URL('../ark66-worker/package.json',import.meta.url));
 const {parquetReadObjects,asyncBufferFromBlob}=await import(pathToFileURL(require.resolve('hyparquet')).href);
 const {compressors}=await import(pathToFileURL(require.resolve('hyparquet-compressors')).href);
 const fixture=Buffer.from('UEFSMRUEFRQVJkwVBBUAAAAotS/9IApRAAABAAAAQQEAAABCFQAVEhUkLBUGFRAVBhUGHDYAKAFCGAFBAAAAKLUv/SAJSQAAAgAAAAYBAQMEFQwZNQAGEBkYBG5ob20VDBYGFnYWmgEmSCYIHDYAKAFCGAFBAEwWBgAAFQQVMBU6TBUGFQAAACi1L/0gGKUAAGAFAAoAFAAAAAAAAAACAGDgAWABFQAVFBUmLBUGFRAVBhUGHDYAKAgUAAAAAAAAABgIBQAAAAAAAAAAAAAotS/9IApRAAACAAAABgECAwkAFQQZNQAGEBkYA2dpYRUMFgYWsAEWzAEmygIm9gEcNgAoCBQAAAAAAAAAGAgFAAAAAAAAAAAAGRECGRgBQRkYAUIVABkWAAAZEQIZGAgFAAAAAAAAABkYCBQAAAAAAAAAFQAZFgAAGRwWSBVaFgAAABkcFsoCFXgWAAAAFQIZPEgEcm9vdBUEABUMJQIYBG5ob20lAEwcAAAAFQQlAhgDZ2lhABYGGRwZLCbiARwVDBk1AAYQGRgEbmhvbRUMFgYWdhaaASZIJggcNgAoAUIYAUEATBYGAAAWjgUVFBauBBUiACaWBBwVBBk1AAYQGRgDZ2lhFQwWBhawARbMASbKAib2ARw2ACgIFAAAAAAAAAAYCAUAAAAAAAAAAAAWogUVFhbQBBU+ABamAhYGJggW5gIUAAAZHBgMQVJST1c6c2NoZW1hGOgBLy8vLy82VUFBQUFFQUFBQTh2Ly8veFFBQUFBRUFBRUFBQUFLQUFzQUNBQUtBQVFBK1AvLy93d0FBQUFJQUFnQUFBQUVBQUlBQUFBOEFBQUFCQUFBQUxqLy8vOG9BQUFBRUFBQUFBZ0FBQUFCQWdBQUFBQUFBUFQvLy85QUFBQUFBUUFBQUFnQUNRQUVBQWdBQXdBQUFHZHBZUURzLy8vL0xBQUFBQ0FBQUFBWUFBQUFBUlFBQUJBQUVnQUVBQkFBRVFBSUFBQUFEQUFBQUFBQS9QLy8vd1FBQkFBRUFBQUFibWh2YlFBPQAYTlBvbGFycyAocHl0aG9uKSB2ZXJzaW9uIDIuMi4wIChidWlsZCAwOGIyODE0Y2U2Mzg2YzBlZmUwZmVhNTEyOTEyMzUzZjQyYThiN2I2KRksHAAAHAAAAA4CAABQQVIx','base64');
 const rows=await parquetReadObjects({file:asyncBufferFromBlob(new Blob([fixture])),compressors,rowEnd:100001});
 assert.deepEqual(rows.map(row=>[row.nhom,Number(row.gia)]),[['A',10],['A',20],['B',5]]);
});
await test('DuckDB-Wasm thật: Arrow, SUM/GROUP BY, CTE, external access tắt',async()=>{
 const require=createRequire(new URL('../ark66-worker/package.json',import.meta.url));
 const duck=require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs'),arrow=require('apache-arrow');
 const db=await duck.createDuckDB({eh:{mainModule:require.resolve('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm')},mvp:{mainModule:require.resolve('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm')}},new duck.VoidLogger(),duck.NODE_RUNTIME);
 await db.instantiate();const conn=db.connect();
 try{
  for(const q of ['SET autoinstall_known_extensions=false','SET autoload_known_extensions=false','SET enable_external_access=false',"SET memory_limit='256MB'",'SET threads=1'])conn.query(q);
  conn.insertArrowTable(arrow.tableFromArrays({nhóm:['A','A','B'],giá:[10,20,5]}),{name:'data',create:true});
  const q=readOnlyQuery('SELECT "nhóm",sum("giá") AS total FROM data GROUP BY "nhóm" ORDER BY "nhóm"');
  assert.deepEqual(conn.query('SELECT * FROM ('+q+') AS ark_result LIMIT 100001').toArray().map(x=>x.toJSON()),[{'nhóm':'A',total:30},{'nhóm':'B',total:5}]);
  assert.equal(conn.query("SELECT current_setting('enable_external_access') AS enabled").get(0).enabled,false);
  assert.equal(conn.query('WITH x AS (SELECT * FROM data) SELECT count(*) AS n FROM x').get(0).n,3n);
  assert.throws(()=>conn.query("SELECT * FROM read_csv('https://example.invalid/never-fetch.csv')"));
  assert.equal(conn.query('SELECT count(*) AS n FROM data WHERE "giá">10').get(0).n,1n);
 }finally{conn.close();}
});
console.log(`OK ${checks.length}/${checks.length} nhóm kiểm tra V74. Browser/Docling model không chạy trong suite Node.`);
