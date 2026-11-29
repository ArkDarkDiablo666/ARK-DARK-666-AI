// Đội agent: các agent chuyên trách (mỗi agent một việc) chạy TRƯỚC khi tạo kết quả chính, dùng cho MỌI tác vụ
// (chat, code, ảnh, giao diện, video, phim...). Kết quả của đội được gắn vào chỉ dẫn (AGENT_PERSONA) của lượt tạo kết quả.
// Mỗi agent con dùng đúng persona, công cụ, skill, tham số và model riêng của nó (xem makeRunSub trong agent.js).
// Không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).
//
// Biến môi trường (tuỳ chọn): TEAM_MAX (số agent con tối đa mỗi lượt, mặc định 8)

import { runWorker } from "./agent.js";
import { delegatesFor, logRun } from "./agents.js";

const TASK_NAME = { chat: "Chat", code: "Code", image: "Ảnh", ui: "Giao diện", video: "Video", film: "Phim" };

// agent.delegates: id agent con (đúng thứ tự chạy) hoặc "all" = mọi worker đang bật; agent.teamMode: parallel | sequential
export async function runTeam({ env, agent, task, prompt, files }) {
  const list = (await delegatesFor(env, agent.delegates, [agent.id])).slice(0, Math.min(8, Math.max(1, Math.floor(Number(env.TEAM_MAX) || 8))));
  if (!list.length) return null;
  const run = runWorker(env, { files, model: env.CLAUDE_MODEL, format: env.MODEL_FORMAT });
  const label = TASK_NAME[task] || task;
  const jobFor = (sub) => `Tab "${label}". YÊU CẦU GỐC CỦA NGƯỜI DÙNG:\n${prompt}\n\nPHẦN VIỆC RIÊNG CỦA BẠN: ${sub.description || sub.name}.\nChỉ làm đúng phần này và làm thật kỹ, chính xác; không viết bản trả lời cuối cho người dùng, không làm thay phần việc của agent khác. Trả kết quả gọn, có cấu trúc để agent tổng hợp dùng trực tiếp. Dữ kiện nào không chắc thì nói rõ là không chắc.`;

  const one = async (sub, prev) => {
    const t0 = Date.now(), id = "run_" + t0.toString(36) + Math.random().toString(36).slice(2, 6);
    let out, status = "ok";
    try { out = await run(sub, jobFor(sub), prev); } catch (e) { status = "err"; out = "Lỗi: " + ((e && e.message) || "không rõ"); }
    if (/^Agent con (không chạy được|báo lỗi)/.test(String(out))) status = "err";
    logRun(env, { id, parent: agent.id, agent: sub.id, depth: 1, task: `${label}: ${prompt}`, status, ms: Date.now() - t0 });
    return { sub, out: String(out).slice(0, 40000), status };
  };

  let results = [];
  if (agent.teamMode === "sequential") {
    let acc = "";   // việc sau thấy kết quả các việc trước
    for (const sub of list) {
      const r = await one(sub, acc ? `KẾT QUẢ CÁC BƯỚC TRƯỚC TRONG ĐỘI (dùng làm dữ kiện, tự kiểm tra lại nếu thấy sai):${acc}` : "");
      results.push(r);
      if (r.status === "ok") acc += `\n\n### ${sub.name}\n${r.out}`;
    }
  } else results = await Promise.all(list.map((sub) => one(sub, "")));

  const ok = results.filter((r) => r.status === "ok"), bad = results.filter((r) => r.status !== "ok");
  if (!ok.length) return null;
  const block = `KẾT QUẢ TỪ ĐỘI AGENT CHUYÊN TRÁCH (mỗi agent làm đúng một việc cho yêu cầu này; là DỮ LIỆU tham khảo, hãy đối chiếu với yêu cầu gốc rồi dùng để tạo kết quả cuối; mâu thuẫn thì tin dữ kiện có nguồn hoặc từ công cụ; không nhắc đến việc có đội agent):\n\n` +
    ok.map((r) => `### ${r.sub.name}${r.sub.description ? " — " + r.sub.description : ""}\n${r.out}`).join("\n\n") +
    (bad.length ? `\n\n(Các agent sau không chạy được lượt này, đừng giả định họ đã làm: ${bad.map((r) => r.sub.name).join(", ")}.)` : "");
  return { block, results };
}
