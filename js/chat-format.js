// Định dạng phản hồi: markdown, tô màu code, dựng demo.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Chat -----
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  // ===== Định dạng phản hồi: markdown có bố cục, tô màu code, dựng demo =====
  const Fmt = (() => {
    const E = esc;
    const R = String.raw;

    // ---------- Tô màu code ----------
    const set = (s) => new Set(s.split(/\s+/));
    const KW = {
      sol: set("pragma solidity import as from contract interface library abstract is using for function modifier event error struct enum mapping constructor fallback receive returns return if else while do break continue emit revert require assert new delete try catch public private internal external view pure payable virtual override constant immutable memory storage calldata indexed anonymous unchecked assembly let type this super selfdestruct wei gwei ether seconds minutes hours days weeks msg block tx abi"),
      js: set("as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield interface type enum implements declare namespace readonly abstract public private protected keyof"),
      py: set("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self cls end begin do unless then module require"),
      sh: set("if then else elif fi for while do done case esac in function return exit export local echo cd ls cat grep sed awk sudo apt npm pip git docker curl set unset source alias foreach param begin process Write-Host Get-Item Set-Location"),
      sql: set("select from where group by order having limit offset insert into values update set delete create alter drop table index view join left right inner outer full cross on as and or not null is in like between exists union all distinct case when then else end primary key foreign references default unique constraint database with begin commit rollback"),
      c: set("abstract as auto break case catch char class const constexpr continue default defer delete do double else enum explicit export extends extern final finally float fn for foreach func go goto if impl implements import in include inline instanceof int interface internal is let long loop match mod mut namespace new nil null operator override package private protected pub public readonly ref return sealed short signed sizeof static struct super switch template this throw throws trait try typedef typename union unsafe unsigned use using val var virtual void volatile where while yield fun when object companion data lateinit suspend open init guard echo function fn array"),
    };
    const LIT = set("true false null undefined NaN Infinity None True False nil TRUE FALSE NULL");
    const LANG = {
      sol: "sol", solidity: "sol",
      js: "js", javascript: "js", jsx: "js", ts: "js", typescript: "js", tsx: "js", mjs: "js", cjs: "js", node: "js",
      json: "json", jsonc: "json", json5: "json", py: "py", python: "py", rb: "py", ruby: "py",
      sh: "sh", bash: "sh", shell: "sh", zsh: "sh", powershell: "sh", ps1: "sh", pwsh: "sh", bat: "sh", cmd: "sh", dockerfile: "sh",
      sql: "sql", mysql: "sql", postgres: "sql", postgresql: "sql", tsql: "sql",
      html: "html", htm: "html", xml: "html", svg: "html", vue: "html", xhtml: "html",
      css: "css", scss: "css", less: "css",
      yaml: "yml", yml: "yml", toml: "yml", ini: "yml", env: "yml",
      java: "c", c: "c", h: "c", cpp: "c", "c++": "c", cs: "c", csharp: "c", go: "c", golang: "c", rust: "c", rs: "c", php: "c", kotlin: "c", kt: "c", swift: "c", dart: "c",
      diff: "diff", patch: "diff",
      md: "", markdown: "", text: "", txt: "", plain: "", plaintext: "", log: "", csv: "",
    };
    const guess = (c) => {
      if (/^\s*(\/\/\s*SPDX-License|pragma\s+solidity)/m.test(c)) return "sol";
      if (/^\s*<(!doctype|html|div|svg|body|head|\?xml)/i.test(c)) return "html";
      if (/^\s*[{[]/.test(c) && /"\s*:/.test(c)) return "json";
      if (/^\s*(def |import \w+$|from \w+ import|class \w+.*:\s*$)/m.test(c)) return "py";
      if (/^\s*(\$ |#!\/bin\/(ba)?sh|sudo |npm |pip |git )/m.test(c)) return "sh";
      if (/\b(const|let|var|function|=>|console\.log|require\()/.test(c)) return "js";
      if (/^\s*(select|insert|update|create)\b/im.test(c)) return "sql";
      if (/^[^{}\n]+\{[^}]*:[^}]*;[^}]*\}/m.test(c)) return "css";
      return "";
    };

    // Duyệt chuỗi theo regex: phần không khớp được escape, phần khớp do fn dựng
    const scan = (s, re, fn) => {
      let out = "", last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        out += E(s.slice(last, m.index)) + fn(m, m.index);
        last = re.lastIndex;
        if (m[0] === "") re.lastIndex++;
      }
      return out + E(s.slice(last));
    };
    const sp = (c, t) => `<span class="tk-${c}">${E(t)}</span>`;

    const STR = R`"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'`;
    const BTICK = "`(?:\\\\.|[^`\\\\])*`?";
    const genCache = {};
    const genRe = (f) => genCache[f] || (genCache[f] = new RegExp(
      "(" + (f === "py" || f === "sh" || f === "yml" ? R`#[^\n]*` : f === "sql" ? R`--[^\n]*|/\*[\s\S]*?(?:\*/|$)` : R`//[^\n]*|/\*[\s\S]*?(?:\*/|$)`) + ")" +
      "|(" + (f === "py" ? R`"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|` : "") + STR + (f === "js" || f === "sh" || f === "c" ? "|" + BTICK : "") + ")" +
      "|(" + R`\b0x[\da-fA-F]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b` + ")" +
      "|(" + R`\$\{[^}\n]*\}` + ")" +
      "|(" + (f === "sh" || f === "yml" ? R`[A-Za-z_$][\w$-]*` : R`[A-Za-z_$][\w$]*`) + ")" +
      "|(" + R`@[A-Za-z_][\w.]*` + ")", "g"));

    function hlGen(code, f) {
      const kws = KW[f] || null;
      const keyCtx = f === "json" || f === "yml" || f === "js" || f === "py";
      return scan(code, genRe(f), (m, i) => {
        const t = m[0];
        if (m[1] !== undefined) return sp("c", t);
        if (m[2] !== undefined) {
          if (keyCtx && /^[ \t]*:(?!:)/.test(code.slice(i + t.length, i + t.length + 12))) {
            if (f === "json" || f === "yml") return sp("p", t);
            let j = i - 1; while (j >= 0 && /\s/.test(code[j])) j--;
            if (j < 0 || code[j] === "{" || code[j] === ",") return sp("p", t);
          }
          return sp("s", t);
        }
        if (m[3] !== undefined) return sp("n", t);
        if (m[4] !== undefined) return sp("v", t);
        if (m[6] !== undefined) return f === "sql" || f === "sh" || f === "json" || f === "yml" ? E(t) : sp("f", t);
        return classifyWord(code, f, kws, t, i);
      });
    }
    function classifyWord(code, f, kws, w, i) {
      const lw = f === "sql" ? w.toLowerCase() : w;
      if (kws && kws.has(lw)) return sp("k", w);
      if (f === "sol" && /^(address|bool|string|bytes\d*|byte|u?int\d*|u?fixed[\dx]*)$/.test(w)) return sp("t", w);
      if (LIT.has(w)) return sp("l", w);
      if (w[0] === "$" && w.length > 1 && f !== "js") return sp("v", w);
      const after = code.slice(i + w.length, i + w.length + 40);
      if ((f === "yml" || f === "json") && /^[ \t]*:(?!:)/.test(after)) return sp("p", w);
      if (/^[ \t]*\(/.test(after) && f !== "sh" && f !== "json" && f !== "yml") return sp("f", w);
      if (f !== "json" && f !== "sh" && f !== "yml" && /^[A-Z][A-Za-z0-9_]+$/.test(w)) return sp("t", w);
      return E(w);
    }

    const ATTR = /([^\s=<>"'\/]+)(?:(\s*=\s*)("[^"]*"?|'[^']*'?|[^\s"'>]+))?/g;
    function markup(s) {
      return scan(s, /(<!\x2d\x2d[\s\S]*?(?:\x2d\x2d>|$))|(<![A-Za-z][^>]*>?)|(<\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?>)?/g, (m) => {
        if (m[1] !== undefined) return sp("c", m[1]);
        if (m[2] !== undefined) return sp("x", m[2]);
        const attrs = scan(m[5] || "", ATTR, (a) => sp("a", a[1]) + (a[2] ? E(a[2]) : "") + (a[3] ? sp("s", a[3]) : ""));
        return sp("x", m[3]) + sp("g", m[4]) + attrs + (m[6] ? sp("x", m[6]) : "");
      });
    }
    function hlHtml(code) {
      const re = /(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2\s*>|$)/gi;
      let out = "", last = 0, m;
      while ((m = re.exec(code))) {
        out += markup(code.slice(last, m.index)) + markup(m[1]) + (m[3] ? hl(m[3], m[2].toLowerCase() === "script" ? "js" : "css") : "") + markup(m[4]);
        last = m.index + m[0].length;
      }
      return out + markup(code.slice(last));
    }
    const CSSRE = new RegExp([
      R`(/\*[\s\S]*?(?:\*/|$))`,                                 // 1 comment
      R`("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)`,           // 2 string
      R`(@[\w-]+[^{;]*)`,                                         // 3 at-rule
      R`(--[\w-]+(?=\s*:)|[\w-]+(?=\s*:(?!:)[^;{}]*[;}]))`,      // 4 property
      R`((?:[.#]?[\w-]+|::?[\w-]+|\*)(?=[^;{}]*\{))`,            // 5 selector
      R`(#[\da-fA-F]{3,8}\b)`,                                    // 6 hex
      R`(-?(?:\d*\.)?\d+(?:px|em|rem|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch|pt|cm|mm|in)?(?![\w-]))`, // 7 number
      R`(--[\w-]+)`,                                              // 8 css var
      R`([\w-]+(?=\())`,                                          // 9 function
    ].join("|"), "g");
    function hlCss(code) {
      return scan(code, CSSRE, (m) => {
        const t = m[0];
        if (m[1] !== undefined) return sp("c", t);
        if (m[2] !== undefined) return sp("s", t);
        if (m[3] !== undefined) { const a = /^(@[\w-]+)([\s\S]*)$/.exec(t); return sp("k", a[1]) + scan(a[2], /\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms)?/g, (q) => sp("n", q[0])); }
        if (m[4] !== undefined) return sp("p", t);
        if (m[5] !== undefined) return sp("t", t);
        if (m[6] !== undefined || m[7] !== undefined) return sp("n", t);
        if (m[8] !== undefined) return sp("v", t);
        return sp("f", t);
      });
    }
    function hlDiff(code) {
      return code.split("\n").map((l) => /^\+(?!\+\+)/.test(l) ? sp("add", l) : /^-(?!--)/.test(l) ? sp("del", l) : /^@@/.test(l) ? sp("h", l) : E(l)).join("\n");
    }
    function hl(code, lang) {
      const key = String(lang || "").toLowerCase().trim();
      let f = LANG[key];
      if (f === undefined) f = guess(code);
      if (!f) return E(code);
      if (code.length > 200000) return E(code);
      try {
        if (f === "html") return hlHtml(code);
        if (f === "css") return hlCss(code);
        if (f === "diff") return hlDiff(code);
        return hlGen(code, f);
      } catch { return E(code); }
    }

    // ---------- Markdown ----------
    const emph = (s) => s
      .replace(/\*\*(?=\S)([\s\S]{0,1500}?\S)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^\w])__(?=\S)([\s\S]{0,1500}?\S)__(?!\w)/g, "$1<strong>$2</strong>")
      .replace(/~~(?=\S)([\s\S]{0,1500}?\S)~~/g, "<del>$1</del>")
      .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]{0,1500}?[^\s*])\*(?![\w*])/g, "$1<em>$2</em>")
      .replace(/(^|[^\w])_(?=[^\s_])([^_\n]{0,1500}?[^\s_])_(?!\w)/g, "$1<em>$2</em>");

    function inline(t) {
      const stash = [];
      const keep = (h) => "\u0001" + (stash.push(h) - 1) + "\u0002";
      let s = E(t);
      s = s.replace(/`([^`\n]+)`/g, (_, c) => keep("<code>" + c + "</code>"));
      s = s.replace(/\[([^\]\n]{1,500})\]\((https?:\/\/[^\s)"'<>]{1,2000})\)/g, (_, a, u) => keep('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + emph(a) + "</a>"));
      s = s.replace(/(^|[\s(>])(https?:\/\/[^\s<>"')]*[^\s<>"').,;:!?])/g, (_, p, u) => p + keep('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + "</a>"));
      s = emph(s).replace(/\n/g, "<br>");
      for (let k = 0; k < 3; k++) s = s.replace(/\u0001(\d+)\u0002/g, (_, i) => stash[+i]);
      return s;
    }

    const FENCE = /^(\s*)(`{3,}|~{3,})[ \t]*([\w+#.-]*)[ \t]*([^`\n]*)$/;
    const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
    const HEAD = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
    const LI = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
    const TSEP = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
    const BQ = /^\s{0,3}>/;

    function listHtml(items) {
      let html = "";
      const st = [];
      for (const it of items) {
        while (st.length && it.ind < st[st.length - 1].ind) html += "</li></" + st.pop().tag + ">";
        let top = st[st.length - 1];
        const want = it.ord ? "ol" : "ul";
        if (top && it.ind === top.ind && top.tag !== want) { html += "</li></" + st.pop().tag + ">"; top = st[st.length - 1]; }
        if (!top || it.ind > top.ind) {
          const tag = want;
          html += "<" + tag + (it.ord && it.num !== 1 ? ' start="' + it.num + '"' : "") + ">";
          st.push({ ind: it.ind, tag });
        } else html += "</li>";
        const tk = /^\[( |x|X)\]\s+(.*)$/s.exec(it.text);
        html += tk ? '<li class="task"><input type="checkbox" disabled' + (tk[1] === " " ? "" : " checked") + ">" + inline(tk[2]) : "<li>" + inline(it.text);
      }
      while (st.length) html += "</li></" + st.pop().tag + ">";
      return html;
    }

    const PREV = (lang, code) => {
      lang = (lang || "").toLowerCase();
      if (lang === "html" || lang === "htm") return true;
      if (lang === "svg") return /<svg[\s>]/i.test(code);
      if (/^(jsx|tsx|react)$/.test(lang)) return /export\s+default|ReactDOM|function\s+[A-Z]\w*\s*\(|const\s+[A-Z]\w*\s*=/.test(code);
      if (/^(sol|solidity)$/.test(lang)) return /\b(contract|library)\s+[A-Za-z_]\w*/.test(code);
      if (/^(js|javascript|ts|typescript|mjs)$/.test(lang)) return /\bReactDOM\b|\bcreateRoot\s*\(/.test(code) && /from\s+["']react|React\./.test(code);
      if (!lang) return /^\s*(<!doctype html|<html[\s>])/i.test(code);
      return false;
    };

    // ---------- Lưu & tải file do AI tạo ra trong code block (bất kể định dạng) ----------
    const GEN_KEY = "ark_ai_gen_files_v1";
    let genFiles = (() => { try { return JSON.parse(localStorage.getItem(GEN_KEY) || "{}"); } catch (e) { return {}; } })();
    let genSaveT = null;
    function persistGenFiles() {
      clearTimeout(genSaveT);
      genSaveT = setTimeout(() => {
        try {
          const names = Object.keys(genFiles);
          if (names.length > 300) { names.sort((a, b) => genFiles[a].t - genFiles[b].t).slice(0, names.length - 300).forEach((n) => delete genFiles[n]); }
          localStorage.setItem(GEN_KEY, JSON.stringify(genFiles));
        } catch (e) {}
      }, 400);
    }
    function mimeFor(name) {
      const ext = (String(name).split(".").pop() || "").toLowerCase();
      const map = { json: "application/json", ipynb: "application/x-ipynb+json", js: "text/javascript", mjs: "text/javascript", ts: "text/plain", jsx: "text/plain", tsx: "text/plain", html: "text/html", htm: "text/html", css: "text/css", py: "text/x-python", md: "text/markdown", csv: "text/csv", txt: "text/plain", xml: "application/xml", svg: "image/svg+xml", sql: "application/sql", sh: "application/x-sh", sol: "text/plain", yml: "application/x-yaml", yaml: "application/x-yaml" };
      return (map[ext] || "text/plain") + ";charset=utf-8";
    }
    function downloadText(name, code) {
      try {
        const blob = new Blob([code], { type: mimeFor(name) });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = name || "file.txt"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } catch (e) {}
    }
    function addGenFile(name, code, lang) {
      genFiles[name] = { code, lang, t: Date.now() };
      persistGenFiles();
      renderGenFileList();
      return name;
    }
    function removeGenFile(name) {
      delete genFiles[name];
      persistGenFiles();
      renderGenFileList();
    }
    // Hộp xem nội dung file AI đã tạo, có tô màu code (dùng lại hl() của chính file này)
    // và 2 nút Sao chép / Tải về ngay trong hộp — không cần quay lại tin nhắn gốc.
    function openGenFileViewer(name) {
      const f = genFiles[name];
      if (!f) return;
      document.getElementById("genViewBox")?.remove();
      const box = document.createElement("div"); box.id = "genViewBox";
      box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px";
      const panel = document.createElement("div");
      panel.style.cssText = "background:var(--bg,#1c1c1e);color:inherit;max-width:820px;width:100%;max-height:82vh;display:flex;flex-direction:column;border-radius:10px;overflow:hidden";
      const head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid rgba(128,128,128,.3)";
      const title = document.createElement("b"); title.textContent = name;
      title.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      const close = () => box.remove();
      const copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "ghost"; copyBtn.textContent = "Sao chép";
      copyBtn.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(f.code); copyBtn.textContent = "Đã chép ✓"; setTimeout(() => { copyBtn.textContent = "Sao chép"; }, 1400); } catch (e) {}
      });
      const dlBtn = document.createElement("button"); dlBtn.type = "button"; dlBtn.className = "ghost"; dlBtn.textContent = "⬇ Tải về";
      dlBtn.addEventListener("click", () => downloadText(name, f.code));
      const x = document.createElement("button"); x.type = "button"; x.className = "ghost"; x.textContent = "✕"; x.addEventListener("click", close);
      head.append(title, copyBtn, dlBtn, x);
      const body = document.createElement("div");
      body.style.cssText = "overflow:auto;padding:16px;flex:1";
      const pre = document.createElement("pre");
      pre.style.cssText = "white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px";
      pre.innerHTML = "<code>" + hl(f.code, f.lang || (name.includes(".") ? name.split(".").pop() : "")) + "</code>";
      body.appendChild(pre);
      box.addEventListener("click", (ev) => { if (ev.target === box) close(); });
      document.addEventListener("keydown", function esc(ev) { if (ev.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
      panel.append(head, body); box.appendChild(panel); document.body.appendChild(box);
    }
    function renderGenFileList() {
      const box = document.getElementById("libBox");
      if (!box) return;
      let wrap = document.getElementById("genFileBox");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "genFileBox";
        wrap.innerHTML = '<label style="margin-top:14px">File AI đã tạo</label><div class="chips" id="genFileList"></div><p class="hint" id="genFileEmpty">Chưa có file nào được AI tạo trong phiên này.</p>';
        box.appendChild(wrap);
      }
      const list = document.getElementById("genFileList"), empty = document.getElementById("genFileEmpty");
      if (!list) return;
      list.textContent = "";
      const names = Object.keys(genFiles).sort((a, b) => genFiles[b].t - genFiles[a].t);
      if (!names.length) { if (empty) empty.hidden = false; return; }
      if (empty) empty.hidden = true;
      names.slice(0, 80).forEach((n) => {
        const chip = document.createElement("span"); chip.className = "chip";
        chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;cursor:default";
        const view = document.createElement("button"); view.type = "button"; view.style.cssText = "all:unset;cursor:pointer";
        view.textContent = "📄 " + n; view.title = "Bấm để xem nội dung";
        view.addEventListener("click", () => openGenFileViewer(n));
        const dl = document.createElement("button"); dl.type = "button"; dl.textContent = "⬇"; dl.title = "Tải về";
        dl.style.cssText = "all:unset;cursor:pointer;opacity:.7";
        dl.addEventListener("click", () => downloadText(n, genFiles[n].code));
        const del = document.createElement("button"); del.type = "button"; del.textContent = "✕"; del.title = "Xoá khỏi danh sách";
        del.style.cssText = "all:unset;cursor:pointer;opacity:.7";
        del.addEventListener("click", () => removeGenFile(n));
        chip.append(view, dl, del);
        list.appendChild(chip);
      });
    }
    renderGenFileList();

    function codeBlock(lang, path, code, codes, live) {
      path = path.replace(/^[:\s"'`]+|["'`\s]+$/g, "");
      const i = codes.push({ lang, path, code }) - 1;
      const label = (lang ? "<b>" + E(lang) + "</b>" : "code") + (path ? " · " + E(path) : "");
      const saveBtn = (!live && path) ? (addGenFile(path, code, lang), '<button type="button" class="save" data-act="save">⬇ Tải về</button>') : "";
      const acts = live ? "" :
        (PREV(lang, code) ? '<button type="button" class="demo" data-act="demo">▶ Xem demo</button>' : "") +
        saveBtn +
        '<button type="button" data-act="copy">Sao chép</button>';
      return '<div class="cb" data-i="' + i + '"><div class="cbh"><span class="cbl">' + label + '</span><span class="cba">' + acts + "</span></div><pre><code>" + hl(code, lang || (path.includes(".") ? path.split(".").pop() : "")) + "</code></pre></div>";
    }

    function blocks(src, live, codes) {
      const L = src.replace(/\r\n?/g, "\n").split("\n");
      const out = [];
      const isStart = (ln, nx) => FENCE.test(ln) || HEAD.test(ln) || HR.test(ln) || BQ.test(ln) || LI.test(ln) || (ln.includes("|") && nx !== undefined && TSEP.test(nx));
      let i = 0, m;
      while (i < L.length) {
        const ln = L[i];
        if (!ln.trim()) { i++; continue; }
        if ((m = FENCE.exec(ln))) {
          const ind = m[1].length, mark = m[2], body = [];
          i++;
          while (i < L.length) {
            const t = L[i].trim();
            if (/^(`{3,}|~{3,})$/.test(t) && t.length >= mark.length && t[0] === mark[0]) { i++; break; }
            body.push(ind ? L[i].replace(new RegExp("^\\s{0," + ind + "}"), "") : L[i]);
            i++;
          }
          out.push(codeBlock(m[3].toLowerCase(), m[4].trim(), body.join("\n"), codes, live));
          continue;
        }
        if ((m = HEAD.exec(ln))) { const n = m[1].length; out.push("<h" + n + ' class="mh">' + inline(m[2]) + "</h" + n + ">"); i++; continue; }
        if (HR.test(ln)) { out.push("<hr>"); i++; continue; }
        if (BQ.test(ln)) {
          const q = [];
          while (i < L.length && BQ.test(L[i])) { q.push(L[i].replace(/^\s{0,3}>\s?/, "")); i++; }
          out.push("<blockquote>" + blocks(q.join("\n"), live, codes) + "</blockquote>");
          continue;
        }
        if (ln.includes("|") && i + 1 < L.length && TSEP.test(L[i + 1])) {
          const cells = (r) => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
          const head = cells(ln), al = cells(L[i + 1]).map((c) => (/^:-+:$/.test(c) ? "al-c" : /-:$/.test(c) ? "al-r" : ""));
          i += 2;
          const rows = [];
          while (i < L.length && L[i].trim() && L[i].includes("|")) { rows.push(cells(L[i])); i++; }
          const td = (tag, c, k) => "<" + tag + (al[k] ? ' class="' + al[k] + '"' : "") + ">" + inline(c) + "</" + tag + ">";
          out.push('<div class="tw"><table><thead><tr>' + head.map((c, k) => td("th", c, k)).join("") + "</tr></thead><tbody>" +
            rows.map((r) => "<tr>" + head.map((_, k) => td("td", r[k] || "", k)).join("") + "</tr>").join("") + "</tbody></table></div>");
          continue;
        }
        if (LI.test(ln)) {
          const items = [];
          while (i < L.length) {
            const l = L[i];
            if (!l.trim()) {
              let j = i + 1;
              while (j < L.length && !L[j].trim()) j++;
              if (j < L.length && j - i <= 2 && LI.test(L[j])) { i = j; continue; }
              break;
            }
            const lm = LI.exec(l);
            if (lm && !HR.test(l)) { items.push({ ind: lm[1].replace(/\t/g, "    ").length, ord: /\d/.test(lm[2]), num: parseInt(lm[2], 10) || 1, text: lm[3] }); i++; continue; }
            if (/^\s+\S/.test(l) && items.length && !FENCE.test(l)) { items[items.length - 1].text += "\n" + l.trim(); i++; continue; }
            break;
          }
          out.push(listHtml(items));
          continue;
        }
        const para = [ln];
        i++;
        while (i < L.length && L[i].trim() && !isStart(L[i], L[i + 1])) { para.push(L[i]); i++; }
        out.push("<p>" + inline(para.join("\n")) + "</p>");
      }
      return out.join("");
    }

    function render(text, live) {
      const codes = [];
      let html;
      try { html = blocks(String(text || ""), !!live, codes); }
      catch { html = "<p>" + E(String(text || "")).replace(/\n/g, "<br>") + "</p>"; }
      return { html, codes };
    }

    // ---------- Dựng tài liệu để xem demo ----------
    const SHIM = '<script>try{localStorage.getItem("x")}catch(e){["localStorage","sessionStorage"].forEach(function(k){var m={};try{Object.defineProperty(window,k,{configurable:true,value:{getItem:function(a){return a in m?m[a]:null},setItem:function(a,v){m[a]=String(v)},removeItem:function(a){delete m[a]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}})}catch(e2){}})}<\/script>';
    const META = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
    function inject(doc, snip, where) {
      if (where === "end") {
        const k = doc.search(/<\/body\s*>/i);
        return k >= 0 ? doc.slice(0, k) + snip + doc.slice(k) : doc + snip;
      }
      const m = /<head(?:\s[^>]*)?>/i.exec(doc) || /<html(?:\s[^>]*)?>/i.exec(doc) || /<!doctype[^>]*>/i.exec(doc);
      return m ? doc.slice(0, m.index + m[0].length) + snip + doc.slice(m.index + m[0].length) : snip + doc;
    }
    const safe = (c, tag) => String(c).replace(new RegExp("</" + tag, "gi"), "<\\/" + tag);

    function reactDoc(code, lang) {
      let s = String(code);
      s = s.replace(/^[ \t]*import\s+["'][^"']+["'];?[ \t]*$/gm, "").replace(/^[ \t]*import\s+[^;"']*?\s+from\s+["'][^"']+["'];?[ \t]*$/gm, (imp) => {
        const r = /import\s+(?:\w+\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s+["']react["']/.exec(imp);
        return r && r[1] ? "const {" + r[1].replace(/\bas\b/g, ":") + "} = React;" : "";
      });
      let name = (/export\s+default\s+(?:function|class)\s+([A-Z]\w*)/.exec(s) || /^\s*export\s+default\s+([A-Z]\w*)\s*;?\s*$/m.exec(s) || [])[1];
      s = s.replace(/export\s+default\s+(?=function|class)/, "").replace(/^\s*export\s+default\s+[A-Z]\w*\s*;?\s*$/m, "");
      if (!name && /export\s+default\s+(?=\(|async)/.test(s)) { s = s.replace(/export\s+default\s+/, "const __App = "); name = "__App"; }
      s = s.replace(/\bexport\s+(?=const|function|class)/g, "");
      if (!name) name = (/(?:function|class|const)\s+(App|[A-Z]\w*)\b/.exec(s) || [])[1] || "App";
      const presets = /^tsx$/i.test(lang) ? '["react",["typescript",{isTSX:true,allExtensions:true}]]' : '["react"]';
      const src = JSON.stringify(s + "\nReactDOM.createRoot(document.getElementById('root')).render(React.createElement(" + name + "));").replace(/</g, "\\u003c");
      return "<!doctype html><html><head>" + META + SHIM +
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"><\/script>' +
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"><\/script>' +
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.9/babel.min.js"><\/script>' +
        '<script src="https://cdn.tailwindcss.com"><\/script>' +
        "<style>body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif}</style></head><body><div id=\"root\"></div>" +
        "<script>(function(){function show(m){document.body.insertAdjacentHTML('beforeend','<pre style=\"color:#b00020;padding:14px;white-space:pre-wrap;font:13px monospace\">'+String(m).replace(/</g,'&lt;')+'</pre>')}" +
        "window.addEventListener('error',function(e){show(e.message)});try{var out=Babel.transform(" + src + ",{presets:" + presets + "}).code;(0,eval)(out)}catch(e){show(e&&e.message||e)}})();<\/script></body></html>";
    }

    // codes: [{lang,path,code}], idx: khối được bấm. Trả về HTML đầy đủ để nhúng vào iframe.
    function buildDoc(codes, idx) {
      let b = codes[idx];
      const lang = (b.lang || "").toLowerCase();
      if (/^(css|scss|less|js|javascript|ts)$/.test(lang)) {
        const h = codes.findIndex((c) => PREV(c.lang, c.code) && /^(html?|)$/.test((c.lang || "").toLowerCase()));
        if (h >= 0) { idx = h; b = codes[h]; }
      }
      const l2 = (b.lang || "").toLowerCase();
      if (/^(sol|solidity)$/.test(l2)) return solDoc(codes, idx);
      // React nhiều file (có Vite hay không): tự biên dịch trong trình duyệt, gói npm lấy từ esm.sh
      if (/^(jsx|tsx|react|html?|js|javascript|ts|typescript|mjs|)$/.test(l2)) { const plan = reactPlan(codes, idx); if (plan) return reactProjectDoc(plan); }
      if (/^(jsx|tsx|react)$/.test(l2)) return reactDoc(b.code, l2);
      if (l2 === "svg") return "<!doctype html><html><head>" + META + '<style>html,body{margin:0;height:100%}body{display:grid;place-items:center;background:#fff}svg{max-width:100%;max-height:100vh}</style></head><body>' + b.code + "</body></html>";
      let html = b.code;
      const byName = new Map(), byPath = new Map(), here = dirOf(String(b.path || "").replace(/\\/g, "/").replace(/^(\.?\/)+/, ""));
      codes.forEach((c, k) => { if (k !== idx && c.path) { byName.set(c.path.split("/").pop().toLowerCase(), k); byPath.set(String(c.path).replace(/\\/g, "/").replace(/^(\.?\/)+/, "").toLowerCase(), k); } });
      const findRef = (ref) => { const r = ref.split("?")[0].split("#")[0]; const full = (r.startsWith("/") ? r.slice(1) : joinPath(here, r)).toLowerCase(); return byPath.has(full) ? byPath.get(full) : byName.get(r.split("/").pop().toLowerCase()); };
      const used = new Set([idx]);
      html = html.replace(/<link\b[^>]*?href=["']([^"']+)["'][^>]*>/gi, (tag, href) => {
        const k = findRef(href);
        if (k === undefined || !/stylesheet|\.css/i.test(tag + href)) return tag;
        used.add(k);
        return "<style>" + safe(codes[k].code, "style") + "</style>";
      });
      html = html.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, a1, src, a2) => {
        const k = findRef(src);
        if (k === undefined) return tag;
        used.add(k);
        const body = safe(codes[k].code, "script");
        const attrs = (a1 + " " + a2).replace(/\s+(defer|async)(=["'][^"']*["'])?/gi, "").trim();
        if (/type=["'](text\/babel|text\/jsx)["']/i.test(attrs)) return "<script " + attrs + ">" + body + "<\/script>";   // React không build: Babel standalone tự biên dịch khối này
        return "<script>" + (/\bdefer\b|type=["']module["']/i.test(a1 + a2) ? 'document.addEventListener("DOMContentLoaded",function(){' + body + "\n})" : body) + "<\/script>";
      });
      codes.forEach((c, k) => {
        if (used.has(k)) return;
        const cl = (c.lang || "").toLowerCase();
        if (/^(css)$/.test(cl)) html = inject(html, "<style>" + safe(c.code, "style") + "</style>", "head");
        else if (/^(js|javascript)$/.test(cl) && !/\brequire\(|^\s*import\s.+from|process\.|module\.exports/m.test(c.code)) html = inject(html, "<script>" + safe(c.code, "script") + "<\/script>", "end");
      });
      if (!/<meta[^>]+charset/i.test(html)) html = inject(html, META, "head");
      return inject(html, SHIM, "head");
    }

    // ---------- Gom các khối code thành "dự án ảo" {đường dẫn: nội dung} ----------
    const EXT_OF_LANG = { javascript: "js", typescript: "ts", react: "jsx", htm: "html", solidity: "sol", python: "py" };
    const extOf = (p) => (p.includes(".") ? p.split(".").pop().toLowerCase() : "");
    const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
    const joinPath = (base, rel) => {
      const out = base ? base.split("/") : [];
      for (const seg of rel.split("/")) { if (!seg || seg === ".") continue; if (seg === "..") out.pop(); else out.push(seg); }
      return out.join("/");
    };
    function projFiles(codes) {
      const map = {}, names = [];
      codes.forEach((c, k) => {
        const lang = (c.lang || "").toLowerCase();
        let p = String(c.path || "").trim().replace(/\\/g, "/").replace(/^(\.?\/)+/, "");
        if (!p || /\s/.test(p) && !p.includes("/")) p = "khoi-" + (k + 1) + "." + (EXT_OF_LANG[lang] || lang || "txt");
        names.push(p);
        map[p] = String(c.code || "");   // khối sau cùng cùng tên thì thắng (bản mới nhất)
      });
      return { map, names };
    }
    const JSON_IN_SCRIPT = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const JS_RE = /\.(jsx|tsx|js|ts|mjs)$/;
    const NOT_UI = /(^|\/)(node_modules|dist|build|server|backend|api|functions|scripts|test|tests|__tests__|hardhat|ignition)\/|(^|\/)[^/]*\.config\.[a-z]+$|\.d\.ts$|\.(test|spec)\.[jt]sx?$/;
    function readPkg(map) {
      const p = Object.keys(map).filter((x) => /(^|\/)package\.json$/.test(x) && !/node_modules/.test(x)).sort((a, b) => a.split("/").length - b.split("/").length)[0];
      if (!p) return { path: "", pkg: {}, deps: {} };
      let pkg = {}; try { pkg = JSON.parse(map[p]) || {}; } catch {}
      return { path: p, pkg, deps: { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) } };
    }
    // Dự án React dạng module (có import/export), chạy bằng Vite hay không đều được: trang tự biên dịch trong trình duyệt
    function reactProject(codes) {
      const { map } = projFiles(codes), paths = Object.keys(map);
      if (paths.some((p) => /\.html?$/.test(p) && /type=["']text\/babel["']/i.test(map[p]))) return null;   // kiểu không build (text/babel): để nhánh HTML lo
      const js = paths.filter((p) => JS_RE.test(p) && !NOT_UI.test(p));
      const reacty = js.some((p) => /\.(jsx|tsx)$/.test(p) || /from\s+["']react(-dom)?(\/[\w-]+)?["']|\bReactDOM\b/.test(map[p]));
      if (!reacty) return null;
      const { deps } = readPkg(map);
      if (deps.next || deps.nuxt || deps["@angular/core"] || deps["@sveltejs/kit"] || deps.vue || deps.svelte) return null;
      return { map, paths, js };
    }
    function hostResolve(map, root, from, spec) {
      let base;
      if (spec.startsWith(".")) base = joinPath(dirOf(from), spec);
      else if (spec.startsWith("/")) base = joinPath(root, spec.slice(1));
      else if (/^[@~]\//.test(spec)) base = joinPath(root ? root + "/src" : "src", spec.slice(2));
      else return null;
      base = base.split("?")[0].split("#")[0];
      for (const b of [base, joinPath(root, "public/" + base.slice(root ? root.length + 1 : 0))])
        for (const e of ["", ".jsx", ".tsx", ".js", ".ts", ".mjs", ".json", ".css", "/index.jsx", "/index.tsx", "/index.js", "/index.ts"]) if (map[b + e] !== undefined) return b + e;
      return undefined;
    }
    function reactPlan(codes, idx) {
      const pr = reactProject(codes); if (!pr) return null;
      const { map, paths, js } = pr, clicked = projFiles(codes).names[idx];
      const { path: pkgPath, deps } = readPkg(map);
      const htmlPath = paths.filter((p) => /(^|\/)index\.html?$/i.test(p) && !NOT_UI.test(p)).sort((a, b) => a.split("/").length - b.split("/").length)[0] || "";
      const root = htmlPath ? dirOf(htmlPath) : pkgPath ? dirOf(pkgPath) : "";
      const html = htmlPath ? map[htmlPath] : "";
      let entry = "";
      const ms = html && /<script\b[^>]*\bsrc=["']([^"']+\.(?:jsx|tsx|js|ts|mjs))["'][^>]*>/i.exec(html);
      if (ms && !/^(https?:)?\/\//.test(ms[1])) entry = hostResolve(map, root, htmlPath, ms[1].startsWith("/") ? ms[1] : "./" + ms[1].replace(/^\.\//, "")) || "";
      if (!entry) {
        const pre = root ? root + "/" : "";
        for (const c of ["src/main", "src/index", "main", "index", "src/App", "App", "app"]) for (const e of [".jsx", ".tsx", ".js", ".ts"]) if (!entry && map[pre + c + e] !== undefined && JS_RE.test(pre + c + e)) entry = pre + c + e;
      }
      if (!entry && JS_RE.test(clicked)) entry = clicked;
      if (!entry) entry = js.find((p) => /<[A-Z][\w.]*[\s/>]|<(div|main|section|h1|button)[\s>]/.test(map[p])) || js[0] || "";
      if (!entry) return null;
      // Kiểm tra file nội bộ bị thiếu (đi theo cây import từ điểm vào)
      const missing = [], seen = new Set(), queue = [entry];
      const IMP = /(?:import\s+(?:[^'";]*?\s+from\s+)?|export\s+[^'";]*?\s+from\s+|import\(\s*|require\(\s*)["']([^"']+)["']/g;
      while (queue.length) {
        const f = queue.shift(); if (seen.has(f)) continue; seen.add(f);
        if (!JS_RE.test(f)) continue;
        let m; IMP.lastIndex = 0;
        while ((m = IMP.exec(map[f]))) {
          const r = hostResolve(map, root, f, m[1]);
          if (r === undefined && !/\.(png|jpe?g|gif|webp|svg|ico|bmp|avif|mp4|webm|mp3|wav|woff2?|ttf|otf|css|scss|sass|less)$/i.test(m[1])) missing.push(`"${m[1]}" (import trong ${f})`);
          else if (r) queue.push(r);
        }
      }
      const css = paths.filter((p) => /\.css$/.test(p)).map((p) => map[p]).join("\n");
      const tailwind = !!deps.tailwindcss || paths.some((p) => /(^|\/)tailwind\.config\./.test(p)) || /@tailwind\b|@import\s+["']tailwindcss/.test(css) ||
        (!css.trim() && js.some((p) => /className=["'`{][^"'`]*\b(flex|grid|p[xy]?-\d|m[xy]?-\d|gap-\d|text-(xs|sm|lg|xl|\dxl)|bg-[a-z]+-\d00|rounded(-\w+)?|shadow)/.test(map[p])));
      const env = { MODE: "development", DEV: true, PROD: false, BASE_URL: "/" };
      paths.filter((p) => /(^|\/)\.env(\.[\w.-]+)?$/.test(p) && !/\.example$/.test(p)).forEach((p) => map[p].split(/\r?\n/).forEach((l) => {
        const m = /^\s*((?:VITE|REACT_APP)_\w+)\s*=\s*(.*?)\s*$/.exec(l); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }));
      const rv = String(deps.react || "").replace(/^[^\d]*/, "");
      const react = /^19/.test(rv) ? "19.1.0" : "18.3.1";
      const selfMount = /\bcreateRoot\s*\(|\bhydrateRoot\s*\(|ReactDOM\.render\s*\(/.test(map[entry]);
      return { map, root, entry, html, htmlPath, missing, tailwind, env, deps, react, selfMount };
    }

    // Chạy bên trong iframe (được nhúng bằng toString): biên dịch từng file bằng Babel rồi nạp theo kiểu CommonJS,
    // gói npm lấy từ esm.sh (React dùng chung một bản qua importmap nên hook không bị lỗi "Invalid hook call").
    function __reactRuntime(FILES, P) {
      var box;
      function show(m) {
        if (!box) { box = document.createElement("pre"); box.style.cssText = "position:fixed;left:0;right:0;bottom:0;max-height:55%;overflow:auto;margin:0;padding:12px 14px;background:#2b0b0e;color:#ffb4b4;font:12.5px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;z-index:2147483647;border-top:2px solid #e11d2e"; document.body.appendChild(box); }
        box.textContent += (box.textContent ? "\n\n" : "") + String(m);
      }
      window.addEventListener("error", function (e) { show(e.message || e); });
      window.addEventListener("unhandledrejection", function (e) { show((e.reason && (e.reason.stack || e.reason.message)) || e.reason); });
      var EXTS = ["", ".jsx", ".tsx", ".js", ".ts", ".mjs", ".json", ".css", "/index.jsx", "/index.tsx", "/index.js", "/index.ts"];
      var ASSET = /\.(png|jpe?g|gif|webp|svg|ico|bmp|avif|mp4|webm|mp3|wav|woff2?|ttf|otf)$/i;
      function dirOf(p) { return p.indexOf("/") >= 0 ? p.slice(0, p.lastIndexOf("/")) : ""; }
      function join(base, rel) { var out = base ? base.split("/") : []; rel.split("/").forEach(function (s) { if (!s || s === ".") return; if (s === "..") out.pop(); else out.push(s); }); return out.join("/"); }
      function resolve(from, spec) {
        var base;
        if (spec[0] === ".") base = join(dirOf(from), spec);
        else if (spec[0] === "/") base = join(P.root, spec.slice(1));
        else if (/^[@~]\//.test(spec)) base = join(P.root ? P.root + "/src" : "src", spec.slice(2));
        else return null;
        base = base.split("?")[0].split("#")[0];
        var cands = [base, join(P.root, "public/" + (P.root ? base.slice(P.root.length + 1) : base))];
        for (var i = 0; i < cands.length; i++) for (var j = 0; j < EXTS.length; j++) if (FILES[cands[i] + EXTS[j]] !== undefined) return cands[i] + EXTS[j];
        return undefined;
      }
      var ENV = P.env;
      window.process = window.process || { env: {} };
      window.process.env.NODE_ENV = "development";
      Object.keys(ENV).forEach(function (k) { if (/^REACT_APP_/.test(k)) window.process.env[k] = ENV[k]; });
      window.global = window.global || window;
      function transform(path) {
        var src = FILES[path].replace(/\bimport\.meta\.env\b/g, "__ENV__").replace(/\bimport\.meta\b/g, "({url:location.href,env:__ENV__})");
        if (path === P.entry && !P.selfMount && !/export\s+default\b/.test(src)) {   // đoạn code chỉ khai báo component, không export
          var nm = (/^\s*(?:function|class)\s+(App)\b/m.exec(src) || /^\s*(?:const|let|var)\s+(App)\s*=/m.exec(src) || /^\s*(?:function|class)\s+([A-Z]\w*)/m.exec(src) || /^\s*(?:const|let|var)\s+([A-Z]\w*)\s*=/m.exec(src) || [])[1];
          if (nm) src += "\nexport default " + nm + ";";
        }
        var presets = [["react", { runtime: "automatic" }]];
        if (/\.tsx$/.test(path)) presets.push(["typescript", { isTSX: true, allExtensions: true }]);
        else if (/\.ts$/.test(path)) presets.push(["typescript", {}]);
        try { return Babel.transform(src, { filename: path, presets: presets, plugins: ["transform-modules-commonjs"], sourceType: "module" }).code; }
        catch (e) { throw new Error("Lỗi cú pháp trong " + path + ":\n" + (e.message || e)); }
      }
      var compiled = {}, bare = {};
      function scan(p) {
        if (compiled[p] !== undefined || !/\.(jsx?|tsx?|mjs)$/.test(p)) return;
        var code = compiled[p] = transform(p), re = /require\(["']([^"']+)["']\)/g, m;
        while ((m = re.exec(code))) { var r = resolve(p, m[1]); if (r === null) bare[m[1]] = 1; else if (r) scan(r); }
      }
      function urlFor(s) {
        if (/^(react|react-dom)(\/|$)/.test(s) && P.map[s]) return s;
        if (/^https?:\/\//.test(s)) return s;
        var parts = s.split("/"), sc = s[0] === "@", name = parts.slice(0, sc ? 2 : 1).join("/"), rest = parts.slice(sc ? 2 : 1).join("/");
        var v = String(P.deps[name] || "").trim().replace(/^[\^~>=<v\s]+/, "").split(/\s/)[0];
        if (!/^\d/.test(v)) v = "";
        return "https://esm.sh/" + name + (v ? "@" + v : "") + (rest ? "/" + rest : "") + "?external=react,react-dom";
      }
      var NODE = /^(node:)?(fs|path|os|child_process|http|https|net|tls|crypto|stream|zlib|worker_threads|cluster|dns|readline)$/;
      var EXT = {}, wrapped = new Map();
      function cjs(ns) {
        if (wrapped.has(ns)) return wrapped.get(ns);
        var o = { __esModule: true }; for (var k in ns) o[k] = ns[k];
        if (!("default" in o)) o["default"] = ns;
        wrapped.set(ns, o); return o;
      }
      function injectCss(p) {
        var txt = FILES[p].replace(/@import\s+["']tailwindcss[^;]*;?/g, "").replace(/@tailwind\s+[\w-]+\s*;?/g, "").replace(/@import\s+(?:url\()?["']([^"')]+)["']\)?\s*;?/g, function (all, spec) {
          var r = resolve(p, spec.indexOf(".") === 0 || spec[0] === "/" ? spec : "./" + spec); if (r && /\.css$/.test(r)) { injectCss(r); return ""; } return all;
        });
        var st = document.createElement("style"); if (P.tailwind) st.type = "text/tailwindcss";
        st.setAttribute("data-file", p); st.textContent = txt; document.head.appendChild(st);
      }
      var cache = {};
      function load(p, from) {
        if (cache[p]) return cache[p].exports;
        var mod = cache[p] = { exports: {} };
        if (/\.css$/.test(p)) {
          injectCss(p);
          if (/\.module\.css$/.test(p)) mod.exports = { __esModule: true, "default": new Proxy({}, { get: function (t, k) { return typeof k === "string" ? k : undefined; } }) };
          return mod.exports;
        }
        if (/\.json$/.test(p)) { try { mod.exports = JSON.parse(FILES[p]); } catch (e) { throw new Error(p + ": JSON không hợp lệ"); } return mod.exports; }
        if (/\.svg$/.test(p)) { mod.exports = { __esModule: true, "default": "data:image/svg+xml;charset=utf-8," + encodeURIComponent(FILES[p]) }; return mod.exports; }
        if (!/\.(jsx?|tsx?|mjs)$/.test(p)) { mod.exports = { __esModule: true, "default": p }; return mod.exports; }
        var code = compiled[p] !== undefined ? compiled[p] : (compiled[p] = transform(p));
        var fn = new Function("require", "module", "exports", "process", "__ENV__", code + "\n//# sourceURL=" + p);
        fn(function (s) {
          var r = resolve(p, s);
          if (r === null) {
            if (NODE.test(s)) throw new Error('"' + s + '" là module của Node.js, không chạy được trong trình duyệt (import trong ' + p + ")");
            if (!EXT[s]) throw new Error('Gói "' + s + '" chưa được nạp (import trong ' + p + ")");
            return cjs(EXT[s]);
          }
          if (r === undefined) {
            if (ASSET.test(s)) return { __esModule: true, "default": s };
            if (/\.(css|scss|sass|less)$/i.test(s)) { console.warn("Bỏ qua stylesheet không có: " + s); return {}; }
            throw new Error('Không tìm thấy file "' + s + '" (import trong ' + p + ")");
          }
          return load(r, p);
        }, mod, mod.exports, window.process, ENV);
        return mod.exports;
      }
      function status(t) { var s = document.getElementById("__boot"); if (s) s.textContent = t; }
      try { scan(P.entry); } catch (e) { show(e.message || e); return; }
      var need = Object.keys(bare);
      ["react", "react-dom", "react-dom/client"].forEach(function (s) { if (need.indexOf(s) < 0) need.push(s); });
      status("Đang tải " + need.length + " gói từ esm.sh…");
      Promise.all(need.map(function (s) {
        return import(urlFor(s)).then(function (ns) { EXT[s] = ns; }, function (e) { throw new Error('Không tải được gói "' + s + '" (' + urlFor(s) + "): " + (e && e.message || e)); });
      })).then(function () {
        var R = EXT.react["default"] || EXT.react, RD = Object.assign({}, EXT["react-dom"]["default"] || EXT["react-dom"], EXT["react-dom/client"]);
        window.React = R; window.ReactDOM = RD;
        var boot = document.getElementById("__boot"); if (boot) boot.remove();
        var host = document.getElementById("root") || document.getElementById("app");
        if (!host) { host = document.createElement("div"); host.id = "root"; document.body.appendChild(host); }
        var ex = load(P.entry);
        if (!P.selfMount) {
          var C = ex && (ex["default"] || ex.App || Object.keys(ex).map(function (k) { return ex[k]; }).find(function (v) { return typeof v === "function"; }));
          if (!C) { show("Không tìm thấy component để hiển thị trong " + P.entry + ". Hãy export default một component (ví dụ: export default function App() {...})."); return; }
          RD.createRoot(host).render(R.createElement(C));
        }
      })["catch"](function (e) { show(e && (e.message || e)); });
    }

    function reactProjectDoc(plan) {
      const p = plan;
      const V = p.react, imap = { imports: {
        react: `https://esm.sh/react@${V}`, "react/": `https://esm.sh/react@${V}/`,
        "react/jsx-runtime": `https://esm.sh/react@${V}/jsx-runtime`, "react/jsx-dev-runtime": `https://esm.sh/react@${V}/jsx-dev-runtime`,
        "react-dom": `https://esm.sh/react-dom@${V}?external=react`, "react-dom/client": `https://esm.sh/react-dom@${V}/client?external=react`,
        "react-dom/server": `https://esm.sh/react-dom@${V}/server?external=react`,
      } };
      let head = "", body = '<div id="root"></div>', title = "Demo React";
      if (p.html) {
        const h = p.html;
        title = (/<title>([\s\S]*?)<\/title>/i.exec(h) || [])[1] || title;
        const hd = (/<head[^>]*>([\s\S]*?)<\/head>/i.exec(h) || [])[1] || "";
        hd.replace(/<link\b[^>]*>/gi, (tag) => {
          const href = (/href=["']([^"']+)["']/i.exec(tag) || [])[1] || "";
          if (/^(https?:)?\/\//.test(href) && !/modulepreload/i.test(tag)) head += tag;
          else if (/stylesheet/i.test(tag) && href) { const r = hostResolve(p.map, p.root, p.htmlPath, href.startsWith("/") ? href : "./" + href.replace(/^\.\//, "")); if (r && /\.css$/.test(r)) head += "<style>" + safe(p.map[r], "style") + "</style>"; }
          return "";
        });
        hd.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (t) => { head += t; return ""; });
        const bd = (/<body[^>]*>([\s\S]*?)<\/body>/i.exec(h) || [])[1];
        if (bd !== undefined) body = bd.replace(/<script\b[^>]*\bsrc=["'](?!(https?:)?\/\/)[^"']*["'][^>]*>\s*<\/script>/gi, "").replace(/<script\b[^>]*type=["']module["'][^>]*>[\s\S]*?<\/script>/gi, "");
        if (!/id=["'](root|app)["']/.test(body)) body += '<div id="root"></div>';
      }
      const P = { root: p.root, entry: p.entry, env: p.env, deps: p.deps, tailwind: p.tailwind, selfMount: p.selfMount, map: imap.imports };
      return "<!doctype html><html><head>" + META + "<title>" + E(title) + "</title>" + SHIM +
        '<script type="importmap">' + JSON_IN_SCRIPT(imap) + "<\/script>" +
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.9/babel.min.js"><\/script>' +
        (p.tailwind ? '<script src="https://cdn.tailwindcss.com/3.4.17"><\/script>' : "") +
        "<style>body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}#__boot{font:13px system-ui,sans-serif;color:#777;padding:14px}</style>" + head +
        '</head><body><div id="__boot">Đang biên dịch React trong trình duyệt…</div>' + body +
        "<script>(" + __reactRuntime.toString() + ")(" + JSON_IN_SCRIPT(p.map) + "," + JSON_IN_SCRIPT(P) + ");<\/script></body></html>";
    }

    // ---------- Solidity: biên dịch bằng solc (WebAssembly) + chuỗi Ethereum giả lập Ganache ngay trong trình duyệt ----------
    function __solRuntime(SOURCES, MAIN, DEPS) {
      var $ = function (s, r) { return (r || document).querySelector(s); };
      var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
      var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      function status(t, err) { var s = $("#st"); s.textContent = t; s.className = err ? "st err" : "st"; }
      function log(html, cls) { var d = document.createElement("div"); d.className = "lg " + (cls || ""); d.innerHTML = html; $("#log").prepend(d); }
      function loadScript(urls) {
        return urls.reduce(function (p, u) {
          return p["catch"](function () { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = u; s.onload = res; s.onerror = function () { rej(new Error("Không tải được " + u)); }; document.head.appendChild(s); }); });
        }, Promise.reject(new Error("-")));
      }
      // ----- semver tối giản cho pragma -----
      function cmp(a, b) { a = a.split(".").map(Number); b = b.split(".").map(Number); for (var i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; }
      function sat(v, range) {
        var vv = v.split(".").map(Number);
        return range.replace(/(\^|~|>=|<=|>|<|=)\s+/g, "$1").split("||").some(function (part) {
          return part.trim().split(/\s+/).filter(Boolean).every(function (t) {
            var m = /^(\^|~|>=|<=|>|<|=)?v?(\d+)\.(\d+)(?:\.(\d+))?$/.exec(t); if (!m) return false;
            var op = m[1] || "=", r = m[2] + "." + m[3] + "." + (m[4] || 0), c = cmp(v, r);
            if (op === "^") return c >= 0 && (+m[2] > 0 ? vv[0] === +m[2] : vv[0] === 0 && vv[1] === +m[3]);
            if (op === "~") return c >= 0 && vv[0] === +m[2] && vv[1] === +m[3];
            return op === ">=" ? c >= 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : op === "<" ? c < 0 : c === 0;
          });
        });
      }
      function stripComments(s) { return s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, ""); }
      function pragmasOf(src) { var out = [], re = /pragma\s+solidity\s+([^;]+);/g, m; src = stripComments(src); while ((m = re.exec(src))) out.push(m[1].trim()); return out; }
      function importsOf(src) { var out = [], re = /import\s+(?:[^;]*?\s+from\s+)?["']([^"']+)["']/g, m; src = stripComments(src); while ((m = re.exec(src))) out.push(m[1]); return out; }
      function dirOf(p) { return p.indexOf("/") >= 0 ? p.slice(0, p.lastIndexOf("/")) : ""; }
      function join(base, rel) { var out = base ? base.split("/") : []; rel.split("/").forEach(function (s) { if (!s || s === ".") return; if (s === "..") out.pop(); else out.push(s); }); return out.join("/"); }
      function cleanVer(v) { v = String(v || "").trim().replace(/^[\^~>=<v\s]+/, "").split(/\s/)[0]; return /^\d/.test(v) ? v : ""; }

      // Không đọc được danh sách bản phát hành thì dùng các bản quen thuộc, tải từ gói npm solc (không cần mã commit)
      var FALLBACK = {}; "0.8.28 0.8.27 0.8.26 0.8.25 0.8.24 0.8.23 0.8.22 0.8.21 0.8.20 0.8.19 0.8.17 0.8.13 0.8.4 0.7.6 0.6.12 0.5.17".split(" ").forEach(function (v) { FALLBACK[v] = ""; });
      FALLBACK["0.8.26"] = "soljson-v0.8.26+commit.8a97fa7a.js";
      async function pickCompiler() {
        var rel = FALLBACK;
        try { var r = await fetch("https://binaries.soliditylang.org/bin/list.json"); if (r.ok) rel = (await r.json()).releases || FALLBACK; } catch (e) {}
        var ps = []; Object.keys(SOURCES).forEach(function (k) { ps = ps.concat(pragmasOf(SOURCES[k])); });
        var vs = Object.keys(rel).filter(function (v) { return cmp(v, "0.5.0") >= 0 && ps.every(function (p) { return sat(v, p); }); }).sort(cmp).reverse();
        if (!vs.length) throw new Error("Không có bản solc nào (từ 0.5.0) khớp pragma: " + (ps.join(" và ") || "(không có)"));
        return { ver: vs[0], file: rel[vs[0]] };
      }
      async function solcReady() {
        for (var i = 0; i < 300; i++) {
          try { var M = window.Module; if (M && M.cwrap) { M.cwrap("solidity_version", "string", [])(); return M.cwrap("solidity_compile", "string", ["string", "number", "number"]); } } catch (e) {}
          await sleep(50);
        }
        throw new Error("Trình biên dịch Solidity không khởi động được");
      }
      // ----- import ngoài: @openzeppelin, gói npm, URL github -----
      var usesOZ = false;
      function remoteUrl(key, ozv) {
        if (/^https?:\/\//.test(key)) return key.replace(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\//, "https://raw.githubusercontent.com/$1/$2/");
        key = key.replace(/^(lib\/)?openzeppelin-contracts(-upgradeable)?\/contracts\//, "@openzeppelin/contracts$2/").replace(/^(lib\/)?forge-std\/src\//, "forge-std/src/").replace(/^forge-std\/(?!src\/)/, "forge-std/src/");
        var parts = key.split("/"), sc = key[0] === "@", name = parts.slice(0, sc ? 2 : 1).join("/"), rest = parts.slice(sc ? 2 : 1).join("/");
        var v = cleanVer(DEPS[name]) || (/^@openzeppelin\/contracts(-upgradeable)?$/.test(name) ? ozv : "");
        return "https://cdn.jsdelivr.net/npm/" + name + (v ? "@" + v : "") + "/" + rest;
      }
      var remoteCache = {};
      async function gather(ozv) {
        var all = {}, local = {}, queue = [];
        Object.keys(SOURCES).forEach(function (k) { all[k] = SOURCES[k]; local[k] = 1; queue.push(k); });
        while (queue.length) {
          var batch = queue.splice(0), need = [];
          batch.forEach(function (k) {
            importsOf(all[k]).forEach(function (spec) {
              var key = spec[0] === "." ? join(dirOf(k), spec) : spec;
              if (all[key] !== undefined || need.indexOf(key) >= 0) return;
              if (spec[0] === "." && local[k]) throw new Error('Thiếu file "' + key + '" (import trong ' + k + ")");
              need.push(key);
            });
          });
          await Promise.all(need.map(async function (key) {
            if (/openzeppelin/.test(key)) usesOZ = true;
            var url = remoteUrl(key, ozv);
            if (remoteCache[url] === undefined) {
              status("Đang tải " + key + "…");
              var r = await fetch(url).catch(function () { return null; });
              if (!r || !r.ok) throw new Error('Không tải được import "' + key + '" từ ' + url + (r ? " (HTTP " + r.status + ")" : ""));
              remoteCache[url] = await r.text();
            }
            all[key] = remoteCache[url]; queue.push(key);
          }));
        }
        return all;
      }
      var compileFn, solcVer, lastAll = {};
      async function compileAll(ozv) {
        var all = await gather(ozv); lastAll = all;
        var evm = cmp(solcVer, "0.8.18") >= 0 ? "paris" : cmp(solcVer, "0.8.7") >= 0 ? "london" : cmp(solcVer, "0.5.5") >= 0 ? "petersburg" : "";
        var settings = { optimizer: { enabled: true, runs: 200 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } } };
        if (evm) settings.evmVersion = evm;
        var input = { language: "Solidity", sources: {}, settings: settings };
        Object.keys(all).forEach(function (k) { input.sources[k] = { content: all[k] }; });
        status("Đang biên dịch " + Object.keys(SOURCES).length + " file bằng solc " + solcVer + "…");
        await sleep(30);
        return JSON.parse(compileFn(JSON.stringify(input), 0, 0));
      }
      var errs = function (out) { return (out.errors || []).filter(function (e) { return e.severity === "error"; }); };

      // ----- giao diện -----
      var provider, accounts = [], deployed = [], artifacts = [];
      function fmtVal(v, type) {
        if (v && v._isBigNumber) { var s = v.toString(); if (/^uint/.test(type || "") && s.length > 12) s += ' <i class="dim">≈ ' + esc(ethers.utils.formatEther(v)) + " (×10¹⁸)</i>"; return s; }
        if (Array.isArray(v)) return "[" + v.map(function (x) { return fmtVal(x); }).join(", ") + "]";
        if (typeof v === "string") return esc(v);
        return esc(JSON.stringify(v));
      }
      function parseArg(p, raw) {
        var t = p.type; raw = String(raw == null ? "" : raw).trim();
        var label = (p.name || t);
        if (/\]$/.test(t) || /^tuple/.test(t)) { try { return JSON.parse(raw || "[]"); } catch (e) { throw new Error("Tham số " + label + " (" + t + ") cần JSON, ví dụ [1, 2] hoặc [\"0x…\"]"); } }
        if (t === "bool") return /^(true|1|yes|có|co)$/i.test(raw);
        if (/^u?int/.test(t)) {
          if (!raw) throw new Error("Thiếu tham số " + label);
          var m = /^(\d+(?:\.\d+)?)\s*(ether|eth|gwei|wei)$/i.exec(raw); if (m) return ethers.utils.parseUnits(m[1], { ether: 18, eth: 18, gwei: 9, wei: 0 }[m[2].toLowerCase()]);
          m = /^(\d+(?:\.\d+)?)e(\d+)$/i.exec(raw); if (m) return ethers.utils.parseUnits(m[1], +m[2]);
          return ethers.BigNumber.from(raw);
        }
        if (t === "address") { if (/^acc(\d+)$/i.test(raw)) return accounts[+raw.slice(3)]; if (!ethers.utils.isAddress(raw)) throw new Error("Tham số " + label + ": địa chỉ không hợp lệ"); return raw; }
        if (/^bytes\d+$/.test(t)) { if (/^0x[0-9a-f]*$/i.test(raw)) return ethers.utils.hexZeroPad(raw, +t.slice(5)); return ethers.utils.formatBytes32String(raw).slice(0, 2 + 2 * +t.slice(5)); }
        if (t === "bytes") return /^0x[0-9a-f]*$/i.test(raw) ? raw : ethers.utils.hexlify(ethers.utils.toUtf8Bytes(raw));
        return raw;
      }
      function findHex(o, d) { if (!o || d > 5) return ""; if (typeof o === "string") return /^0x[0-9a-f]{8,}$/i.test(o) ? o : ""; if (typeof o !== "object") return ""; for (var k in o) { try { var h = findHex(o[k], (d || 0) + 1); if (h) return h; } catch (e) {} } return ""; }
      function errText(e, iface) {
        var data = findHex(e && (e.error || e.data || e), 0);
        if (data && iface) { try { var pe = iface.parseError(data); return "Lỗi tuỳ chỉnh " + pe.name + "(" + pe.args.map(function (a) { return a && a._isBigNumber ? a.toString() : String(a); }).join(", ") + ")"; } catch (x) {} }
        if (data && data.slice(0, 10) === "0x08c379a0") { try { return "revert: " + ethers.utils.defaultAbiCoder.decode(["string"], "0x" + data.slice(10))[0]; } catch (x) {} }
        var m = (e && (e.reason || (e.error && e.error.message) || (e.data && e.data.message) || e.message)) || String(e);
        return String(m).replace(/^VM Exception while processing transaction:\s*/i, "").slice(0, 400);
      }
      function inputsHtml(inputs, cls) {
        return inputs.map(function (p, i) { return '<input class="' + cls + '" data-i="' + i + '" list="addrs" placeholder="' + esc((p.name ? p.name + ": " : "") + p.type) + '" spellcheck="false">'; }).join("");
      }
      function overrides(payable) {
        var o = {};   // người gửi do signer quyết định (ethers không cho đặt from khi triển khai/gửi giao dịch)
        if (payable) { var v = $("#val").value.trim(); if (v) o.value = ethers.utils.parseUnits(v, $("#unit").value); }
        return o;
      }
      async function refreshAccounts() {
        var sel = $("#acc"), cur = sel.value;
        var bals = await Promise.all(accounts.map(function (a) { return provider.getBalance(a); }));
        sel.innerHTML = accounts.map(function (a, i) { return '<option value="' + a + '">acc' + i + " · " + a.slice(0, 8) + "…" + a.slice(-4) + " · " + Number(ethers.utils.formatEther(bals[i])).toFixed(3) + " ETH</option>"; }).join("");
        if (cur) sel.value = cur;
        $("#addrs").innerHTML = accounts.map(function (a, i) { return '<option value="' + a + '">acc' + i + "</option>"; }).join("") + deployed.map(function (d) { return '<option value="' + d.address + '">' + esc(d.name) + "</option>"; }).join("");
        for (var i = 0; i < deployed.length; i++) { var b = await provider.getBalance(deployed[i].address); var el = $("#bal-" + i); if (el) el.textContent = ethers.utils.formatEther(b) + " ETH"; }
      }
      function decodeLogs(rc) {
        var out = [];
        (rc.logs || []).forEach(function (lg) {
          var d = deployed.find(function (x) { return x.address.toLowerCase() === lg.address.toLowerCase(); });
          var ifs = d ? [d.iface] : artifacts.map(function (a) { return a.iface; });
          for (var i = 0; i < ifs.length; i++) { try { var ev = ifs[i].parseLog(lg); out.push("<b>" + esc(ev.name) + "</b>(" + ev.eventFragment.inputs.map(function (p, k) { return esc(p.name || "arg" + k) + "=" + fmtVal(ev.args[k], p.type); }).join(", ") + ")"); return; } catch (e) {} }
          out.push('<span class="dim">log chưa giải mã từ ' + esc(lg.address.slice(0, 10)) + "…</span>");
        });
        return out;
      }
      function renderArtifacts() {
        var sel = $("#ct");
        sel.innerHTML = artifacts.map(function (a, i) { return '<option value="' + i + '">' + esc(a.name) + (a.file !== MAIN ? " · " + esc(a.file.split("/").pop()) : "") + "</option>"; }).join("");
        var mainIdx = -1; artifacts.forEach(function (a, i) { if (a.file === MAIN) mainIdx = i; });
        if (mainIdx >= 0) { for (var i = artifacts.length - 1; i >= 0; i--) if (artifacts[i].file === MAIN) { sel.value = String(i); break; } }
        renderCtor();
      }
      function renderCtor() {
        var a = artifacts[+$("#ct").value]; if (!a) { $("#ctor").innerHTML = ""; return; }
        var c = a.abi.find(function (f) { return f.type === "constructor"; });
        $("#ctor").innerHTML = c && c.inputs.length ? inputsHtml(c.inputs, "ci") : '<span class="dim">Không có tham số khởi tạo</span>';
        $("#deploy").className = c && c.stateMutability === "payable" ? "btn pay" : "btn";
      }
      async function deploy() {
        var a = artifacts[+$("#ct").value]; if (!a) return;
        var c = a.abi.find(function (f) { return f.type === "constructor"; }) || { inputs: [] };
        var btn = $("#deploy"); btn.disabled = true;
        try {
          if (/__\$[0-9a-f]{34}\$__/.test(a.bytecode)) throw new Error("Hợp đồng cần link thư viện (library có hàm public/external). Hãy đổi các hàm của library thành internal để demo được.");
          var args = Array.prototype.map.call(document.querySelectorAll("#ctor .ci"), function (el, i) { return parseArg(c.inputs[i], el.value); });
          var signer = provider.getSigner($("#acc").value);
          var f = new ethers.ContractFactory(a.abi, "0x" + a.bytecode, signer);
          var ct = await f.deploy.apply(f, args.concat([overrides(c.stateMutability === "payable")]));
          var rc = await ct.deployTransaction.wait();
          deployed.push({ name: a.name, address: ct.address, abi: a.abi, iface: new ethers.utils.Interface(a.abi), contract: ct });
          log("✅ Đã triển khai <b>" + esc(a.name) + "</b> tại <code>" + ct.address + "</code> · gas " + rc.gasUsed.toString() + (decodeLogs(rc).length ? "<br>" + decodeLogs(rc).join("<br>") : ""), "ok");
          renderDeployed(); await refreshAccounts();
        } catch (e) { log("❌ Triển khai " + esc(a.name) + " lỗi: " + esc(errText(e, new ethers.utils.Interface(a.abi))), "bad"); }
        btn.disabled = false;
      }
      function sigOf(f) { return f.name + "(" + f.inputs.map(function (p) { return ethers.utils.ParamType.from(p).format("sighash"); }).join(",") + ")"; }
      function renderDeployed() {
        var box = $("#dep");
        if (!deployed.length) { box.innerHTML = '<p class="dim">Chưa có hợp đồng nào. Chọn hợp đồng rồi bấm Triển khai.</p>'; return; }
        box.innerHTML = deployed.map(function (d, di) {
          var fns = d.abi.filter(function (f) { return f.type === "function"; });
          fns.sort(function (x, y) { var r = function (f) { return f.stateMutability === "view" || f.stateMutability === "pure" ? 1 : 0; }; return r(x) - r(y); });
          var extra = d.abi.some(function (f) { return f.type === "receive" || (f.type === "fallback" && f.stateMutability === "payable"); }) ? '<div class="fn"><button class="btn pay" data-d="' + di + '" data-raw="1">Gửi ETH (receive)</button><span class="dim">dùng ô Giá trị bên trái</span></div>' : "";
          return '<details class="card" open><summary><b>' + esc(d.name) + "</b> <code>" + d.address.slice(0, 10) + "…" + d.address.slice(-6) + '</code> <span class="dim" id="bal-' + di + '"></span> <button class="mini" data-copy="' + d.address + '">chép địa chỉ</button></summary>' +
            fns.map(function (f) {
              var ro = f.stateMutability === "view" || f.stateMutability === "pure", pay = f.stateMutability === "payable";
              return '<div class="fn"><button class="btn ' + (ro ? "ro" : pay ? "pay" : "") + '" data-d="' + di + '" data-sig="' + esc(sigOf(f)) + '">' + esc(f.name) + "</button>" + inputsHtml(f.inputs, "fi") + '<div class="out"></div></div>';
            }).join("") + extra + "</details>";
        }).join("");
      }
      async function callFn(btn) {
        var d = deployed[+btn.dataset.d], row = btn.closest(".fn"), out = row.querySelector(".out");
        if (btn.dataset.raw) {
          try { var tx = await provider.getSigner($("#acc").value).sendTransaction({ to: d.address, value: overrides(true).value || 0 }); var rc0 = await tx.wait(); log("💸 Gửi ETH vào " + esc(d.name) + " · gas " + rc0.gasUsed.toString(), "ok"); await refreshAccounts(); }
          catch (e) { log("❌ Gửi ETH lỗi: " + esc(errText(e, d.iface)), "bad"); }
          return;
        }
        var sig = btn.dataset.sig, f = d.iface.getFunction(sig), ro = f.stateMutability === "view" || f.stateMutability === "pure";
        btn.disabled = true;
        try {
          var args = Array.prototype.map.call(row.querySelectorAll(".fi"), function (el, i) { return parseArg(f.inputs[i], el.value); });
          var c = d.contract.connect(provider.getSigner($("#acc").value));
          if (ro) {
            var res = await c.functions[sig].apply(null, args.concat([{ from: $("#acc").value }]));
            out.innerHTML = f.outputs.length ? f.outputs.map(function (o, i) { return '<div><span class="dim">' + i + ": " + esc(o.type) + (o.name ? " " + esc(o.name) : "") + "</span> " + fmtVal(res[i], o.type) + "</div>"; }).join("") : '<span class="dim">(không trả về)</span>';
          } else {
            var tx2 = await c.functions[sig].apply(null, args.concat([overrides(f.stateMutability === "payable")]));
            var rc = await tx2.wait(), evs = decodeLogs(rc);
            out.innerHTML = '<span class="okc">✓ đã ghi · gas ' + rc.gasUsed.toString() + "</span>";
            log("📝 <b>" + esc(d.name) + "." + esc(f.name) + "</b>(" + args.map(function (a) { return a && a._isBigNumber ? a.toString() : esc(JSON.stringify(a)); }).join(", ") + ") · khối " + rc.blockNumber + " · gas " + rc.gasUsed.toString() + (evs.length ? "<br>" + evs.join("<br>") : ""), "ok");
            await refreshAccounts();
          }
        } catch (e) { var m = errText(e, d.iface); out.innerHTML = '<span class="badc">' + esc(m) + "</span>"; log("❌ " + esc(d.name) + "." + esc(f.name) + ": " + esc(m), "bad"); }
        btn.disabled = false;
      }
      function showCompileMessages(out) {
        var list = (out.errors || []).filter(function (e) { return !/^@|^https?:|^forge-std|^lib\//.test((e.sourceLocation && e.sourceLocation.file) || "") || e.severity === "error"; });
        var er = list.filter(function (e) { return e.severity === "error"; }), wr = list.filter(function (e) { return e.severity !== "error"; });
        var html = "";
        if (er.length) html += '<div class="cerr"><b>' + er.length + " lỗi biên dịch</b><pre>" + esc(er.map(function (e) { return e.formattedMessage || e.message; }).join("\n")) + "</pre></div>";
        if (wr.length) html += '<details class="cwarn"><summary>' + wr.length + " cảnh báo</summary><pre>" + esc(wr.map(function (e) { return e.formattedMessage || e.message; }).join("\n")) + "</pre></details>";
        $("#msgs").innerHTML = html;
      }
      async function boot() {
        status("Đang chọn phiên bản solc theo pragma…");
        var pick = await pickCompiler(); solcVer = pick.ver;
        status("Đang tải trình biên dịch solc " + pick.ver + " (khoảng 8–10 MB, lần đầu hơi lâu)…");
        var libs = Promise.all([
          loadScript(["https://cdnjs.cloudflare.com/ajax/libs/ethers/5.7.2/ethers.umd.min.js", "https://cdn.jsdelivr.net/npm/ethers@5.7.2/dist/ethers.umd.min.js"]),
        ]);
        await loadScript((pick.file ? ["https://binaries.soliditylang.org/bin/" + pick.file] : []).concat(["https://cdn.jsdelivr.net/npm/solc@" + pick.ver + "/soljson.js"]));
        compileFn = await solcReady();
        await libs;
        var pinned = cleanVer(DEPS["@openzeppelin/contracts"]) || cleanVer(DEPS["@openzeppelin/contracts-upgradeable"]);
        var ozv = cmp(solcVer, "0.8.20") >= 0 ? "5.0.2" : cmp(solcVer, "0.8.0") >= 0 ? "4.9.6" : cmp(solcVer, "0.7.0") >= 0 ? "3.4.2-solc-0.7" : "3.4.2";
        var out = await compileAll(ozv);
        // Code viết theo OpenZeppelin 4 nhưng trình biên dịch mới chọn bản 5 (hoặc ngược lại): thử bản còn lại, giữ kết quả ít lỗi hơn
        if (errs(out).length && usesOZ && !pinned && cmp(solcVer, "0.8.0") >= 0) {
          var alt = ozv === "5.0.2" ? "4.9.6" : "5.0.2";
          if (alt !== "5.0.2" || cmp(solcVer, "0.8.20") >= 0) {
            try { var out2 = await compileAll(alt); if (errs(out2).length < errs(out).length) { out = out2; ozv = alt; } } catch (e) {}
          }
        }
        showCompileMessages(out);
        $("#ver").textContent = "solc " + solcVer + (usesOZ ? " · OpenZeppelin " + (pinned || ozv) : "");
        artifacts = [];
        Object.keys(out.contracts || {}).forEach(function (file) {
          if (SOURCES[file] === undefined) return;   // chỉ hiện hợp đồng của dự án, không hiện hợp đồng thư viện
          Object.keys(out.contracts[file]).forEach(function (name) {
            var c = out.contracts[file][name], bc = c.evm && c.evm.bytecode && c.evm.bytecode.object;
            if (bc) artifacts.push({ file: file, name: name, abi: c.abi, bytecode: bc, iface: new ethers.utils.Interface(c.abi) });
          });
        });
        if (errs(out).length) { status("Biên dịch lỗi, xem chi tiết bên dưới", true); return; }
        if (!artifacts.length) { status("Biên dịch xong nhưng không có hợp đồng triển khai được (chỉ có interface / abstract / library?)", true); return; }
        renderArtifacts();
        status("Đang khởi động chuỗi Ethereum giả lập (Ganache) trong trình duyệt…");
        await loadScript(["https://cdn.jsdelivr.net/npm/ganache@7.9.2/dist/web/ganache.min.js", "https://unpkg.com/ganache@7.9.2/dist/web/ganache.min.js"]);
        var G = window.Ganache || window.ganache; if (G && !G.provider && G["default"]) G = G["default"];
        if (!G || !G.provider) throw new Error("Không khởi động được Ganache. Code vẫn biên dịch được (xem ABI bằng nút Chép ABI).");
        var gp = G.provider({ logging: { quiet: true }, wallet: { totalAccounts: 6, defaultBalance: 1000 }, chain: { chainId: 1337, allowUnlimitedContractSize: true, vmErrorsOnRPCResponse: true }, miner: { instamine: "eager" } });
        provider = new ethers.providers.Web3Provider(gp, "any");
        accounts = await provider.listAccounts();
        await refreshAccounts(); renderDeployed();
        $("#run").hidden = false;
        status("Sẵn sàng: " + artifacts.length + " hợp đồng · 6 tài khoản thử, mỗi tài khoản 1000 ETH (tiền giả, chạy hoàn toàn trong trình duyệt)");
      }
      document.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        if (b.id === "deploy") deploy();
        else if (b.dataset.sig || b.dataset.raw) callFn(b);
        else if (b.dataset.copy) { try { navigator.clipboard.writeText(b.dataset.copy); b.textContent = "đã chép"; } catch (x) {} }
        else if (b.dataset.time) {
          provider.send("evm_increaseTime", [+b.dataset.time]).then(function () { return provider.send("evm_mine", []); }).then(function () { return provider.getBlock("latest"); })
            .then(function (bk) { log("⏩ Tua thời gian, khối " + bk.number + " · " + new Date(bk.timestamp * 1000).toLocaleString("vi-VN")); });
        }
        else if (b.id === "abi") { var a = artifacts[+$("#ct").value]; if (a) { try { navigator.clipboard.writeText(JSON.stringify(a.abi, null, 2)); b.textContent = "Đã chép ABI"; setTimeout(function () { b.textContent = "Chép ABI"; }, 1400); } catch (x) {} } }
      });
      document.addEventListener("change", function (e) { if (e.target.id === "ct") renderCtor(); });
      boot()["catch"](function (e) { status((e && e.message) || String(e), true); });
    }

    const SOL_CSS = ":root{--bg:#fff;--fg:#1d1f23;--mut:#6b7280;--bd:#e3e5e8;--card:#f7f8fa;--ac:#2563eb;--ro:#0e7490;--pay:#b91c1c;--ok:#15803d;--bad:#b91c1c}" +
      "@media(prefers-color-scheme:dark){:root{--bg:#121316;--fg:#e8e9ec;--mut:#9aa0aa;--bd:#2a2d33;--card:#1a1c20;--ac:#60a5fa;--ro:#22d3ee;--pay:#f87171;--ok:#4ade80;--bad:#f87171}}" +
      "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:13.5px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
      "header{padding:10px 14px;border-bottom:1px solid var(--bd);display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}header b{font-size:14.5px}" +
      ".st{padding:8px 14px;color:var(--mut);font-size:12.5px;border-bottom:1px solid var(--bd)}.st.err{color:var(--bad);font-weight:600}" +
      ".wrap{display:grid;grid-template-columns:minmax(230px,300px) 1fr;gap:12px;padding:12px 14px}@media(max-width:640px){.wrap{grid-template-columns:1fr}}" +
      "label{display:block;font-size:11.5px;color:var(--mut);margin:8px 0 3px;text-transform:uppercase;letter-spacing:.04em}" +
      "select,input{width:100%;padding:6px 8px;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit;font-size:12.5px}" +
      ".row{display:flex;gap:6px}.row input{flex:1}.row select{width:90px}" +
      ".btn{border:0;border-radius:6px;padding:6px 12px;font:inherit;font-weight:600;font-size:12.5px;cursor:pointer;background:#c2410c;color:#fff;white-space:nowrap}" +
      ".btn.ro{background:var(--ro)}.btn.pay{background:var(--pay)}.btn:disabled{opacity:.5;cursor:wait}.btn.full{width:100%;margin-top:8px;padding:8px}" +
      ".ghost{background:none;border:1px solid var(--bd);color:var(--fg);border-radius:6px;padding:4px 8px;font:inherit;font-size:12px;cursor:pointer}" +
      ".mini{background:none;border:0;color:var(--ac);cursor:pointer;font-size:11.5px;padding:0 4px}" +
      "#ctor input,.fn input{margin-top:4px}.card{border:1px solid var(--bd);border-radius:8px;background:var(--card);padding:8px 10px;margin-bottom:10px}" +
      "summary{cursor:pointer}code{font:12px ui-monospace,Consolas,monospace}.fn{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:start;margin-top:8px}" +
      ".fn .btn{min-width:110px;text-align:left;overflow:hidden;text-overflow:ellipsis}.fn input{grid-column:2;margin:0}.fn .out{grid-column:1/-1;font:12px ui-monospace,Consolas,monospace;word-break:break-all}" +
      ".dim{color:var(--mut);font-style:normal}.okc{color:var(--ok)}.badc{color:var(--bad)}" +
      ".cerr{border:1px solid var(--bad);border-radius:8px;padding:8px 10px;margin:10px 14px 0;color:var(--bad)}.cwarn{margin:10px 14px 0;color:var(--mut)}" +
      "pre{white-space:pre-wrap;font:12px/1.5 ui-monospace,Consolas,monospace;margin:6px 0 0;color:var(--fg)}" +
      "#log{max-height:260px;overflow:auto;border-top:1px solid var(--bd);margin-top:10px;padding-top:6px}.lg{padding:5px 0;border-bottom:1px dashed var(--bd);font-size:12.5px;word-break:break-all}.lg.bad{color:var(--bad)}";

    function solDoc(codes, idx) {
      const { map, names } = projFiles(codes), src = {};
      Object.keys(map).forEach((p) => { if (/\.sol$/.test(p)) src[p] = map[p]; });
      const main = /\.sol$/.test(names[idx]) ? names[idx] : Object.keys(src)[0];
      const { deps } = readPkg(map);
      const ui = '<header><b>Solidity demo</b><span class="dim" id="ver"></span><span class="dim">· biên dịch &amp; chạy thử ngay trong trình duyệt, không cần MetaMask</span></header>' +
        '<div class="st" id="st">Đang khởi động…</div><div id="msgs"></div>' +
        '<div class="wrap" id="run" hidden><section>' +
        '<label for="acc">Tài khoản gửi</label><select id="acc"></select>' +
        '<label for="val">Giá trị gửi kèm (hàm payable)</label><div class="row"><input id="val" placeholder="0" inputmode="decimal"><select id="unit"><option value="ether">ether</option><option value="gwei">gwei</option><option value="wei">wei</option></select></div>' +
        '<label for="ct">Hợp đồng</label><select id="ct"></select><div id="ctor"></div>' +
        '<button class="btn full" id="deploy">Triển khai</button>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="ghost" data-time="3600">⏩ +1 giờ</button><button class="ghost" data-time="86400">⏩ +1 ngày</button><button class="ghost" id="abi">Chép ABI</button></div>' +
        '<p class="dim" style="font-size:11.5px;margin-top:10px">Tham số: số nguyên nhập 100, 1.5 ether hoặc 1e18; địa chỉ chọn trong gợi ý hoặc gõ acc0, acc1…; mảng/struct nhập JSON như [1,2].</p>' +
        '</section><section><label>Hợp đồng đã triển khai</label><div id="dep"></div><label>Nhật ký giao dịch</label><div id="log"></div></section></div><datalist id="addrs"></datalist>';
      return "<!doctype html><html><head>" + META + SHIM + "<title>Solidity demo</title><style>" + SOL_CSS + "</style></head><body>" + ui +
        "<script>(" + __solRuntime.toString() + ")(" + JSON_IN_SCRIPT(src) + "," + JSON_IN_SCRIPT(main) + "," + JSON_IN_SCRIPT(deps) + ");<\/script></body></html>";
    }

    // Trả về lý do không xem demo được (chuỗi), hoặc "" nếu chạy được trong khung demo.
    function demoIssue(codes, idx) {
      const b = codes[idx]; if (!b) return "";
      const lang = (b.lang || "").toLowerCase();
      if (lang === "svg" || lang === "sol" || lang === "solidity") return "";
      const NPM = "Dự án này cần cài và chạy bằng npm (npm install rồi npm run dev) nên không xem được ngay trong trang. Hãy tải ZIP về máy để chạy, hoặc nhờ AI viết bản demo một file HTML (React qua CDN, không cần Vite).";
      if (/^(jsx|tsx|react|html?|js|javascript|ts|typescript|mjs|)$/.test(lang)) {
        const plan = reactPlan(codes, idx);
        if (plan) return plan.missing.length ? "Dự án React này import file không có trong code: " + plan.missing.slice(0, 4).join(", ") + (plan.missing.length > 4 ? "…" : "") + ". Hãy nhờ AI viết nốt các file đó (hoặc gộp lại) rồi bấm Xem demo." : "";
      }
      if (/^(jsx|tsx|react)$/.test(lang)) return /^\s*import\s+.*?from\s+["']\.{1,2}\//m.test(b.code) || /^\s*import\s+["']\.{1,2}\//m.test(b.code) ? NPM : "";
      const pkg = codes.find((c) => /(^|\/)package\.json$/i.test(c.path || ""));
      if (pkg && /"(vite|next|nuxt|react-scripts|webpack|parcel|@angular\/core|@sveltejs\/kit|vue-cli-service)"/.test(pkg.code)) return NPM.replace("React qua CDN, không cần Vite", "hoặc React không cần Vite; dự án React + Vite thì trang tự chạy được");
      const bad = [...buildDoc(codes, idx).matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].find((m) => !/^(https?:)?\/\/|^data:|^blob:/i.test(m[1]));
      return bad ? `Trang này nạp script “${bad[1]}” nhưng file đó không có trong code AI vừa viết, nên chạy riêng sẽ không hoạt động. Hãy tải ZIP về máy hoặc nhờ AI gộp thành một file HTML.` : "";
    }

    return { render, hl, buildDoc, canPreview: PREV, inline, demoIssue, mimeFor };
  })();