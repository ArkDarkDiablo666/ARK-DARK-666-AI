
/* ARK_ECC_STUDIO_V1_20261115 */
(() => {
"use strict";

if (window.ARKECCStudioV1) return;

const $ = id => document.getElementById(id);

let files = [];
let source = "";
let query = "";
let shown = 200;
let note = "";

const alert = (msg, kind = "info") => {
  if (typeof window.ARKAdminToast === "function") {
    window.ARKAdminToast(msg, kind, 5000);
  } else {
    console.info("[ARK Studio]", msg);
  }
};

function panel() {
  let box = $("arkEccFiles");
  if (box) return box;

  const host = $("arkStDetail")?.parentElement;
  if (!host) return null;

  box = document.createElement("section");
  box.id = "arkEccFiles";
  box.className = "ark-ecc-files";

  const h = document.createElement("h3");
  h.textContent = "Danh sách file đã kiểm kê";

  const bar = document.createElement("div");
  bar.className = "ark-ecc-toolbar";

  const input = document.createElement("input");
  input.type = "search";
  input.placeholder = "Tìm file theo tên hoặc đường dẫn…";
  input.setAttribute("aria-label", "Tìm file");

  input.addEventListener("input", () => {
    query = input.value.toLocaleLowerCase();
    shown = 200;
    draw();
  });

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "ghost";
  copy.textContent = "Sao chép danh sách";

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(
        files.map(x => x.path).join("\n")
      );
      alert("Đã sao chép danh sách file", "ok");
    } catch (e) {
      alert(
        "Không sao chép được: " + String(e.message || e),
        "err"
      );
    }
  });

  const count = document.createElement("p");
  count.id = "arkEccCount";
  count.className = "ark-ecc-count";
  count.setAttribute("role", "status");

  const list = document.createElement("div");
  list.id = "arkEccList";
  list.className = "ark-ecc-list";
  list.setAttribute("role", "list");

  const more = document.createElement("button");
  more.id = "arkEccMore";
  more.type = "button";
  more.className = "ghost";
  more.textContent = "Hiện thêm 200 file";

  more.addEventListener("click", () => {
    shown += 200;
    draw();
  });

  bar.append(input, copy);
  box.append(h, bar, count, list, more);
  host.append(box);

  return box;
}

function draw() {
  const box = panel();
  if (!box) return;

  const filtered = files.filter(
    f => f.path.toLocaleLowerCase().includes(query)
  );

  $("arkEccCount").textContent =
    `${source}: ${filtered.length}/${files.length} file` +
    (note ? " · " + note : "");

  const list = $("arkEccList");
  const fragment = document.createDocumentFragment();

  for (const f of filtered.slice(0, shown)) {
    const row = document.createElement("div");

    row.className = "ark-ecc-row";
    row.setAttribute("role", "listitem");

    row.textContent =
      (f.path.endsWith("/") ? "▣ " : "▤ ") +
      f.path +
      (Number.isFinite(Number(f.size))
        ? " · " + f.size + " B"
        : "");

    fragment.append(row);
  }

  list.replaceChildren(fragment);

  $("arkEccMore").hidden = shown >= filtered.length;
  box.hidden = false;
}

function showFiles(data, mode = "GitHub") {
  files = Array.isArray(data?.files)
    ? data.files
        .filter(x => x && typeof x.path === "string")
        .map(x => ({
          path: x.path,
          size: x.size
        }))
    : [];

  source = mode;
  note = (data?.warnings || [])
    .filter(Boolean)
    .join(" · ")
    .slice(0, 300);

  query = "";
  shown = 200;

  const box = panel();

  if (box) {
    const input = box.querySelector("input");
    if (input) input.value = "";
    draw();
  }
}

async function zipList(file) {
  if (!file) return;

  if (!/\.(?:zip|apk|jar|aab|appx|ipa)$/i.test(file.name)) {
    showFiles({
      files: [],
      warnings: [
        "EXE/MSI hoặc định dạng không phải ZIP: " +
        "cần companion để kiểm kê cấu trúc."
      ]
    }, "Tệp cục bộ");

    return;
  }

  try {
    const n = file.size;

    const tail = new DataView(
      await file.slice(Math.max(0, n - 66000)).arrayBuffer()
    );

    let end = -1;

    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) {
        end = i;
        break;
      }
    }

    if (end < 0) {
      throw Error("Không tìm thấy ZIP central directory");
    }

    const entries = tail.getUint16(end + 10, true);
    const bytes = tail.getUint32(end + 12, true);
    const off = tail.getUint32(end + 16, true);

    if (
      entries === 65535 ||
      bytes === 0xffffffff ||
      off === 0xffffffff
    ) {
      throw Error("ZIP64: cần companion để kiểm kê đầy đủ");
    }

    if (bytes > 16000000 || off + bytes > n) {
      throw Error("Danh mục ZIP quá lớn hoặc không hợp lệ");
    }

    const dv = new DataView(
      await file.slice(off, off + bytes).arrayBuffer()
    );

    const result = [];
    let p = 0;

    const decoder = new TextDecoder("utf-8", {
      fatal: false
    });

    while (
      p + 46 <= dv.byteLength &&
      result.length < entries
    ) {
      if (dv.getUint32(p, true) !== 0x02014b50) {
        throw Error("Central directory ZIP không hợp lệ");
      }

      const a = dv.getUint16(p + 28, true);
      const b = dv.getUint16(p + 30, true);
      const c = dv.getUint16(p + 32, true);
      const sz = dv.getUint32(p + 24, true);

      if (p + 46 + a + b + c > dv.byteLength) {
        throw Error("Tên file ZIP bị cắt");
      }

      const path = decoder.decode(
        new Uint8Array(
          dv.buffer,
          dv.byteOffset + p + 46,
          a
        )
      );

      result.push({
        path,
        size: sz
      });

      p += 46 + a + b + c;
    }

    if (result.length !== entries) {
      throw Error("ZIP chưa kiểm kê đủ file");
    }

    showFiles({
      files: result
    }, "ZIP · " + file.name);

    alert(
      `Đã đọc danh mục ${entries} mục từ ZIP (không chạy file)`,
      "ok"
    );

  } catch (e) {
    showFiles({
      files: [],
      warnings: [String(e.message || e)]
    }, "ZIP");

    alert(
      "Không kiểm kê được ZIP: " + String(e.message || e),
      "warn"
    );
  }
}

function init() {
  panel();

  $("arkStFile")?.addEventListener("change", e => {
    zipList(e.target.files?.[0]);
  });
}

window.ARKECCStudioV1 = Object.freeze({
  version: "ARK_ECC_STUDIO_V1",
  showFiles,
  zipList
});

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    init,
    { once: true }
  );
} else {
  init();
}

})();
