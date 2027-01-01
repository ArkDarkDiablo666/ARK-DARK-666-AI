import { fail, quota } from './core.js';
import { runMcp74 } from './mcp-client74.js';
import { observeOperation74 } from '../lib/observability74.js';

const GITHUB_URL = 'https://api.githubcopilot.com/mcp/';
const GITHUB_TOOLS = ['get_me', 'search_repositories', 'get_file_contents', 'list_commits', 'issue_read', 'pull_request_read'];
const GITHUB_TOOLSETS = ['context', 'repos', 'issues', 'pull_requests', 'users'];
const validTool = value => typeof value === 'string' && /^[\w.-]{1,100}$/.test(value);

function config(env, owner) {
  let data;
  try { data = JSON.parse(env.ARK67_MCP_SERVERS || '{}'); }
  catch { fail('Cấu hình ARK67_MCP_SERVERS không phải JSON hợp lệ.', 503); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('Cấu hình MCP phải là một đối tượng JSON.', 503);
  const out = Object.create(null);
  for (const [id, item] of Object.entries(data).slice(0, 32)) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id) || !item || !Array.isArray(item.users) || !item.users.some(value => typeof value === 'string' && value.toLowerCase() === owner)) continue;
    const github = item.preset === 'github';
    if (!github && !Array.isArray(item.tools)) continue;
    let url;
    try { url = new URL(item.url || (github ? GITHUB_URL : '')); } catch { continue; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || !url.hostname.includes('.') || /^(?:\d|\[)|\.(?:local|internal|localhost|lan|test|invalid)$/i.test(url.hostname)) continue;
    // Preset GitHub không được mang PAT sang endpoint tự chọn.
    if (github && url.href !== GITHUB_URL) continue;
    const secret = item.secret || (github ? 'ARK67_MCP_TOKEN_GITHUB' : '');
    if (secret && (typeof secret !== 'string' || !/^ARK67_MCP_TOKEN_[A-Z0-9_]+$/.test(secret))) continue;
    out[id] = {
      url: url.href, preset: github ? 'github' : '', secret,
      tools: [...new Set((Array.isArray(item.tools) ? item.tools : GITHUB_TOOLS).filter(validTool))].slice(0, 100),
      readOnly: github ? item.readOnly !== false : item.readOnly === true,
      toolsets: github ? (Array.isArray(item.toolsets) ? item.toolsets.filter(value => typeof value === 'string' && /^[a-z][a-z_]{0,39}$/.test(value)).slice(0, 16) : GITHUB_TOOLSETS) : []
    };
  }
  return out;
}

export const mcpCatalog = (env, owner) => Object.entries(config(env, owner)).map(([id, item]) => ({
  id, tools: item.tools, preset: item.preset || 'custom', readOnly: item.readOnly,
  configured: !item.secret || !!env[item.secret], liveVerified: false, adapter: 'mcp-sdk-2.6.0',
  message: item.secret && !env[item.secret] ? 'Chưa cấu hình token MCP.' : 'Đã cấp quyền cấu hình; chưa kiểm tra kết nối thực tế.'
}));

export async function mcp67(env, owner, body) {
  if (body.confirm !== true) fail('Cần xác nhận gửi đối số đến MCP.');
  if (!['list', 'call'].includes(body.op)) fail('Thao tác MCP không hợp lệ.');
  const server = config(env, owner)[body.server];
  if (!server) fail('MCP server chưa được cấp quyền cho tài khoản này.', 403);
  if (body.op === 'call' && !server.tools.includes(body.tool)) fail('Tool chưa được cấp quyền.', 403);
  const args = body.arguments == null ? {} : body.arguments;
  if (typeof args !== 'object' || Array.isArray(args) || ![Object.prototype, null].includes(Object.getPrototypeOf(args)) || new TextEncoder().encode(JSON.stringify(args)).length > 8000) fail('Đối số MCP không hợp lệ hoặc vượt 8 KB.');
  const token = server.secret ? env[server.secret] : '';
  if (server.secret && !token) fail('Chưa cấu hình secret cho MCP server này.', 503);
  if (token && (typeof token !== 'string' || token.length > 8000 || /[\r\n]/.test(token))) fail('Secret MCP không hợp lệ.', 503);
  await quota(env, owner, 'mcp67', 20);
  return observeOperation74(env, { type: 'tool', name: 'mcp.' + body.op, task: 'mcp', server: String(body.server), tool: body.op === 'call' ? body.tool : 'list' }, () => runMcp74(server, { ...body, arguments: args }, token));
}
