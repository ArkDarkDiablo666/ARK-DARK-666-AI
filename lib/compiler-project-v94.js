/* Project compiler transport. No code execution in Pages. */
const aliases={cpp:['c++','cpp','g++','gcc-cpp'],csharp:['csharp','c#','cs','mono'],'csharp.net':['csharp.net','dotnet','c# (.net)'],typescript:['typescript','ts'],javascript:['javascript','node','nodejs','node-js','js'],rscript:['rscript','r'],sqlite3:['sqlite3','sql','sqlite'],powershell:['powershell','pwsh'],'fsharp.net':['fsharp.net','fsharp','f#'],bash:['bash','sh'],python:['python','python3'],nasm:['nasm','asm']};
export const languageList=['python','javascript','typescript','c','cpp','csharp','csharp.net','java','go','rust','php','ruby','kotlin','swift','bash','lua','rscript','sqlite3','dart','perl','elixir','haskell','scala','julia','powershell','fortran','fsharp.net','fsi','basic.net','zig','nim','crystal','d','clojure','erlang','ocaml','pascal','cobol','groovy','nasm','nasm64','lisp','racket','prolog','raku','awk','octave','vlang','coffeescript','llvm_ir'];
export function selectRuntime(language,installed,version=''){const names=aliases[language]||[language];const choices=installed.filter(r=>names.includes(r.language)||r.aliases?.some(x=>names.includes(x)));return version?choices.find(x=>x.version===version)||null:choices.sort((a,b)=>b.version.localeCompare(a.version,undefined,{numeric:true}))[0]||null;}
export function validPath(p){return typeof p==='string'&&p.length>0&&p.length<=400&&!p.startsWith('/')&&!/[\\\x00-\x1f:"<>|?*]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!x.startsWith('-')&&!/^(?:\.env(?:\.|$)|\.dev\.vars(?:\.|$)|\.git$|\.ssh$|node_modules$)/i.test(x))&&!/\.(?:pem|key|p12|pfx)$/i.test(p);}
const b64=s=>{const a=new TextEncoder().encode(s);let t='';for(let i=0;i<a.length;i+=32768)t+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(t)};
export function prepareFiles(language,files,main,projectMode=false){if(!Array.isArray(files)||!files.length||files.length>150||!validPath(main)||!files.every(f=>f&&validPath(f.name)&&typeof f.content==='string'&&[undefined,'utf8','base64'].includes(f.encoding))||!files.some(f=>f.name===main&&f.encoding!=='base64'))throw Error('Danh sách file hoặc entrypoint không hợp lệ');
 const unique=new Set(files.map(f=>f.name));if(unique.size!==files.length)throw Error('Trùng đường dẫn file');for(const f of files){let p=f.name;while(p.includes('/')){p=p.slice(0,p.lastIndexOf('/'));if(unique.has(p))throw Error('Đường dẫn vừa là file vừa là thư mục: '+p);}}
 const first=files.find(f=>f.name===main),rest=files.filter(f=>f!==first),ordered=[first,...rest];
 const asData=f=>f.encoding==='base64'?{name:f.name,content:f.content,encoding:'base64'}:{name:f.name,content:b64(f.content),encoding:'base64'};
 // Piston passes UTF-8 file names to compile scripts; support files must NOT be accidentally renamed into source units.
 if(language==='c'||language==='cpp'||language==='c++'){
  const ext=language==='c'?/\.c$/:/\.(?:cpp|cc|cxx|c\+\+|C)$/;if(!ext.test(main))throw Error('Entrypoint không đúng ngôn ngữ C/C++.');
  const units=projectMode?ordered.filter(f=>f.encoding!=='base64'&&ext.test(f.name)):[first];
  // Root wrappers let Piston GCC (which compiles root glob) compile nested source files, preserving relative includes.
  const compile=units.map((f,i)=>{if(!f.name.includes('/'))return {name:f.name,content:f.content,encoding:'utf8'};const name='__ark94_unit_'+i+(language==='c'?'.c':'.cpp');if(unique.has(name)||unique.has(name+(language==='c'?'.c':'.cpp')))throw Error('Tên file trùng wrapper nội bộ');return {name,content:'#include '+JSON.stringify(f.name)+'\n',encoding:'utf8'}});
  // Do not leave unused root translation units in the GCC wildcard directory.
  const compiledNames=new Set(compile.map(f=>f.name));
  return [...compile,...ordered.filter(f=>!compiledNames.has(f.name)&&(!ext.test(f.name)||f.name.includes('/'))).map(asData)];
 }
 if(language==='csharp'||language==='csharp.net'){
  if(!/\.cs$/i.test(main))throw Error('Chọn entrypoint .cs');
  const units=projectMode?ordered.filter(f=>f.encoding!=='base64'&&/\.cs$/i.test(f.name)):[first];const names=new Set();const source=units.map(f=>{const name=f.name.split('/').pop();if(names.has(name))throw Error('C# có tên file trùng giữa các thư mục; hãy đổi tên.');names.add(name);if(f.name!==name&&unique.has(name))throw Error('Trùng đường dẫn C# ở thư mục gốc');return {name,content:f.content,encoding:'utf8'}});return [...source,...ordered.filter(f=>!names.has(f.name)).map(asData)];
 }
 // Compiled runtimes receive only source files for that language; other files remain at their original paths.
 const types={java:/\.java$/i,go:/\.go$/i,rust:/\.rs$/i,kotlin:/\.kt$/i,swift:/\.swift$/i,fortran:/\.(?:f|f90|f95|f03)$/i,scala:/\.scala$/i};const type=types[language];
 return ordered.map((f,i)=>i===0||(projectMode&&type&&f.encoding!=='base64'&&type.test(f.name)&&language!=='rust')?{name:f.name,content:f.content,encoding:'utf8'}:asData(f));
}
