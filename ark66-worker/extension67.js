import {browser67} from './browser67.js';
import {sandbox67} from './sandbox67.js';
import {collab67} from './collab67.js';
import {mcp67,mcpCatalog} from './mcp67.js';
import {agent67} from './agent67.js';
import {formSubmit} from './form67.js';
import {first,fail} from './core.js';
export async function extension67(env,o,b){if(b.action==='v67-health'){let schema=false;try{await first(env.DB,'SELECT COUNT(*) AS n FROM ark67_agents');await first(env.DB,'SELECT COUNT(*) AS n FROM ark67_collab');schema=true}catch{}return {schema,workflow:!!env.WORK67,container:env.ARK67_ENABLE_SANDBOX==='1'&&!!env.SANDBOX67,browser:!!env.BROWSER,mcp:mcpCatalog(env,o),note:'Binding/config only; run tools to verify live.'}}if(b.action==='v67-form-submit')return formSubmit(env,o,b);if(b.action==='v67-browser')return browser67(env,o,b);if(b.action==='v67-sandbox')return sandbox67(env,o,b);if(b.action==='v67-mcp')return mcp67(env,o,b);if(b.action.startsWith('v67-collab-'))return collab67(env,o,b);if(b.action.startsWith('v67-agent-'))return agent67(env,o,b);fail('Action V67 không hợp lệ.')}
