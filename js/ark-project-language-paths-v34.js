
/* ARK PATH SNIPPETS V34 */
(()=>{
'use strict';

if(window.ARKPathSnippetsV34)return;

const names={
 python:'Python',
 javascript:'JavaScript',
 typescript:'TypeScript',
 sql:'SQL',
 c:'C',
 cpp:'C++',
 java:'Java',
 go:'Go',
 rust:'Rust',
 csharp:'C#',
 php:'PHP',
 ruby:'Ruby',
 kotlin:'Kotlin',
 swift:'Swift',
 bash:'Bash',
 lua:'Lua',
 rscript:'R',
 dart:'Dart',
 perl:'Perl',
 elixir:'Elixir',
 haskell:'Haskell',
 scala:'Scala',
 julia:'Julia',
 html:'HTML',
 css:'CSS',
 json:'JSON',
 yaml:'YAML',
 xml:'XML',
 markdown:'Markdown'
};

const ext={
 py:'python',
 js:'javascript',
 mjs:'javascript',
 cjs:'javascript',
 jsx:'javascript',
 ts:'typescript',
 tsx:'typescript',
 sql:'sql',
 c:'c',
 h:'c',
 cpp:'cpp',
 cc:'cpp',
 hpp:'cpp',
 rs:'rust',
 go:'go',
 java:'java',
 cs:'csharp',
 php:'php',
 rb:'ruby',
 kt:'kotlin',
 swift:'swift',
 sh:'bash',
 lua:'lua',
 r:'rscript',
 dart:'dart',
 pl:'perl',
 ex:'elixir',
 exs:'elixir',
 hs:'haskell',
 scala:'scala',
 jl:'julia',
 html:'html',
 htm:'html',
 css:'css',
 json:'json',
 yml:'yaml',
 yaml:'yaml',
 xml:'xml',
 md:'markdown'
};

function lang(raw,path=''){
 let s=String(raw||'')
   .toLowerCase().trim().split(' ')[0];

 const aliases={
  py:'python',
  js:'javascript',
  ts:'typescript',
  sqlite:'sql',
  sqlite3:'sql',
  r:'rscript',
  sh:'bash',
  cxx:'cpp',
  cc:'cpp',
  cs:'csharp'
 };

 s=aliases[s]||s;

 if(s==='auto'||!s){
  s=ext[
   String(path).split('.').pop().toLowerCase()
  ]||'javascript';
 }

 return s;
}

function title(raw){
 const l=lang(raw);
 return names[l]||String(raw||'File').toUpperCase();
}

function clean(path){
 const p=String(path||'')
  .replace(/\\/g,'/')
  .replace(/^\/project\//,'');

 if(
  !p||
  p.startsWith('/')||
  p.split('/').some(x=>!x||x==='.'||x==='..')
 ){
  throw Error('Đường dẫn dự án không hợp lệ');
 }

 return p;
}

const full=path=>'/project/'+clean(path);

function relative(current,target){
 const a=String(current||'')
  .split('/').slice(0,-1);

 const b=clean(target).split('/');

 while(
  a.length&&b.length&&a[0]===b[0]
 ){
  a.shift();
  b.shift();
 }

 return './'+[
  ...a.map(()=>'..'),
  ...b
 ].join('/');
}

const quote=s=>JSON.stringify(s);

function menuLabel(raw,path){
 return 'Sao chép lệnh đọc · '+
  title(lang(raw,path));
}

function literal(raw,path,current){
 const l=lang(raw,path);

 const p=[
  'html','css','markdown',
  'json','yaml','xml'
 ].includes(l)
  ?relative(current,path)
  :full(path);

 return quote(p);
}

function code(raw,path,folder=false){
 const l=lang(raw,path);
 const p=full(path);
 const q=quote(p);
 const suffix=clean(path)
  .split('.').pop().toLowerCase();

 if(folder){
  switch(l){
   case 'python':
    return `from pathlib import Path
folder = Path(${q})
print([x.name for x in folder.iterdir()])`;

   case 'javascript':
   case 'typescript':
    return `const folder = ${q};
console.log(arkFS.list(folder));`;

   case 'bash':
    return `ls -la ${quote(p)}`;

   case 'sql':
    return `-- SQLite không đọc trực tiếp thư mục ${p}.
-- Hãy nhập dữ liệu vào bảng trước.`;

   default:
    return `/* Thư mục: ${p}.
Runner ${title(l)} phải mount /project/. */`;
  }
 }

 switch(l){

  case 'python':
   if(suffix==='json'){
    return `import json
with open(${q}, encoding="utf-8") as f:
    data = json.load(f)
print(data)`;
   }

   if(suffix==='csv'){
    return `import csv
with open(${q}, newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
print(rows[:5])`;
   }

   return `with open(${q}, encoding="utf-8") as f:
    text = f.read()
print(text)`;

  case 'javascript':
  case 'typescript':
   if(suffix==='json'){
    return `const data = arkFS.readJSON(${q});
console.log(data);`;
   }
   return `const text = arkFS.readText(${q});
console.log(text);`;

  case 'sql':
   return `-- SQLite WASM chưa đọc trực tiếp file dự án.
-- Đường dẫn: ${p}
-- Nhập dữ liệu vào bảng trước.
-- SELECT * FROM ten_bang;`;

  case 'c':
   return `#include <stdio.h>
int main(void) {
    FILE *f = fopen(${q}, "rb");
    if (!f) { perror("open"); return 1; }
    char buf[4096];
    size_t n;
    while ((n=fread(buf,1,sizeof buf,f))>0)
        fwrite(buf,1,n,stdout);
    fclose(f);
    return 0;
}`;

  case 'cpp':
   return `#include <fstream>
#include <iostream>
#include <iterator>
#include <string>
int main() {
    std::ifstream f(${q});
    if (!f) {
        std::cerr << "Cannot open file";
        return 1;
    }
    std::string text(
        (std::istreambuf_iterator<char>(f)), {}
    );
    std::cout << text;
}`;

  case 'java':
   return `import java.nio.file.*;
import java.nio.charset.StandardCharsets;
String text = Files.readString(
    Path.of(${q}),
    StandardCharsets.UTF_8
);
System.out.println(text);
// Đặt trong phương thức hoặc main`;

  case 'go':
   return `data, err := os.ReadFile(${q}) // import "os"
if err != nil { panic(err) }
fmt.Print(string(data)) // import "fmt"`;

  case 'rust':
   return `let text = std::fs::read_to_string(${q})
    .expect("Không đọc được file");
println!("{}", text);`;

  case 'csharp':
   return `string text = System.IO.File.ReadAllText(${q});
System.Console.WriteLine(text);`;

  case 'php':
   return `$text = file_get_contents(${q});
if ($text === false) {
    throw new RuntimeException("Không đọc được file");
}
echo $text;`;

  case 'ruby':
   return `text = File.read(${q}, encoding: 'UTF-8')
puts text`;

  case 'kotlin':
   return `val text = java.io.File(${q})
    .readText(Charsets.UTF_8)
println(text)`;

  case 'swift':
   return `import Foundation
let text = try String(
    contentsOfFile: ${q},
    encoding: .utf8
)
print(text)`;

  case 'bash':
   return `cat ${quote(p)}`;

  case 'lua':
   return `local f = assert(io.open(${q}, 'r'))
local text = f:read('*a')
f:close()
print(text)`;

  case 'rscript':
   return `text <- readLines(
    ${q},
    warn = FALSE,
    encoding = "UTF-8"
)
cat(text, sep = "\\n")`;

  case 'dart':
   return `import 'dart:io';
final text = await File(${q}).readAsString();
print(text);`;

  case 'perl':
   return `open my $fh, '<:encoding(UTF-8)', ${q} or die $!;
local $/;
my $text = <$fh>;
close $fh;
print $text;`;

  case 'elixir':
   return `{:ok, text} = File.read(${q})
IO.puts(text)`;

  case 'haskell':
   return `text <- readFile ${q}
putStr text`;

  case 'scala':
   return `val src = scala.io.Source.fromFile(
    ${q}
)(scala.io.Codec.UTF8)
try println(src.mkString)
finally src.close()`;

  case 'julia':
   return `text = read(${q}, String)
println(text)`;

  case 'html':
   return `<!-- Tham chiếu: ${relative('',path)} -->
<!-- Preview cần URL/blob resolver để truy cập file. -->`;

  case 'css':
   return `/* Đường dẫn: ${relative('',path)}
Chỉ dùng url(...) khi tài nguyên có URL hợp lệ. */`;

  case 'json':
   return JSON.stringify({
    file:relative('',path)
   },null,2);

  case 'yaml':
   return `# Tham chiếu file
file: ${quote(relative('',path))}`;

  case 'xml':
   return `<!-- Tham chiếu file:
${relative('',path)} -->`;

  case 'markdown':
   return `[Mở file](${relative('',path)})`;

  default:
   return `/* ${title(l)}: ${p}.
Cần runner hỗ trợ ngôn ngữ và filesystem /project/. */`;
 }
}

window.ARKPathSnippetsV34=Object.freeze({
 lang,
 title,
 clean,
 full,
 literal,
 code,
 menuLabel
});

})();
