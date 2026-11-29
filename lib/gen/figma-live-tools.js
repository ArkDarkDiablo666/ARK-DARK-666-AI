
import {
  listSessions,
  createJob,
  getJob
} from "./figma-live-core.js";

function owner(ctx) {
  const email = ctx?.env?._user;

  if (!email) {
    throw Error(
      "Agent chưa có User đã xác thực."
    );
  }

  return email;
}

async function sessionId(ctx, id) {
  if (id) return id;

  const sessions = await listSessions(
    ctx.env,
    owner(ctx)
  );

  const active = sessions.filter(
    s =>
      s.state === "active" &&
      Date.now() - s.last_seen < 90000
  );

  if (active.length !== 1) {
    throw Error(
      "Cần chỉ định sessionId. " +
      "Số phiên hoạt động: " +
      active.length
    );
  }

  return active[0].id;
}

async function create(ctx, args, action) {
  return createJob(
    ctx.env,
    owner(ctx),
    await sessionId(ctx, args.sessionId),
    action,
    args
  );
}

const str = description => ({
  type: "string",
  description
});

export const FIGMA_LIVE_TOOLS = [
  {
    name: "figma_live_sessions",
    label: "Phiên Figma Live",

    props: {},
    req: [],

    description:
      "Liệt kê các file đang ghép bằng Figma Plugin.",

    show: () => "Figma Live",

    run: async (args, ctx) =>
      listSessions(ctx.env, owner(ctx))
  },

  {
    name: "figma_live_find",
    label: "Tìm layer Figma",

    props: {
      query: str("Tên layer cần tìm"),
      sessionId: str("ID phiên Figma"),
      scope: str("current_page hoặc selection")
    },

    req: ["query"],

    description:
      "Tìm layer trong Figma Plugin, không dùng " +
      "REST API. Trả về jobId, gọi figma_live_status " +
      "để lấy kết quả.",

    show: args => args.query,

    run: async (args, ctx) =>
      create(ctx, args, "find")
  },

  {
    name: "figma_live_selection",
    label: "Node đang chọn",

    props: {
      sessionId: str("ID phiên Figma")
    },

    req: [],

    description:
      "Lấy layer được User chọn trực tiếp trên Figma.",

    show: () => "Selection",

    run: async (args, ctx) =>
      create(ctx, args, "selection")
  },

  {
    name: "figma_live_inspect",
    label: "Đọc node Figma",

    props: {
      nodeId: str("Node ID, ví dụ 97:1588"),
      sessionId: str("ID phiên Figma")
    },

    req: ["nodeId"],

    description:
      "Đọc node thực và các layer con. " +
      "Dùng figma_live_status để lấy kết quả.",

    show: args => args.nodeId,

    run: async (args, ctx) =>
      create(ctx, args, "inspect")
  },

  {
    name: "figma_live_edit",
    label: "Chỉnh node Figma",

    props: {
      sessionId: str("ID phiên Figma"),
      nodeId: str("Node ID thực"),

      action: str(
        "set_text | set_fill | move | resize | rename"
      ),

      text: str("Text mới"),
      color: str("Mã màu #RRGGBB"),

      x: { type: "number" },
      y: { type: "number" },

      width: { type: "number" },
      height: { type: "number" },

      name: str("Tên layer mới")
    },

    req: ["nodeId", "action"],

    description:
      "Tạo lệnh sửa node hiện có. " +
      "Lệnh phải chờ User phê duyệt. " +
      "Không báo đã sửa cho đến khi trạng thái done.",

    show: args =>
      args.action + " " + args.nodeId,

    run: async (args, ctx) => {
      const allowed = [
        "set_text",
        "set_fill",
        "move",
        "resize",
        "rename"
      ];

      if (!allowed.includes(args.action)) {
        throw Error("Action không hợp lệ.");
      }

      return create(
        ctx,
        args,
        args.action
      );
    }
  },

  {
    name: "figma_live_status",
    label: "Kiểm tra lệnh Figma",

    props: {
      jobId: str("ID lệnh")
    },

    req: ["jobId"],

    description:
      "Kiểm tra trạng thái lệnh. " +
      "Chỉ khi state=done mới xác nhận hoàn tất.",

    show: args => args.jobId,

    run: async (args, ctx) =>
      getJob(
        ctx.env,
        owner(ctx),
        args.jobId
      )
  }
];
