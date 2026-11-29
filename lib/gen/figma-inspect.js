// ARK_FIGMA_INSPECT_V1 - read-only, owner OAuth token.
// No HTML generation. No write through REST.
export function parseFigmaReference(value, specifiedNode = "") {
  const raw = String(value || "").trim();
  let fileKey = raw;
  let urlNode = "";
  if (raw.startsWith("https://")) {
    const u = new URL(raw);
    if (u.protocol !== "https:" ||
        !["figma.com", "www.figma.com"].includes(u.hostname) ||
        u.username || u.password || u.port) {
      throw new Error("Chỉ chấp nhận URL HTTPS của figma.com.");
    }
    const m = u.pathname.match(/^\/(?:design|file)\/([A-Za-z0-9_-]{8,120})(?:\/|$)/);
    if (!m) throw new Error("Link phải là /design/FILE_KEY hoặc /file/FILE_KEY.");
    fileKey = m[1];
    urlNode = u.searchParams.get("node-id") || "";
  }
  if (!/^[A-Za-z0-9_-]{8,120}$/.test(fileKey)) {
    throw new Error("Figma fileKey không hợp lệ.");
  }
  const nodeRaw = String(specifiedNode || urlNode || "").trim();
  if (nodeRaw && !/^\d+[-:]\d+$/.test(nodeRaw)) {
    throw new Error("node-id phải có dạng 97-1587 hoặc 97:1587.");
  }
  return { fileKey, nodeId: nodeRaw.replace("-", ":") };
}

function rgbaHex(c) {
  if (!c || typeof c !== "object") return null;
  const byte = n => Math.max(0, Math.min(255, Math.round(Number(n || 0) * 255)))
    .toString(16).padStart(2, "0");
  return "#" + byte(c.r) + byte(c.g) + byte(c.b);
}

export async function inspectFigmaWithToken(token, reference, nodeId = "") {
  const ref = parseFigmaReference(reference, nodeId);
  const rootUrl = `https://api.figma.com/v1/files/${encodeURIComponent(ref.fileKey)}`;
  const url = ref.nodeId
    ? `${rootUrl}/nodes?ids=${encodeURIComponent(ref.nodeId)}&depth=10`
    : `${rootUrl}?depth=9`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "manual"
  });
  if (r.status === 401 || r.status === 403) {
    throw new Error(`Figma HTTP ${r.status}: OAuth hết hạn, thiếu file_content:read, hoặc tài khoản không có quyền với file.`);
  }
  if (r.status === 404) {
    throw new Error("Figma HTTP 404: không tìm thấy file/node hoặc tài khoản chưa được chia sẻ file.");
  }
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`Figma HTTP ${r.status}: ${detail.slice(0, 220)}`);
  }
  const json = await r.json();
  const root = ref.nodeId ? json.nodes?.[ref.nodeId]?.document : json.document;
  if (!root) throw new Error(`Figma không trả về node ${ref.nodeId || "DOCUMENT"}. Kiểm tra URL và quyền.`);

  const nodes = [];
  let seen = 0;
  function visit(node, depth = 0) {
    if (!node || nodes.length >= 130) return;
    seen++;
    const bbox = node.absoluteBoundingBox;
    const item = { id: node.id, parentDepth: depth, name: String(node.name || "").slice(0, 100), type: node.type };
    if (typeof node.characters === "string") item.text = node.characters.slice(0, 360);
    if (node.layoutMode && node.layoutMode !== "NONE") item.layout = node.layoutMode;
    if (bbox) item.bounds = [bbox.x, bbox.y, bbox.width, bbox.height].map(x => Math.round(x || 0));
    const colors = (node.fills || []).filter(f => f.type === "SOLID" && f.visible !== false)
      .slice(0, 2).map(f => rgbaHex(f.color)).filter(Boolean);
    if (colors.length) item.fills = colors;
    if (node.type === "INSTANCE" && node.componentId) item.componentId = node.componentId;
    nodes.push(item);
    for (const child of node.children || []) visit(child, depth + 1);
  }
  visit(root);
  // Protect 32KB tool output ceiling in existing connector-tools.js.
  const result = { source: "figma_rest_api", fileKey: ref.fileKey,
    nodeId: ref.nodeId || null, fileName: json.name || null,
    lastModified: json.lastModified || null, nodes, truncated: false };
  let compact = JSON.stringify(result);
  while (compact.length > 26000 && nodes.length > 1) {
    nodes.pop();
    compact = JSON.stringify(result);
  }
  result.truncated = nodes.length >= 130 || nodes.length < seen;
  result.note = result.truncated
    ? "Chỉ hiển thị một phần cây layer; đọc tiếp bằng node-id cụ thể, không đoán node chưa thấy."
    : "Đây là node ID thật để dùng cho figma_edit, không phải HTML.";
  return result;
}
