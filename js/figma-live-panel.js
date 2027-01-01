
(() => {
  "use strict";

  if (window.__ARK_FIGMA_LIVE_PANEL) return;

  window.__ARK_FIGMA_LIVE_PANEL = true;

  const $ = id => document.getElementById(id);

  function token() {
    const mode = new URLSearchParams(
      location.search
    ).get("embed");

    if (mode === "admin") {
      return sessionStorage.getItem("adm_gid") || "";
    }

    if (mode === "index") {
      return Number(
        localStorage.getItem("ptv_gexp") || 0
      ) > Date.now() + 15000
        ? localStorage.getItem("ptv_gid") || ""
        : "";
    }

    return window.ARKConnGetToken?.() || "";
  }

  function notify(message, type = "info") {
    if (
      typeof window.ARKConnNotify === "function"
    ) {
      return window.ARKConnNotify(
        message,
        type
      );
    }

    if (
      typeof window.ARKConnToast === "function"
    ) {
      return window.ARKConnToast(
        message,
        type
      );
    }
  }

  async function api(
    op,
    data = {},
    get = false
  ) {
    if (!token()) {
      throw Error("Hãy đăng nhập ARK AI.");
    }

    const response = await fetch(
      "/api/figma-live" +
      (
        get
          ? "?op=" + encodeURIComponent(op)
          : ""
      ),
      {
        method: get ? "GET" : "POST",

        headers: {
          "x-google-id": token(),

          ...(
            get
              ? {}
              : {
                  "content-type": "application/json"
                }
          )
        },

        ...(
          get
            ? {}
            : {
                body: JSON.stringify({
                  op,
                  ...data
                })
              }
        )
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw Error(
        result.error ||
        "HTTP " + response.status
      );
    }

    return result;
  }

  const el = (tag, text) => {
    const node = document.createElement(tag);

    if (text != null) {
      node.textContent = text;
    }

    return node;
  };

  function init() {
    if ($("arkFigmaLivePanel")) return;

    const root =
      $("arkFigmaMount") ||
      $("arkWorkspaceFigma") ||
      $("arkUniversalActions") ||
      $("arkFigmaPin")?.closest("section");

    if (!root) return;

    const box = el("div");

    box.id = "arkFigmaLivePanel";

    box.style.cssText = `
      border-top:1px solid var(--line,#393236);
      padding:14px 0;
      margin-top:14px;
      display:grid;
      gap:10px;
    `;

    const heading = el(
      "h3",
      "Figma Live — đọc/sửa layer không dùng REST API"
    );

    const input = el("input");

    input.id = "arkLiveUrl";
    input.placeholder = "Dán URL file Figma";

    input.style.cssText =
      "width:100%;min-height:40px";

    const start = el(
      "button",
      "Tạo mã ghép Plugin"
    );

    start.type = "button";
    start.className = "primary";

    const code = el("pre");

    code.style.cssText =
      "white-space:pre-wrap;overflow-wrap:anywhere";

    const refresh = el(
      "button",
      "Tải phiên và lệnh chờ duyệt"
    );

    refresh.type = "button";
    refresh.className = "ghost";

    const list = el("div");

    list.id = "arkLiveList";

    box.append(
      heading,
      input,
      start,
      code,
      refresh,
      list
    );

    root.append(box);

    start.onclick = async () => {
      try {
        const result = await api(
          "start",
          {
            fileKey: input.value
          }
        );

        code.textContent =
          "Session ID: " + result.sessionId +
          "\nMã ghép (10 phút): " + result.pairCode +
          "\nDán mã vào Plugin trên đúng file.";

        notify(
          "Đã tạo mã ghép Figma Live.",
          "ok"
        );

      } catch (error) {
        notify(error.message, "err");
      }
    };

    refresh.onclick = async () => {
      try {
        const [sessions, jobs] =
          await Promise.all([
            api("sessions", {}, true),
            api("jobs", {}, true)
          ]);

        list.replaceChildren();

        const sessionText = sessions.sessions
          .map(s =>
            s.file_key + " (" + s.state + ")"
          )
          .join(", ");

        list.append(
          el(
            "p",
            "Phiên: " + (
              sessionText || "chưa có"
            )
          )
        );

        for (
          const job of jobs.jobs.filter(
            j => j.state === "pending_approval"
          )
        ) {
          const row = el("div");

          row.style.cssText = `
            border:1px solid var(--line,#444);
            padding:10px;
            border-radius:9px;
            margin-bottom:8px;
          `;

          const target = sessions.sessions.find(
            s => s.id === job.session_id
          );

          row.append(
            el(
              "strong",
              job.action + " / " + job.id
            )
          );

          row.append(
            el(
              "p",
              "File: " + (
                target?.file_key || "không rõ"
              )
            )
          );

          row.append(
            el(
              "pre",
              JSON.stringify(
                job.args || {},
                null,
                2
              )
            )
          );

          for (
            const [approve, title] of [
              [true, "Duyệt lệnh"],
              [false, "Từ chối"]
            ]
          ) {
            const button = el(
              "button",
              title
            );

            button.type = "button";
            button.className =
              approve ? "primary" : "ghost";

            button.onclick = async () => {
              if(row.dataset.ark87Busy)return;
              row.dataset.ark87Busy='1';const buttons=[...row.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
              let progress;try {
                if(!window.ARKUIV71)throw Error('Chưa nạp hộp xác nhận ARK.');
                if(!await window.ARKUIV71.ask(approve?'Xác nhận cho Plugin sửa node Figma?':'Từ chối lệnh Figma này?')){window.ARKUIV71.notify('Đã hủy thao tác.','info');return;}
                progress=window.ARKUIV71.notify('Đang gửi quyết định…','run',0);
                await api("approve",{jobId:job.id,approve});
                progress.finish(approve?'Đã duyệt lệnh.':'Đã từ chối.','ok');
                refresh.click();
              } catch(error){if(progress)progress.finish(error.message,'err');else notify(error.message,'err');}
              finally{delete row.dataset.ark87Busy;buttons.forEach(b=>b.disabled=false);}
            };

            row.append(button);
          }

          list.append(row);
        }

      } catch (error) {
        notify(error.message, "err");
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }

  window.addEventListener(
    "load",
    init,
    { once: true }
  );
})();
