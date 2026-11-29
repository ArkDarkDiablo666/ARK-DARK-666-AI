// ARK AI — js/api.js
// Tạo kịch bản video chuyển động bằng /api/generate và nạp kịch bản lên canvas.
// Script thường (KHÔNG phải ES module), theo đúng thứ tự nạp trong index.html.
//
// Các thành phần dùng chung được khai báo trong các script khác:
//   core.js         : $, cv, script, total, offset, sizeOf, normAspect
//   notify.js       : setStatus, fmt, clamp, Dlg, PAUSE_MSG
//   theme.js        : setBusy, revealWork, seek
//   attachments.js  : post, attach
//   canvas-video.js : stop, draw
//   video-ai.js     : genRealVideo (khi chọn model tạo video thật)
//
// Chú ý: post() đã được quản lý trong attachments.js, không khai báo lại ở đây.

const ARK_VIDEO_CHUNK_SECONDS = 90;
const ARK_VIDEO_MAX_CONTINUES = 6;

// Chuẩn hoá cảnh trước khi tính thời lượng và đưa vào canvas.
// Giữ nguyên các trường mở rộng của scene (mesh/animation/... không bị mất).
function arkVideoNormalizeScene(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const duration = Number(value.duration);
  return {
    ...value,
    duration: clamp(Number.isFinite(duration) && duration > 0 ? duration : 3, 1, 10),
    elements: Array.isArray(value.elements) ? value.elements.filter((el) => el && typeof el === "object") : [],
  };
}

function arkVideoNormalizeScript(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.scenes)) {
    throw new Error("Kịch bản không đúng định dạng: thiếu mảng scenes.");
  }
  const scenes = value.scenes.map(arkVideoNormalizeScene).filter(Boolean);
  if (!scenes.length) throw new Error("Kịch bản không có cảnh hợp lệ.");
  return {
    ...value,
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : "Video",
    scenes,
  };
}

function arkVideoSeconds(scenes) {
  return scenes.reduce((sum, scene) => sum + scene.duration, 0);
}

function arkVideoPaused(error) {
  return !!error && (error.name === "AbortError" || String(error.message || error) === PAUSE_MSG);
}

// Gửi yêu cầu tạo kịch bản video theo từng phần để không vượt trần output token.
// Nếu chọn model video thật (Veo/Sora/...), chuyển cho video-ai.js xử lý.
async function genVideo() {
  if ($("workspace").classList.contains("busy")) return;

  const prompt = String($("prompt").value || "").trim();
  if (!prompt && !attach.length) {
    setStatus("Hãy nhập mô tả video hoặc đính kèm tài liệu.", true);
    return;
  }

  if ($("model").selectedOptions[0]?.dataset.kind === "video") {
    return genRealVideo(prompt);
  }

  const rawAspect = $("aspect").value;
  const aspect = normAspect(rawAspect);
  if (!aspect) {
    setStatus("Tỉ lệ chưa hợp lệ. Ví dụ: 16:9, 4:5, 21:9 hoặc 1920x1080.", true);
    return;
  }

  const durationValue = Number($("duration").value);
  const durationUnit = Number($("dunit").value);
  const requested = Math.max(3, Math.round(
    (Number.isFinite(durationValue) && durationValue > 0 ? durationValue : 20) *
    (Number.isFinite(durationUnit) && durationUnit > 0 ? durationUnit : 1)
  ));
  if (!Number.isFinite(requested)) {
    setStatus("Thời lượng video không hợp lệ.", true);
    return;
  }

  const parts = Math.ceil(requested / ARK_VIDEO_CHUNK_SECONDS);
  if (parts > 6) {
    const ok = await Dlg.confirm(
      `Video ${fmt(requested)} sẽ chia thành ${parts} phần, cần nhiều lượt gọi AI và có thể tốn nhiều token. Tiếp tục?`,
      { ok: "Tiếp tục" }
    );
    if (!ok) return;
  }

  stop();
  setBusy(true);

  const scenes = [];
  let title = "Video";
  let recap = "";
  let incomplete = false;
  let failure = null;
  let paused = false;

  try {
    for (let part = 1; part <= parts; part++) {
      const target = Math.min(ARK_VIDEO_CHUNK_SECONDS, requested - (part - 1) * ARK_VIDEO_CHUNK_SECONDS);
      let generated = 0;
      let finishedPart = false;

      for (let attempt = 0; attempt < ARK_VIDEO_MAX_CONTINUES; attempt++) {
        if (runCtl?.signal.aborted) throw new Error(PAUSE_MSG);
        const remaining = Math.max(3, Math.round(target - generated));
        const label = parts > 1 ? `Phần ${part}/${parts}` : "Kịch bản";
        setStatus(
          `${label}: AI đang ${attempt ? `viết tiếp lần ${attempt + 1}` : "tạo cảnh"}… ` +
          `(${scenes.length} cảnh, khoảng ${fmt(arkVideoSeconds(scenes))}/${fmt(requested)})`
        );

        // KHÔNG truyền dữ liệu trực tiếp qua fetch ở đây: post() giữ đăng nhập,
        // agentId, model, tự chuyển model dự phòng và AbortController.
        const data = await post({
          mode: "video",
          prompt,
          duration: remaining,
          aspect,
          style: String($("vstyle")?.value || "").trim(),
          files: attach,
          part,
          parts,
          recap,
          cont: attempt > 0,
          svg: !!$("vidChat")?.checked,
        });

        const received = arkVideoNormalizeScript(data?.script);
        if (part === 1 && attempt === 0) title = received.title;

        scenes.push(...received.scenes);
        generated += arkVideoSeconds(received.scenes);

        // Máy chủ dùng recap để các phần nối tiếp không lặp chữ và không mở đầu lại.
        const text = received.scenes.flatMap((sc) => sc.elements
          .filter((el) => el.type === "text" && typeof el.text === "string")
          .map((el) => el.text)).join(" | ");
        recap = (recap ? recap + " | " : "") + text;
        recap = recap.slice(-700);

        // Đã đạt ít nhất 85% mục tiêu của phần này thì kết thúc phần.
        // Trường hợp model trả thiếu dù không báo truncated vẫn xin tiếp.
        if (generated >= target * 0.85) {
          finishedPart = true;
          break;
        }
      }

      if (!finishedPart) incomplete = true;
    }
  } catch (error) {
    paused = arkVideoPaused(error);
    failure = error instanceof Error ? error : new Error(String(error));
  } finally {
    setBusy(false);
  }

  if (!scenes.length) {
    setStatus(paused ? PAUSE_MSG : (failure?.message || "Không tạo được kịch bản video."), !paused);
    return;
  }

  try {
    // Cho xem cả những cảnh đã hoàn thành trước khi người dùng dừng/yêu cầu lỗi.
    loadScript({ title, scenes }, rawAspect);
    revealWork();
  } catch (error) {
    setStatus("Không hiển thị được kịch bản: " + (error.message || error), true);
    return;
  }

  const actual = Math.round(total);
  if (paused) {
    setStatus(`Đã tạm dừng. Giữ được ${scenes.length} cảnh (${fmt(actual)}/${fmt(requested)}).`);
  } else if (failure) {
    setStatus(`Đã tạo được ${scenes.length} cảnh (${fmt(actual)}/${fmt(requested)}), sau đó gặp lỗi: ${failure.message}`, true);
  } else if (incomplete || actual < requested * 0.85) {
    setStatus(
      `Kịch bản chưa đủ thời lượng: ${fmt(actual)}/${fmt(requested)}. ` +
      "Có thể tăng MAX_TOKENS_VIDEO hoặc chia yêu cầu thành các video ngắn hơn.",
      true
    );
  } else {
    setStatus("Đã hoàn tất. Bấm Phát để xem hoặc Xuất video để tải về.");
  }
}

