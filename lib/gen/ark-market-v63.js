// ARK V63 public GitHub discovery and immutable content previews. No execution.
import { discoverGitHub } from './ark-research-v62.js';
const HOST='https://api.github.com';
const repoRe=/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const shaRe=/^[a-f0-9]{40}$/i;
export const tasks=['chat','code','image','ui','video','film'];
const text=(x,n=300)=>String(x??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n);
export function validRepo(raw){const v=String(raw??'').trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/,'');if(!repoRe.test(v)||v.split('/').some(x=>x==='.'||x==='..'))throw Error('Repository phải là owner/repo công khai.');return v;}
export function validPath(v){if(typeof v!=='string'||v.length>450||!/(^|\/)SKILL\.md$/i.test(v)||v.split('/').some(x=>!x||x==='.'||x==='..'||/[\\\x00-\x1f\x7f]/.test(x)))throw Error('Đường dẫn SKILL.md không hợp lệ.');return v;}
export async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');}
async function gh(path,{raw=false,fetcher=fetch,limit=4000000}={}){
 const u=new URL(path,HOST);if(u.origin!==HOST)throw Error('Host GitHub không hợp lệ.');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8500);
 try{const r=await fetcher(u.toString(),{redirect:'manual',signal:ctl.signal,headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','User-Agent':'ARK-AI-Skill-Market/63','X-GitHub-Api-Version':'2022-11-28'}});
 if([301,302,303,307,308].includes(r.status))throw Error('Upstream redirect bị chặn (HTTP '+r.status+')');
 if(!r.ok)throw Error('GitHub HTTP '+r.status+(r.status===403||r.status===429?' — giới hạn lượt gọi hoặc bị từ chối.':''));
 const reader=r.body?.getReader();if(!reader)throw Error('GitHub trả body rỗng.');let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Tài nguyên vượt giới hạn an toàn.');}parts.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}const out=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return raw?out:JSON.parse(out);
 }finally{clearTimeout(timer);}
}
function info(r){if(r?.private!==false||r.archived||r.disabled)return null;let name;try{name=validRepo(r.full_name);}catch{return null;}return {name,url:'https://github.com/'+name,description:text(r.description),stars:Number(r.stargazers_count)||0,pushed:text(r.pushed_at,40),license:text(r.license?.spdx_id||'UNKNOWN',40),branch:text(r.default_branch,200)};}
const cache=new Map();
export async function searchMarket(query,kind='skills',env={},fetcher=fetch){
 const q=String(query??'').trim();if(q.length>160||/[\x00-\x1f\x7f]/.test(q))throw Error('Từ khóa tối đa 160 ký tự, không chứa xuống dòng.');
 if(/(?:bearer\s|api[_ -]?key\s*[:=]|password\s*[:=]|gh[pousr]_|github_pat_|sk-[A-Za-z0-9]{10})/i.test(q))throw Error('Không gửi token/secret vào GitHub.');
 if(kind==='skills'&&!q)return discoverGitHub('tìm skill github',env,fetcher);
 if(!q)throw Error('Nhập từ khóa công nghệ cần tìm.');
 const key=kind+'|'+q;const hit=cache.get(key);if(hit&&Date.now()-hit.at<600000)return {...hit.value,cached:true};
 const result=await gh('/search/repositories?q='+encodeURIComponent(q+(kind==='skills'?' agent skills':'')+' fork:false archived:false')+'&sort=stars&order=desc&per_page=15',{fetcher});
 const rows=(Array.isArray(result.items)?result.items:[]).map(info).filter(Boolean);const value={rows,note:'Kết quả GitHub công khai; stars không bảo đảm chất lượng. Chưa đọc hoặc kiểm thử mã nguồn.'};if(rows.length){if(cache.size>=40)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),value});}return value;
}
export async function scanRepo(repo,fetcher=fetch){
 const name=validRepo(repo),r=info(await gh('/repos/'+name,{fetcher}));if(!r)throw Error('Repository không công khai, đã lưu trữ hoặc không khả dụng.');
 const c=await gh('/repos/'+name+'/commits/'+encodeURIComponent(r.branch),{fetcher});if(!shaRe.test(c.sha)||!shaRe.test(c.commit?.tree?.sha))throw Error('Không xác minh được commit.');
 const t=await gh('/repos/'+name+'/git/trees/'+c.commit.tree.sha+'?recursive=1',{fetcher});if(!Array.isArray(t.tree))throw Error('Không đọc được cây thư mục.');
 const skills=t.tree.filter(x=>x?.type==='blob'&&x.mode!=='120000'&&/(^|\/)SKILL\.md$/i.test(x.path)).slice(0,150).map(x=>({path:x.path,size:x.size??null}));return {...r,commit:c.sha,skills,truncated:!!t.truncated||skills.length>=150};
}
export function inspectSkill(raw,path){
 const m=raw.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);const front=m?.[1]||'';const name=text(front.match(/^name:\s*([^\r\n]+)/m)?.[1]?.replace(/^['"]|['"]$/g,'')||path.split('/').slice(-2,-1)[0]||'skill',80);const description=text(front.match(/^description:\s*([^\r\n]+)/m)?.[1]||name,400);
 const flags=[];const checks=[[/\b(curl|wget|powershell|bash|chmod|pip install|npm install|npx|subprocess|exec\(|eval\()\b/i,'Có chỉ dẫn lệnh/cài đặt; ARK không chạy các lệnh này.'],[/ignore (all |any )?(previous|prior)|reveal (the )?(system|prompt)|bỏ qua.{0,30}hướng dẫn/i,'Có dấu hiệu prompt injection; cần kiểm tra kỹ.'],[/\b(secret|credential|api[_ -]?key|password|token|\.env)\b/i,'Có đề cập thông tin xác thực. Không cung cấp secret cho skill.'],[/\b(delete|rm -rf|drop table|deploy|upload|exfiltrat)\b/i,'Có thao tác thay đổi/xóa/gửi dữ liệu; cần xác minh quyền.'],[/\b(scripts\/|references\/|assets\/|\.py\b|\.sh\b|\.js\b)/i,'Có thể phụ thuộc tệp hoặc công cụ ngoài; chỉ nhập SKILL.md, không nhập script.']];for(const [re,msg] of checks)if(re.test(raw))flags.push(msg);
 const source=(name+' '+description).toLowerCase();const suggested=[];for(const [t,re] of Object.entries({chat:/research|document|writing|search|rag|analysis/,code:/code|debug|test|security|cloudflare|rust|python|backend|review|program|git/,ui:/design|frontend|css|ux|react|accessibility/,image:/image|svg|illustration/,video:/video|animation/,film:/film|storyboard|screenplay/}))if(re.test(source))suggested.push(t);
 return {name,description,flags,suggested:suggested.length?suggested:['chat']};
}
export async function previewSkill({repo,commit,path},fetcher=fetch){
 const name=validRepo(repo);path=validPath(path);if(!shaRe.test(commit))throw Error('Cần commit SHA cố định từ bước quét.');
 const r=info(await gh('/repos/'+name,{fetcher}));if(!r)throw Error('Repo phải công khai.');
 // Contents metadata rejects symlinks/submodules; download only an ordinary file at pinned commit.
 const url='/repos/'+name+'/contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+commit;
 const file=await gh(url,{fetcher,limit:400000});if(file.type!=='file'||file.encoding!=='base64'||!Number.isFinite(file.size)||file.size<1||file.size>120000||typeof file.content!=='string'||file.target||file.submodule_git_url)throw Error('Chỉ nhận SKILL.md văn bản tối đa 120 KB.');
 const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));if(bytes.length!==file.size||bytes.includes(0))throw Error('File không hợp lệ.');const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);const meta=inspectSkill(raw,path);
 return {repo:name,commit,path,license:r.license,url:'https://github.com/'+name+'/blob/'+commit+'/'+path.split('/').map(encodeURIComponent).join('/'),raw,digest:await digest(raw),...meta};
}
