// Vòng tự kiểm tra lại kết quả trước khi trả về người dùng: một lượt QA đối chiếu với yêu cầu gốc,
// chưa đạt thì tự sinh lại bản sửa (âm thầm, người dùng chỉ thấy bản cuối). Dùng chung mọi tác vụ.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).
//
// Mặc định BẬT cho mọi tác vụ. Người dùng tắt bằng cách gửi verify:false từ client (nút trong giao diện).
// Admin có thể tắt toàn cục bằng biến môi trường VERIFY_OFF="1" (ví dụ khi cần tiết kiệm chi phí/thời gian).
//
// Biến môi trường (tuỳ chọn):
//   VERIFY_ROUNDS       số vòng QA tối đa (mặc định 2, tối đa cứng 4)
//   MAX_TOKENS_VERIFY   số token tối đa cho mỗi lượt chấm QA (mặc định 800)
//   VERIFY_OFF          "1" để tắt hẳn tính năng này cho mọi người dùng

import { callClaude } from "./client.js";
import { extractJson } from "./common.js";

const VERIFY_SYSTEM = (taskLabel) => `Bạn là người kiểm tra chất lượng (QA) nghiêm khắc cho tác vụ "${taskLabel}".
Nhận YÊU CẦU GỐC của người dùng và KẾT QUẢ vừa được AI khác tạo ra (hoặc bản tóm tắt của kết quả đó). Đối chiếu kết quả với TOÀN BỘ ràng buộc trong yêu cầu gốc: đủ số lượng, đúng định dạng, đúng nội dung, đúng ngôn ngữ, không thiếu phần nào, không có lỗi kỹ thuật rõ ràng (cú pháp hỏng, thiếu thẻ đóng, JSON/SVG/HTML không hợp lệ, số liệu bịa, mâu thuẫn nội bộ).

Trả về DUY NHẤT một đối tượng JSON, không markdown, không giải thích ngoài JSON:
{"ok": true, "issues": []}
hoặc
{"ok": false, "issues": ["mô tả ngắn, cụ thể, nói rõ cần sửa gì ở đâu"]}

QUY TẮC CHẤM:
- ok=true nếu kết quả đã đáp ứng tốt yêu cầu; tiểu tiết không hoàn hảo (văn phong, bố cục chưa tối ưu) vẫn được chấp nhận là ok=true.
- ok=false CHỈ khi có vấn đề RÕ RÀNG, cụ thể, có thể chỉ ra được (thiếu một phần đã yêu cầu, sai số lượng, sai ngôn ngữ, lỗi cú pháp, mâu thuẫn với yêu cầu gốc).
- Không bịa vấn đề không có thật. Không chê vì sở thích cá nhân hoặc vì "có thể làm tốt hơn" một cách chung chung.
- Tối đa 8 issues, mỗi issue một câu ngắn gọn, viết tiếng Việt có dấu.`;

// state: đối tượng kết quả hiện tại, hình dạng tuỳ tác vụ (ví dụ {text}, {svgs}, {html}, {files}, {script}...).
// summarize(state): rút gọn state thành chuỗi mô tả để model QA đọc — không cần gửi nguyên văn dữ liệu rất dài,
//   chỉ cần đủ thông tin để phát hiện thiếu sót (số lượng, độ dài, tiêu đề, cấu trúc...).
// regenerate(state, issues): sinh lại bản sửa dựa trên issues, trả về state mới (cùng hình dạng) hoặc null
//   nếu không sửa được nữa (lỗi gọi model, hết ngân sách...). Khi null thì giữ nguyên bản tốt nhất đã có.
// verify: cờ bật/tắt từ client (mặc định true nếu không gửi gì, tức undefined !== false).
// maxRounds: ghi đè VERIFY_ROUNDS cho riêng một lần gọi, nếu cần.
export async function selfCheckLoop({ env, taskLabel, prompt, state, summarize, regenerate, verify = true, maxRounds }) {
  if (verify === false || env.VERIFY_OFF === "1") return { state, checked: false, issues: [], exhausted: false };

  const rawRounds = maxRounds ?? env.VERIFY_ROUNDS;
  const parsedRounds = Number(rawRounds);
  const rounds = Math.max(0, Math.min(4, rawRounds == null || rawRounds === "" || !Number.isFinite(parsedRounds) ? 2 : Math.floor(parsedRounds)));
  if (rounds === 0) return { state, checked: false, issues: [], exhausted: false };

  let issues = [];
  for (let i = 0; i < rounds; i++) {
    let r;
    try {
      r = await callClaude({ ...env, AGENT_PARAMS: "" }, {
        system: [{ text: VERIFY_SYSTEM(taskLabel), cache: true }],
        user: `YÊU CẦU GỐC CỦA NGƯỜI DÙNG:\n${String(prompt || "(không có mô tả riêng, xem ngữ cảnh trong kết quả)").slice(0, 3000)}\n\nKẾT QUẢ CẦN KIỂM TRA:\n${String(summarize(state) || "").slice(0, 8000)}`,
        maxTokens: Number(env.MAX_TOKENS_VERIFY) || 800,
      });
    } catch {
      return { state, checked: i > 0, issues, exhausted: false };   // QA lỗi mạng/exception: giữ bản đã có, không chặn người dùng
    }
    if (r.error) return { state, checked: i > 0, issues, exhausted: false };

    let j;
    try { j = extractJson(String(r.text || "")); } catch { return { state, checked: i > 0, issues, exhausted: false }; }

    if (j.ok) return { state, checked: true, issues: [], exhausted: false };

    issues = Array.isArray(j.issues) ? j.issues.slice(0, 8).map((s) => String(s).slice(0, 300)).filter(Boolean) : ["Chưa đạt yêu cầu."];
    if (!issues.length) issues = ["Chưa đạt yêu cầu."];

    let next;
    try { next = await regenerate(state, issues); } catch { next = null; }
    if (!next) return { state, checked: true, issues, exhausted: true };   // không sửa được nữa (hết token, hết lượt, lỗi khi sinh lại...)
    state = next;
  }
  // Hết số vòng cho phép mà vẫn còn issues từ lượt chấm cuối: trả bản mới nhất kèm cờ "còn thiếu sót đã biết"
  return { state, checked: true, issues, exhausted: issues.length > 0 };
}
