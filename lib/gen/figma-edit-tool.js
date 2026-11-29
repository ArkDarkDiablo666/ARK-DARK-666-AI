import {
  ensureAccess
} from "./connector-policy.js";

function keyFromUrl(value) {
  let url;

  try {
    url = new URL(String(value || ""));
  } catch {
    throw Error(
      "Cần URL Figma Design đầy đủ."
    );
  }

  if (
    url.protocol !== "https:" ||
    !["figma.com", "www.figma.com"]
      .includes(url.hostname)
  ) {
    throw Error(
      "Chỉ chấp nhận URL figma.com."
    );
  }

  const match = url.pathname.match(
    /^\/(?:design|file)\/([A-Za-z0-9_-]{8,120})(?:\/|$)/
  );

  if (!match) {
    throw Error("Link Figma thiếu fileKey.");
  }

  return match[1];
}

function validated(operations) {
  if (
    !Array.isArray(operations) ||
    !operations.length ||
    operations.length > 12
  ) {
    throw Error("Cần 1–12 thao tác.");
  }

  return operations.map(item => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      throw Error(
        "Thao tác phải là object."
      );
    }

    const op = String(item.op || "");

    const allowed = [
      "set_text",
      "set_fill",
      "rename",
      "move",
      "resize",
      "create_text",
      "create_frame"
    ];

    if (!allowed.includes(op)) {
      throw Error(
        "Không hỗ trợ: " + op
      );
    }

    const nodeId = String(
      item.nodeId || ""
    );

    const requiresNode = [
      "set_text",
      "set_fill",
      "rename",
      "move",
      "resize"
    ];

    if (
      requiresNode.includes(op) &&
      !/^[0-9]+:[0-9]+$/.test(nodeId)
    ) {
      throw Error(
        "Thiếu nodeId hợp lệ: " + op
      );
    }

    const out = {
      op,
      ...(nodeId ? { nodeId } : {}),
      ...(item.parentId
        ? {
            parentId: String(item.parentId)
          }
        : {})
    };

    if (
      out.parentId &&
      !/^[0-9]+:[0-9]+$/.test(out.parentId)
    ) {
      throw Error(
        "parentId không hợp lệ."
      );
    }

    if (
      op === "set_text" ||
      op === "create_text"
    ) {
      if (
        typeof item.text !== "string" ||
        item.text.length > 3000
      ) {
        throw Error(
          "Text tối đa 3000 ký tự."
        );
      }

      out.text = item.text;
    }

    if (
      op === "rename" ||
      op === "create_frame"
    ) {
      if (
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 100
      ) {
        throw Error(
          "Tên từ 1 đến 100 ký tự."
        );
      }

      out.name = item.name;
    }

    if (
      op === "set_fill" ||
      op === "create_frame"
    ) {
      const color = String(
        item.color || "#E11D2E"
      );

      if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
        throw Error(
          "Màu phải dạng #RRGGBB."
        );
      }

      out.color = color;
    }

    if (
      ["move", "create_text", "create_frame"]
        .includes(op)
    ) {
      for (const field of ["x", "y"]) {
        const number = Number(
          item[field] ?? 0
        );

        if (
          !Number.isFinite(number) ||
          Math.abs(number) > 30000
        ) {
          throw Error(
            field + " không hợp lệ."
          );
        }

        out[field] = number;
      }
    }

    if (
      ["resize", "create_frame"]
        .includes(op)
    ) {
      for (const field of ["width", "height"]) {
        const number = Number(item[field]);

        if (
          !Number.isFinite(number) ||
          number < 1 ||
          number > 30000
        ) {
          throw Error(
            field + " phải từ 1 đến 30000."
          );
        }

        out[field] = number;
      }
    }

    return out;
  });
}

export const FIGMA_EDIT_TOOL = {
  name: "figma_edit",
  label: "Sửa trực tiếp Figma",

  props: {
    url: {
      type: "string",
      description:
        "Link Figma Design đầy đủ"
    },

    operations: {
      type: "array",
      items: {
        type: "object"
      },

      description:
        "1–12 lệnh: set_text, set_fill, " +
        "rename, move, resize, create_text, " +
        "create_frame. Đọc figma_read trước " +
        "để lấy nodeId."
    }
  },

  req: ["url", "operations"],

  description:
    "Tạo hàng đợi sửa Figma theo tài khoản User. " +
    "Chưa sửa ngay. Figma Plugin phải được mở " +
    "trong file thiết kế, và User phải xác nhận. " +
    "Gọi figma_read trước để lấy đúng nodeId.",

  show: args =>
    String(args.url || "").slice(0, 90),

  enabled: ctx => !!(
    ctx.env.DB &&
    ctx.env._user
  ),

  run: async (args, ctx) => {
    const email = String(
      ctx.env._user
    ).trim().toLowerCase();

    await ensureAccess(
      ctx.env,
      email,
      "figma"
    );

    const fileKey = keyFromUrl(args.url);
    const operations = validated(
      args.operations
    );

    const id = crypto.randomUUID();
    const now = Date.now();

    await ctx.env.DB.prepare(
      "INSERT INTO figma_edit_jobs" +
      "(id,user_email,file_key,payload," +
      "status,created_at,updated_at) " +
      "VALUES(?,?,?,?,'queued',?,?)"
    ).bind(
      id,
      email,
      fileKey,
      JSON.stringify({ operations }),
      now,
      now
    ).run();

    return JSON.stringify({
      id,
      status: "queued",
      message:
        "Đã tạo lệnh sửa. Mở ARK AI Figma Editor " +
        "trong file tương ứng và xác nhận " +
        "Áp dụng trên canvas."
    });
  }
};

export const FIGMA_EDIT_STATUS_TOOL = {
  name: "figma_edit_status",
  label: "Kiểm tra lệnh sửa Figma",

  props: {
    id: {
      type: "string",
      description:
        "ID trả về từ figma_edit"
    }
  },

  req: ["id"],

  description:
    "Kiểm tra kết quả sửa Figma. Chỉ status=done " +
    "mới xác nhận đã sửa thành công.",

  show: args =>
    String(args.id || ""),

  enabled: ctx => !!(
    ctx.env.DB &&
    ctx.env._user
  ),

  run: async (args, ctx) => {
    const email = String(
      ctx.env._user
    ).trim().toLowerCase();

    const row = await ctx.env.DB.prepare(
      "SELECT status,result " +
      "FROM figma_edit_jobs " +
      "WHERE id=? AND user_email=?"
    ).bind(
      String(args.id || ""),
      email
    ).first();

    return JSON.stringify(
      row || {
        error:
          "Không tìm thấy lệnh hoặc không có quyền."
      }
    );
  }
};
