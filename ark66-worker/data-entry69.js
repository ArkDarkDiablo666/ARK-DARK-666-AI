import * as XLSX from 'xlsx';
import initSqlJs from 'sql.js';
import {parquetReadObjects, asyncBufferFromBlob} from 'hyparquet';
import {compressors} from 'hyparquet-compressors';
import * as duckdb from '@duckdb/duckdb-wasm';
import {tableFromArrays} from 'apache-arrow';
import {normalize, records, num, stats, regression, safeCSV} from '../js/ark-data-core-v69.js';
import {parseDataText, readOnlyQuery, checkDataset} from '../js/ark-data-worker-core-v74.js';

// Parse, thống kê, OLS và SQL ở Worker; giao diện chỉ giữ dữ liệu để vẽ/xem trước.
const MAX_BYTES = 50 * 1024 * 1024, MAX_ROWS = 100000;
let book = null, sqlite = null, SQL = null, current = null, analysis = null;
let duck = null, duckWorker = null, duckReady = null, duckTable = null;
const sql = async () => SQL ??= await initSqlJs({locateFile:n => '/vendor/ark69/' + n});
function useDataset(dataset, extras = {}) {
  current = checkDataset(dataset); analysis = stats(current);
  return {dataset:current, summary:analysis, ...extras};
}
function sheet(name) {
  if (!book || !book.Sheets[name]) throw Error('Sheet không tồn tại.');
  return normalize(XLSX.utils.sheet_to_json(book.Sheets[name], {header:1, defval:'', raw:true, blankrows:false}));
}
function clearSource() {
  book = null; sqlite?.close(); sqlite = null; current = null; analysis = null; duckTable = null;
}
async function wasmURL(path) {
  if (!('DecompressionStream' in self)) throw Error('Trình duyệt cần hỗ trợ DecompressionStream để tải DuckDB. Hãy cập nhật trình duyệt.');
  const response = await fetch(path, {credentials:'same-origin'});
  if (!response.ok || !response.body) throw Error('Thiếu WASM DuckDB. Admin cần chạy npm run build:v74 và deploy lại assets.');
  // Giải nén tại đây để mỗi asset dưới giới hạn upload của Cloudflare Pages.
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (bytes.byteLength > 100 * 1024 * 1024) throw Error('WASM DuckDB vượt giới hạn.');
  return URL.createObjectURL(new Blob([bytes], {type:'application/wasm'}));
}
async function initDuck() {
  if (duck) return duck;
  if (duckReady) return duckReady;
  duckReady = (async () => {
    const bundles = {
      mvp:{mainModule:'/vendor/ark74/duckdb-mvp.wasm.gz', mainWorker:'/vendor/ark74/duckdb-browser-mvp.worker.js'},
      eh:{mainModule:'/vendor/ark74/duckdb-eh.wasm.gz', mainWorker:'/vendor/ark74/duckdb-browser-eh.worker.js'}
    };
    const bundle = await duckdb.selectBundle(bundles), url = await wasmURL(bundle.mainModule);
    let instance;
    try {
      duckWorker = new Worker(bundle.mainWorker);
      instance = new duckdb.AsyncDuckDB({log(){}}, duckWorker);
      await instance.instantiate(url);
      const conn = await instance.connect();
      try {
        await conn.query('SET autoinstall_known_extensions = false');
        await conn.query('SET autoload_known_extensions = false');
        await conn.query('SET enable_external_access = false');
        await conn.query("SET memory_limit = '256MB'");
        await conn.query('SET threads = 1');
      } finally {await conn.close();}
      duck = instance; return instance;
    } catch (error) {
      try {await instance?.terminate();} catch {}
      duckWorker?.terminate(); duckWorker = null; duckReady = null;
      throw Error('Không khởi tạo được DuckDB: ' + String(error.message || error));
    } finally {URL.revokeObjectURL(url);}
  })();
  try {return await duckReady;} catch (error) {duckReady = null; throw error;}
}
async function duckQuery(query) {
  if (!current) throw Error('Nạp bảng dữ liệu trước.');
  const engine = await initDuck(), conn = await engine.connect();
  try {
    if (duckTable !== current) {
      await conn.query('DROP TABLE IF EXISTS data');
      const columns = Object.create(null);
      for (const [index, name] of current.headers.entries()) {
        const cells = current.rows.map(row => row[index]);
        // Giữ số nguyên dài dưới dạng chữ để không làm mất chữ số mã/số tài khoản.
        const numeric = analysis[index].numeric && cells.every(v => v === '' || !/^[+-]?\d+$/.test(v) || Number.isSafeInteger(Number(v)));
        columns[name] = numeric ? cells.map(v => v.trim() === '' ? null : num(v)) : cells;
      }
      await conn.insertArrowTable(tableFromArrays(columns), {name:'data', create:true});
      duckTable = current;
    }
    const result = await conn.query('SELECT * FROM (' + query + ') AS ark_result LIMIT ' + (MAX_ROWS + 1));
    if (result.numRows > MAX_ROWS) throw Error('Kết quả vượt 100.000 dòng. Hãy thêm LIMIT hoặc lọc dữ liệu.');
    const headers = result.schema.fields.map(field => field.name);
    const vectors = headers.map((_,index) => result.getChildAt(index));
    const rows = Array.from({length:result.numRows},(_,index) => vectors.map(vector => vector.get(index)));
    return useDataset(rows.length ? normalize([headers, ...rows]) : {headers, rows:[]}, {engine:'DuckDB-Wasm'});
  } finally {await conn.close();}
}
function sqliteQuery(query) {
  sqlite.run('PRAGMA query_only=ON');
  const stmt = sqlite.prepare(query);
  try {
    const headers = stmt.getColumnNames(), rows = [];
    while (stmt.step()) {
      if (rows.length >= MAX_ROWS) throw Error('Kết quả vượt 100.000 dòng.');
      rows.push(stmt.get());
    }
    return useDataset(rows.length ? normalize([headers, ...rows]) : {headers, rows:[]}, {engine:'SQLite WASM'});
  } finally {stmt.free();}
}
async function handle(b) {
  if (b.op === 'load') {
    const file = b.file, ext = String(file?.name || '').split('.').pop().toLowerCase();
    if (!file || file.size > MAX_BYTES) throw Error('Tối đa 50 MB/file trong trình duyệt.');
    clearSource();
    if (['csv','tsv','json','jsonl','ndjson'].includes(ext)) return useDataset(parseDataText(await file.text(), ext, b.separator));
    if (['xlsx','xls','ods'].includes(ext)) {
      book = XLSX.read(await file.arrayBuffer(), {type:'array', sheetRows:100002, cellFormula:false});
      return useDataset(sheet(book.SheetNames[0]), {sheets:book.SheetNames});
    }
    if (ext === 'parquet') return useDataset(records(await parquetReadObjects({file:asyncBufferFromBlob(file), rowEnd:100001, compressors})));
    if (['sqlite','sqlite3','db'].includes(ext)) {
      const lib = await sql(); sqlite = new lib.Database(new Uint8Array(await file.arrayBuffer()));
      return {tables:(sqlite.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0]?.values || []).flat()};
    }
    throw Error('Định dạng file chưa được hỗ trợ.');
  }
  if (b.op === 'text') {clearSource(); return useDataset(parseDataText(b.text, b.format, b.separator));}
  if (b.op === 'dataset') {const dataset=checkDataset(b.dataset);clearSource();return useDataset(dataset);}
  if (b.op === 'sheet') return useDataset(sheet(b.name));
  if (b.op === 'sql') {const query = readOnlyQuery(b.query); return sqlite ? sqliteQuery(query) : duckQuery(query);}
  if (!current) throw Error('Nạp dữ liệu trước.');
  if (b.op === 'csv') return {csv:safeCSV(current)};
  if (b.op === 'json') {
    const numeric = analysis.map((column,index) => column.numeric && current.rows.every(row => !/^[+-]?\d+$/.test(row[index]) || Number.isSafeInteger(Number(row[index]))));
    return {json:JSON.stringify(current.rows.map(row => Object.fromEntries(current.headers.map((name,index) => [name,numeric[index]?(row[index].trim()===''?null:num(row[index])):row[index]]))))};
  }
  if (b.op === 'regression') {
    const x = Number(b.x), y = Number(b.y);
    if (![x,y].every(n => Number.isInteger(n) && n >= 0 && n < current.headers.length)) throw Error('Chọn cột X/Y hợp lệ.');
    const {pairs, ...fit} = regression(current.rows, x, y); return fit;
  }
  throw Error('Action không hợp lệ.');
}
// Xếp hàng để các thao tác không sửa cùng database trong khi query đang chờ.
let queue = Promise.resolve();
self.onmessage = ({data:b}) => {
  queue = queue.then(async () => {
    try {postMessage({id:b.id, result:await handle(b)});}
    catch (error) {postMessage({id:b.id, error:String(error.message || error)});}
  });
};
