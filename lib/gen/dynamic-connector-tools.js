// Hook into buildTools() in lib/gen/agent-tools.js.
import { executeDynamicRead } from "./connector-dynamic.js";
import { catalogFor } from "./connector-hub.js";
export const DYNAMIC_CONNECTOR_TOOLS = [{
  name: "connected_app_list",
  label: "Liệt kê ứng dụng đã kết nối",
  description: "Kiểm tra những ứng dụng nào Admin đã bật, người dùng đã tự kết nối, và ID các tác vụ đọc. Nên gọi trước connected_app_read nếu chưa biết provider/operation.",
  props: {}, req: [], show: () => "Danh sách ứng dụng",
  enabled: ctx => !!(ctx.env.DB && ctx.env._user && ctx.env.CONNECT_ENCRYPTION_KEY),
  run: async (_,ctx) => JSON.stringify((await catalogFor(ctx.env,ctx.env._user,false)).filter(p=>p.connected && p.supported)
    .map(p=>({provider:p.id,name:p.name,operations:p.operations}))).slice(0,16000)
},{
  name: "connected_app_read",
  label: "Đọc dữ liệu ứng dụng đã kết nối",
  description: "Đọc dữ liệu từ OAuth của chính người dùng qua provider và operation đã Admin bật và xác minh. Gọi khi người dùng yêu cầu đọc GitHub, Notion, Linear, Slack, Outlook, OneDrive, Sheets, Calendar, Dropbox, Discord hoặc app tự thêm. Chỉ dùng tên provider/operation đã hiển thị trong phần Kết nối ứng dụng; không tự bịa.",
  props: {
    provider: { type:"string",description:"ID nền tảng (vd github, notion, linear, outlook, dropbox)" },
    operation: { type:"string",description:"ID tác vụ đọc của nền tảng (vd profile, files, events)" },
    params: { type:"object",description:"Các tham số của tác vụ đọc, nếu có",additionalProperties:{type:"string"} }
  },
  req: ["provider","operation"],
  show: a => `Đọc ${a.provider}/${a.operation}`,
  enabled: ctx => !!(ctx.env.DB && ctx.env._user && ctx.env.CONNECT_ENCRYPTION_KEY),
  run: async (a,ctx) => JSON.stringify(await executeDynamicRead(ctx.env,ctx.env._user,a.provider,a.operation,a.params || {})).slice(0,30000)
}];
