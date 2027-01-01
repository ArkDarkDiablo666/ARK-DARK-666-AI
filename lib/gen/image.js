import { observeOperation74 } from "../observability74.js";
import {modelAllowed,reserveCall} from "../agent-profile-v91.js";
// Tác vụ ẢNH: vẽ ảnh SVG hoặc ảnh raster.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { recordCall } from "../usage.js";
import { json, sanitizeSvg } from "./common.js";
import { callClaude } from "./client.js";
import { withExecRules, withAgentPersona } from "./context.js";
import { baseOf, allModels } from "./models.js";
import { selfCheckLoop } from "./verify.js";

const IMAGE_SYSTEM_PROMPT = `Bạn là hoạ sĩ minh hoạ vector chuyên nghiệp. Vẽ ảnh theo yêu cầu bằng SVG.

ĐẦU RA: CHỈ các thẻ <svg>...</svg> hợp lệ nối tiếp nhau. Không markdown, không giải thích, không chú thích ngoài thẻ.

SỐ LƯỢNG ẢNH: theo mô tả, không giới hạn. Nếu người dùng nhắc số lượng hoặc một bộ (ví dụ "5 poster", "bộ 12 icon", "7 ngày trong tuần") thì vẽ ĐỦ từng ảnh, mỗi ảnh một thẻ <svg> riêng. Không nói số lượng thì vẽ 1 ảnh. Trong một bộ, giữ phong cách, bảng màu, nét vẽ và độ chi tiết NHẤT QUÁN giữa các ảnh.

KỸ THUẬT BẮT BUỘC:
1. Mỗi svg có xmlns="http://www.w3.org/2000/svg" và viewBox đúng tỉ lệ yêu cầu: 1:1 dùng 0 0 1024 1024; 16:9 dùng 0 0 1280 720; 9:16 dùng 0 0 720 1280; 4:3 dùng 0 0 1024 768; 3:4 dùng 0 0 768 1024; tỉ lệ khác thì tự tính cùng cỡ. KHÔNG đặt width/height cố định.
2. Mọi id (gradient, filter, clipPath, mask) phải DUY NHẤT trên toàn bộ các ảnh. Thêm tiền tố theo số thứ tự ảnh, ví dụ a1-grad, a2-grad. Nhiều svg nằm chung một trang nên id trùng sẽ làm hỏng màu.
3. Luôn vẽ một nền phủ kín viewBox (rect hoặc gradient) để ảnh không trong suốt, trừ khi người dùng yêu cầu nền trong suốt.
4. Không dùng <script>, <foreignObject>, thuộc tính onxxx, href/xlink:href tới ảnh hoặc URL ngoài, font ngoài, thẻ <image>. Chỉ dùng href nội bộ dạng #id. Font: font-family="Arial, Helvetica, sans-serif".
5. Mỗi ảnh gọn (dưới ~60 phần tử) để vẽ được nhiều ảnh; dùng <g>, <use>, gradient để tái sử dụng thay vì lặp path dài. Path nên dùng toạ độ làm tròn số nguyên.
6. Phải đóng đủ thẻ </svg>. Nếu sắp hết giới hạn, ưu tiên hoàn tất trọn vẹn ảnh hiện tại thay vì bắt đầu ảnh mới dở dang.

CHẤT LƯỢNG THỊ GIÁC:
7. Bố cục: có chủ thể rõ ràng, quy tắc một phần ba hoặc đối xứng, chừa lề ít nhất 6% mỗi cạnh. Có phân tầng tiền cảnh, trung cảnh, hậu cảnh.
8. Màu: bảng 3 đến 5 màu hài hoà, tương phản đủ giữa chủ thể và nền. Dùng linearGradient/radialGradient, đổ bóng nhẹ (feGaussianBlur hoặc ellipse mờ), highlight để tạo chiều sâu; mô phỏng 3D bằng gradient và bóng đổ khi phù hợp.
9. Chữ trong ảnh (nếu có, ví dụ poster): viết đúng ngôn ngữ mô tả, có dấu tiếng Việt, dùng text-anchor="middle" để căn giữa, cỡ chữ đủ lớn, không tràn khung (ước lượng mỗi ký tự rộng khoảng 0.55 x font-size), ngắt dòng bằng nhiều thẻ <text> hoặc <tspan> với dy. Chữ chính phải tương phản mạnh với nền.
10. Phong cách theo yêu cầu (flat, isometric, gradient, line-art, kawaii, tối giản, retro...). Nếu không nêu thì chọn flat hiện đại có gradient nhẹ. Icon thì dùng nét đồng nhất (stroke-width và bo góc giống nhau trong cả bộ).
11. Nếu có ảnh đính kèm làm tham chiếu, mô phỏng bố cục và màu sắc bằng hình khối vector; không nhúng lại ảnh gốc.

TIẾP TỤC: nếu yêu cầu cho biết đã vẽ xong N ảnh đầu, chỉ vẽ TIẾP từ ảnh số N+1, giữ nguyên phong cách các ảnh trước, không vẽ lại ảnh cũ, và tiếp tục đánh tiền tố id theo số thứ tự tiếp theo. Nếu đã đủ hết thì chỉ trả về đúng chữ HẾT.`;

