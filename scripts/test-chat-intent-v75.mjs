// Kiểm tra logic thật, fetch fixture đóng; không gọi nhà cung cấp AI hoặc tạo ảnh thật.
import assert from 'node:assert/strict';
import { classifyDeliverable } from '../lib/gen/deliverable-intent.js';
import { generateChat } from '../lib/gen/chat.js';
import { routeIntent, siteIntent } from '../lib/gen/site.js';

const article = '# Bado Retail\n\nQuản lý sản phẩm, giá bán và số lượng tồn kho trên cùng một giao diện.\n\n## Theo dõi doanh thu\n\nDoanh nghiệp xem được những thay đổi trong ngày và chủ động điều chỉnh hoạt động.';
const history = [{ role: 'user', text: 'Viết bài marketing cho Bado Retail' }, { role: 'assistant', text: article }];
const mixed = { intent: 'chat', image: true, imageOnly: false, articleRequested: true, insertIntoArticle: true, contextualImage: false };
const followup = { intent: 'chat', image: true, imageOnly: true, articleRequested: false, insertIntoArticle: true, contextualImage: true };
const cases = [
  ['Chèn ảnh vào bài viết trên', followup],
  ['Thêm 2 ảnh minh họa cho bài marketing này', { ...followup, count: 2, countSpecified: true }],
  ['Đưa hình ảnh vào bài giúp tôi', followup],
  ['Gắn ảnh vào từng phần của bài', followup],
  ['Bổ sung hình ảnh cho bài marketing này', followup],
  ['Chèn vào bài 2 ảnh', { ...followup, count: 2 }],
  ['Tạo ảnh minh họa cho bài viết vừa rồi', followup],
  ['Thêm hai ảnh nữa', { ...followup, count: 2 }],
  ['Viết bài marketing và chèn 2 ảnh minh họa', { ...mixed, count: 2 }],
  ['Viết bài marketing Bado Retail có ảnh thật, không viết prompt', mixed],
  ['Viết bài marketing bao gồm hình ảnh minh họa, tạo ảnh thật chứ không viết prompt', mixed],
  ['Viết bài giới thiệu Bado Retail với hình ảnh minh họa', mixed],
  ['Tôi muốn một bài viết marketing có hình ảnh về Bado Retail', mixed],
  ['Viết lại bài trên và thêm hai ảnh minh họa', { ...mixed, count: 2 }],
  ['Write a marketing article and insert two images', { ...mixed, count: 2 }],
  ['Tạo ảnh thật, đừng chỉ viết prompt', { intent: 'image', image: true, imageOnly: true, svg: false }],
  ['Không viết code, tạo ảnh thật', { intent: 'image', image: true, imageOnly: true }],
  ['Tạo ảnh thật cho bài này, không HTML hay SVG', { ...followup, svg: false }],
  ['Tạo ảnh minh họa, không dùng SVG', { intent: 'image', image: true, svg: false }],
  ['Tạo ảnh SVG logo Bado', { intent: 'image', image: true, svg: true }],
  ['Viết bài về SVG kèm 2 ảnh thật', { ...mixed, svg: false }],
  ['Chèn ảnh đã tạo vào bài', { ...followup, reuseExistingImage: true, countSpecified: false }],
  ['Chèn một ảnh đã tạo vào bài', { ...followup, reuseExistingImage: true, count: 1, countSpecified: true }],
  ['Đưa những ảnh trên vào bài viết', { ...followup, reuseExistingImage: true }],
  ['Dùng ảnh này cho bài viết', { ...followup, reuseExistingImage: true }],
  ['Sử dụng ảnh đã tạo cho bài viết', { ...followup, reuseExistingImage: true }],
  ['Chèn ảnh đính kèm vào bài', { ...followup, reuseExistingImage: true }],
  ['Không tạo ảnh mới, chèn ảnh đã tạo vào bài trên', { ...followup, reuseExistingImage: true }],
  ['Chèn ảnh này vào bài, không tạo ảnh', { ...followup, reuseExistingImage: true }],
  ['Tạo lại ảnh này cho bài viết', { ...followup, reuseExistingImage: false }],
  ['Viết bài marketing kèm 2 ảnh đã tạo', { ...mixed, reuseExistingImage: true }],
  ['Viết bài marketing, không tạo ảnh', { intent: 'chat', image: false }],
  ['Viết bài marketing với ảnh, chưa cần tạo ảnh', { intent: 'chat', image: false }],
  ['Đừng chèn ảnh vào bài', { intent: 'chat', image: false }],
  ['Không dùng ảnh này cho bài viết', { intent: 'chat', image: false }],
  ['Chỉ viết prompt tạo ảnh', { intent: 'chat', image: false }],
  ['Viết một prompt để tạo ảnh marketing', { intent: 'chat', image: false }],
  ['Chỉ cần prompt, không tạo ảnh', { intent: 'chat', image: false }],
  ['Cách chèn ảnh vào bài', { intent: 'chat', image: false }],
  ['Hướng dẫn tạo ảnh cho bài marketing', { intent: 'chat', image: false }],
  ['Gợi ý ảnh cho bài viết', { intent: 'chat', image: false }],
  ['Viết bài về cách tạo ảnh AI', { intent: 'chat', image: false }],
  ['Viết bài về ảnh SVG', { intent: 'chat', image: false }],
  ['Tạo website dashboard Bado Retail có ảnh banner marketing', { intent: 'code', image: false }],
  ['Chèn ảnh vào website bằng HTML', { intent: 'code', image: false }],
  ['Thêm ảnh vào file index.html', { intent: 'code', image: false }],
  ['Viết hàm tạo ảnh bằng Python', { intent: 'code', image: false }],
  ['Thiết kế giao diện dashboard Figma', { intent: 'image', ui: true, image: false }],
  ['Đóng gói bài viết và ảnh đã tạo thành ZIP', { intent: 'chat', image: false }],
  ['Tạo file Word cho bài viết ở trên', { intent: 'chat', image: false }],
  ['Viết bài marketing Bado Retail', { intent: 'chat', image: false, articleRequested: true }]
];
for (const [prompt, expected] of cases) {
  const actual = classifyDeliverable(prompt, { history });
  for (const [field, value] of Object.entries(expected)) assert.equal(actual[field], value, prompt + ' / ' + field);
}
assert.equal(classifyDeliverable('Chèn mười ảnh vào bài').count, 10, 'Không âm thầm hạ số ảnh trước khi giao diện báo giới hạn');
assert.equal(classifyDeliverable('Chèn ảnh vào bài tỷ lệ 16:9').aspect, '16:9');
assert.equal(classifyDeliverable('Thêm hai ảnh nữa', { history: history.map(row => ({ role: row.role, content: row.text })) }).insertIntoArticle, true);
assert.equal(classifyDeliverable('Thêm ảnh', { history: [...history, { role: 'user', text: 'Thời tiết hôm nay?' }, { role: 'assistant', text: 'Đây là một câu trả lời về chủ đề mới, không còn là bài marketing trước đó.' }] }).insertIntoArticle, false);
assert.equal(classifyDeliverable('Thêm ảnh').contextualImage, true, 'Yêu cầu bổ sung thiếu ngữ cảnh không được giả định có brief mới');

