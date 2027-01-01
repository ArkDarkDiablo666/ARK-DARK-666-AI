/* Import checkpoint, using D1 settings. No new binding or migration. */
const key=id=>'ark93_skill_import_'+id;
export async function readSkillStage(env,id){const r=await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key(id)).first();return r?JSON.parse(r.value):null;}
export async function writeSkillStage(env,id,data){await env.DB.prepare('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT)').run();await env.DB.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key(id),JSON.stringify(data)).run();}
