
/*
 * ARK UI V12
 *
 * Bulk selection:
 * Agent, Skill, Tool, GitHub Skill.
 *
 * Keep Web and Review enabled.
 */

(() => {
  "use strict";

  if (window.__arkUIV12) return;

  window.__arkUIV12 = true;

  const $ = id => document.getElementById(id);

  // =========================================
  // 1. WEB + REVIEW LUON BAT
  // =========================================

  for (const id of [
    "webOn",
    "autoReview"
  ]) {
    const el = $(id);

    if (!el) continue;

    el.checked = true;

    const label = el.closest("label");

    if (label) {
      label.hidden = true;
    }

    if (
      id === "webOn" &&
      label?.nextElementSibling
        ?.classList.contains("hint")
    ) {
      label.nextElementSibling.hidden = true;
    }

    el.addEventListener("change", () => {
      el.checked = true;
    });
  }

  // Phan duoi chi ap dung Admin.

  if (!$("agTools")) return;

  // =========================================
  // 2. NHOM DUOC HO TRO
  // =========================================

  const scopes = [
    ["agTasks", "Tab áp dụng"],
    ["agTools", "Công cụ"],
    ["agSkills", "Skill của Agent"],
    ["agDeleg", "Agent chuyên trách"],
    ["skTabs", "Tab của Skill"],
    ["ghList", "Skill nhập GitHub"]
  ];

  // =========================================
  // 3. LAY CAC CHECKBOX CO THE CHON
  // =========================================

  function candidates(scope) {
    return [
      ...scope.querySelectorAll(
        'input[type="checkbox"]'
      )
    ].filter(el => {
      if (el.disabled) return false;

      // Bo qua nhung muc an boi bo loc.
      // Khong tinh trang thai an cua form cha:
      // Agent co the chua mo khi khoi tao.
      for (
        let p = el;
        p && p !== scope.parentElement;
        p = p.parentElement
      ) {
        if (p.hidden) return false;
      }

      return true;
    });
  }

  // =========================================
  // 4. HIEN THI SO LUONG DA CHON
  // =========================================

  function updateBar(bar, scope) {
    const list = candidates(scope);

    const selected = list.filter(
      el => el.checked
    ).length;

    const count = bar.querySelector(
      ".ark-bulk-count"
    );

    if (count) {
      count.textContent =
        `${selected}/${list.length} đã chọn`;
    }

    bar.querySelectorAll("button").forEach(
      button => {
        button.disabled = list.length === 0;
      }
    );
  }

  // =========================================
  // 5. TAO THANH CHON TAT CA
  // =========================================

  function makeBar(
    scope,
    caption,
    isGroup = false
  ) {
    const bar = document.createElement("div");

    bar.className =
      "ark-bulk-bar" +
      (isGroup ? " ark-bulk-group" : "");

    bar.dataset.arkBulkBar =
      scope.id || "group";

    const actions = [
      ["all", "Chọn tất cả"],
      ["none", "Bỏ chọn tất cả"]
    ];

    for (const [action, label] of actions) {
      const button =
        document.createElement("button");

      button.type = "button";
      button.textContent = label;

      button.dataset.arkBulkAction =
        action;

      button.addEventListener(
        "click",
        () => {
          const list = candidates(scope);

          const checked = action === "all";

          for (const cb of list) {
            if (cb.checked === checked) {
              continue;
            }

            cb.checked = checked;

            cb.dispatchEvent(
              new Event("change", {
                bubbles: true
              })
            );
          }

          updateBar(bar, scope);
        }
      );

      bar.append(button);
    }

    const count =
      document.createElement("span");

    count.className = "ark-bulk-count";

    count.setAttribute(
      "aria-live",
      "polite"
    );

    bar.append(count);

    updateBar(bar, scope);

    return bar;
  }

  // =========================================
  // 6. THEM CHON TAT CA CHO TUNG KHU
  // =========================================

  function ensureBar(id, label) {
    const scope = $(id);

    if (!scope) return;

    const marker =
      "arkBulkFor" + id;

    if ($(marker)) return;

    const bar = makeBar(scope, label);

    bar.id = marker;

    scope.before(bar);

    // Cap nhat khi click checkbox rieng.
    scope.addEventListener(
      "change",
      () => updateBar(bar, scope)
    );

    // Danh sach Skill/Agent duoc tao lai
    // khi mo form chinh sua.
    new MutationObserver(() => {
      updateBar(bar, scope);
    }).observe(scope, {
      childList: true
    });
  }

  for (const [id, label] of scopes) {
    ensureBar(id, label);
  }

  // =========================================
  // 7. CHON TAT CA TRONG TUNG NHOM TOOL
  // =========================================

  const tools = $("agTools");

  let raf = 0;

  function ensureGroups() {
    const groups = tools.querySelectorAll(
      ":scope > .tgroup"
    );

    for (const group of groups) {
      // Khong tao trung.
      if (
        group.querySelector(
          ":scope > .ark-bulk-bar"
        )
      ) {
        continue;
      }

      const bar = makeBar(
        group,
        "Nhóm",
        true
      );

      const heading = group.querySelector(
        ":scope > h5"
      );

      if (heading) {
        heading.after(bar);
      } else {
        group.prepend(bar);
      }

      group.addEventListener(
        "change",
        () => updateBar(bar, group)
      );
    }

    const global = $(
      "arkBulkForagTools"
    );

    if (global) {
      updateBar(global, tools);
    }
  }

  function scheduleGroups() {
    if (raf) return;

    raf = requestAnimationFrame(() => {
      raf = 0;
      ensureGroups();
    });
  }

  // Chi theo doi danh sach nhom Tool.
  // Khong theo doi toan bo document.
  new MutationObserver(
    scheduleGroups
  ).observe(tools, {
    childList: true
  });

  $("agToolFind")?.addEventListener(
    "input",
    () => requestAnimationFrame(
      ensureGroups
    )
  );

  ensureGroups();

  // =========================================
  // 8. SKILL NHAP TU GITHUB
  // =========================================

  const gh = $("ghList");

  gh?.addEventListener(
    "change",
    () => {
      const bar = $(
        "arkBulkForghList"
      );

      if (bar) {
        updateBar(bar, gh);
      }
    }
  );

})();
