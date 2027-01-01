// Node VM với bộ sanitize thật; không gọi provider hay giả lập kiểm thử trình duyệt.
// Chạy: node scripts/chat_media_source_v75_test.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
let network=0;
const sandbox={TextEncoder,TextDecoder,URL,Blob,Map,Set,WeakMap,Uint8Array,DataView,
  document:{readyState:'loading',getElementById:()=>null,addEventListener(){}},
  window:{addEventListener(){}},fetch(){network++;throw Error('Không được gọi mạng.');},console};
vm.createContext(sandbox);
for(const name of ['ark-file-export-v64.js','chat-artifacts.js','chat-images.js','chat-media-source-v75.js'])
  vm.runInContext(await readFile(resolve(root,'js',name),'utf8'),sandbox,{filename:name});
const M=sandbox.window.ARKChatMediaSource,tests=[];
const test=(name,fn)=>tests.push({name,fn});
const user=text=>({role:'user',text});
const assistant=(text,more={})=>({role:'assistant',text,model:'text-model',...more});
const brief='Viết bài marketing tiếng Việt cho Bado Retail. Giữ tên thương hiệu, không dùng logo giả; ảnh màu xanh dương và trắng, tỷ lệ 16:9.';
const article='# Bado Retail — quản lý gọn gàng, bán hàng hiệu quả\n\nMỗi sản phẩm đều có mã riêng, giá bán và số lượng tồn kho rõ ràng. Bado Retail giúp đội ngũ theo dõi dữ liệu trên cùng một màn hình, giảm thời gian đối chiếu thủ công để tập trung chăm sóc khách hàng.\n\n## Nhìn rõ tình hình kinh doanh\n\nBiểu đồ doanh thu giúp chủ cửa hàng nhìn lại kết quả theo từng giai đoạn. Hãy bắt đầu từ danh mục đang sử dụng, kiểm tra số liệu thực tế và xây dựng quy trình phù hợp với cửa hàng của bạn.\n\nLiên hệ Bado Retail để được tư vấn giải pháp phù hợp.';
const promptList='Dưới đây là 2 prompt tạo ảnh để bạn dùng trong công cụ bên ngoài:\n\n## Prompt 1: Bado Retail\nModern technology marketing, a laptop on a desk with a Vietnamese retail dashboard.\n\n## Prompt 2: Sản phẩm\nA blue and white dashboard with products, stock quantity and a revenue chart.';
const refusal='Trong khung chat hiện tại, mình không có công cụ tạo ảnh trực tiếp. Tuy nhiên, mình có thể viết prompt để bạn dùng với Midjourney hoặc thiết kế một trang HTML thay cho ảnh.\n\n## Prompt 1\nProfessional SaaS marketing image for Bado Retail, modern blue and white dashboard.';
const htmlAlternative='Mình không thể tạo hoặc đính kèm ảnh thực trong phiên này. Mình có thể dựng bằng HTML để bạn chụp màn hình:\n\n```html\n<!doctype html><html><body><h1>Bado Retail</h1></body></html>\n```';
const screenshot='1. Viết prompt tạo ảnh hoàn chỉnh cho từng hình bằng Midjourney, DALL·E, Gemini hoặc công cụ khác.\n\n2. Tạo một trang HTML có hình minh họa dạng SVG/CSS, có thể xem ngay trong trình duyệt nhưng không phải ảnh chụp giao diện thật của Bado.\n\nNếu muốn ảnh quảng bá đúng thương hiệu Bado, bạn có thể dùng các prompt sau:\n\n### Prompt ảnh giao diện quản lý sản phẩm\nLaptop with a Vietnamese retail dashboard, blue and white.\n\n### Prompt ảnh quét mã vạch\nA hand scanning a barcode at the counter.\n\n### Prompt ảnh quản lý tồn kho\nA stock management dashboard.\n\n### Prompt ảnh quản lý chuỗi cửa hàng\nMultiple store branches and centralized management.\n\n### Prompt ảnh bán hàng đa kênh\nA shop with online orders and a computer.';
const image=id=>({kind:'image',id,name:`${id}.png`,mime:'image/png',model:'image-model',storageKey:`ark_chat_image_${id}`,storage:'indexeddb',prompt:'Bado Retail'});

