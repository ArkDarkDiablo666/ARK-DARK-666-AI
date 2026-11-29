// ARK Activity V1 — server-only, best effort; no secrets, prompts, URL or file names.
const CATEGORIES = new Set(['request_user', 'request_system', 'log_user', 'log_system']);
const safe = (v, n = 96) => String(v == null ? '' : v).slice(0, n);
export async function recordActivity(env, data = {}) {
  if (!env?.DB || env.ACTIVITY_AUDIT_ENABLED === '0') return false;
  const category = safe(data.category, 30);
  if (!CATEGORIES.has(category)) return false;
  const action = safe(data.action, 110).replace(/[^a-zA-Z0-9._:-]/g, '_');
  if (!action) return false;
  const actor = data.actor ? safe(data.actor, 254).toLowerCase() : null;
  const status = ['ok','error','attempt','skipped','pending'].includes(data.status) ? data.status : 'ok';
  const trace = /^[a-zA-Z0-9_-]{8,100}$/.test(data.trace_id || '') ? data.trace_id : null;
  const ms = Number.isFinite(Number(data.duration_ms)) ? Math.min(86400000, Math.max(0,Math.floor(Number(data.duration_ms)))) : null;
  // Only trusted server callers supply detail; enforce small, flat scalar metadata.
  const obj = {};
  if (data.detail && typeof data.detail === 'object' && !Array.isArray(data.detail)) {
    for (const [key,value] of Object.entries(data.detail).slice(0,12)) {
      if (!/^(mode|model|provider|tool|http|calls|files|links|tokens|cost_vnd|stream|note|source)$/.test(key)) continue;
      if (typeof value === 'string') obj[key] = safe(value,90);
      else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) obj[key] = value;
    }
  }
  try {
    await env.DB.prepare('INSERT INTO ark_activity (ts,category,actor,action,status,trace_id,duration_ms,detail) VALUES (?,?,?,?,?,?,?,?)')
      .bind(Date.now(),category,actor,action,status,trace,ms,JSON.stringify(obj)).run();
    return true;
  } catch (error) {
    console.warn('ARK activity audit unavailable:', String(error?.message||error).slice(0,120));
    return false;
  }
}