// Nạp kịch bản: dùng chung cho tạo mới, khôi phục từ lịch sử và nhập file JSON.
// Giữ chữ ký loadScript(s, aspect) để các file khác không phải thay đổi.
function loadScript(s, aspect) {
  const nextScript = arkVideoNormalizeScript(s);

  // Dừng animation cũ trước khi đổi kịch bản; tránh tiếp tục phát bằng total cũ.
  stop();

  const realVideo = $("rv");
  if (realVideo) {
    if (typeof realVideo.pause === "function") realVideo.pause();
    realVideo.hidden = true;
  }
  if ($("rvBar")) $("rvBar").hidden = true;

  script = nextScript;
  total = arkVideoSeconds(script.scenes);
  offset = 0;

  const [width, height] = sizeOf(aspect || $("aspect")?.value || "16:9");
  cv.width = width;
  cv.height = height;

  $("empty").hidden = true;
  cv.hidden = false;
  $("timeline").hidden = false;
  $("toolbar").hidden = false;
  $("jsonBox").hidden = false;
  $("jsonView").textContent = JSON.stringify(script, null, 2);

  const timeline = $("timeline");
  const playhead = $("playhead");
  if (!playhead) throw new Error("Không tìm thấy phần tử timeline #playhead.");
  timeline.querySelectorAll(".seg").forEach((node) => node.remove());

  let elapsed = 0;
  script.scenes.forEach((scene, index) => {
    const start = elapsed;
    elapsed += scene.duration;

    const segment = document.createElement("button");
    segment.type = "button";
    segment.className = "seg";
    segment.style.flex = String(scene.duration);

    const firstText = scene.elements.find((el) => el.type === "text" && el.text);
    segment.title = firstText ? String(firstText.text).slice(0, 200) : `Cảnh ${index + 1}`;

    const number = document.createElement("b");
    number.textContent = String(index + 1);
    const duration = document.createElement("span");
    duration.textContent = scene.duration.toFixed(1) + "s";
    segment.append(number, duration);

    segment.addEventListener("click", () => seek(start + scene.duration * 0.6));
    timeline.insertBefore(segment, playhead);
  });

  draw(0);
  return script;
}