let network = 0;
const nativeFetch = globalThis.fetch;
globalThis.fetch = async () => { network++; throw Error('Không cho phép gọi AI thật'); };
try {
  for (const prompt of ['Chèn ảnh vào bài viết trên', 'Viết bài marketing có ảnh thật, không viết prompt', 'Tạo ảnh thật cho bài này, không HTML hay SVG']) {
    assert.equal((await (await routeIntent({ prompt, current: 'chat', history, names: [], env: {} })).json()).intent, 'chat');
    assert.equal((await (await siteIntent({ prompt, hasFiles: false, history, names: [], env: {} })).json()).intent, 'other');
    const response = await generateChat({ prompt, history, files: [], env: {}, web: false, verify: false });
    assert.equal(response.status, 409); assert.equal((await response.json()).code, 'CHAT_IMAGE_PIPELINE_REQUIRED');
  }
  assert.equal(network, 0);

  const sent = [], env = { API_BASE_URL: 'https://fixture.example.test/v1', ANTHROPIC_API_KEY: 'fixture-only-not-live', CLAUDE_MODEL: 'fixture-user-selected', MODEL_FORMAT: 'anthropic', NO_FALLBACK: '1', VERIFY_OFF: '1', ARK_AUTO_RESEARCH: '0' };
  const content = article + '\n\n[[ARK_IMAGE_1]]\n\n## Hành động\n\nLiên hệ để tìm hiểu.\n\n[[ARK_IMAGE_2]]';
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://fixture.example.test/v1/messages');
    const body = JSON.parse(init.body); sent.push(body);
    return Response.json({ content: [{ type: 'text', text: content }], usage: { input_tokens: 5, output_tokens: 10 }, stop_reason: 'end_turn' });
  };
  const prompt = 'Viết bài marketing Bado Retail với 2 ảnh thật, không viết prompt';
  const args = { prompt, history: [], files: [], env, web: false, verify: false, chatImage: true, chatImageCount: 2 };
  const response = await generateChat(args), output = await response.json();
  assert.equal(response.status, 200); assert.equal(output.text, content); assert.equal(output.model, env.CLAUDE_MODEL);
  assert.equal(sent[0].model, env.CLAUDE_MODEL); assert.equal(sent[0].messages.at(-1).content.map(part => part.text || '').join(''), prompt);
  const systemText = body => Array.isArray(body.system) ? body.system.map(block => block.text).join('\n') : String(body.system);
  const instruction = systemText(sent[0]);
  assert.match(instruction, /Đánh dấu đúng 2 vị trí ảnh/); assert.match(instruction, /\[\[ARK_IMAGE_1\]\], \[\[ARK_IMAGE_2\]\]/);
  assert.match(instruction, /Không trả lời bằng danh sách prompt/); assert.match(instruction, /chưa có bằng chứng ảnh đã tạo thành công/);
  assert.equal(sent.length, 1, 'Không gọi model khác để thay thế hoặc tự tạo ảnh bên backend chat');

  await generateChat({ ...args, chatImageCount: 999 });
  const bounded = systemText(sent.at(-1));
  assert.match(bounded, /Đánh dấu đúng 8 vị trí ảnh/); assert.ok(!bounded.includes('[[ARK_IMAGE_9]]'));
  await generateChat({ ...args, chatImageCount: 0 });
  assert.match(systemText(sent.at(-1)), /Đánh dấu đúng 1 vị trí ảnh/);
  await generateChat({ ...args, prompt: '[Tự động viết tiếp] Viết tiếp đúng chỗ dừng.', history: [{ role: 'user', content: prompt }, { role: 'assistant', content: content.slice(0, 100) }] });
  assert.match(systemText(sent.at(-1)), /QUY TRÌNH ẢNH TRONG CHAT ĐÃ ĐƯỢC GIAO DIỆN TIẾP NHẬN/);
  await generateChat({ ...args, prompt: 'Viết bài marketing, không tạo ảnh' });
  assert.ok(!systemText(sent.at(-1)).includes('QUY TRÌNH ẢNH TRONG CHAT ĐÃ ĐƯỢC GIAO DIỆN TIẾP NHẬN'), 'Cờ cũ không được ghi đè yêu cầu không tạo ảnh hiện tại');
  const repairPrompt = 'Viết TOÀN BỘ bài viết hoàn chỉnh theo yêu cầu bên dưới. Hệ thống tự tạo và chèn ảnh thật; phần trả lời này chỉ cần nội dung bài. Không thay bài bằng danh sách prompt, lời từ chối tạo ảnh hoặc phương án HTML/SVG. Đặt [[ARK_IMAGE_1]] tại chỗ cần ảnh, tăng số thứ tự nếu cần nhiều ảnh. Không bịa URL hay tuyên bố ảnh đã tạo.\n\nYÊU CẦU:\n' + prompt.slice(0, 3000);
  const repairPlan = classifyDeliverable(repairPrompt);
  assert.equal(repairPlan.image, true); assert.equal(repairPlan.articleRequested, true); assert.equal(repairPlan.insertIntoArticle, true); assert.equal(repairPlan.svg, false);
  await generateChat({ ...args, prompt: repairPrompt });
  assert.match(systemText(sent.at(-1)), /Đánh dấu đúng 2 vị trí ảnh/);
  let qa = null;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://fixture.example.test/v1/messages');
    const body = JSON.parse(init.body), verifying = systemText(body).includes('QUY TẮC CHẤM:');
    if (verifying) qa = body;
    return Response.json({ content: [{ type: 'text', text: verifying ? '{"ok":true,"issues":[]}' : content }], usage: {}, stop_reason: 'end_turn' });
  };
  const verified = await generateChat({ ...args, verify: true, env: { ...env, VERIFY_OFF: '0', VERIFY_ROUNDS: '1' } });
  assert.equal(verified.status, 200); assert.ok(qa);
  assert.match(qa.messages.at(-1).content.map(part => part.text || '').join(''), /\[PHẠM VI KIỂM TRA\]/);
  assert.match(qa.messages.at(-1).content.map(part => part.text || '').join(''), /Ảnh thật được giao diện tạo\/chèn ở bước riêng/);
  console.log(`PASS V75: ${cases.length} intent cases, context/count checks, 6 routing guards + 3 handshake guards (0 AI calls), selected-model/markers/count/continuation/opt-out/repair/QA payload fixtures.`);
} finally { globalThis.fetch = nativeFetch; }