export async function generateImage({ prompt, style, size, have, res, verify, env, files }) {
  if (!prompt && !files.length) return json({ error: "Hãy nhập mô tả ảnh" }, 400);
  if (env.MODEL_KIND === "image") return generateRasterImage({ prompt, style, size, res, env });
  const userMsg = `Mô tả ảnh: ${prompt}\nPhong cách: ${style || "tự chọn"}\nTỉ lệ/kích thước: ${size}` + (have ? `\nĐã vẽ xong ${have} ảnh đầu. Hãy vẽ TIẾP các ảnh còn lại theo mô tả (từ ảnh số ${have + 1}), không vẽ lại ảnh cũ. Nếu đã đủ hết thì chỉ trả về đúng chữ HẾT.` : "");
  const r = await callClaude(env, { system: [{ text: withAgentPersona(withExecRules(IMAGE_SYSTEM_PROMPT), env), cache: true }], user: userMsg, files, maxTokens: Number(env.MAX_TOKENS_IMAGE) || 64000 });
  if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
  const svgs = (r.text.match(/<svg[\s\S]*?<\/svg>/gi) || []).map(sanitizeSvg);
  if (!svgs.length && !have) return json({ error: "AI không trả về SVG hợp lệ, hãy thử lại" }, 502);

  // Vòng tự kiểm tra lại: chỉ bật khi có kết quả để chấm và khi đây không phải một lượt "vẽ tiếp" dở dang
  // (lượt "vẽ tiếp" sẽ được kiểm tra khi toàn bộ bộ ảnh hoàn tất ở lượt gọi cuối cùng từ client).
  if (!svgs.length) return json({ svgs, truncated: r.truncated, usedModel: r.usedModel });

  const check = await selfCheckLoop({
    env,
    taskLabel: "vẽ ảnh SVG",
    prompt: userMsg,
    state: { svgs },
    // Không gửi lại nguyên văn SVG rất dài cho QA — số lượng và kích thước mỗi ảnh đủ để phát hiện thiếu ảnh,
    // ảnh quá đơn giản (gần như trống) hoặc lệch hẳn số lượng yêu cầu.
    summarize: (s) => `Đã vẽ ${s.svgs.length} ảnh SVG. Độ dài mã nguồn mỗi ảnh (ký tự, ước lượng độ chi tiết): ${s.svgs.map((v) => v.length).join(", ")}.`,
    regenerate: async (s, issues) => {
      const r2 = await callClaude(env, {
        system: [{ text: withAgentPersona(withExecRules(IMAGE_SYSTEM_PROMPT), env), cache: true }],
        files,
        user: userMsg + `\n\n[Tự kiểm tra lại: bản trước chưa đạt vì: ${issues.join("; ")}. Vẽ lại ĐỦ bộ ảnh theo đúng mô tả gốc, sửa đúng các điểm trên.]`,
        maxTokens: Number(env.MAX_TOKENS_IMAGE) || 64000,
      });
      if (r2.error) return null;
      const svgs2 = (r2.text.match(/<svg[\s\S]*?<\/svg>/gi) || []).map(sanitizeSvg);
      return svgs2.length ? { svgs: svgs2 } : null;
    },
    verify,
  });

  return json({ svgs: check.state.svgs, truncated: r.truncated || check.exhausted, usedModel: r.usedModel });
}

