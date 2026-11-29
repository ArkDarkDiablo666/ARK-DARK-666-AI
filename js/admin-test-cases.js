// ARK AI - Test Lab
// Không GitHub, không eval/execute source tải lên.
// Test hợp đồng mã nguồn và logic thuần.
// Không thay thế test end-to-end.

(function (host) {
  "use strict";

  const GROUPS = [
    ["core", "Hệ thống & điều phối"],
    ["chat", "Chat & Streaming"],
    ["code", "Code & Auto-Review"],
    ["image", "Tạo ảnh"],
    ["video", "Video & Render"],
    ["ui", "Giao diện / Figma"],
    ["film", "Film"],
    ["site", "Website Builder"],
    ["agent", "Agent / Tool / Team"],
    ["voice", "Voice / Audio"],
    ["research", "Web / Research"],
    ["security", "Quyền truy cập & bảo mật"],
    ["selfreview", "System Self-Review"],
    ["performance", "Hiệu suất & fallback"],
    ["lab", "Tự kiểm thử Test Lab"]
  ];

  const SAFE_EXT =
    /\.(?:js|mjs|cjs|jsx|ts|tsx|html|css|json|sql|py|md|ya?ml)$/i;

  const BAD_SEGMENT =
    /^(?:node_modules|\.git|\.wrangler|\.next|dist|build|coverage|venv|__pycache__|secrets?|credentials?|\.env(?:\..*)?|\.dev\.vars|id_rsa|\.npmrc|\.pypirc)$/i;

  function validPath(p) {
    return typeof p === "string" &&
      p.length > 0 &&
      p.length <= 180 &&
      !p.startsWith("/") &&
      !p.includes("\\") &&
      !p.includes("\0") &&
      SAFE_EXT.test(p) &&
      p.split("/").every(s =>
        s &&
        s !== "." &&
        s !== ".." &&
        !BAD_SEGMENT.test(s)
      );
  }

  function exactPatch(source, edits) {
    if (
      typeof source !== "string" ||
      !Array.isArray(edits) ||
      edits.length < 1 ||
      edits.length > 10
    ) {
      throw new Error(
        "Nguồn hoặc danh sách bản vá không hợp lệ"
      );
    }

    let result = source;

    for (const e of edits) {
      if (
        !e ||
        typeof e.old !== "string" ||
        !e.old ||
        typeof e.new !== "string"
      ) {
        throw new Error("Bản vá thiếu old/new");
      }

      const pos = result.indexOf(e.old);

      if (
        pos < 0 ||
        result.lastIndexOf(e.old) !== pos
      ) {
        throw new Error(
          "Đoạn old không khớp duy nhất trong source"
        );
      }

      result =
        result.slice(0, pos) +
        e.new +
        result.slice(pos + e.old.length);
    }

    return result;
  }

  function chunks(source, max = 14000) {
    if (
      typeof source !== "string" ||
      max < 100
    ) {
      throw new Error("Đầu vào không hợp lệ");
    }

    const list = [];
    let start = 0;
    let line = 1;

    while (start < source.length) {
      let end = Math.min(
        source.length,
        start + max
      );

      if (end < source.length) {
        const newline = source.lastIndexOf(
          "\n",
          end
        );

        if (newline > start + max / 2) {
          end = newline + 1;
        }
      }

      const content = source.slice(
        start,
        end
      );

      list.push({
        content,
        startLine: line
      });

      line += (
        content.match(/\n/g) || []
      ).length;

      start = end;
    }

    return list;
  }

  function splitNdjson(text) {
    const lines = String(text).split("\n");
    const trailing = lines.pop();
    const events = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      try {
        events.push(JSON.parse(line));
      } catch {
        throw new Error("NDJSON không hợp lệ");
      }
    }

    return {
      events,
      trailing
    };
  }

  function remainingModels(models, attempted) {
    const bad = new Set(attempted);

    return [...new Set(models)].filter(
      id => id && !bad.has(id)
    );
  }

  function run(files) {
    const started = Date.now();
    const source = new Map();

    for (
      const f of Array.isArray(files)
        ? files
        : []
    ) {
      if (
        f &&
        validPath(f.path) &&
        typeof f.content === "string"
      ) {
        source.set(f.path, f.content);
      }
    }

    const results = [];

    const add = (
      suite,
      id,
      title,
      paths,
      check,
      hint = ""
    ) => {
      const absent = paths.filter(
        path => !source.has(path)
      );

      let status;
      let detail;

      if (absent.length) {
        status = "skip";
        detail =
          "Chưa nạp file: " +
          absent.join(", ");
      } else {
        try {
          const outcome = check(
            ...paths.map(
              path => source.get(path)
            )
          );

          status =
            outcome === true ||
            (outcome && outcome.ok)
              ? "pass"
              : "fail";

          detail =
            typeof outcome === "string"
              ? outcome
              : (outcome && outcome.detail) ||
                (
                  status === "pass"
                    ? "Đạt kiểm tra hợp đồng tĩnh."
                    : hint ||
                      "Không nhận diện được hợp đồng kỳ vọng."
                );

        } catch (e) {
          status = "fail";
          detail = String(
            e?.message || e
          );
        }
      }

      results.push({
        suite,
        id,
        title,
        paths,
        status,
        detail,
        kind: "static"
      });
    };

    const contains = (src, ...parts) =>
      parts.every(
        p => src.includes(p)
      );

    add(
      "core",
      "core-entry",
      "Trang chính nạp các script cốt lõi",
      ["index.html"],
      html => contains(
        html,
        "js/core.js",
        "js/attachments.js",
        "js/model-picker.js"
      )
    );

    add(
      "core",
      "core-backend",
      "API chính có nhánh chat, code, ảnh, video",
      ["functions/api/generate.js"],
      js =>
        ["chat", "code", "image"].every(
          m => js.includes(
            `body.mode === "${m}"`
          )
        ) &&
        /startVideo/.test(js)
    );

    add(
      "core",
      "core-models",
      "Model được lấy qua API danh sách",
      ["lib/gen/models.js"],
      js =>
        /export async function allModels\s*\(/.test(js) &&
        /\/models\?limit=/.test(js)
    );

    add(
      "core",
      "core-router",
      "Frontend điều hướng giữa các tab",
      ["js/modes.js"],
      js =>
        /setMode|switchMode|loadModels/.test(js)
    );

    add(
      "chat",
      "chat-ui",
      "Chat xử lý delta, meta và end",
      ["js/chat-stream.js"],
      js =>
        ["meta", "end", "stream"].every(
          x => js.includes(x)
        ) &&
        /getReader|reader\.read/.test(js)
    );

    add(
      "chat",
      "chat-api",
      "Backend có generateChat",
      ["lib/gen/chat.js"],
      js =>
        /export async function generateChat\s*\(/.test(js)
    );

    add(
      "chat",
      "chat-relay",
      "Relay stream trả sự kiện end",
      ["lib/gen/client.js"],
      js =>
        /relayStream/.test(js) &&
        /t:\s*["']end["']/.test(js)
    );

    add(
      "chat",
      "chat-end-guard",
      "Phân biệt stream đóng sớm và hoàn tất",
      ["js/chat-stream.js"],
      js =>
        /end|completed/.test(js) &&
        /err|error|truncat/.test(js)
    );

    add(
      "code",
      "code-generator",
      "Code generator có entrypoint",
      ["lib/gen/code.js"],
      js =>
        /export async function generateCode\s*\(/.test(js)
    );

    add(
      "code",
      "code-mode",
      "Tự kiểm tra sau khi sinh code",
      ["js/code-mode.js"],
      js =>
        /selfCheckLoop/.test(js) &&
        /SELFCHECK_MAX/.test(js)
    );

    add(
      "code",
      "code-review",
      "Review trả về issues",
      ["lib/gen/review.js"],
      js =>
        /export async function reviewCode/.test(js) &&
        /issues/.test(js)
    );

    add(
      "image",
      "image-generator",
      "Backend ảnh có generateImage",
      ["lib/gen/image.js"],
      js =>
        /export async function generateImage\s*\(/.test(js)
    );

    add(
      "image",
      "image-route",
      "API phân tuyến mode image",
      ["functions/api/generate.js"],
      js =>
        /body.mode === "image"/.test(js) &&
        /generateImage/.test(js)
    );

    add(
      "image",
      "image-ui",
      "Frontend xử lý ảnh tạo ra",
      ["js/image-mode.js"],
      js =>
        /data:image|isRaster|dlRaster/.test(js)
    );

    add(
      "video",
      "video-storyboard",
      "Backend có kịch bản, bắt đầu và poll video",
      ["lib/gen/video.js"],
      js =>
        /startVideo/.test(js) &&
        /pollVideo/.test(js) &&
        /SYSTEM_PROMPT/.test(js)
    );

    add(
      "video",
      "video-canvas",
      "Canvas video có genVideo và loadScript",
      ["js/api.js"],
      js =>
        /function\s+genVideo\s*\(/.test(js) &&
        /function\s+loadScript\s*\(/.test(js)
    );

    add(
      "video",
      "video-real",
      "Frontend gọi API video thật",
      ["js/video-ai.js"],
      js =>
        /genRealVideo|runClip/.test(js) &&
        /video-poll|video/.test(js)
    );

    add(
      "ui",
      "ui-api",
      "Backend giao diện có generateUi",
      ["lib/gen/ui.js"],
      js =>
        /export async function generateUi/.test(js)
    );

    add(
      "ui",
      "ui-figma",
      "Frontend Figma có hàm tạo SVG",
      ["js/figma-ui.js"],
      js =>
        /figmaSvg/.test(js)
    );

    add(
      "ui",
      "ui-route",
      "API có mode ui",
      ["functions/api/generate.js"],
      js =>
        /body.mode === "ui"/.test(js) &&
        /generateUi/.test(js)
    );

    add(
      "film",
      "film-tab",
      "Frontend có chức năng sản xuất film",
      ["js/film.js"],
      js =>
        /film|Film/.test(js) &&
        /shot|scene|clip/.test(js)
    );

    add(
      "film",
      "film-script",
      "Backend có tạo kịch bản phim",
      ["lib/gen/video.js"],
      js =>
        /export async function filmScript/.test(js)
    );

    add(
      "film",
      "film-route",
      "Backend có route film-script",
      ["functions/api/generate.js"],
      js =>
        /body.mode === "film-script"/.test(js)
    );

    add(
      "site",
      "site-mode",
      "Frontend có site builder",
      ["js/site-builder.js"],
      js =>
        /SITE_RE|site|Site/.test(js) &&
        /runSiteFlow|site-plan|site-build|build|Build/.test(js)
    );

    add(
      "site",
      "site-api",
      "Backend có site plan và site build",
      ["lib/gen/site.js"],
      js =>
        /planSite/.test(js) &&
        /buildSiteStep/.test(js)
    );

    add(
      "agent",
      "agent-loop",
      "Agent có vòng gọi công cụ",
      ["lib/gen/agent.js"],
      js =>
        /export async function tryAgent/.test(js) &&
        /tool|Tool/.test(js)
    );

    add(
      "agent",
      "agent-tools",
      "Các công cụ Agent khai báo run",
      ["lib/gen/agent-tools.js"],
      js =>
        /name:\s*["']/.test(js) &&
        /run:\s*async|async\s+run/.test(js)
    );

    add(
      "agent",
      "agent-chooser",
      "Giao diện chọn Agent",
      ["js/agent-picker.js"],
      js =>
        /__loadAgentsFor/.test(js) &&
        /agentSel/.test(js)
    );

    add(
      "agent",
      "agent-team",
      "Điều phối đội Agent",
      ["lib/gen/team.js"],
      js =>
        /export async function runTeam/.test(js)
    );

    add(
      "voice",
      "voice-ui",
      "Frontend xử lý voice",
      ["js/voice.js"],
      js =>
        /speech|Speech|voice|Voice|audio|Audio/.test(js)
    );

    add(
      "research",
      "web-tool",
      "Backend có tool đọc Web",
      ["lib/gen/web.js"],
      js =>
        /fetch|search|Search/.test(js)
    );

    add(
      "research",
      "research-agent",
      "Research hỗ trợ Agent",
      ["lib/gen/research.js"],
      js =>
        /research|Research|search|Search/.test(js)
    );

    add(
      "security",
      "auth-admin",
      "Admin role dựa trên email đã xác minh",
      ["lib/auth.js"],
      js =>
        /export function isAdmin/.test(js) &&
        /email_verified/.test(js) &&
        /ADMIN_EMAILS/.test(js)
    );

    add(
      "security",
      "admin-self-auth",
      "Self-Review bắt buộc kiểm tra Admin",
      ["functions/api/admin/self-review.js"],
      js =>
        /verifyGoogle/.test(js) &&
        /isAdmin/.test(js) &&
        /403/.test(js)
    );

    add(
      "security",
      "source-exclusion",
      "Self-Review lọc đường dẫn và secrets",
      ["functions/api/admin/self-review.js"],
      js =>
        /BAD_PATH/.test(js) &&
        /PRIVATE_KEY/.test(js) &&
        /cleanChunk/.test(js)
    );

    add(
      "selfreview",
      "review-route",
      "Review và patch là hai action riêng",
      ["functions/api/admin/self-review.js"],
      js =>
        /body\?\.action === "review"/.test(js) &&
        /body\?\.action === "patch"/.test(js)
    );

    add(
      "selfreview",
      "review-evidence",
      "AI review cần bằng chứng trong source",
      ["functions/api/admin/self-review.js"],
      js =>
        /\.includes\(x\.evidence\)/.test(js)
    );

    add(
      "selfreview",
      "review-old-guard",
      "AI patch đối chiếu old trong source",
      ["functions/api/admin/self-review.js"],
      js =>
        /lastIndexOf\(e\.old\)/.test(js)
    );

    add(
      "selfreview",
      "review-ui",
      "Admin chọn source, review và copy full file",
      ["js/admin-self-review.js"],
      js =>
        /importFiles/.test(js) &&
        /patchFile/.test(js) &&
        /clipboard/.test(js)
    );

    add(
      "selfreview",
      "review-tab",
      "Admin có tab Self-Review",
      ["admin.html"],
      html =>
        /id="v-selfreview"/.test(html) &&
        /admin-self-review\.js/.test(html)
    );

    add(
      "performance",
      "model-cache",
      "Cache model giảm gọi API lặp lại",
      ["lib/gen/models.js"],
      js =>
        /modelCache/.test(js) &&
        /Date\.now\(\)/.test(js)
    );

    add(
      "performance",
      "switch-backup",
      "Backend có cơ chế model dự phòng",
      ["lib/gen/client.js"],
      js =>
        /export async function callClaude/.test(js) &&
        /avoid|fallback|FALLBACK/.test(js)
    );

    add(
      "performance",
      "chunk-limit",
      "Self-Review chia nhỏ source",
      ["js/admin-self-review.js"],
      js =>
        /CHUNK\s*=/.test(js) &&
        /function chunks/.test(js)
    );

    const unit = (id, title, check) => {
      let status = "pass";
      let detail =
        "Kiểm thử logic thuần đạt.";

      try {
        if (!check()) {
          status = "fail";
          detail =
            "Kết quả không đúng với fixture.";
        }
      } catch (e) {
        status = "fail";
        detail = String(
          e?.message || e
        );
      }

      results.push({
        suite: "lab",
        id,
        title,
        paths: [],
        status,
        detail,
        kind: "unit"
      });
    };

    unit(
      "unit-path",
      "Chặn path traversal và file secrets",
      () =>
        validPath("js/chat-stream.js") &&
        !validPath("../secrets.txt") &&
        !validPath("lib/../auth.js") &&
        !validPath(".env") &&
        !validPath("js/../../x.js")
    );

    unit(
      "unit-patch",
      "Patch chính xác một vị trí",
      () =>
        exactPatch(
          "x=1; y=2;",
          [
            {
              old: "y=2",
              new: "y=3"
            }
          ]
        ) === "x=1; y=3;"
    );

    unit(
      "unit-duplicate",
      "Từ chối thay thế không duy nhất",
      () => {
        try {
          exactPatch(
            "foo foo",
            [
              {
                old: "foo",
                new: "bar"
              }
            ]
          );

          return false;
        } catch {
          return true;
        }
      }
    );

    unit(
      "unit-atomic",
      "Patch lỗi không đổi source đầu vào",
      () => {
        const origin = "a; b;";

        try {
          exactPatch(
            origin,
            [
              {
                old: "a;",
                new: "A;"
              },
              {
                old: "???",
                new: "c;"
              }
            ]
          );

          return false;
        } catch {
          return origin === "a; b;";
        }
      }
    );

    unit(
      "unit-chunks",
      "Chia file và ghép lại không mất dữ liệu",
      () => {
        const src =
          "alpha\nbeta\ngamma\ndelta\n".repeat(32);

        const pieces = chunks(
          src,
          130
        );

        return (
          pieces.length > 2 &&
          pieces
            .map(x => x.content)
            .join("") === src &&
          pieces[1].startLine > 1
        );
      }
    );

    unit(
      "unit-stream",
      "Phân tích NDJSON và phát hiện kết thúc",
      () => {
        const r = splitNdjson(
          '{"t":"d","d":"hi"}\n{"t":"end"}\n'
        );

        return (
          r.events.length === 2 &&
          r.events[1].t === "end" &&
          !r.trailing
        );
      }
    );

    unit(
      "unit-stream-early",
      "Phát hiện stream thiếu sự kiện end",
      () => {
        const r = splitNdjson(
          '{"t":"d","d":"dang viet"}\n'
        );

        return !r.events.some(
          e => e.t === "end"
        );
      }
    );

    unit(
      "unit-fallback",
      "Không quay lại model đã lỗi",
      () => {
        const v = remainingModels(
          ["m1", "m2", "m3", "m2"],
          ["m1", "m2"]
        );

        return (
          v.length === 1 &&
          v[0] === "m3"
        );
      }
    );

    // ARK_SR_V4: unit tests bảo vệ chống báo lỗi trùng và patch sai vị trí.
    unit('unit-sr-evidence', 'Phát hiện AI phải có evidence duy nhất', () => {
      const g=host.ARKSRGuardV4;
      return !!g && g.validFinding('abc EVIDENCE xyz',{evidence:'EVIDENCE'}) &&
        !g.validFinding('EVIDENCE EVIDENCE',{evidence:'EVIDENCE'});
    });
    unit('unit-sr-sensitive', 'Không tự ghép file cấu hình/xác thực nhạy cảm', () => {
      const g=host.ARKSRGuardV4;
      return !!g && g.needsManual('_routes.json') &&
        g.needsManual('functions/api/_middleware.js') && !g.needsManual('css/base.css');
    });
    unit('unit-sr-location', 'Chặn patch ngoài vị trí bằng chứng', () => {
      const g=host.ARKSRGuardV4;if(!g)return false;
      const src='TARGET;'+ 'a'.repeat(5500)+'EVIDENCE';
      try{g.applyEdits(src,[{old:'TARGET;',new:'FIXED;'}],{evidence:'EVIDENCE'},'js/test.js');return false;}
      catch{return true;}
    });
    const summary = {
      pass: 0,
      fail: 0,
      skip: 0
    };

    const suites = GROUPS.map(
      ([id, name]) => {
        const tests = results.filter(
          x => x.suite === id
        );

        const stats = {
          pass: 0,
          fail: 0,
          skip: 0
        };

        for (const t of tests) {
          summary[t.status]++;
          stats[t.status]++;
        }

        return {
          id,
          name,
          ...stats,
          count: tests.length
        };
      }
    );

    return {
      summary,
      suites,
      results,
      elapsedMs: Date.now() - started,
      scope:
        "Hợp đồng mã nguồn tĩnh + unit test bộ kiểm thử; " +
        "không gọi model thật, không chạy source được nạp."
    };
  }

  host.ARKTestCases = Object.freeze({
    run,
    validPath,
    exactPatch,
    chunks,
    splitNdjson,
    remainingModels,
    GROUPS
  });

})(
  typeof globalThis !== "undefined"
    ? globalThis
    : this
);