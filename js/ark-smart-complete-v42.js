/* ARK_SMART_COMPLETE_V42 — Local language-aware completion + optional AI, no source rewrites. */
(() => {
  'use strict';
  if (window.ARKSmartCompleteV42) return;

  const ROOT = '#arkNotebookV2';
  const SNIPPETS = {
    python: [
      ['print', 'print({{cursor}})', 'Hàm'], ['input', 'input({{cursor}})', 'Hàm'],
      ['range', 'range({{cursor}})', 'Hàm'], ['len', 'len({{cursor}})', 'Hàm'],
      ['str', 'str({{cursor}})', 'Hàm'], ['int', 'int({{cursor}})', 'Hàm'],
      ['list', 'list({{cursor}})', 'Hàm'], ['dict', 'dict({{cursor}})', 'Hàm'],
      ['enumerate', 'enumerate({{cursor}})', 'Hàm'], ['zip', 'zip({{cursor}})', 'Hàm'],
      ['def', 'def function_name({{cursor}}):\n    pass', 'Mẫu hàm'],
      ['class', 'class ClassName:\n    def __init__(self{{cursor}}):\n        pass', 'Mẫu lớp'],
      ['if', 'if condition{{cursor}}:\n    pass', 'Điều kiện'],
      ['elif', 'elif condition{{cursor}}:\n    pass', 'Điều kiện'],
      ['else', 'else:\n    {{cursor}}', 'Điều kiện'],
      ['for', 'for item in items{{cursor}}:\n    pass', 'Vòng lặp'],
      ['while', 'while condition{{cursor}}:\n    pass', 'Vòng lặp'],
      ['try', 'try:\n    {{cursor}}\nexcept Exception as e:\n    print(e)', 'Xử lý lỗi'],
      ['with', 'with open("file.txt", "r", encoding="utf-8") as f:\n    {{cursor}}', 'Tệp'],
      ['import', 'import {{cursor}}', 'Nhập module'],
      ['from', 'from module import {{cursor}}', 'Nhập module'],
      ['return', 'return {{cursor}}', 'Từ khóa'],
      ['async', 'async def function_name({{cursor}}):\n    pass', 'Bất đồng bộ'],
      ['await', 'await {{cursor}}', 'Bất đồng bộ'],
      ['lambda', 'lambda x: {{cursor}}', 'Biểu thức'],
    ],
    javascript: [
      ['console', 'console.log({{cursor}});', 'Hàm'], ['log', 'console.log({{cursor}});', 'Hàm'],
      ['function', 'function functionName({{cursor}}) {\n  \n}', 'Mẫu hàm'],
      ['const', 'const name = {{cursor}};', 'Biến'], ['let', 'let name = {{cursor}};', 'Biến'],
      ['if', 'if (condition{{cursor}}) {\n  \n}', 'Điều kiện'],
      ['else', 'else {\n  {{cursor}}\n}', 'Điều kiện'],
      ['for', 'for (let i = 0; i < count; i++) {\n  {{cursor}}\n}', 'Vòng lặp'],
      ['foreach', 'items.forEach((item) => {\n  {{cursor}}\n});', 'Vòng lặp'],
      ['try', 'try {\n  {{cursor}}\n} catch (error) {\n  console.error(error);\n}', 'Xử lý lỗi'],
      ['async', 'async function name({{cursor}}) {\n  \n}', 'Bất đồng bộ'],
      ['await', 'await {{cursor}}', 'Bất đồng bộ'],
      ['fetch', 'fetch({{cursor}})', 'HTTP'], ['return', 'return {{cursor}};', 'Từ khóa'],
      ['import', 'import { {{cursor}} } from "module";', 'Module'],
      ['export', 'export default {{cursor}};', 'Module'],
      ['document', 'document.querySelector({{cursor}})', 'DOM'],
    ],
    typescript: [
      ['interface', 'interface Name {\n  {{cursor}}\n}', 'Kiểu dữ liệu'],
      ['type', 'type Name = {{cursor}};', 'Kiểu dữ liệu'],
      ['const', 'const name: string = {{cursor}};', 'Biến'],
      ['function', 'function name({{cursor}}): void {\n  \n}', 'Mẫu hàm'],
      ['as', 'as {{cursor}}', 'Kiểu dữ liệu'],
    ],
    html: [
      ['html', '<!doctype html>\n<html lang="vi">\n<head>\n  <meta charset="utf-8">\n  <title>{{cursor}}</title>\n</head>\n<body>\n</body>\n</html>', 'Trang'],
      ['div', '<div>{{cursor}}</div>', 'Thẻ'], ['span', '<span>{{cursor}}</span>', 'Thẻ'],
      ['section', '<section>{{cursor}}</section>', 'Thẻ'], ['main', '<main>{{cursor}}</main>', 'Thẻ'],
      ['header', '<header>{{cursor}}</header>', 'Thẻ'], ['footer', '<footer>{{cursor}}</footer>', 'Thẻ'],
      ['button', '<button type="button">{{cursor}}</button>', 'Thẻ'],
      ['input', '<input type="text" name="{{cursor}}">', 'Thẻ'],
      ['img', '<img src="{{cursor}}" alt="">', 'Thẻ'],
      ['a', '<a href="{{cursor}}"></a>', 'Thẻ'],
      ['script', '<script>{{cursor}}</script>', 'Thẻ'],
      ['link', '<link rel="stylesheet" href="{{cursor}}">', 'Thẻ'],
      ['form', '<form action="{{cursor}}" method="post">\n</form>', 'Thẻ'],
      ['table', '<table>\n  <thead><tr><th>{{cursor}}</th></tr></thead>\n  <tbody></tbody>\n</table>', 'Thẻ'],
    ],
    css: [
      ['display', 'display: {{cursor}};', 'Thuộc tính'],
      ['flex', 'display: flex;\n  align-items: center;\n  {{cursor}}', 'Flexbox'],
      ['grid', 'display: grid;\n  grid-template-columns: repeat(2, 1fr);\n  {{cursor}}', 'Grid'],
      ['color', 'color: {{cursor}};', 'Thuộc tính'],
      ['background', 'background: {{cursor}};', 'Thuộc tính'],
      ['padding', 'padding: {{cursor}};', 'Thuộc tính'],
      ['margin', 'margin: {{cursor}};', 'Thuộc tính'],
      ['border', 'border: 1px solid {{cursor}};', 'Thuộc tính'],
      ['position', 'position: {{cursor}};', 'Thuộc tính'],
      ['font', 'font-size: {{cursor}};', 'Thuộc tính'],
      ['transition', 'transition: {{cursor}};', 'Thuộc tính'],
      ['media', '@media (max-width: 768px) {\n  {{cursor}}\n}', 'Responsive'],
    ],
    sqlite3: [
      ['select', 'SELECT {{cursor}} FROM table_name;', 'Truy vấn'],
      ['where', 'WHERE {{cursor}}', 'Điều kiện'],
      ['insert', 'INSERT INTO table_name (column) VALUES ({{cursor}});', 'Truy vấn'],
      ['update', 'UPDATE table_name SET column = {{cursor}} WHERE id = 1;', 'Truy vấn'],
      ['delete', 'DELETE FROM table_name WHERE {{cursor}};', 'Truy vấn'],
      ['create', 'CREATE TABLE table_name (\n  id INTEGER PRIMARY KEY,\n  {{cursor}}\n);', 'DDL'],
      ['join', 'JOIN table_b ON table_a.id = {{cursor}}', 'Truy vấn'],
      ['group', 'GROUP BY {{cursor}}', 'Truy vấn'],
      ['order', 'ORDER BY {{cursor}}', 'Truy vấn'],
      ['limit', 'LIMIT {{cursor}}', 'Truy vấn'],
    ],
    cpp: [
      ['include', '#include <{{cursor}}>', 'Thư viện'],
      ['main', 'int main() {\n    {{cursor}}\n    return 0;\n}', 'Hàm main'],
      ['cout', 'std::cout << {{cursor}} << std::endl;', 'Xuất'],
      ['cin', 'std::cin >> {{cursor}};', 'Nhập'],
      ['for', 'for (int i = 0; i < n; ++i) {\n    {{cursor}}\n}', 'Vòng lặp'],
      ['if', 'if (condition{{cursor}}) {\n    \n}', 'Điều kiện'],
      ['class', 'class Name {\npublic:\n    {{cursor}}\n};', 'Mẫu lớp'],
      ['vector', 'std::vector<{{cursor}}>', 'Container'],
    ],
    c: [
      ['include', '#include <{{cursor}}>', 'Thư viện'],
      ['main', 'int main(void) {\n    {{cursor}}\n    return 0;\n}', 'Hàm main'],
      ['printf', 'printf("{{cursor}}\\n");', 'Xuất'],
      ['scanf', 'scanf("{{cursor}}");', 'Nhập'],
      ['for', 'for (int i = 0; i < n; ++i) {\n    {{cursor}}\n}', 'Vòng lặp'],
      ['if', 'if (condition{{cursor}}) {\n    \n}', 'Điều kiện'],
    ],
    java: [
      ['main', 'public static void main(String[] args) {\n    {{cursor}}\n}', 'Hàm main'],
      ['class', 'public class Main {\n    {{cursor}}\n}', 'Mẫu lớp'],
      ['sout', 'System.out.println({{cursor}});', 'Xuất'],
      ['for', 'for (int i = 0; i < n; i++) {\n    {{cursor}}\n}', 'Vòng lặp'],
      ['if', 'if (condition{{cursor}}) {\n    \n}', 'Điều kiện'],
      ['public', 'public {{cursor}}', 'Từ khóa'],
      ['private', 'private {{cursor}}', 'Từ khóa'],
      ['import', 'import {{cursor}};', 'Thư viện'],
    ],
    go: [
      ['package', 'package main\n\n{{cursor}}', 'Gói'],
      ['func', 'func name({{cursor}}) {\n}', 'Mẫu hàm'],
      ['main', 'func main() {\n    {{cursor}}\n}', 'Hàm main'],
      ['fmt', 'fmt.Println({{cursor}})', 'Xuất'],
      ['for', 'for i := 0; i < n; i++ {\n    {{cursor}}\n}', 'Vòng lặp'],
      ['if', 'if condition {\n    {{cursor}}\n}', 'Điều kiện'],
    ],
    rust: [
      ['fn', 'fn name({{cursor}}) {\n}', 'Mẫu hàm'],
      ['main', 'fn main() {\n    {{cursor}}\n}', 'Hàm main'],
      ['println', 'println!("{{cursor}}");', 'Xuất'],
      ['let', 'let name = {{cursor}};', 'Biến'],
      ['match', 'match value {\n    {{cursor}}\n}', 'Rẽ nhánh'],
      ['impl', 'impl TypeName {\n    {{cursor}}\n}', 'Triển khai'],
    ],
    bash: [
      ['echo', 'echo "{{cursor}}"', 'Xuất'],
      ['if', 'if [[ condition ]]; then\n    {{cursor}}\nfi', 'Điều kiện'],
      ['for', 'for item in "${items[@]}"; do\n    {{cursor}}\ndone', 'Vòng lặp'],
      ['function', 'name() {\n    {{cursor}}\n}', 'Mẫu hàm'],
    ],
    json: [['true','true','Giá trị'], ['false','false','Giá trị'], ['null','null','Giá trị']],
    php: [['echo','echo {{cursor}};', 'Xuất'], ['function','function name({{cursor}}) {\n}', 'Mẫu hàm'], ['foreach','foreach ($items as $item) {\n    {{cursor}}\n}', 'Vòng lặp']],
    ruby: [['puts','puts {{cursor}}', 'Xuất'], ['def','def name({{cursor}})\nend','Mẫu hàm'], ['each','items.each do |item|\n  {{cursor}}\nend','Vòng lặp']],
    rscript: [['print','print({{cursor}})', 'Xuất'], ['library','library({{cursor}})','Thư viện'], ['function','function({{cursor}}) {\n}', 'Mẫu hàm']],
    csharp: [['cw','Console.WriteLine({{cursor}});','Xuất'],['class','public class Name {\n    {{cursor}}\n}', 'Mẫu lớp']],
    dart: [['main','void main() {\n  {{cursor}}\n}', 'Hàm main'],['print','print({{cursor}});','Xuất'],['class','class Name {\n  {{cursor}}\n}','Mẫu lớp']],
    perl: [['print','print {{cursor}};', 'Xuất'],['sub','sub name {\n    {{cursor}}\n}', 'Mẫu hàm']],
    elixir: [['def','def name({{cursor}}) do\nend', 'Mẫu hàm'],['defmodule','defmodule Name do\n  {{cursor}}\nend','Module']],
    haskell: [['main','main = do\n  {{cursor}}','Main'],['putStrLn','putStrLn {{cursor}}','Xuất']],
    scala: [['def','def name({{cursor}}): Unit = {\n}', 'Mẫu hàm'],['println','println({{cursor}})', 'Xuất']],
    julia: [['function','function name({{cursor}})\nend','Mẫu hàm'],['println','println({{cursor}})', 'Xuất']],
    yaml: [['name','name: {{cursor}}','Trường'],['version','version: {{cursor}}','Trường']],
    xml: [['element','<element>{{cursor}}</element>','Thẻ']],
    kotlin: [['fun','fun name({{cursor}}) {\n}', 'Mẫu hàm'], ['println','println({{cursor}})', 'Xuất']],
    swift: [['func','func name({{cursor}}) {\n}', 'Mẫu hàm'], ['print','print({{cursor}})', 'Xuất']],
    lua: [['print','print({{cursor}})', 'Xuất'], ['function','function name({{cursor}})\nend','Mẫu hàm']],
  };
  const KEYWORDS = {
    python: 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield self',
    javascript: 'break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof undefined var void while yield async await',
    typescript: 'abstract any as asserts boolean constructor declare enum export extends implements import infer interface keyof namespace never number private protected public readonly satisfies string symbol type unknown',
    java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws transient try void volatile while',
    cpp: 'alignas auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend if inline int long namespace new nullptr operator private protected public return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while',
    c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while',
    go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
    rust: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
    sqlite3: 'SELECT FROM WHERE INSERT INTO VALUES UPDATE DELETE CREATE TABLE JOIN LEFT RIGHT INNER OUTER ON GROUP BY ORDER ASC DESC LIMIT OFFSET HAVING DISTINCT AND OR NOT NULL PRIMARY KEY FOREIGN KEY',
    html: 'article aside body button div footer form h1 h2 h3 head header html img input label li link main meta nav ol option p script section select span style table tbody td textarea th thead title tr ul',
    css: 'color background display position margin padding border width height font line-height align-items justify-content flex-direction grid-template-columns overflow border-radius transform transition opacity box-shadow gap',
    csharp: 'abstract as async await base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while',
    kotlin: 'as break by catch class companion const constructor continue data do else enum false finally for fun if import in interface internal is lateinit null object open operator out override package private protected public reified return sealed super suspend tailrec this throw true try typealias val var when while',
    swift: 'associatedtype break case catch class continue default defer deinit do else enum extension fallthrough false fileprivate for func guard if import in init inout internal is let nil open operator override private protocol public repeat rethrows return self static struct subscript super switch throw throws true try typealias var where while',
    bash: 'case do done elif else esac export fi for function if in local readonly return select then until while',
    lua: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while',
    rscript: 'break else FALSE for function if in Inf NA NaN next NULL repeat return TRUE while',
    php: 'and array as break callable case catch class clone const continue declare default do echo else elseif empty endfor endforeach endif endswitch endwhile eval exit extends final finally for foreach function global if implements include instanceof interface isset list namespace new or print private protected public require return static switch throw trait try unset use var while xor yield',
    ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield',
    dart: 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends external factory false final finally for Function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield',
    perl: 'and bless break chdir close continue die do else elsif eval for foreach if last local my next no or our package print redo require return say sub unless until use warn while',
    elixir: 'alias and case cond def defdelegate defguard defimpl defmacro defmodule defp do else end false fn for if import in nil not or quote raise require rescue true try unless unquote use when with',
    haskell: 'case class data default deriving do else family forall foreign if import in infix infixl infixr instance let module newtype of then type where',
    scala: 'abstract case catch class def do else enum export extends false final finally for given if implicit import lazy match new null object override package private protected return sealed super this throw trait true try type val var while with yield',
    julia: 'abstract type baremodule begin break catch const continue do else elseif end export false finally for function global if import in isa let local macro module mutable primitive quote return struct true try using where while',
    yaml: 'true false null yes no',
    xml: 'xml version encoding stylesheet',
    json: 'true false null',
  };
  const LANGMAP = {sql:'sqlite3', 'text/x-sql':'sqlite3', js:'javascript', ts:'typescript', py:'python', cplusplus:'cpp', 'c++':'cpp', r:'rscript', md:'markdown'};
  const getLanguage = cm => {
    const card = cm.getWrapperElement()?.closest('.ark41-cell');
    const raw = (card?.querySelector('.ark41-cell-head select')?.value || document.getElementById('nbLang')?.value || 'python').toLowerCase();
    return LANGMAP[raw] || raw;
  };
  const noop = () => {};
  const root = () => document.querySelector(ROOT);
  let enabled = true, aiAuto = false, lastAI = 0, active = null, lastFocused = null, pendingScan = false;
  const bound = new WeakSet(), entries = new WeakMap();
  const menu = document.createElement('div');
  menu.id = 'ark42CompletionList';
  menu.className = 'ark42-menu';
  menu.setAttribute('role','listbox'); menu.hidden = true;
  document.body.append(menu);
  let autoBtn = null;

  function words(cm, lang) {
    const seen = new Map();let order=0;
    const add = (label, insert, kind, rank = 2) => {
      if (!label || label.length > 90 || seen.has(label)) return;
      seen.set(label, {label, insert, kind, rank, order:order++});
    };
    for (const s of (SNIPPETS[lang] || [])) add(s[0],s[1],s[2],0);
    if (lang === 'typescript') for (const s of SNIPPETS.javascript) add(s[0],s[1],s[2],1);
    for (const token of (KEYWORDS[lang] || '').split(/\s+/)) add(token, token, 'Từ khóa', 2);
    const source = cm.getValue().slice(0, 90000);
    const pattern = /\b(?:def|class|function|const|let|var|interface|type|struct|fn|import|from)\s+([A-Za-z_$][\w$]*)/g;
    let m; while ((m = pattern.exec(source)) !== null) add(m[1], m[1], 'Trong file',1);
    return [...seen.values()];
  }
  function state(cm) { let obj = entries.get(cm); if (!obj) {obj = {items:[], index:0, mark:null, ai:null, seq:0, timer:0, ctrl:null}; entries.set(cm,obj);} return obj; }
  function clearGhost(cm) {const s=state(cm);if(s.mark){s.mark.clear();s.mark=null;}}
  function hide(cm, abort = true) {
    if (!cm) return;
    const s=state(cm);clearGhost(cm);s.items=[];s.index=0;
    if(abort){clearTimeout(s.timer);if(s.ctrl){s.ctrl.abort();s.ctrl=null;}}
    if(active===cm){menu.hidden=true;menu.replaceChildren();active=null;}
  }
  function safeToken(cm) {
    if (cm.somethingSelected()) return null;
    const pos=cm.getCursor(); const line=cm.getLine(pos.line)||'';
    if (/\S/.test(line.slice(pos.ch).slice(0,1))) return null;
    const before=line.slice(0,pos.ch);
    const match=before.match(/([\w$-]+)$/);
    const prefix=match?.[1]||'';
    const from={line:pos.line,ch:pos.ch-prefix.length};
    const token=cm.getTokenAt(pos);
    if (token && /string|comment|atom/.test(String(token.type||'')) && !['json'].includes(getLanguage(cm))) return null;
    return {pos,prefix,from,line,before};
  }
  function candidateScore(c,prefix,lang) {
    const name=c.label.toLowerCase(), test=prefix.toLowerCase();
    if(!test)return c.rank*100+name.length;
    if(name===test) return c.rank*100-1;
    if(name.startsWith(test))return c.rank*100+(c.order||0)/100;
    return Infinity;
  }
  function localCandidates(cm,manual=false) {
    const tok=safeToken(cm);if(!tok)return [];
    if (!manual && tok.prefix.length<2) return [];
    const lang=getLanguage(cm);if(lang==='markdown'||lang==='text')return [];
    return words(cm,lang).filter(x=>candidateScore(x,tok.prefix,lang)!==Infinity)
      .sort((a,b)=>candidateScore(a,tok.prefix,lang)-candidateScore(b,tok.prefix,lang)).slice(0,9);
  }
  function render(cm) {
    if(active!==cm)return;
    const s=state(cm),tok=safeToken(cm);
    if(!tok||!s.items.length){hide(cm,false);return;}
    menu.replaceChildren();
    for(let i=0;i<s.items.length;i++){
      const item=s.items[i];const btn=document.createElement('button');btn.type='button';btn.className='ark42-option'+(i===s.index?' is-active':'');
      btn.setAttribute('role','option');btn.setAttribute('aria-selected',String(i===s.index));
      const label=document.createElement('strong');label.textContent=item.label;
      const kind=document.createElement('span');kind.textContent=item.kind;
      btn.append(label,kind); btn.addEventListener('pointerdown',e=>e.preventDefault());
      btn.addEventListener('click',()=>{s.index=i;accept(cm);});menu.append(btn);
    }
    menu.hidden=false;positionMenu(cm);renderGhost(cm);
  }
  function positionMenu(cm) {
    if(menu.hidden)return;
    const coords=cm.cursorCoords(null,'window');
    const w=Math.min(350,Math.max(215,innerWidth-20)), h=Math.min(menu.scrollHeight||290,270);
    const x=Math.min(Math.max(8,coords.left),Math.max(8,innerWidth-w-10));
    const below=innerHeight-(coords.bottom+5)>h;
    const y=below?coords.bottom+4:Math.max(4,coords.top-h-8);
    menu.style.left=Math.round(x)+'px';menu.style.top=Math.round(y)+'px';menu.style.maxWidth=w+'px';
  }
  function renderGhost(cm) {
    clearGhost(cm);
    if (!enabled) return;
    const s=state(cm),tok=safeToken(cm),item=s.items[s.index];if(!tok||!item)return;
    let text=item.insert.replace('{{cursor}}','');
    if(getLanguage(cm)==='html' && cm.getLine(tok.from.line).slice(0,tok.from.ch).endsWith('<') && text.startsWith('<'))text=text.slice(1);
    if(!text.toLowerCase().startsWith(tok.prefix.toLowerCase()))return;
    const rest=text.slice(tok.prefix.length);
    if(!rest)return;
    const head=rest.split('\n')[0].slice(0,90);
    const hint=document.createElement('span');hint.className='ark42-ghost';hint.textContent=head+(rest.includes('\n')?'  ⋯':'');
    hint.setAttribute('aria-hidden','true');
    s.mark=cm.setBookmark(tok.pos,{widget:hint,insertLeft:false,handleMouseEvents:false});
  }
  function present(cm,items,manual=false) {
    if(!enabled){hide(cm);return;}
    const s=state(cm);clearGhost(cm);s.items=items;s.index=0;s.pos=cm.indexFromPos(cm.getCursor());
    if(!items.length){hide(cm,false);return;}
    active=cm;render(cm);
  }
  function trigger(cm,manual=false){
    if(!cm||!enabled||!cm.getWrapperElement()?.isConnected)return;
    if(active&&active!==cm)hide(active);
    const result=localCandidates(cm,manual);present(cm,result,manual);
  }
  function replacePart(cm,tok,item){
    let template=item.insert;let marker=template.indexOf('{{cursor}}');
    template=template.replace('{{cursor}}','');
    if(getLanguage(cm)==='html' && cm.getLine(tok.from.line).slice(0,tok.from.ch).endsWith('<') && template.startsWith('<')){
      template=template.slice(1);if(marker>=0)marker=Math.max(0,marker-1);
    }
    // Inserting an AI multi-line suggestion after a complete line is opt-in; never overwrite existing code.
    if(item.kind==='AI' && tok.prefix===''){
      const line=cm.getLine(tok.pos.line)||'';
      if(line.trim() && template.trim() && !template.startsWith('\n')){
        const begin=/^\s*/.exec(line)?.[0]||'';
        const followsBlock=getLanguage(cm)==='python'&&/:\s*(?:#.*)?$/.test(line.trim());
        const extra=followsBlock?'    ':'';
        template='\n'+begin+extra+template;
        marker=-1;
      }
    }
    let from=tok.from,to=tok.pos;
    // Normal completion consumes only the fragment before the cursor, never the rest of the line.
    cm.operation(()=>{cm.replaceRange(template,from,to,'+ark42-complete');});
    const after=cm.indexFromPos(from)+(marker<0?template.length:marker);
    cm.setCursor(cm.posFromIndex(after));cm.focus();
  }
  function accept(cm){const s=state(cm), tok=safeToken(cm),item=s.items[s.index];if(!tok||!item)return false;
    // Preserve the exact file/cell selection from which the suggestion was derived.
    if(item.snapshot&&item.snapshot!==cm.getValue()+'\u0000'+cm.indexFromPos(tok.pos)){
      hide(cm);return false;
    }
    hide(cm);replacePart(cm,tok,item);return true;
  }
  function move(cm,direction){const s=state(cm);if(!s.items.length)return false;s.index=(s.index+direction+s.items.length)%s.items.length;render(cm);return true;}
  function activateEditor(cm) {
    if(!cm||bound.has(cm))return;bound.add(cm);state(cm);
    cm.on('inputRead',(editor,change)=>{
      if(!enabled)return;
      const s=state(editor);s.seq++;if(s.ctrl){s.ctrl.abort();s.ctrl=null;}
      // Only suggest after actual typing, never after a programmatic rewrite.
      const typed=change?.text?.join('')||'';
      if(/[\s\n]/.test(typed)||!typed){hide(editor);scheduleAI(editor);return;}
      trigger(editor);scheduleAI(editor);
    });
    cm.on('cursorActivity',editor=>{if(active===editor){const tok=safeToken(editor);if(!tok){hide(editor);return;}const s=state(editor);if(s.pos&&s.pos!==editor.indexFromPos(tok.pos)){hide(editor);return;}if(!s.pos)s.pos=editor.indexFromPos(tok.pos);positionMenu(editor);}});
    cm.on('blur',editor=>{setTimeout(()=>{if(active===editor&&!editor.hasFocus())hide(editor);},140);});
    cm.on('focus',editor=>{lastFocused=editor;if(active&&active!==editor)hide(active);});
    cm.on('keydown',(editor,e)=>{
      if(!enabled||active!==editor||menu.hidden)return;
      if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();move(editor,1);}
      else if(e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();move(editor,-1);}
      else if(e.key==='Tab' || e.key==='Enter'){
        if(!editor.somethingSelected()){e.preventDefault();e.stopPropagation();accept(editor);}
      }else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide(editor);}
    });
  }
  function scan() {
    const r=root();if(!r)return;
    for(const el of r.querySelectorAll('.CodeMirror'))if(el.CodeMirror)activateEditor(el.CodeMirror);
    if(!autoBtn){
      const bar=r.querySelector('.nb-docbar');if(bar){
        autoBtn=document.createElement('button');autoBtn.id='ark42AISetting';autoBtn.type='button';
        autoBtn.title='AI tự động gợi ý sau khi ngừng gõ; gửi ngữ cảnh code tới API ARK AI';
        const refresh=()=>{autoBtn.textContent=aiAuto?'✦ AI tự động: Bật':'✦ AI tự động: Tắt';autoBtn.setAttribute('aria-pressed',String(aiAuto));};
        try{aiAuto=localStorage.getItem('ark42-auto-ai')==='1';}catch(_){}refresh();
        autoBtn.addEventListener('click',()=>{aiAuto=!aiAuto;try{localStorage.setItem('ark42-auto-ai',aiAuto?'1':'0');}catch(_){}refresh();if(!aiAuto&&active)hide(active);});
        const save=r.querySelector('#nbSave');if(save)save.after(autoBtn);else bar.append(autoBtn);
      }
    }
  }
  function scheduleScan(){if(pendingScan)return;pendingScan=true;requestAnimationFrame(()=>{pendingScan=false;scan();});}
  function editorForElement(el){
    if(!el)return null;
    const wrapper=el.closest('.CodeMirror');if(wrapper?.CodeMirror)return wrapper.CodeMirror;
    return null;
  }
  function getFocused(){
    const el=document.activeElement;let cm=editorForElement(el);
    if(cm)return cm;
    for(const el2 of root()?.querySelectorAll('.CodeMirror')||[]){const c=el2.CodeMirror;if(c?.hasFocus())return c;}
    return null;
  }
  function cleanAI(raw,cm){
    let suggestion=String(raw||'').replace(/\r\n?/g,'\n').trimEnd();
    if(/^```[^\n]*\n/.test(suggestion))suggestion=suggestion.replace(/^```[^\n]*\n/,'').replace(/\n```\s*$/,'');
    if(!suggestion.trim()||suggestion.length>3000||suggestion.split('\n').length>65)return '';
    if(/^(?:<think>|diff --git|\*\*\* Begin Patch)/i.test(suggestion.trimStart()))return '';
    const current=cm.getValue();
    if(current.includes(suggestion.trim())||suggestion.trim()===current.trim()||suggestion.includes(current.trim())&&current.trim().length>20)return '';
    return suggestion;
  }
  async function askAI(cm,manual=false){
    if(!cm||!cm.getWrapperElement()?.isConnected||!enabled)return;
    if(manual)cm.focus();
    const tok=safeToken(cm);if(!tok)return;
    const s=state(cm),src=cm.getValue();if(!src.trim()||src.length>300000)return;
    if(!manual && (!aiAuto || Date.now()-lastAI<9000))return;
    if(!manual && tok.prefix.length>=2 && localCandidates(cm).length)return;
    if(s.ctrl)s.ctrl.abort();const controller=new AbortController();s.ctrl=controller;
    const snapshot=src+'\u0000'+cm.indexFromPos(tok.pos), lang=getLanguage(cm);
    const before=src.slice(0,cm.indexFromPos(tok.pos)).slice(-7000);
    const after=src.slice(cm.indexFromPos(tok.pos)).slice(0,2800);
    const card=cm.getWrapperElement()?.closest('.ark41-cell');
    const filename=card?.querySelector('.ark41-cell-title')?.textContent||document.getElementById('nbDocName')?.textContent||'source';
    const payload={language:lang,filename,before,after,context:{instruction:'Complete only the unfinished token or add a small code continuation at the cursor in the same language. Respect the exact code, imports, identifiers, indentation and file type. Do not rewrite, repeat or delete code. Return code only; no prose or comments.'}};
    lastAI=Date.now();
    try{
      let response=await fetch('/api/admin/code-suggest',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify(payload)});
      if(response.status===400||response.status===422)response=await fetch('/api/admin/code-suggest',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({language:lang,filename,before,after})});
      if(!response.ok)return;
      const data=await response.json();let result=cleanAI(data.suggestion??data.code??'',cm);
      const latest=safeToken(cm);
      if(!latest||snapshot!==cm.getValue()+'\u0000'+cm.indexFromPos(latest.pos)||s.ctrl!==controller)return;
      if(latest.prefix && result.toLowerCase().startsWith(latest.prefix.toLowerCase()))result=result.slice(latest.prefix.length);
      if(!result)return;
      const base=latest.prefix;
      // UI ghost shows suffix only; accepted text includes original prefix once.
      const item={label:'✦ '+(result.split('\n')[0].trim().slice(0,48)||'Tiếp đoạn code'),insert:base+result,kind:'AI',rank:0,snapshot};
      present(cm,[item]);
    } catch(e) {if(e?.name!=='AbortError'&&manual)console.warn('[ARK42] AI suggestion unavailable:',e?.message||e);}
    finally{if(s.ctrl===controller)s.ctrl=null;}
  }
  function scheduleAI(cm){
    const s=state(cm);clearTimeout(s.timer);if(!aiAuto)return;
    s.timer=setTimeout(()=>{if(cm.hasFocus()&&document.visibilityState==='visible')void askAI(cm);},1800);
  }
  function boot(){
    scan();const r=root();if(!r)return;
    const observer=new MutationObserver(scheduleScan);observer.observe(r,{childList:true,subtree:true});
    window.addEventListener('scroll',()=>{if(active)positionMenu(active);},true);
    window.addEventListener('resize',()=>{if(active)positionMenu(active);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  // Use capture to take Ctrl+Space before legacy inline-AI listener, with no duplication.
  window.addEventListener('keydown',e=>{
    const cm=getFocused();if(!cm)return;
    if((e.ctrlKey||e.metaKey)&&e.code==='Space'){
      e.preventDefault();e.stopImmediatePropagation();trigger(cm,true);
    }
    if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='j'){
      e.preventDefault();e.stopImmediatePropagation();void askAI(cm,true);
    }
  },true);
  document.addEventListener('click',e=>{
    const target=e.target?.closest?.('#ark40Suggest');if(!target)return;
    const cm=getFocused() || (lastFocused?.getWrapperElement()?.isConnected?lastFocused:null) || active || [...(root()?.querySelectorAll('.CodeMirror')||[])].find(el=>el.offsetParent!==null)?.CodeMirror;
    if(!cm)return;
    e.preventDefault();e.stopImmediatePropagation();void askAI(cm,true);
  },true);
  window.ARKSmartCompleteV42=Object.freeze({refresh:scan,manual:()=>{const cm=getFocused();if(cm)trigger(cm,true);},ai:()=>{const cm=getFocused();if(cm)void askAI(cm,true);},isEnabled:()=>enabled});
})();
