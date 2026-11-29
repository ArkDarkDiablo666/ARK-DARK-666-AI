/* ARK_COMPLETE_V51 — CodeMirror 5, one completion controller */
(()=>{'use strict';
if(window.ARKCompleteV51)return;
const $=id=>document.getElementById(id);
const words=s=>String(s||'').trim().split(/\s+/).filter(Boolean);
const DATA={
 python:'abs all any ascii bin bool breakpoint bytearray bytes callable chr classmethod compile complex delattr dict dir divmod enumerate filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip pass raise return yield await async import from as assert break continue del elif else except finally for if in is lambda nonlocal not or try while with True False None',
 javascript:'Array Object Math JSON Promise Set Map Date Error String Number Boolean console document window fetch alert parseInt parseFloat setTimeout clearTimeout addEventListener querySelector querySelectorAll getElementById appendChild createElement stringify parse log warn error resolve reject then catch finally let const var function class if else for while return import export default async await try throw new null undefined',
 typescript:'interface type Record Partial Required Pick Omit Readonly Promise unknown never void keyof typeof satisfies implements private public protected readonly abstract boolean number string interface enum',
 cpp:'include iostream vector string map unordered_map set algorithm memory stack queue cout cin endl std size_t int long double float char bool nullptr printf scanf sort reverse push_back emplace_back begin end using namespace',
 c:'include stdio stdlib string printf scanf fgets puts fopen fclose malloc calloc realloc free memcpy strlen strcmp memset size_t NULL FILE struct typedef',
 java:'import public private protected static void class interface new int long double boolean String System ArrayList HashMap Arrays Collections println printf main',
 go:'package import func var const type struct interface map make append len cap range defer go chan select fmt Println Printf Sprintf error',
 rust:'fn let mut pub impl struct enum trait use mod async await match Some None Ok Err Result Option println eprintln vec unwrap expect',
 sql:'SELECT INSERT UPDATE DELETE CREATE ALTER DROP TABLE FROM WHERE JOIN INNER LEFT RIGHT ON GROUP BY ORDER BY HAVING LIMIT OFFSET DISTINCT COUNT AVG SUM MAX MIN VALUES INTO AS NULL NOT EXISTS AND OR',
 html:'html head body div span p a img button form input label textarea select option section article header footer nav main table tr td th ul li script style',
 css:'display flex grid align-items justify-content color background background-color border border-radius padding margin width height max-width position top left right bottom font-size font-weight overflow transform transition',
 bash:'echo printf grep sed awk find cat ls cd pwd mkdir cp mv rm chmod curl wget python pip git'
};
const MODULES=words('abc argparse array asyncio base64 bisect builtins calendar collections concurrent contextlib copy csv ctypes dataclasses datetime decimal difflib email enum functools fractions glob gzip hashlib heapq html http importlib inspect io itertools json logging math mailbox marshal matplotlib mimetypes multiprocessing numpy os pathlib pickle platform pprint queue random re secrets shutil signal socket sqlite3 statistics string struct subprocess sys tempfile threading time timeit tkinter traceback typing unittest urllib uuid warnings weakref xml zipfile zlib pandas scipy sklearn torch tensorflow fastapi pydantic requests flask django openpyxl docx pptx PIL cv2 seaborn sqlalchemy redis uvicorn typing_extensions');
const MEMBERS={math:'acos asin atan atan2 ceil comb cos degrees dist e exp factorial floor fmod fsum gcd hypot inf isclose isfinite isinf isnan lcm log log10 pi pow radians sin sqrt tan tau trunc',os:'environ getcwd getenv listdir makedirs mkdir path popen remove rename scandir walk', 'os.path':'abspath basename dirname exists expanduser isdir isfile join normpath split splitext',sys:'argv exit path stdin stdout stderr version',json:'dump dumps load loads',re:'compile escape findall finditer fullmatch match search split sub subn',random:'choice choices randint randrange random sample seed shuffle uniform',pathlib:'Path PurePath',np:'array arange asarray concatenate linspace mean ones random reshape std sum zeros',numpy:'array arange asarray concatenate linspace mean ones random reshape std sum zeros',pd:'DataFrame Series concat merge read_csv read_excel read_json read_parquet',pandas:'DataFrame Series concat merge read_csv read_excel',plt:'figure plot scatter bar hist imshow show title xlabel ylabel legend savefig',console:'log info warn error debug table clear time timeEnd',Math:'abs ceil floor max min pow random round sqrt trunc sin cos PI',JSON:'parse stringify',document:'addEventListener createElement getElementById querySelector querySelectorAll',str:'capitalize casefold count endswith find format index isalpha isdigit join lower lstrip replace rfind rsplit rstrip split startswith strip upper',list:'append clear copy count extend index insert pop remove reverse sort',dict:'clear copy get items keys pop popitem setdefault update values'};
const ALIASES={'numpy':'np','pandas':'pd','matplotlib.pyplot':'plt','seaborn':'sns','tensorflow':'tf','torch':'torch','cv2':'cv2','PIL.Image':'Image','math':'m','datetime':'dt','scipy':'sp','sklearn':'sk'};
const CALLS=new Set(words('print input range len max min sum map filter enumerate zip sorted reversed isinstance issubclass getattr hasattr setattr open int str float list dict set tuple abs all any round pow property repr type super dir help eval exec format hash callable iter next slice compile bytes bytearray bool chr ord bin hex oct math.sin math.cos math.tan math.sqrt sin cos tan sqrt log factorial ceil floor acos asin atan2 randrange randint choice sample shuffle dumps loads dump load split sub match search findall compile join exists isfile isdir basename dirname abspath getcwd getenv listdir mkdir makedirs remove rename walk Path DataFrame Series read_csv read_excel plot scatter bar hist imshow show savefig println printf scanf cout log warn error querySelector getElementById addEventListener fetch setTimeout parseInt parseFloat push pop slice map filter reduce forEach concat include includes get set append extend remove sort update items keys values clear copy upper lower strip replace split startswith endswith format jsonify request')); 
const TEMPLATES={
 python:[['print','print(§)','Hàm'],['input','input(§)','Hàm'],['range','range(§)','Hàm'],['if','if condition:\n    §pass','Đoạn'],['elif','elif condition:\n    §pass','Đoạn'],['else','else:\n    §pass','Đoạn'],['for','for item in items:\n    §pass','Đoạn'],['while','while condition:\n    §pass','Đoạn'],['def','def function_name():\n    §pass','Đoạn'],['class','class ClassName:\n    def __init__(self):\n        §pass','Đoạn'],['try','try:\n    §pass\nexcept Exception as exc:\n    print(exc)','Đoạn'],['with','with open("file.txt", "r", encoding="utf-8") as f:\n    §content = f.read()','Đoạn'],['async','async def main():\n    §pass','Đoạn'],['import','import ','Từ khóa'],['from','from ','Từ khóa'],['as','as ','Từ khóa'],['docstring','"""\n§\n"""','Đoạn'],['main','if __name__ == "__main__":\n    §main()','Đoạn']],
 javascript:[['log','console.log(§)','Hàm'],['console','console.log(§)','Hàm'],['function','function name() {\n  §\n}','Đoạn'],['async','async function main() {\n  §\n}','Đoạn'],['if','if (condition) {\n  §\n}','Đoạn'],['for','for (const item of items) {\n  §\n}','Đoạn'],['try','try {\n  §\n} catch (error) {\n  console.error(error);\n}','Đoạn'],['fetch','fetch(§)','Hàm'],['import','import { § } from "module";','Đoạn']],
 typescript:[['log','console.log(§)','Hàm'],['interface','interface Item {\n  id: number;\n  §\n}','Đoạn'],['type','type Result = { ok: boolean; § };','Đoạn'],['function','function name(): void {\n  §\n}','Đoạn'],['async','async function main(): Promise<void> {\n  §\n}','Đoạn']],
 cpp:[['include','#include <iostream>','Đoạn'],['main','int main() {\n    §\n    return 0;\n}','Đoạn'],['cout','std::cout << § << std::endl;','Đoạn'],['for','for (int i = 0; i < n; ++i) {\n    §\n}','Đoạn']],
 c:[['include','#include <stdio.h>','Đoạn'],['main','int main(void) {\n    §\n    return 0;\n}','Đoạn'],['printf','printf(§);','Hàm']],
 java:[['main','public static void main(String[] args) {\n    §\n}','Đoạn'],['println','System.out.println(§);','Hàm'],['for','for (int i = 0; i < n; i++) {\n    §\n}','Đoạn']],
 go:[['main','func main() {\n    §\n}','Đoạn'],['func','func name() {\n    §\n}','Đoạn'],['println','fmt.Println(§)','Hàm']],
 rust:[['main','fn main() {\n    §\n}','Đoạn'],['println','println!(§);','Hàm'],['match','match value {\n    §_ => {}\n}','Đoạn']],
 sql:[['select','SELECT *\nFROM §table_name\nWHERE condition;','Đoạn'],['insert','INSERT INTO table_name (column)\nVALUES (§value);','Đoạn'],['update','UPDATE table_name\nSET column = §value\nWHERE condition;','Đoạn']],
 html:[['div','<div>\n  §\n</div>','Đoạn'],['html','<!doctype html>\n<html lang="vi">\n<head><meta charset="utf-8"></head>\n<body>\n§\n</body>\n</html>','Đoạn']],
 css:[['flex','display: flex;\nalign-items: center;\ngap: §8px;','Đoạn'],['grid','display: grid;\ngap: §8px;','Đoạn']]
};
const PAR={'(':')','[':']','{':'}','"':'"',"'":"'",'`':'`'};
function language(cm){let raw=String(cm.getOption('mode')||$('nbLang')?.value||'python').toLowerCase();if(raw==='null'||raw==='text/plain')raw=String($('nbLang')?.value||'text');if(raw.includes('typescript')||/\btsx?\b/.test(raw))return 'typescript';if(raw.includes('javascript')||/\bjsx?\b/.test(raw))return 'javascript';if(raw.includes('python')||raw==='py')return 'python';if(raw.includes('c++')||raw.includes('cpp'))return 'cpp';if(raw.includes('x-csrc')||raw==='c')return 'c';if(raw.includes('java'))return 'java';if(raw.includes('sql'))return 'sql';if(raw.includes('html')||raw.includes('xml'))return 'html';if(raw.includes('css'))return 'css';if(raw.includes('golang')||raw==='go')return 'go';if(raw.includes('rust'))return 'rust';if(raw.includes('markdown')||raw==='md'||raw==='text')return 'text';return raw;}
function token(cm){const pos=cm.getCursor(),line=cm.getLine(pos.line),left=line.slice(0,pos.ch),m=left.match(/([A-Za-z_$][\w$]*)$/);return {pos,line,left,prefix:m?m[1]:'',head:left.slice(0,left.length-(m?m[1].length:0))};}
function inLiteral(cm){try{return /\b(comment|string)\b/.test(String(cm.getTokenTypeAt(cm.getCursor())||''));}catch{return false;}}
function suggestions(cm,all=false){const t=token(cm),lang=language(cm);if(lang==='text'||cm.getOption('readOnly'))return [];
 const out=new Map();let count=0;
 const add=(label,insert,kind='Từ khóa',priority=10)=>{if(!label||label.length>85)return;const k=label.toLowerCase(),item={label,insert:insert??label,kind,priority,order:count++};if(!out.has(k)||out.get(k).priority>priority)out.set(k,item);};
 const left=t.left,head=t.head;
 let special=false;
 if(lang==='python'){
  let m;
  if((m=left.match(/^\s*import\s+([\w.]+)\s+as\s+([\w]*)$/)) || (m=left.match(/^\s*from\s+[\w.]+\s+import\s+([\w.]+)\s+as\s+([\w]*)$/))){const name=m[1],alias=ALIASES[name]||name.split('.').pop().slice(0,16);add(alias,alias,'Tên viết tắt',0);add(name.split('.').pop(),name.split('.').pop(),'Tên viết tắt',3);special=true;}
  else if((m=left.match(/^\s*import\s+([\w.]+)\s+(a?s?)$/)) || (m=left.match(/^\s*from\s+[\w.]+\s+import\s+([\w.]+)\s+(a?s?)$/))){add('as','as ','Từ khóa',0);special=true;}
  else if((m=left.match(/^\s*from\s+([\w.]+)\s+import\s+([\w]*)$/))){const names=MEMBERS[m[1]];if(names)words(names).forEach(v=>add(v,v,'Thành phần module',1));else add('*','*','Import',2);special=true;}
  else if(/^\s*(?:import|from)\s+[\w.]*$/.test(left)||/^\s*import\s+(?:[\w.]+\s*,\s*)+[\w.]*$/.test(left)){MODULES.forEach(v=>add(v,v,'Module',2));special=true;}
 }
 if(!special){let m=head.match(/([\w$.]+)\.$/);if(m){const parts=m[1].split('.');let actual=m[1];const aliasRx=/^\s*import\s+([\w.]+)\s+as\s+([A-Za-z_]\w*)\b/gm;const source=cm.getValue().slice(-50000);let match;while((match=aliasRx.exec(source)))if(match[2]===actual)actual=match[1];const member=MEMBERS[actual]||MEMBERS[parts[parts.length-1]];words(member).forEach(v=>{const type=CALLS.has(v)?'Hàm':'Thuộc tính';add(v,type==='Hàm'?v+'()':v,type,0);});special=!!member;}}
 if(!special){
  for(const [label,insert,kind] of TEMPLATES[lang]||[])add(label,insert,kind,0);
  for(const name of words(DATA[lang]))add(name,CALLS.has(name)?name+'()':name,'Từ khóa / API',8);
  const source=cm.getValue().slice(-80000);
  if(lang==='python'){const imported=/^\s*from\s+([\w.]+)\s+import\s+([\w,\s]+)$/gm;let hit,turns=0;while((hit=imported.exec(source))&&turns++<60){words(hit[2].replace(/,/g,' ')).forEach(name=>{if(name!=='as'){const k=CALLS.has(name)?name+'()':name;add(name,k,'Import trong file',-1);}});}}
  const regex=/(?:^|[;\n])\s*(?:async\s+def|def|class|function|const|let|var|interface|struct|fn|type)\s+([a-zA-Z_$][\w$]{0,75})\s*(\()?/gm;
  let m,steps=0;while((m=regex.exec(source))&&steps++<900)add(m[1],m[2]?m[1]+'()':m[1],m[2]?'Hàm trong file':'Trong file',-2);
  const varRx=/(?:^|[;\n])\s*([A-Za-z_$][\w$]{1,75})\s*=(?!=)/gm;steps=0;while((m=varRx.exec(source))&&steps++<900)add(m[1],m[1],'Biến',0);
 }
 let prefix=t.prefix.toLowerCase();
 return [...out.values()].map(item=>{const n=item.label.toLowerCase();let match;
  if(!prefix)match=all?40:(special?15:Infinity);
  else if(n===prefix)match=15;
  else if(n.startsWith(prefix))match=0;
  else if(prefix.length>=2&&n.includes(prefix))match=35+n.indexOf(prefix);
  else match=Infinity;
  if(match===Infinity)return null;
  if(n===prefix&&item.insert===t.prefix&&!all)return null;
  return {...item,score:match+item.priority*4+item.order/10000};
 }).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,80);
}
const state=new WeakMap(),bound=new WeakSet();let current=null,latest=null,timer=0,pending=null,lastAI=0;
const menu=document.createElement('div');menu.id='ark51Suggestions';menu.hidden=true;menu.setAttribute('role','listbox');document.body.append(menu);
function clear(){if(current?.ghost){current.ghost.clear();current.ghost=null;}current=null;menu.hidden=true;menu.replaceChildren();}
function ghost(cm,s,t){if(s.ghost){s.ghost.clear();s.ghost=null;}const i=s.items[s.sel];if(!i||!i.insert.startsWith(t.prefix)||i.ai)return;const suffix=i.insert.slice(t.prefix.length).replace('§','').split('\n')[0];if(!suffix)return;const span=document.createElement('span');span.className='ark51Ghost';span.textContent=suffix.slice(0,110);s.ghost=cm.setBookmark(t.pos,{widget:span,insertLeft:true});}
function render(cm,s){if(!s.items.length)return clear();menu.replaceChildren();s.sel=Math.min(s.sel,s.items.length-1);const t=token(cm),point=cm.cursorCoords(t.pos,'window');menu.style.left=Math.max(6,Math.min(point.left,innerWidth-390))+'px';menu.style.top=Math.max(6,Math.min(point.bottom+5,innerHeight-315))+'px';for(const [index,item] of s.items.entries()){const b=document.createElement('button');b.type='button';b.className='ark51Option'+(index===s.sel?' active':'');b.setAttribute('role','option');b.setAttribute('aria-selected',String(index===s.sel));const strong=document.createElement('strong');strong.textContent=item.label;const kind=document.createElement('span');kind.textContent=item.kind;b.append(strong,kind);if(item.insert.includes('\n')){const small=document.createElement('small');small.textContent=item.insert.split('\n').slice(0,3).join(' ↵ ').slice(0,170);b.append(small);}b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{s.sel=index;apply(cm,s);});menu.append(b);}menu.hidden=false;ghost(cm,s,t);menu.children[s.sel]?.scrollIntoView({block:'nearest'});}
function suggest(cm,manual=false){if(!cm||cm.getOption('readOnly')||inLiteral(cm))return clear();const t=token(cm);const list=suggestions(cm,manual);if(!list.length)return clear();const s=state.get(cm);s.items=list;s.sel=0;s.anchor=cm.indexFromPos(t.pos);s.value=cm.getValue();current=s;latest=cm;render(cm,s);}
function insertSnippet(cm,snippet,from,to){const begin=cm.indexFromPos(from);let formatted=snippet;const indent=(cm.getLine(from.line).match(/^\s*/)||[''])[0];if(snippet.includes('\n'))formatted=snippet.split('\n').map((line,i)=>i?indent+line:line).join('\n');let cursorAt=formatted.indexOf('§');if(cursorAt>=0)formatted=formatted.replace('§','');else cursorAt=formatted.length;
 const next=cm.getLine(to.line).slice(to.ch);if(formatted.endsWith('()')&&next.startsWith('(')){formatted=formatted.slice(0,-2);cursorAt=formatted.length+1;}
 cm.operation(()=>{cm.replaceRange(formatted,from,to,'+ark51Completion');cm.setCursor(cm.posFromIndex(begin+cursorAt));});cm.focus();}
function apply(cm,s){if(current!==s)return false;const item=s.items[s.sel];if(!item)return false;const t=token(cm),from=item.ai?t.pos:{line:t.pos.line,ch:t.pos.ch-t.prefix.length};if(cm.getValue()!==s.value||s.anchor!==cm.indexFromPos(t.pos)){clear();return false;}clear();insertSnippet(cm,item.insert,from,t.pos);return true;}
function injectPair(cm,ch){const close=PAR[ch],selected=cm.getSelection(),start=cm.indexFromPos(cm.getCursor('from'));
 cm.operation(()=>{cm.replaceSelection(ch+selected+close,'+ark51Pair');if(selected){cm.setSelection(cm.posFromIndex(start+1),cm.posFromIndex(start+1+selected.length));}else cm.setCursor(cm.posFromIndex(start+1));});cm.focus();}
function pairKey(cm,e){if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||cm.getOption('readOnly')||language(cm)==='text')return false;
 const key=e.key;if(key.length!==1&&key!=='Backspace')return false;
 const from=cm.getCursor('from'),to=cm.getCursor('to'),single=from.line===to.line&&from.ch===to.ch;
 if(key==='Backspace'&&single){const line=cm.getLine(from.line),left=line[from.ch-1],right=line[from.ch];if(PAR[left]===right){e.preventDefault();e.stopImmediatePropagation();cm.replaceRange('',{line:from.line,ch:from.ch-1},{line:from.line,ch:from.ch+1},'+ark51Pair');clear();return true;}return false;}
 if(!Object.hasOwn(PAR,key)&&!Object.values(PAR).includes(key))return false;
 const line=cm.getLine(to.line),next=line[to.ch]||'',prev=line[from.ch-1]||'',quote=['"',"'",'`'].includes(key),typ=String(cm.getTokenTypeAt(from)||'');
 if(single&&Object.values(PAR).includes(key)&&next===key){e.preventDefault();e.stopImmediatePropagation();cm.setCursor({line:to.line,ch:to.ch+1});clear();return true;}
 if(!Object.hasOwn(PAR,key))return false;
 if(quote){if(typ.includes('comment')||prev==='\\')return false;if(typ.includes('string')&&!cm.somethingSelected())return false;if(key==="'"&&/[A-Za-z0-9]/.test(prev)&&/[A-Za-z0-9]/.test(next))return false;}
 else if(typ.includes('comment')||typ.includes('string'))return false;
 // Do not inject a closing brace if a non-selection already sits inside a word.
 e.preventDefault();e.stopImmediatePropagation();clear();injectPair(cm,key);return true;
}
async function ai(cm,automatic=false){const s=state.get(cm);if(!s||cm.getOption('readOnly')||language(cm)==='text')return;const at=cm.getCursor(),value=cm.getValue(),index=cm.indexFromPos(at),before=value.slice(Math.max(0,index-3200),index),after=value.slice(index,index+700);if(before.trim().length<(automatic?12:4))return;
 if(automatic&&Date.now()-lastAI<12000)return;pending?.abort();const controller=new AbortController();pending=controller;lastAI=Date.now();const button=$('ark51Ask');if(button)button.disabled=true;
 try{const res=await fetch('/api/admin/code-suggest',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({language:language(cm),filename:$('nbDocName')?.textContent||'main.py',before,after})});const d=await res.json().catch(()=>({}));if(!res.ok)throw Error(d.error||'HTTP '+res.status);
  let reply=String(d.suggestion||'').replace(/^```[^\n]*\n?/,'').replace(/\n?```\s*$/,'').slice(0,2200);if(!reply||reply===after.slice(0,reply.length))return;
  if(cm.getValue()!==value||cm.indexFromPos(cm.getCursor())!==index||!cm.getWrapperElement().isConnected)return;
  s.items=[{label:'✦ AI tiếp tục: '+reply.split('\n')[0].slice(0,70),insert:reply,kind:reply.includes('\n')?'AI · nhiều dòng':'AI · tiếp dòng',ai:true}];s.sel=0;s.value=value;s.anchor=index;current=s;render(cm,s);
 }catch(err){if(err?.name!=='AbortError'&&!automatic){window.ARKToastSyncV33?.notify?.('AI gợi ý: '+String(err.message||err).slice(0,140),'warn');}}
 finally{if(pending===controller)pending=null;if(button)button.disabled=false;}}
