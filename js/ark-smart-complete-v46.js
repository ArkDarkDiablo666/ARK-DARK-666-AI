/* ARK_AUTOCOMPLETE_V46 */
(()=>{'use strict';
if(window.ARKCompleteV46)return;
const $=id=>document.getElementById(id);
const split=s=>s.trim().split(/\s+/).filter(Boolean);
const TERMS={
 python:`abs all any ascii bin bool breakpoint bytes bytearray callable chr classmethod compile complex delattr dict dir divmod enumerate eval exec filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip __name__ __file__ __init__`,
 javascript:`Array Object Math JSON Promise Set Map Date Error String Number Boolean console document window fetch alert parseInt parseFloat setTimeout clearTimeout addEventListener querySelector querySelectorAll getElementById appendChild createElement stringify parse log warn error resolve reject then catch finally`,
 typescript:`interface type Record Partial Required Pick Omit Readonly Promise unknown never void keyof typeof satisfies implements private public protected readonly abstract boolean number string`,
 cpp:`include iostream vector string map unordered_map set algorithm memory stack queue cout cin endl std size_t int long double float char bool nullptr printf scanf sort reverse push_back emplace_back begin end`,
 c:`include stdio stdlib string printf scanf fgets puts fopen fclose malloc calloc realloc free memcpy strlen strcmp memset size_t NULL FILE`,
 java:`import public private protected static void class interface new int long double boolean String System ArrayList HashMap Arrays Collections println printf main`,
 go:`package import func var const type struct interface map make append len cap range defer go chan select fmt Println Printf Sprintf error`,
 rust:`fn let mut pub impl struct enum trait use mod async await match Some None Ok Err Result Option println eprintln vec unwrap expect`,
 sql:`SELECT INSERT UPDATE DELETE CREATE ALTER DROP TABLE FROM WHERE JOIN INNER LEFT RIGHT ON GROUP BY ORDER BY HAVING LIMIT OFFSET DISTINCT COUNT AVG SUM MAX MIN VALUES INTO AS NULL NOT EXISTS AND OR`,
 html:`html head body div span p a img button form input label textarea select option section article header footer nav main table tr td th ul li script style`,
 css:`display flex grid align-items justify-content color background background-color border border-radius padding margin width height max-width position top left right bottom font-size font-weight overflow transform transition`,
 bash:`echo printf grep sed awk find cat ls cd pwd mkdir cp mv rm chmod curl wget python pip git`,
 json:`true false null`
};
const MODULES=split(`abc argparse array asyncio base64 bisect builtins calendar collections concurrent contextlib copy csv ctypes dataclasses datetime decimal difflib email enum functools fractions glob gzip hashlib heapq html http importlib inspect io itertools json logging math mailbox marshal matplotlib mimetypes multiprocessing numpy os pathlib pickle platform pprint queue random re secrets shutil signal socket sqlite3 statistics string struct subprocess sys tempfile threading time timeit tkinter traceback typing unittest urllib uuid warnings weakref xml zipfile zlib pandas scipy sklearn torch tensorflow fastapi pydantic requests flask django openpyxl docx pptx PIL cv2`);
const MEMBERS={
 math:`acos asin atan ceil copysign cos degrees dist e exp factorial floor fmod fsum gcd inf isclose isfinite isinf isnan lcm log log10 pi pow radians sin sqrt tan tau trunc`,
 os:`environ getcwd getenv listdir makedirs mkdir path popen remove rename scandir walk`,
 'os.path':`abspath basename dirname exists expanduser isdir isfile join normpath split splitext`,
 sys:`argv exit path stdin stdout stderr version`,
 json:`dump dumps load loads`,
 re:`compile escape findall finditer fullmatch match search split sub subn`,
 random:`choice choices randint randrange random sample seed shuffle uniform`,
 pathlib:`Path PurePath`,
 np:`array arange asarray concatenate linspace mean ones random reshape std sum zeros`,
 pd:`DataFrame Series concat merge read_csv read_excel read_json read_parquet`,
 plt:`figure plot scatter bar hist imshow show title xlabel ylabel legend savefig`,
 console:`log info warn error debug table clear time timeEnd`,
 Math:`abs ceil floor max min pow random round sqrt trunc sin cos PI`,
 JSON:`parse stringify`,
 document:`addEventListener createElement getElementById querySelector querySelectorAll`,
 str:`capitalize casefold count endswith find format index isalpha isdigit join lower lstrip replace rfind rsplit rstrip split startswith strip upper`,
 list:`append clear copy count extend index insert pop remove reverse sort`,
 dict:`clear copy get items keys pop popitem setdefault update values`
};
const SNIPPETS={
 python:[
 ['print','print()','Hàm'],['input','input()','Hàm'],['range','range()','Hàm'],
 ['if','if condition:\n    pass','Đoạn'],['elif','elif condition:\n    pass','Đoạn'],['else','else:\n    pass','Đoạn'],
 ['for','for item in items:\n    print(item)','Đoạn'],['while','while condition:\n    pass','Đoạn'],
 ['def','def function_name():\n    pass','Đoạn'],['class','class ClassName:\n    def __init__(self):\n        pass','Đoạn'],
 ['try','try:\n    pass\nexcept Exception as exc:\n    print(exc)','Đoạn'],
 ['with','with open("file.txt", "r", encoding="utf-8") as f:\n    content = f.read()','Đoạn'],
 ['import','import math','Từ khóa'],['from','from pathlib import Path','Từ khóa'],
 ['return','return ','Từ khóa'],['async','async def main():\n    pass','Đoạn'],
 ['list comprehension','[x for x in items]','Đoạn'],
 ['main','if __name__ == "__main__":\n    main()','Đoạn']
 ],
 javascript:[['console','console.log()','Hàm'],['log','console.log()','Hàm'],['const','const value = ','Từ khóa'],['let','let value = ','Từ khóa'],['function','function name() {\n  \n}','Đoạn'],['async','async function main() {\n  \n}','Đoạn'],['if','if (condition) {\n  \n}','Đoạn'],['for','for (const item of items) {\n  \n}','Đoạn'],['try','try {\n  \n} catch (error) {\n  console.error(error);\n}','Đoạn'],['fetch','fetch(url).then(r => r.json())','Hàm'],['import','import { name } from "module";','Đoạn']],
 typescript:[['console','console.log()','Hàm'],['interface','interface User {\n  id: number;\n}','Đoạn'],['type','type Result = { ok: boolean };','Đoạn'],['function','function name(): void {\n  \n}','Đoạn'],['async','async function main(): Promise<void> {\n  \n}','Đoạn']],
 cpp:[['include','#include <iostream>','Đoạn'],['main','int main() {\n    return 0;\n}','Đoạn'],['cout','std::cout << "Hello world" << std::endl;','Đoạn'],['for','for (int i = 0; i < n; ++i) {\n    \n}','Đoạn']],
 c:[['include','#include <stdio.h>','Đoạn'],['main','int main(void) {\n    return 0;\n}','Đoạn'],['printf','printf("Hello world\\n");','Hàm']],
 java:[['main','public static void main(String[] args) {\n    \n}','Đoạn'],['println','System.out.println();','Hàm'],['for','for (int i = 0; i < n; i++) {\n    \n}','Đoạn']],
 go:[['main','func main() {\n    fmt.Println("Hello world")\n}','Đoạn'],['func','func name() {\n    \n}','Đoạn'],['println','fmt.Println()','Hàm']],
 rust:[['main','fn main() {\n    println!("Hello world");\n}','Đoạn'],['println','println!("{}");','Hàm'],['match','match value {\n    _ => {}\n}','Đoạn']],
 sql:[['select','SELECT *\nFROM table_name\nWHERE condition;','Đoạn'],['insert','INSERT INTO table_name (column)\nVALUES (value);','Đoạn'],['update','UPDATE table_name\nSET column = value\nWHERE condition;','Đoạn'],['create','CREATE TABLE table_name (\n    id INTEGER PRIMARY KEY\n);','Đoạn']],
 html:[['div','<div>\n  \n</div>','Đoạn'],['html','<!doctype html>\n<html lang="vi">\n<head><meta charset="utf-8"></head>\n<body>\n</body>\n</html>','Đoạn']],
 css:[['flex','display: flex;\nalign-items: center;\ngap: 8px;','Đoạn'],['grid','display: grid;\ngap: 8px;','Đoạn']]
};
function lang(cm){
 const l=String($('nbLang')?.value||cm?.getOption('mode')||'python').toLowerCase();
 if(l.includes('typescript')||l==='ts'||l==='tsx')return 'typescript';
 if(l==='js'||l.includes('javascript'))return 'javascript';
 if(l==='py'||l.includes('python'))return 'python';
 if(l==='c++'||l==='cpp')return 'cpp';
 if(l==='sqlite3'||l==='sqlite'||l==='postgresql')return 'sql';
 if(l==='text'||l==='markdown'||l==='md')return 'text';
 return l;
}
function word(cm){const pos=cm.getCursor(),line=cm.getLine(pos.line).slice(0,pos.ch);const m=line.match(/([A-Za-z_$][\w$]*)$/);return {pos,prefix:m?m[1]:'',before:line.slice(0,line.length-(m?m[1].length:0)),line};}
function candidates(cm,manual=false){
 const t=word(cm),l=lang(cm);if(l==='text'||cm.getOption('readOnly'))return [];
 if(!manual&&!t.prefix)return [];
 const ans=new Map();let count=0;
 function add(label,insert,kind,rank){if(!label||label.length>90)return;const k=label.toLowerCase();const a={label,insert:insert||label,kind:kind||'Từ khóa',rank:rank||0,order:count++};if(!ans.has(k)||a.rank<ans.get(k).rank)ans.set(k,a);}
 const moduleContext=l==='python'&&/\b(?:import|from)\s+[\w.]*\s*$/.test(t.before);
 const from=t.before.match(/\bfrom\s+([\w.]+)\s+import\s*$/);
 const member=t.before.match(/([A-Za-z_$][\w$.]*)\.$/);
 if(from&&MEMBERS[from[1]])split(MEMBERS[from[1]]).forEach(x=>add(x,x,'Module',0));
 else if(moduleContext)MODULES.forEach(x=>add(x,x,'Module',0));
 else if(member){split(MEMBERS[member[1]]||'').forEach(x=>add(x,x,'Thuộc tính',0));}
 else{
   for(const [name,insert,kind] of (SNIPPETS[l]||[]))add(name,insert,kind,0);
   split(TERMS[l]||'').forEach(x=>add(x,x,'Từ khóa / API',5));
   const src=cm.getValue().slice(0,160000);
   const declared=/(?:^|[;\n])\s*(?:def|class|function|const|let|var|interface|struct|fn|type)\s+([A-Za-z_$][\w$]{0,79})\b/gm;
   let m;while((m=declared.exec(src)))add(m[1],m[1],'Trong file',-3);
   const vars=/(?:^|[;\n])\s*([A-Za-z_$][\w$]{1,79})\s*=(?!=)/gm;
   while((m=vars.exec(src)))add(m[1],m[1],'Biến',-2);
 }
 const prefix=t.prefix.toLowerCase();
 return [...ans.values()].map(a=>{
   const n=a.label.toLowerCase();let score=0;
   if(!prefix)score=60;
   else if(n===prefix)score=30;
   else if(n.startsWith(prefix))score=0;
   else if(prefix.length>=2&&n.includes(prefix))score=100+n.indexOf(prefix);
   else return null;
   return {...a,score:score+a.rank*5+a.order/1000};
 }).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,80);
}
const state=new WeakMap();const seen=new WeakSet();
const menu=document.createElement('div');menu.id='ark46Menu';menu.hidden=true;menu.setAttribute('role','listbox');document.body.append(menu);
let active=null,latestCm=null;
const hide=()=>{if(active){if(active.ghost){active.ghost.clear();active.ghost=null;}active=null;}menu.hidden=true;menu.replaceChildren();};
function ghost(cm,s,t){
 if(s.ghost){s.ghost.clear();s.ghost=null;}
 const item=s.items[s.sel];if(!item)return;
 if(!item.insert.startsWith(t.prefix))return;
 const suffix=item.insert.slice(t.prefix.length).split('\n')[0];if(!suffix)return;
 const span=document.createElement('span');span.className='ark46Ghost';span.textContent=suffix.slice(0,110);
 s.ghost=cm.setBookmark(t.pos,{widget:span,insertLeft:true});
}
function draw(cm,s){
 menu.replaceChildren();if(!s.items.length){hide();return;}
 s.sel=Math.min(s.sel,s.items.length-1);const t=word(cm);
 const point=cm.cursorCoords(t.pos,'window');
 menu.style.left=Math.max(8,Math.min(point.left,innerWidth-385))+'px';
 menu.style.top=Math.max(8,Math.min(point.bottom+6,innerHeight-310))+'px';
 s.items.forEach((item,i)=>{
   const btn=document.createElement('button');btn.type='button';btn.setAttribute('role','option');btn.setAttribute('aria-selected',String(i===s.sel));
   btn.className='ark46Item'+(i===s.sel?' selected':'');
   const label=document.createElement('strong');label.textContent=item.label;
   const kind=document.createElement('span');kind.textContent=item.kind;
   btn.append(label,kind);
   if(item.insert.includes('\n')){const small=document.createElement('small');small.textContent=item.insert.split('\n').slice(0,3).join(' ⏎ ');btn.append(small);}
   btn.addEventListener('mousedown',e=>e.preventDefault());
   btn.addEventListener('click',()=>{s.sel=i;apply(cm,s);});
   btn.addEventListener('mouseenter',()=>{s.sel=i;menu.querySelectorAll('.ark46Item').forEach((x,j)=>x.classList.toggle('selected',j===i));ghost(cm,s,word(cm));});
   menu.append(btn);
 });
 menu.hidden=false;ghost(cm,s,t);
 const selected=menu.children[s.sel];if(selected)selected.scrollIntoView({block:'nearest'});
}
function show(cm,manual=false){
 if(!cm||cm.getOption('readOnly'))return hide();
 const s=state.get(cm),t=word(cm),items=candidates(cm,manual);
 if(!manual&&!t.prefix)return hide();
 s.items=items;s.sel=0;s.key=cm.getValue()+'\0'+cm.indexFromPos(t.pos)+'\0'+lang(cm);
 active=s;s.cm=cm;draw(cm,s);
}
function apply(cm,s){
 if(active!==s||!s.items[s.sel])return;
 const t=word(cm),item=s.items[s.sel];
 const from={line:t.pos.line,ch:t.pos.ch-t.prefix.length};
 hide();
 cm.operation(()=>{cm.replaceRange(item.insert,from,t.pos,'+ark46');});
 // Keep cursor inside empty call parentheses when possible.
 if(/\(\)$/.test(item.insert)){
  const p=cm.getCursor();cm.setCursor({line:p.line,ch:Math.max(0,p.ch-1)});
 }
 cm.focus();
}
let autoTimer=0,callAt=0,abort=null;const aiCache=new Map();
function getEditor(){const el=$('nbCode')?.nextElementSibling;return latestCm||(el?.classList?.contains('CodeMirror')?el:document.querySelector('#arkNotebookV2 .CodeMirror'))?.CodeMirror||null;}
async function askAI(cm,manual=false){
 const t=word(cm),s=state.get(cm);if(!s||cm.getOption('readOnly')||lang(cm)==='text')return;
 const value=cm.getValue(),cursor=cm.indexFromPos(t.pos),before=value.slice(Math.max(0,cursor-3000),cursor);
 if(before.trim().length<(manual?4:12))return;
 const key=lang(cm)+'\0'+before+'\0'+value.slice(cursor,cursor+600);
 if(!manual&&Date.now()-callAt<9000)return;
 if(aiCache.has(key)){addAI(cm,s,key,aiCache.get(key));return;}
 abort?.abort();const controller=new AbortController();abort=controller;callAt=Date.now();
 const action=$('ark46AI');if(action)action.textContent='AI đang gợi ý…';
 try{
  const res=await fetch('/api/admin/code-suggest',{
   method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},signal:controller.signal,
   body:JSON.stringify({language:lang(cm),filename:$('nbDocName')?.textContent||'code',before,after:value.slice(cursor,cursor+600)})
  });
  const body=await res.json().catch(()=>({}));if(!res.ok)throw Error(body.error||'HTTP '+res.status);
  const reply=String(body.suggestion||'').replace(/^```[^\n]*\n?/,'').replace(/\n?```\s*$/,'').slice(0,2000);
  aiCache.set(key,reply);if(aiCache.size>40)aiCache.delete(aiCache.keys().next().value);
  addAI(cm,s,key,reply);
 }catch(err){if(err?.name!=='AbortError'&&manual){
   window.ARKToastSyncV33?.notify?.('AI gợi ý: '+String(err.message||err).slice(0,130),'warn');
 }}finally{if(abort===controller)abort=null;if(action)action.textContent='✦ AI tiếp tục';}
}
function addAI(cm,s,key,reply){
 if(!reply||!cm.getWrapperElement().isConnected)return;
 const t=word(cm),value=cm.getValue(),cursor=cm.indexFromPos(t.pos);
 const newKey=lang(cm)+'\0'+value.slice(Math.max(0,cursor-3000),cursor)+'\0'+value.slice(cursor,cursor+600);
 if(key!==newKey)return;
 const insert=t.prefix+reply;
 if(insert===t.prefix||value.slice(cursor).startsWith(reply))return;
 const item={label:'✦ AI: '+reply.split('\n')[0].slice(0,75),insert,kind:'AI · '+(reply.includes('\n')?'Nhiều dòng':'Tiếp dòng'),rank:-1,score:-100};
 if(active===s){s.items=[item,...s.items.filter(x=>x.kind.indexOf('AI ·')<0)];s.sel=0;draw(cm,s);}
 else{s.items=[item];s.sel=0;s.key=value+'\0'+cursor;active=s;draw(cm,s);}
}
function bind(cm){
 if(seen.has(cm))return;seen.add(cm);const s={cm,items:[],sel:0,ghost:null};state.set(cm,s);
 const input=cm.getInputField();cm.on('focus',()=>{latestCm=cm;});
 input.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if((e.ctrlKey||e.metaKey)&&e.altKey&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();askAI(cm,true);return;}
  if((e.ctrlKey||e.metaKey)&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();show(cm,true);return;}
  if(active!==s)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();hide();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopImmediatePropagation();s.sel=(s.sel+(e.key==='ArrowDown'?1:-1)+s.items.length)%s.items.length;draw(cm,s);return;}
  if((e.key==='Tab'||e.key==='Enter')&&s.items.length){e.preventDefault();e.stopImmediatePropagation();apply(cm,s);}
 },true);
 cm.on('change',(_,change)=>{
  if(change.origin==='+ark46')return;
  if(document.activeElement!==input&&cm.getWrapperElement().contains(document.activeElement)===false){if(active===s)hide();return;}
  show(cm,false);
  clearTimeout(autoTimer);if($('ark46Auto')?.checked)autoTimer=setTimeout(()=>{if(document.visibilityState==='visible')askAI(cm,false);},1250);
 });
 cm.on('cursorActivity',()=>{if(active===s){const t=word(cm);const key=cm.getValue()+'\0'+cm.indexFromPos(t.pos)+'\0'+lang(cm);if(s.key!==key)hide();}});
 cm.on('blur',()=>setTimeout(()=>{if(active===s)hide();},200));
}
function attach(){const root=$('arkNotebookV2');if(!root)return;root.querySelectorAll('.CodeMirror').forEach(el=>{if(el.CodeMirror)bind(el.CodeMirror);});}
function mount(){
 const root=$('arkNotebookV2');if(!root)return;
 const bar=$('nbDocName')?.parentElement;if(!bar)return;
 if(!$('ark46AI')){
   const button=document.createElement('button');button.type='button';button.id='ark46AI';button.textContent='✦ AI tiếp tục';button.title='AI gợi ý tiếp đoạn code · Ctrl+Alt+Space';
   button.onclick=()=>{const cm=getEditor();if(cm)askAI(cm,true);};
   const label=document.createElement('label');label.id='ark46AutoLabel';label.title='Gọi AI sau khi ngừng gõ; chỉ dành cho code đủ ngữ cảnh';
   const input=document.createElement('input');input.type='checkbox';input.id='ark46Auto';input.checked=true;
   label.append(input,document.createTextNode(' AI tự động'));
   bar.append(button,label);
 }
 attach();new MutationObserver(attach).observe(root,{subtree:true,childList:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){hide();abort?.abort();}});
}
window.ARKCompleteV46=Object.freeze({version:'46',inspect:()=>({attached:document.querySelectorAll('#arkNotebookV2 .CodeMirror').length}),suggest:(source,l,prefix)=>{
  const fake={getCursor:()=>({line:0,ch:source.length}),getLine:()=>source,getValue:()=>source,getOption:(name)=>name==='readOnly'?false:l};
  return candidates(fake,true).filter(x=>!prefix||x.label.toLowerCase().startsWith(prefix.toLowerCase())).map(x=>x.label);
}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();