// ARK_RUBRIC_FRONT_V11
// ARK_REVIEW_REFERENCES_V2
// Tự review code: sau khi AI sinh xong (hoặc bấm "Review code"), gọi server chấm theo checklist trong RULES.md
// và hiện "Nhận xét & gợi ý cải tiến" ngay dưới khung code.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

let reviewBusy = false;

function renderReview(d) {
  const sum = $("codeReviewSum"), body = $("codeReviewBody");
  body.textContent = "";
  sum.textContent = `Nhận xét & gợi ý cải tiến${d.score ? " · " + d.score + "/10" : ""}`;
  const add = (tag, text, cls) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; body.appendChild(el); return el; };
  if (d.summary) add("p", d.summary, "rv-sum");
  // ARK_NOTEBOOK_REVIEW_FRONT_V1: visibly distinguish structure from code correctness.
  for (const nb of d.notebookCoverage || []) {
    const found = (nb.tasks || []).map(t => t.id || t.number).join(', ') || '(không thấy heading)';
    const check = nb.valid
      ? `Đã đọc cấu trúc toàn bộ ${nb.path}: ${nb.totalCells} cell, ${nb.codeCells} cell code, ${nb.executedCells ?? 'chưa rõ'} cell đã chạy, ${nb.outputCells ?? 'chưa rõ'} cell lưu kết quả. Tiêu đề Bài: ${found}. Cần chạy notebook mới kết luận code đúng.`
      : `Notebook ${nb.path} không hợp lệ: ${nb.error || 'không đọc được JSON'}.`;
    add('p', check, nb.valid ? 'rv-sum' : 'rv-warn');
  }

  const section = (title, items, mk) => {
    if (!items.length) return;
    add("h4", title);
    const ul = document.createElement("ul");
    items.forEach((x) => { const li = document.createElement("li"); mk(li, x); ul.appendChild(li); });
    body.appendChild(ul);
  };
  section("Vấn đề cần sửa", d.issues || [], (li, x) => {
    const tag = document.createElement("span"); tag.className = "rv-sev rv-" + x.severity; tag.textContent = { high: "Cao", medium: "Vừa", low: "Nhẹ" }[x.severity] || "Nhẹ";
    li.appendChild(tag);
    if (x.file) { const f = document.createElement("code"); f.textContent = x.file; li.append(" ", f); }
    li.append(" " + x.note);
  });
  section("Gợi ý cải tiến", d.improvements || [], (li, x) => { li.textContent = x; });
  section("Nên cân nhắc nâng cấp", d.upgrades || [], (li, x) => { li.textContent = x; });
  if (!body.children.length) add("p", "Không thấy vấn đề đáng kể.");
}

async function runReview(prompt) {
  if (reviewBusy || !files.length) return;
  reviewBusy = true;
  const box = $("codeReview");
  box.hidden = false; box.open = true;
  $("codeReviewSum").textContent = "Đang review code…"; $("codeReviewBody").textContent = "";
  try {
    const d = await post({ mode: "review", prompt: prompt || "", files: (window.ARKCodeRequirementSourcesV2 || []), codeFiles: files.map((f) => ({ path: f.path, content: f.content })) });
    renderReview(d);
  } catch (e) {
    $("codeReviewSum").textContent = "Chưa review được";
    $("codeReviewBody").textContent = e.message;
  } finally { reviewBusy = false; }
}

$("reviewBtn").addEventListener("click", () => runReview($("prompt").value.trim()));
