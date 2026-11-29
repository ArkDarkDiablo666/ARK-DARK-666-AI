
// ARK AI Connector Tools V3
// Đăng ký qua lib/gen/agent-tools.js.
// Agent không trực tiếp thực hiện thao tác ghi.

import {
  executeRead,
  stageAction
} from "./connector-core.js";

const read = (
  name,
  label,
  props,
  req,
  description
) => ({
  name,
  label,
  props,
  req,
  description,

  show: a =>
    JSON.stringify(a).slice(0, 120),

  enabled: ctx =>
    !!(
      ctx.env.DB &&
      ctx.env._user &&
      ctx.env.CONNECT_ENCRYPTION_KEY
    ),

  run: async (a, ctx) =>
    JSON.stringify(
      await executeRead(
        ctx.env,
        ctx.env._user,
        name,
        a
      )
    ).slice(0, 32000)
});

const write = (
  name,
  label,
  props,
  req,
  description
) => ({
  name,
  label,
  props,
  req,

  description:
    description +
    " Chỉ tạo yêu cầu chờ duyệt; KHÔNG tự thực hiện. " +
    "Chính người dùng duyệt thao tác trên tài khoản " +
    "riêng tại /connections.html.",

  show: a =>
    JSON.stringify(a).slice(0, 120),

  enabled: ctx =>
    !!(
      ctx.env.DB &&
      ctx.env._user &&
      ctx.env.CONNECT_ENCRYPTION_KEY
    ),

  run: async (a, ctx) =>
    JSON.stringify(
      await stageAction(
        ctx.env,
        ctx.env._user,
        name,
        a
      )
    )
});

const str = description => ({
  type: "string",
  description
});

export const CONNECTOR_TOOLS = [
  read(
    "gmail_search",
    "Tìm Gmail",
    {
      query: str(
        "Truy vấn Gmail, ví dụ newer_than:7d from:client@example.com"
      ),
      limit: { type: "number" }
    },
    ["query"],
    "Tìm email trong tài khoản Gmail đã kết nối."
  ),

  read(
    "gmail_read",
    "Đọc Gmail",
    {
      id: str("ID email lấy từ gmail_search")
    },
    ["id"],
    "Đọc nội dung một email."
  ),

  write(
    "gmail_send",
    "Gửi Gmail",
    {
      to: str("Email người nhận"),
      subject: str("Tiêu đề"),
      body: str("Nội dung email")
    },
    ["to", "subject", "body"],
    "Đề xuất gửi email."
  ),

  read(
    "drive_search",
    "Tìm Drive",
    {
      query: str(
        "Từ khóa trong tên file Google Drive"
      )
    },
    [],
    "Liệt kê file Google Drive theo tên."
  ),

  read(
    "docs_search",
    "Tìm Docs",
    {
      query: str("Từ khóa trong tên Google Docs")
    },
    [],
    "Tìm Google Docs và lấy documentId."
  ),

  read(
    "docs_read",
    "Đọc Docs",
    {
      documentId: str("ID Google Docs")
    },
    ["documentId"],
    "Đọc nội dung tài liệu Google Docs."
  ),

  write(
    "docs_append",
    "Sửa Google Docs",
    {
      documentId: str("ID Google Docs"),
      text: str("Nội dung thêm ở cuối tài liệu")
    },
    ["documentId", "text"],
    "Đề xuất bổ sung nội dung vào cuối tài liệu."
  ),

  read("figma_read", "Đọc layer Figma thật",
    { fileKey: str("Dán nguyên URL https://www.figma.com/design/... hoặc fileKey"),
      nodeId: str("Không bắt buộc. ID frame/layer như 97:1587. Nếu có node-id trong URL sẽ tự nhận.") },
    ["fileKey"],
    "BẮT BUỘC dùng khi người dùng yêu cầu phân tích/chỉnh file Figma. Đọc node ID, tên, kiểu, text, màu và vị trí thật từ API; không tạo website/HTML thay thế."),


  // ARK_FIGMA_FIND_TOOL_V1
  read(
    "figma_find",
    "Tìm layer toàn file Figma",
    {
      fileKey: str(
        "Link Figma hoặc fileKey, bỏ qua node-id"
      ),
      query: str(
        "Tên layer cần tìm, ví dụ sidebar"
      ),
      limit: {
        type: "number",
        description: "Tối đa 30 kết quả mặc định"
      }
    },
    ["fileKey", "query"],
    "Tìm tên layer trên TOÀN BỘ file Figma. " +
    "Gọi trước khi kết luận không tìm thấy " +
    "Sidebar hoặc khi node hiện tại sai đối tượng. " +
    "Trả về ID, tên, đường dẫn và vị trí X/Y."
  ),

  read(
    "figma_comments",
    "Bình luận Figma",
    {
      fileKey: str("Figma file key")
    },
    ["fileKey"],
    "Đọc danh sách bình luận Figma."
  ),

  write(
    "figma_comment",
    "Nhận xét Figma",
    {
      fileKey: str("Figma file key"),
      message: str("Nội dung bình luận")
    },
    ["fileKey", "message"],
    "Đề xuất đăng bình luận Figma."
  )
];
