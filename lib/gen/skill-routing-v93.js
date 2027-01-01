/* Deterministic routing. No AI call, no execution of skill scripts, no change to tool permissions. */
import {baseProfile,PROFILES,isPrivate} from '../agent-profile-v91.js';
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const stop=new Set('the and for with this when use user agent system help from that your into task skill create content should need using wants work can will make how you cac cua cho voi mot khi dung can tao hay thuoc nhung trong yeu cau'.split(' '));
const words=s=>new Set(fold(s).split(' ').filter(w=>w.length>=3&&!stop.has(w)));
const has=(s,phrase)=>(' '+s+' ').includes(' '+phrase+' ');
// Category-specific signals; Chat alone never implies all skills.
const topics={documents:['docx','word','tai lieu','document','pdf','pptx','powerpoint','slides','xlsx','excel','bao cao','report','epub','document editing','soan thao'],data:['csv','xlsx','excel','spreadsheet','parquet','sql','data analysis','statistics','thong ke','du lieu','chart','dashboard'],code:['code','coding','python','javascript','typescript','rust','programming','lap trinh','debug','api','test','software','source code','ma nguon'],marketing:['marketing','seo','campaign','advertising','copywriting','quang cao','chien dich','bai viet'],image:['image','illustration','visual art','canvas design','graphic design','hinh anh','anh','poster'], 'image-plan':['ui','ux','figma','frontend','css','html','svg','responsive','giao dien','thiet ke'],video:['video','animation','camera','canh quay','motion'], 'video-plan':['video','storyboard','script','canh quay','kich ban'],film:['film','cinema','storyboard','screenplay','phim','kich ban'],audio:['audio','speech','subtitle','tts','stt','phu de','am thanh'],research:['research','citation','sources','literature','nghien cuu','trich dan','nguon'],library:['file management','metadata','artifact','thu vien','phan loai'], 'admin-analysis':['audit','review','security','test','debug','source code','loi','kiem tra'], 'admin-repair':['debug','bug','patch','code','test','giao dien','loi','ban va'], 'admin-studio':['github','repository','code','software','build','package'], 'admin-quick-code':['code','python','notebook','compiler','test','sql'], 'admin-agents':['skill','agent','tool','prompt','mcp'], 'admin-connections':['api','oauth','integration','mcp','connector'], 'admin-settings':['configuration','settings','policy','cau hinh'], 'admin-overview':['dashboard','metrics','report','analytics'], 'admin-activity':['logs','metrics','monitoring','audit'], 'admin-users':['account','permission','user management','role'], 'admin-file-tools':['file','pdf','docx','xlsx','zip','conversion'], 'workspace-work':['planning','project','task'], 'workspace-research':['research','citation','sources'], 'workspace-projects':['project','memory','knowledge'], 'workspace-artifacts':['document','docx','xlsx','pdf','artifact','pptx'], 'workspace-data':['data','sql','csv','xlsx','statistics'], 'workspace-schedule':['automation','schedule','workflow'], 'workspace-voice':['audio','speech','subtitle'], 'workspace-cloudwork':['workflow','code','planning','automation'], 'workspace-knowledge':['knowledge','rag','research','citation'], 'workspace-live':['document','collaboration','artifact'], 'workspace-cloud':['cloud','api','browser','sandbox','mcp']};
const scopeList=v=>String(v||'').split(',').map(s=>s.trim()).filter(Boolean);
export function skillScopeApplies(scope,p){const t=scopeList(scope);return t.includes('all')||t.includes(p)||t.includes(baseProfile(p))||(baseProfile(p)==='image-plan'&&t.includes('ui'))||(baseProfile(p)==='video-plan'&&t.includes('video'));}
const metaCache=new WeakMap();
function metadata(s){let m=metaCache.get(s);if(!m){const n=fold(s.name),d=fold(s.description).slice(0,1600);m={n,d,nw:[...words(n)],dw:words(d),meta:fold(s.name+' '+String(s.description||'').slice(0,1600))};metaCache.set(s,m)}return m;}
function specialized(s,q,qw){const {n,d,nw,dw}=metadata(s);
 // These upstream skills are tied to another product/brand, not ARK's default identity.
 if(/\b(brand guidelines|academy guide|claude api|claude code)\b/.test(n)){return /\b(anthropic|claude)\b/.test(q)&&(/\b(brand|guidelines|api|sdk|academy|product|claude code|thuong hieu)\b/.test(q)||has(q,n))?12:0;}
 // Known generic filename extensions should win over vague descriptions.
 const signals={docx:['docx','word','word document'],xlsx:['xlsx','excel','spreadsheet'],pptx:['pptx','powerpoint','slide','slides'],pdf:['pdf'],frontend_design:['frontend','css','html','ui','ux','giao dien'],algorithmic_art:['p5 js','generative art','algorithmic art'],canvas_design:['poster','canvas','graphic design','visual design'],skill_creator:['skill creator','create skill','tao skill','viet skill'],webapp_testing:['playwright','webapp testing','browser test','kiem thu web']};
 const sig=signals[String(s.name).toLowerCase()];if(sig&&sig.some(x=>has(q,x)))return 10;
 if(sig)return 0;
 let score=nw.filter(w=>qw.has(w)).length*3;
 let descMatches=0;for(const w of qw)if(dw.has(w))descMatches++;
 return score+Math.min(descMatches,5);
}
export function selectSkillCandidates({rows=[],tabs={},profile='chat',task='chat',brief='',agentSkills='',extraGlobalIds=[],maxAuto=5}){
 const q=fold(String(brief).slice(0,12000)),qw=words(q),p=PROFILES.includes(profile)?profile:task,terms=topics[baseProfile(p)]||[], assigned=new Set(scopeList(agentSkills)),all=agentSkills==='all',extra=new Set(extraGlobalIds),explicit=[],auto=[];
 for(const s of rows){if(!s?.enabled||!s.id||!(s.hasInstructions===true||String(s.instructions||'').trim()))continue;
  const scope=tabs[s.id]||'auto';const configured=scope!=='auto'&&scope!=='manual';
  // An explicitly private-only scope cannot be made visible to User by an Agent's all-skills option.
  if(configured&&scopeList(scope).every(isPrivate)&&!skillScopeApplies(scope,p))continue;
  if((configured&&skillScopeApplies(scope,p))||extra.has(s.id)||assigned.has(s.id)||assigned.has(s.name)){explicit.push(s);continue;}
  if(configured||scope==='manual'&&!all)continue;
  let score=specialized(s,q,qw);
  const meta=metadata(s).meta;
  const brand=/\b(brand guidelines|academy guide|claude api|claude code)\b/.test(fold(s.name));
  // Category is a secondary hint, never a substitute for a specific request in Chat.
  if(!brand&&score>0)for(const t of terms)if(has(meta,t))score+=2;
  if(score>=4)auto.push({s,score});
 }
 auto.sort((a,b)=>b.score-a.score||String(a.s.id).localeCompare(String(b.s.id)));
 const selected=[...explicit,...auto.slice(0,maxAuto).map(x=>x.s)];return {rows:selected,ids:[...new Set(selected.map(s=>s.id))],explicit:explicit.map(s=>s.id),automatic:auto.slice(0,maxAuto).map(x=>x.s.id)};
}