test('Giữ nguyên bài, dấu tiếng Việt, model và brief gốc',()=>{
  const result=M.findArticle([user(brief),assistant(article)]);
  assert.equal(result.text,article);assert.equal(result.sourcePrompt,brief);assert.equal(result.model,'text-model');
  assert.deepEqual(Array.from(result.artifacts),[]);
});
test('Tìm lại bài cũ qua các câu prompt, từ chối và HTML',()=>{
  const history=[user(brief),assistant(article),user('Thêm ảnh'),assistant(refusal),user('Tạo ảnh thật'),assistant(promptList),user('Chèn vào bài'),assistant(htmlAlternative),user('Chèn ảnh thật'),assistant(screenshot)];
  const result=M.findArticle(history);assert.equal(result.text,article);assert.equal(result.sourcePrompt,brief);
});
test('Nhận diện đúng các câu đã đọc trong ảnh chụp lỗi V75',()=>{
  assert.equal(M.isOffTaskArticle(screenshot),true);
  assert.equal(M.findArticle([user(brief),assistant(screenshot)]),null);
});
test('Không có bài thật thì không dựng lại bài tưởng tượng',()=>{
  for(const text of [promptList,refusal,htmlAlternative]) assert.equal(M.findArticle([user(brief),assistant(text)]),null,text);
});
test('Lấy bản bài sửa gần nhất và đúng yêu cầu của bản đó',()=>{
  const revised=article.replace('quản lý gọn gàng','quản lý rõ ràng'),prompt='Viết lại bài trên, đổi cách diễn đạt nhưng giữ Bado Retail';
  const result=M.findArticle([user(brief),assistant(article),user(prompt),assistant(revised)]);
  assert.equal(result.text,revised);assert.equal(result.sourcePrompt,prompt);
});
test('Giữ caption ngắn thật; bỏ lời xác nhận',()=>{
  const caption='Bado Retail — quản lý gọn gàng, bán hàng hiệu quả. Cùng cửa hàng của bạn tiến bước mỗi ngày!';
  const history=[user('Viết caption Facebook cho Bado Retail'),assistant(caption),user('Chèn ảnh'),assistant('Đã tạo 1 ảnh theo yêu cầu.')];
  assert.equal(M.findArticle(history).text,caption);
  assert.equal(M.findArticle([user('Viết caption'),assistant('Đã chuẩn bị nội dung để xuất file. Dùng nút tải bên dưới.')]),null);
  assert.equal(M.findArticle([user(brief),assistant(article),assistant('Đã tạo 1 ảnh theo yêu cầu.\n\n> Phần ảnh chưa hoàn tất: '+('Gateway không khả dụng. '.repeat(30)))]).text,article);
});
test('Không nhận code-only, HTML thuần, lỗi hoặc xác nhận làm bài',()=>{
  const code='const example = '+JSON.stringify(article)+';';
  for(const text of ['OK','Không có trả lời: gateway hết hạn','Chưa tạo được ảnh.','```js\n'+code+'\n```','```\n'+code+'\n```','~~~python\nprint('+JSON.stringify(article)+')\n~~~','<!doctype html><html><body>'+article+'</body></html>'])
    assert.equal(M.findArticle([user(brief),assistant(text)]),null,text.slice(0,90));
});
test('Bài trong khối Markdown giữ nguyên cả dấu hàng',()=>{
  const text='```markdown\n'+article+'\n```';assert.equal(M.findArticle([user(brief),assistant(text)]).text,text);
});
test('Không bỏ bài thật nói về prompt hoặc có brief ở cuối',()=>{
  const aboutPrompts='# Cách viết prompt rõ ràng\n\nPrompt là bản mô tả mong muốn của người dùng. Một nội dung tốt giúp người đọc hiểu đúng chủ đề, điều kiện và thông tin cần giữ. Hãy ghi rõ tên thương hiệu, màu sắc, bố cục và những chi tiết đã được kiểm chứng thay vì chỉ dùng các tính từ chung chung.\n\nKhi làm việc với hình ảnh, bạn nên mô tả sản phẩm đầu ra và bối cảnh sử dụng. Phần hướng dẫn cần được phân biệt với nội dung quảng cáo để người đọc biết đâu là mẫu câu, đâu là thông điệp dành cho khách hàng.';
  for(const text of [aboutPrompts,aboutPrompts+'\n\n## Prompt 1\nVí dụ dành cho Midjourney.\n\n## Prompt 2\nVí dụ dành cho công cụ khác.',article+'\n\n## Prompt 1\nMột laptop trên bàn làm việc, tông xanh dương và trắng.',article+'\n\nLưu ý: một số hệ thống không có công cụ tạo ảnh nên chỉ nhận văn bản.','Đã tạo bài viết theo yêu cầu:\n\n'+article]) {
    assert.equal(M.isOffTaskArticle(text),false);assert.equal(M.findArticle([user(brief),assistant(text)]).text,text);
  }
});
test('Detector chỉ nhận từ chối/prompt-list rõ ràng',()=>{
  for(const text of [refusal,promptList,htmlAlternative,'I cannot generate images in this chat. I can give you image prompts instead.']) assert.equal(M.isOffTaskArticle(text),true,text);
  for(const text of ['',null,{},'Bado Retail giúp theo dõi tồn kho.']) assert.equal(M.isOffTaskArticle(text),false);
});
test('Unwrap packageSource bằng sanitizer, tìm lại brief bài trước',()=>{
  const packageSource={text:article,model:'original-model',artifacts:[image('original')],secret:'must-drop'};
  const result=M.findArticle([user(brief),assistant(article),user('Xuất file ZIP'),assistant('Đã chuẩn bị nội dung để xuất file.',{packageSource})]);
  assert.equal(result.text,article);assert.equal(result.sourcePrompt,brief);assert.equal(result.model,'original-model');assert.equal(result.artifacts[0].id,'original');
  assert.equal(result.secret,undefined);assert.equal(result.packaged,undefined);assert.equal(result.files,undefined);
});
test('Không dùng packageSource có đường dẫn file sai',()=>{
  const bad={text:article+' Sai nguồn.',model:'bad',files:[{path:'../secret.txt',content:'never-read'}]};
  const result=M.findArticle([user(brief),assistant(article),user('Xuất ZIP'),assistant('Đã chuẩn bị file.',{packageSource:bad})]);
  assert.equal(result.text,article);assert.equal(result.model,'text-model');
});
test('Không dùng lệnh xuất ZIP làm brief nếu thiếu lịch sử gốc',()=>{
  const result=M.findArticle([user('Xuất file ZIP'),assistant('Đã chuẩn bị file.',{packageSource:{text:article,model:'m',artifacts:[]}})]);
  assert.equal(result.text,article);assert.equal(result.sourcePrompt,'');
});
test('sourcePrompt đã lưu được ưu tiên và có giới hạn 4.000',()=>{
  const result=M.findArticle([user('Thêm ảnh vào bài trên'),assistant(article,{sourcePrompt:brief,model:'m'.repeat(200)})]);
  assert.equal(result.sourcePrompt,brief);assert.equal(result.model.length,120);
  assert.equal(M.findArticle([assistant(article,{sourcePrompt:'x'.repeat(4500)})]).sourcePrompt.length,4000);
});
test('Giữ bố trí sanitize, loại offset/id lạ',()=>{
  assert.equal(typeof sandbox.window.ARKChatImages.cleanLayout,'function','Cần adapter bố trí ảnh V75 thật.');
  const layout={version:1,placements:[{id:'layout',offset:0,caption:'Ảnh mở đầu'},{id:'unknown',offset:0,caption:'Sai ID'},{id:'layout',offset:-100,caption:'Sai vị trí'}]};
  const result=M.findArticle([user(brief),assistant(article,{artifacts:[image('layout')],imageLayout:layout})]);
  assert.ok(result.imageLayout);assert.equal(result.imageLayout.placements.length,1);assert.equal(result.imageLayout.placements[0].id,'layout');assert.equal(result.imageLayout.placements[0].offset,0);
});
test('Lấy nhóm ảnh assistant gần nhất, không gom ảnh cũ/user',()=>{
  const history=[assistant(article,{artifacts:[image('old')]}),user('Thêm ảnh'),assistant('Đã tạo 2 ảnh.',{artifacts:[image('new1'),image('new2')]}),{role:'user',text:'Ảnh tải lên',artifacts:[image('user-image')]},assistant('OK')];
  assert.deepEqual(Array.from(M.findExistingImages(history),x=>x.id),['new1','new2']);
});
test('Ảnh trong packageSource đi qua sanitizer thật',()=>{
  const history=[assistant('Đã chuẩn bị file.',{packageSource:{text:article,artifacts:[image('package'),{kind:'image',id:'bad',url:'javascript:alert(1)'},{kind:'file',id:'no-image'}]}})];
  const images=M.findExistingImages(history);assert.equal(images.length,2);assert.equal(images[0].id,'package');assert.equal(images[1].url,undefined);
});
test('Metadata import lỗi và sai kiểu không làm vỡ bộ chọn',()=>{
  for(const value of [undefined,null,{},'history',0]) {assert.equal(M.findArticle(value),null);assert.deepEqual(Array.from(M.findExistingImages(value)),[]);}
  const malformed=[null,{},[],{role:'assistant',text:{}},{role:'assistant',text:article,model:{},artifacts:{},imageLayout:{},sourcePrompt:5,packageSource:[]}];
  assert.equal(M.findArticle(malformed).text,article);assert.deepEqual(Array.from(M.findExistingImages(malformed)),[]);
});
test('Không sửa lịch sử, gọi mạng hoặc giữ trường tùy ý',()=>{
  const history=[user(brief),assistant(article,{artifacts:[image('immutable')],apiKey:'must-drop'})],before=JSON.stringify(history);
  Object.freeze(history);Object.freeze(history[0]);Object.freeze(history[1]);
  const result=M.findArticle(history);M.findExistingImages(history);
  assert.equal(JSON.stringify(history),before);assert.equal(result.apiKey,undefined);assert.equal(network,0);
  assert.deepEqual(Object.keys(result).sort(),['artifacts','model','sourcePrompt','text']);
});
test('Thiếu sanitizer không tin packageSource; bài trực tiếp vẫn đọc',()=>{
  const saved=sandbox.window.ARKChatArtifacts;delete sandbox.window.ARKChatArtifacts;
  try {assert.equal(M.findArticle([assistant('Đã chuẩn bị file.',{packageSource:{text:article}})]),null);assert.equal(M.findArticle([assistant(article)]).text,article);}
  finally {sandbox.window.ARKChatArtifacts=saved;}
});
test('Bỏ text quá giới hạn, chỉ quét 400 tin gần nhất',()=>{
  assert.equal(M.findArticle([assistant('x'.repeat(8*1024*1024+1))]),null);
  assert.equal(M.findArticle([user(brief),assistant(article),...Array.from({length:400},()=>assistant('OK'))]),null);
});

let failures=0;
for(const {name,fn} of tests){try{await fn();console.log('PASS '+name);}catch(error){failures++;console.error('FAIL '+name+'\n'+error.stack);}}
console.log(`${tests.length-failures}/${tests.length} nhóm nguồn Chat V75; Node VM, không browser/provider.`);
if(failures)process.exitCode=1;
