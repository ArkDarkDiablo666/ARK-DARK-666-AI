// ARK_AGENT_DEFAULT_FUNCTIONS_V14
// Read-only, low-impact tools granted to new Agents by default.
// Capability names are checked against actual registered tools at runtime.
export const DEFAULT_AGENT_FUNCTIONS = Object.freeze([
  'calculate', 'current_time', 'date_calc', 'text_stats',
  'convert_units', 'fetch_url', 'search_web', 'wikipedia',
  'weather', 'json_query', 'regex_test',
  'ark_memory_search', 'ark_project_read',
  'use_skill', 'read_skill_file',
  'delegate_to_agent', 'delegate_parallel',
  'verify_json_structure', 'verify_text_requirements', 'ark80_analyze_table', 'ark80_plan_graph', 'ark80_check_citations', 'ark86_verify_delivery'
]);
export function normalizeToolIds(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',');
  return [...new Set(list.map(x => String(x).trim()).filter(x => /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(x)))];
}
export function toolsForNewAgent(data = {}) {
  // Explicit nonempty configuration wins; blank new agents get a deliberate safe preset.
  const requested = normalizeToolIds(data.tools);
  return requested.length ? requested : [...DEFAULT_AGENT_FUNCTIONS];
}
export function effectiveToolIds(value) {
  const ids = normalizeToolIds(value);
  return ids.length ? ids : [...DEFAULT_AGENT_FUNCTIONS];
}