function bind(cm){if(bound.has(cm))return;bound.add(cm);const s={cm,items:[],sel:0,ghost:null};state.set(cm,s);const input=cm.getInputField();cm.on('focus',()=>latest=cm);
 input.addEventListener('keydown',e=>{if(e.isComposing)return;
  if((e.ctrlKey||e.metaKey)&&e.altKey&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();ai(cm);return;}
  if((e.ctrlKey||e.metaKey)&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();suggest(cm,true);return;}
  if(current===s){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();clear();return;}
   if((e.key==='ArrowDown'||e.key==='ArrowUp')&&s.items.length){e.preventDefault();e.stopImmediatePropagation();s.sel=(s.sel+(e.key==='ArrowDown'?1:-1)+s.items.length)%s.items.length;render(cm,s);return;}
   if((e.key==='Tab'||(e.key==='Enter'&&token(cm).prefix))&&s.items.length){e.preventDefault();e.stopImmediatePropagation();apply(cm,s);return;}}
  pairKey(cm,e);
 },true);
 cm.on('change',(_,change)=>{if(String(change.origin||'').startsWith('+ark51'))return;clearTimeout(timer);if(cm.getWrapperElement().contains(document.activeElement))setTimeout(()=>suggest(cm),0);if($('ark51Auto')?.checked)timer=setTimeout(()=>{if(!document.hidden)ai(cm,true);},1450);});
 cm.on('cursorActivity',()=>{if(current!==s)return;const t=token(cm);if(s.anchor!==cm.indexFromPos(t.pos)||s.value!==cm.getValue())clear();});
 cm.on('blur',()=>setTimeout(()=>{if(current===s)clear();},250));}