// Model tạo ảnh thật (nano-banana, gpt-image, flux...) qua {base}/images/generations (chuẩn OpenAI).
// Không áp dụng vòng tự kiểm tra ngữ nghĩa ở đây: model ảnh ngoài không "sửa theo yêu cầu văn bản" được như
// model vẽ SVG, nên một lượt QA thêm sẽ chỉ tốn thời gian/chi phí mà không có cách sửa lại kết quả.
async function generateRasterImage({ prompt, style, size, res, env }) {
  const base = baseOf(env), primary = env.CLAUDE_MODEL;
  const m = String(size).match(/^(\d+(?:\.\d+)?)\s*[:x×]\s*(\d+(?:\.\d+)?)$/i);
  const ratio = m ? Number(m[1]) / Number(m[2]) : 1;
  const S = Math.min(2160, Math.max(256, Number(res) || 0));
  const ev = (v) => 2 * Math.round(v / 2);
  const px = res
    ? (ratio >= 1
      ? `${ev(S * ratio)}x${S}`
      : `${S}x${ev(S / ratio)}`)
    : ratio > 1.2 ? "1536x1024"
    : ratio < 0.83 ? "1024x1536" : "1024x1024";

  const text = `${prompt}\nPhong cách: ${style || "tự chọn"}\nTỉ lệ khung hình: ${size}`;
  const headers = {
    "content-type": "application/json",
    authorization: `Bearer ${env.ANTHROPIC_API_KEY}`
  };
  const seen = new Set();
  const errors = [];

  const tryOne = async (model) => {
    if (!model || seen.has(model) || !modelAllowed(env,model,"image")) return null;
    seen.add(model);
    return observeOperation74(env, { type: "generation", name: "ai.image", task: "image", model, format: "openai", nullIsError: true }, async () => {
    const call = (body) => {reserveCall(env,model,'image');return fetch(`${base}/images/generations`, {
      method: "POST",headers,body:JSON.stringify(body),signal:env._ark92Signal
    });};
    let response;
    try {
      response = await call({ model, prompt: text, n: 1, size: px });
      if (response.status === 400 || response.status === 422) {
        response = await call({ model, prompt: text, n: 1 });
      }
    } catch(e) {
      if(e?.ark91Budget||e?.ark88Model)throw e;
      errors.push(`${model}: ${e.message}`);return {unknownJob:true};
    }
    if (!response.ok) {
      errors.push(`${model}: HTTP ${response.status}: ${
        (await response.text().catch(() => "")).slice(0, 200)
      }`);
      if (response.status === 401 || response.status === 403) return { authError: true };
      if(response.status>=500||response.status===408)return {unknownJob:true};
      return null;
    }
    const data = await response.json().catch(() => ({}));
    const images = (data.data || [])
      .map((x) => x.b64_json
        ? `data:image/png;base64,${x.b64_json}` : x.url)
      .filter(Boolean);
    if (!images.length) {
      errors.push(`${model}: API không trả về ảnh`);
      return {unknownJob:true};
    }
    recordCall(env, "openai", model, data.usage, {
      units: images.length
    });
    return {
      images, model, usedModel: model,
      ...(model !== primary ? { fellBackFrom: primary } : {})
    };
    });
  };

  const first = await tryOne(primary);
  if (first?.images) return json(first);
  if(first?.unknownJob)return json({error:"Chưa xác định được trạng thái tạo ảnh. Kiểm tra gateway trước khi tạo lại để tránh phí trùng."},502);
  if (first?.authError || env.NO_FALLBACK) {
    return json({
      error: "Lỗi từ API tạo ảnh",
      detail: errors[errors.length - 1] || "Không tạo được ảnh"
    }, 502);
  }

  let candidates = [];
  try {
    candidates = (await allModels(env))
      .filter((m) => m.kind === "image" && modelAllowed(env,m.id,"image")).map((m) => m.id);
  } catch (e) {
    errors.push("Không lấy được danh sách model ảnh: " + e.message);
  }
  for (const model of candidates) {
    const result = await tryOne(model);
    if (result?.images) return json(result);
    if(result?.unknownJob)return json({error:"Chưa xác định được trạng thái tạo ảnh; không tự gọi lại."},502);
    if (result?.authError) break;
  }
  return json({
    error: "Đã thử hết các model tạo ảnh hiện có",
    detail: `Đã thử ${seen.size} model. ${errors.slice(-3).join(" | ")}`
  }, 502);
}
