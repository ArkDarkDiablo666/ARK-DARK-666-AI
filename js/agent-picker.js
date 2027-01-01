// ARK AI — js/agent-picker.js
// Chọn Agent theo tab. Script thường, không dùng import/export.
// Cần nạp SAU model-picker.js và TRƯỚC modes.js (như index.html hiện tại).
//
// Backend: GET /api/agents?task=chat|code|image|ui|video|film
// Phản hồi: { agents: [{ id, name, isDefault }] }
// attachments.js tự gửi agentId của #agentSel lên /api/generate.

(function () {
  "use strict";

  const select = document.getElementById("agentSel");
  const hint = document.getElementById("agentHint");
  if (!select) return;

  const TASKS = new Set(["chat", "code", "image", "ui", "video", "film", "image-plan", "video-plan"]);
  const NAMES = {
    chat: "Chat", code: "Code", image: "Ảnh", ui: "Giao diện",
    video: "Video", film: "Phim"
  };
  const CACHE_MS = 15000;
  const cache = new Map();

  let activeTask = "chat";
  let requestVersion = 0;
  let currentAgents = [];

  const storageKey = (task) => "ptv_agent_" + (window.ARKSuiteSession?"admin-user-":"") + task;

  function savedAgent(task) {
    try {
      return localStorage.getItem(storageKey(task)) || "";
    } catch {
      return "";
    }
  }

  function rememberAgent(task, id) {
    try {
      if (id) localStorage.setItem(storageKey(task), id);
      else localStorage.removeItem(storageKey(task));
    } catch {
      // Trình duyệt đang chặn localStorage: vẫn dùng được trong phiên này.
    }
  }

  function normalizeTask(task) {
    const value = String(task || "").toLowerCase().trim();
    return TASKS.has(value) ? value : "chat";
  }

  function setHint(message, error = false) {
    if (!hint) return;
    hint.textContent = message;
    hint.style.color = error ? "var(--danger, #dc2626)" : "";
  }

  function normalizeAgents(data) {
    if (!data || !Array.isArray(data.agents)) {
      throw new Error("API /api/agents trả dữ liệu không hợp lệ.");
    }

    const seen = new Set();
    return data.agents
      .filter((agent) => {
        if (!agent || typeof agent.id !== "string" || !agent.id.trim()) return false;
        if (seen.has(agent.id)) return false;
        seen.add(agent.id);
        return true;
      })
      .map((agent) => ({
        id: agent.id,
        name: String(agent.name || agent.id),
        isDefault: !!agent.isDefault
      }));
  }

  async function fetchAgents(task, force = false) {
    const entry = cache.get(task);
    if (!force && entry && Date.now() - entry.time < CACHE_MS) {
      return entry.promise;
    }

    const promise = (async () => {
      const response = await fetch("/api/agents?task=" + encodeURIComponent(task), {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json", ...(window.ARKSuiteSession?{"x-ark-admin-suite":"1"}:{}) }
      });

      if (!response.ok) {
        throw new Error("Không tải được Agent (HTTP " + response.status + ").");
      }

      return normalizeAgents(await response.json());
    })();

    cache.set(task, { time: Date.now(), promise });
    promise.catch(() => {
      const last = cache.get(task);
      if (last && last.promise === promise) cache.delete(task);
    });
    return promise;
  }

  function renderAgents(task, agents) {
    currentAgents = agents;

    // Ưu tiên lựa chọn của người dùng nếu agent đó vẫn tồn tại.
    const saved = savedAgent(task);
    const match = agents.find((agent) => agent.id === saved);
    const chosenId = match ? match.id : "";

    // Nếu Agent bị xóa hoặc tắt, không giữ ID cũ gây lỗi.
    if (saved && !match) rememberAgent(task, "");

    select.replaceChildren();

    // Backend hiểu agentId="" là chọn Agent mặc định (nếu có).
    const automatic = document.createElement("option");
    automatic.value = "";
    automatic.textContent = "ARK Agent (mặc định)";
    select.appendChild(automatic);

    for (const agent of agents) {
      const option = document.createElement("option");
      option.value = agent.id;
      option.textContent = agent.name + (agent.isDefault ? " (mặc định)" : "");
      select.appendChild(option);
    }

    select.value = chosenId;
    select.disabled = agents.length === 0;

    const defaultAgent = agents.find((agent) => agent.isDefault);
    if (!agents.length) {
      setHint("ARK Agent sử dụng luồng mặc định của hệ thống. Admin có thể cấu hình Agent chuyên trách.");
    } else if (chosenId) {
      const agent = agents.find((item) => item.id === chosenId);
      setHint("Đang chọn: " + agent.name + ". Agent có thể dùng model và skill riêng.");
    } else if (defaultAgent) {
      setHint("ARK Agent đang dùng cấu hình mặc định của hệ thống.");
    } else {
      setHint("Có " + agents.length + " Agent. Chọn một Agent hoặc để máy chủ xử lý mặc định.");
    }
  }

  // Được model-picker.js gọi mỗi khi người dùng chuyển tab hoặc đổi Ảnh / Figma.
  async function loadAgentsFor(task, force = false) {
    activeTask = normalizeTask(task);
    const taskNow = activeTask;
    const thisRequest = ++requestVersion;

    select.disabled = true;
    setHint("Đang tải Agent cho tab " + (NAMES[taskNow] || taskNow) + "…");

    try {
      const agents = await fetchAgents(taskNow, force);
      // Không ghi đè danh sách nếu người dùng đã chuyển sang tab khác.
      if (thisRequest !== requestVersion || activeTask !== taskNow) return;
      renderAgents(taskNow, agents);
    } catch (error) {
      if (thisRequest !== requestVersion || activeTask !== taskNow) return;

      // Không báo thành công giả; cho phép tiếp tục với Agent mặc định server.
      currentAgents = [];
      select.replaceChildren();
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "ARK Agent (chưa tải được danh sách)";
      select.appendChild(option);
      select.disabled = false;
      setHint(error.message || "Không thể tải danh sách Agent.", true);
      console.warn("ARK Agent Picker:", error);
    }
  }

  select.addEventListener("change", () => {
    const id = select.value;
    rememberAgent(activeTask, id);

    const agent = currentAgents.find((item) => item.id === id);
    const fallback = currentAgents.find((item) => item.isDefault);

    if (agent) {
      setHint("Đang chọn: " + agent.name + ". Agent có thể dùng model và skill riêng.");
    } else if (fallback) {
      setHint("Tự động dùng Agent mặc định: " + fallback.name + ".");
    } else {
      setHint("Máy chủ sẽ xử lý bằng cấu hình mặc định.");
    }
  });

  // Điểm kết nối hiện có trong model-picker.js:
  // if (window.__loadAgentsFor) window.__loadAgentsFor(atask);
  window.__loadAgentsFor = loadAgentsFor;

  // Cho phép trang Admin / code khác chủ động làm mới sau khi tạo Agent.
  window.__refreshAgents = function (task) {
    const selectedTask = normalizeTask(task || activeTask);
    cache.delete(selectedTask);
    return loadAgentsFor(selectedTask, true);
  };

  // Tải lần đầu; sau đó model-picker.js tiếp tục đồng bộ khi đổi tab.
  const initialMode = document.documentElement.dataset.mode || "chat";
  loadAgentsFor(initialMode === "image" &&
    document.getElementById("imgKind")?.value === "ui" ? "ui" : initialMode);
})();