function attach(){const root=$('arkNotebookV2');root?.querySelectorAll('.CodeMirror').forEach(node=>{if(node.CodeMirror)bind(node.CodeMirror);});}
function mount(){const root=$('arkNotebookV2');if(!root)return;const bar=$('nbDocName')?.parentElement;if(bar&&!$('ark51Ask')){const b=document.createElement('button');b.id='ark51Ask';b.type='button';b.textContent='✦ AI tiếp tục';b.title='Gợi ý tiếp đoạn code · Ctrl+Alt+Space';b.onclick=()=>{const cm=latest||root.querySelector('.CodeMirror')?.CodeMirror;if(cm)ai(cm);};const label=document.createElement('label');label.id='ark51AutoLabel';label.title='AI tự động gọi API sau khi ngừng gõ; tốn token';const check=document.createElement('input');check.type='checkbox';check.id='ark51Auto';check.checked=false;label.append(check,document.createTextNode(' AI tự động'));bar.append(b,label);}
 attach();new MutationObserver(attach).observe(root,{subtree:true,childList:true});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();pending?.abort();}});
}
window.ARKCompleteV51=Object.freeze({version:'51',suggest:(source,l)=>{const fake={getCursor:()=>({line:0,ch:source.length}),getLine:()=>source,getValue:()=>source,getOption:(k)=>k==='readOnly'?false:l};return suggestions(fake,true).map(x=>({label:x.label,insert:x.insert,kind:x.kind}));},versionInfo:'import as, parentheses, quotes, snippets, cookie AI'});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
