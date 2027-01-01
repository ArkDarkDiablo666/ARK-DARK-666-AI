/* ARK V91: registry, profile routing, request-local accounting. */
export const USER_TABS=Object.freeze({chat:'Chat',image:'Ảnh',video:'Video',code:'Code',film:'Phim',documents:'Tài liệu',data:'Dữ liệu',marketing:'Marketing',audio:'Âm thanh',research:'Research',library:'Thư viện'});
const variants={'image-plan':'Ảnh · SVG / phân tích','video-plan':'Video · chia cảnh / phân tích'};
export const ADMIN_TABS=Object.freeze({'admin-overview':'Tổng quan','admin-users':'Người dùng','admin-activity':'Giám sát hoạt động','admin-settings':'Cài đặt','admin-agents':'Agent & Skill','admin-connections':'Kết nối ứng dụng','admin-analysis':'ARK Evolution / Self-Review','admin-repair':'Phân tích lỗi & bản vá','admin-studio':'Studio / GitHub','admin-quick-code':'Biên dịch / Notebook','admin-file-tools':'Công cụ tệp'});
export const WORKSPACE_TABS=Object.freeze(Object.fromEntries(Object.entries({work:'Work trực tiếp',research:'Research',projects:'Projects & Memory',artifacts:'Artifacts & Library',data:'Data Analysis',schedule:'Automations',voice:'Voice & Screen',cloudwork:'Work nền',knowledge:'Knowledge',live:'Live Artifacts',cloud:'Cloud Tools'}).map(([k,v])=>['workspace-'+k,v])));
export const USER_PROFILES=Object.freeze([...Object.keys(USER_TABS),...Object.keys(variants)]);
export const LABELS=Object.freeze({...USER_TABS,...variants,...Object.fromEntries(Object.entries({...USER_TABS,...variants}).map(([k,v])=>['admin-user-'+k,v])),...ADMIN_TABS,...WORKSPACE_TABS});
export const PROFILES=Object.freeze(Object.keys(LABELS));
export function isPrivate(p){return PROFILES.includes(p)&&!USER_PROFILES.includes(p);}
export function baseProfile(p){return String(p||'').replace(/^admin-user-/,'');}
export const NEW_USER=['documents','data','marketing','audio','research','library'];
export function catalogTask(p){p=baseProfile(p);return ['image','video','code'].includes(p)?p:'chat';}
export function profileKind(p){const b=baseProfile(p);return ['image','video'].includes(b)?b:'text';}
export function profileFor(body,admin=false){
 const m=String(body?.mode||''),requested=body?.ark91Profile;
 let p='chat';
 if(m==='models'||m==='chat'||m==='summarize'||m==='route'||m==='site-intent'){
  const q=m==='models'?body.task:requested;
  if(PROFILES.includes(q)){if(isPrivate(q)&&!admin)throw Error('Chế độ nội bộ chỉ dành cho Admin.');p=q;}
  else if(m==='models'&&q==='ui')p='image-plan';
  if(m==='models'&&body.svg&&['image','video'].includes(baseProfile(p)))p=baseProfile(p)+'-plan';
 }else if(m==='film-script')p='film';
 else if(['video-plan','frame-note'].includes(m))p='video-plan';
 else if(m==='ui'||m==='studio-analyze'||m==='studio-build'||m==='image'&&body.svg)p='image-plan';
 else if(m==='video'&&(body.svg||body.part))p='video-plan';
 else if(m==='image'||m==='video')p=m;
 else if(['code','site-plan','site-build','review'].includes(m))p='code';
 // Do not allow a text request to masquerade as a media request, or a private mode to be forged.
 if(m!=='models'&&isPrivate(requested)&&!admin)throw Error('Chế độ nội bộ chỉ dành cho Admin.');
 if(m!=='models'&&['chat','summarize','route','site-intent'].includes(m)&&profileKind(p)!=='text')p=baseProfile(p)+'-plan';
 if(admin&&USER_PROFILES.includes(p))p='admin-user-'+p;
 return p;
}
export function effectiveProfile(env,task){
 const p=env._ark88Profile,b=baseProfile(p),kind=['image','video'].includes(task)?task:'text';
 if(PROFILES.includes(p)&&profileKind(p)===kind)return p;
 if(kind==='text'&&['image','video'].includes(b))return (env._ark91Admin?'admin-user-':'')+b+'-plan';
 const q=task==='ui'?'image-plan':task==='film'?'film':USER_PROFILES.includes(task)?task:'chat';
 return env._ark91Admin?'admin-user-'+q:q;
}
export function matchesProfile(a,p){if(!a?.enabled)return false;const ts=String(a.tasks||'').split(',');const b=baseProfile(p);return ts.includes('all')||ts.includes(p)||ts.includes(b)||b==='image-plan'&&ts.includes('ui')||b==='video-plan'&&ts.includes('video');}
export function defaultTeam(){return {agent:'',members:[],strategy:'auto',dependencies:{},maxDelegates:3,parallelism:2,subTokens:2048,maxCalls:24,maxSteps:5};}
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_:.-]{1,60}$/.test(x);
export function validateTeam(v){const d=defaultTeam();if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!(k in d)))throw Error('Cấu hình đội Agent không hợp lệ.');const r={...d,...v};if(typeof r.agent!=='string'||r.agent&&!idOK(r.agent)||!Array.isArray(r.members)||r.members.length>64||r.members.some(x=>!idOK(x))||new Set(r.members).size!==r.members.length||r.agent&&r.members.includes(r.agent)||!['auto','solo','parallel','sequential','dag'].includes(r.strategy))throw Error('Agent/đội/chiến lược không hợp lệ.');for(const [k,lo,hi] of [['maxDelegates',0,32],['parallelism',1,4],['subTokens',256,128000],['maxCalls',2,256],['maxSteps',1,64]])if(!Number.isInteger(r[k])||r[k]<lo||r[k]>hi)throw Error('Giá trị không hợp lệ: '+k);if(r.strategy==='dag')teamLevels97(r.members,r.dependencies);else r.dependencies={};return r;}
export function newState(rule,admin=false){return {rule,admin,calls:0,delegated:0,active:0,seen:new Set()};}
export function limitError(){return Object.assign(Error('Đã đạt hạn mức lượt gọi model của User cho yêu cầu này.'),{ark91Budget:true});}
export function exhausted(env){const b=env._ark91State;return !!(b&&!b.admin&&b.calls>=b.rule.maxCalls-(Number(env.AGENT_DEPTH)>0?1:0));}
export function reserveCall(env,id,task='chat'){if(env._ark92Signal?.aborted)throw new DOMException('Đã hủy yêu cầu.','AbortError');if(!modelAllowed(env,id,task))throw Object.assign(Error('Model không được phép trong chế độ này.'),{ark88Model:true});const b=env._ark91State;if(!b)return;if(exhausted(env))throw limitError();b.calls++;}
export function reserveDelegate(env,sub,task,context=''){
 const b=env._ark91State;if(!b)return ()=>{};
 const r=b.rule,depth=Number(env.AGENT_DEPTH)||0,key=JSON.stringify([sub.id,String(task).trim().replace(/\s+/g,' '),String(context)]);
 if(env._ark92Signal?.aborted||depth>=1||r.strategy==='solo'||b.active>=r.parallelism||b.seen.has(key)||(!b.admin&&(b.delegated>=r.maxDelegates||b.calls>=r.maxCalls-1)))return null;
 b.seen.add(key);b.active++;b.delegated++;let done=false;return()=>{if(!done){done=true;b.active--;}};
}
export function modelAllowed(env,id,task='chat'){const r=env._ark88Policy?.models?.[effectiveProfile(env,task)];return !r?.ids?.length||r.ids.includes(id);}

// Graph is explicit configuration, not inferred from untrusted model text.
export function teamLevels97(members,dependencies){
 if(!Array.isArray(members)||!members.length||members.length>64||new Set(members).size!==members.length||members.some(id=>!idOK(id)))throw Error('DAG cần danh sách Agent hợp lệ.');
 if(!dependencies||typeof dependencies!=='object'||Array.isArray(dependencies)||Object.keys(dependencies).some(k=>!members.includes(k)))throw Error('Phụ thuộc DAG không hợp lệ.');
 const graph=new Map(members.map(id=>[id,Object.hasOwn(dependencies,id)?dependencies[id]:[]]));
 for(const [id,deps] of graph)if(!Array.isArray(deps)||deps.some(d=>!members.includes(d)||d===id)||new Set(deps).size!==deps.length)throw Error('Phụ thuộc DAG không hợp lệ: '+id);
 const done=new Set(),levels=[];while(done.size<members.length){const level=members.filter(id=>!done.has(id)&&graph.get(id).every(d=>done.has(d)));if(!level.length)throw Error('DAG có vòng lặp.');levels.push(level);level.forEach(id=>done.add(id));}return levels;
}
