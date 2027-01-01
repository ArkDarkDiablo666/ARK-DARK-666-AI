/* ARK_LANGUAGE_ACTIONS_V37: UI labels describe actual operations; never run code implicitly. */
(() => {
'use strict';
if (window.ARKLanguageActionsV37) return;
const $ = id => document.getElementById(id);
const pretty = {
 python:'Python',javascript:'JavaScript',typescript:'TypeScript',html:'HTML',css:'CSS',json:'JSON',
 c:'C',cpp:'C++',java:'Java',go:'Go',rust:'Rust',csharp:'C#',php:'PHP',ruby:'Ruby',
 kotlin:'Kotlin',swift:'Swift',bash:'Bash',lua:'Lua',rscript:'R',sqlite3:'SQL',sql:'SQL',
 dart:'Dart',perl:'Perl',elixir:'Elixir',haskell:'Haskell',scala:'Scala',julia:'Julia',
 markdown:'Markdown',yaml:'YAML',xml:'XML',text:'Văn bản'
};
const extensions = {
 python:'.py',javascript:'.js',typescript:'.ts',html:'.html',css:'.css',json:'.json',
 c:'.c',cpp:'.cpp',java:'.java',go:'.go',rust:'.rs',csharp:'.cs',php:'.php',ruby:'.rb',
 kotlin:'.kt',swift:'.swift',bash:'.sh',lua:'.lua',rscript:'.r',sqlite3:'.sql',
 dart:'.dart',perl:'.pl',elixir:'.exs',haskell:'.hs',scala:'.scala',julia:'.jl',
 markdown:'.md',yaml:'.yaml',xml:'.xml'
};
const special = {
 html:{run:'▶ Xem trước HTML',check:'Thông tin HTML',help:'HTML: bundle tài nguyên nội bộ CSS, JS/TS và xem trước trong iframe cách ly.',stdin:false},
 json:{run:'▶ Kiểm tra JSON',check:'Kiểm tra JSON',help:'JSON: phân tích cú pháp, không thực thi chương trình.',stdin:false},
 css:{run:'▶ Thông tin CSS',check:'Thông tin CSS',help:'CSS: thao tác hiện tại chỉ hiển thị thông tin; chưa có trình kiểm tra CSS.',stdin:false},
 markdown:{run:'▶ Thông tin Markdown',check:'Thông tin Markdown',help:'Markdown: chưa có trình xem trước hoặc kiểm tra độc lập trong Notebook.',stdin:false},
 yaml:{run:'▶ Thông tin YAML',check:'Thông tin YAML',help:'YAML: chưa tích hợp parser/linter trong Notebook.',stdin:false},
 xml:{run:'▶ Kiểm tra XML',check:'Kiểm tra XML',help:'XML: kiểm tra cú pháp bằng DOMParser, không chạy chương trình.',stdin:false}
};
const local = new Set(['python','javascript','typescript','sqlite3']);
let lastKey='';
const setLabel = (id,label,title) => { const el=$(id); if(!el)return; if(el.textContent!==label)el.textContent=label; if(title&&el.title!==title)el.title=title; };
function sync() {
 const root=$('arkNotebookV2'),sel=$('nbLang');if(!root||!sel||!sel.value)return;
 const lang=sel.value.toLowerCase(),kit=window.ARKProjectRuntimeV94,name=kit?.labels(lang)||pretty[lang]||lang.toUpperCase(),ext=extensions[lang]||(lang==='csharp.net'?'.cs':Object.entries(kit?.extra||{}).find(x=>x[1]===lang)?.[0]?'.'+Object.entries(kit.extra).find(x=>x[1]===lang)[0]:'.txt');
 const cell=String($('nbDocName')?.textContent||'').startsWith('Cell ');
 const creation=$('nbNewFileLang98')?.value||'';
 const key=[lang,creation,cell,$('nbDocName')?.textContent,root.classList.contains('ark-v14-compiler-open')].join('|');
 if(key===lastKey)return;
 lastKey=key;
 const spec=special[lang];
 const run=spec?.run||(lang==='sqlite3'?'▶ Chạy truy vấn SQL':`▶ Chạy ${name}`);
 const check=spec?.check||(lang==='sqlite3'?'Kiểm tra SQL':`Kiểm tra ${name}`);
 const ai=$('ark32AiBar');
 const ask=ai?.querySelector('button:not(#ark32AiToggle)');
 if(ask)ask.textContent=`✦ Gợi ý ${name}`;
 const toggle=$('ark32AiToggle');if(toggle)toggle.title=`Bật/tắt AI gợi ý cho ${name}`;
 setLabel('arkLocalCompilerBtn',`▶ Chạy bằng WASM ${name}`,`Chạy file bằng runtime WASM ẩn và trả kết quả dưới code. Việc chạy ${name} phụ thuộc runtime được cài.`);
 setLabel('nbRun',run,`Thao tác với ${name} của mục đang mở`);
 setLabel('nbCheck',check,`Kiểm tra mục ${name} đang mở (chỉ khi runtime hỗ trợ)`);
 setLabel('nbStop',`■ Dừng ${name}`,'Dừng tác vụ đang thực thi');
 setLabel('nbRunAll','▶ Chạy mọi cell','Chạy lần lượt tất cả cell, có thể chứa nhiều ngôn ngữ');
 setLabel('nbNewFile','+ File',creation?'Tạo file '+(kit?.labels(creation)||pretty[creation]||creation)+'; không đổi ngôn ngữ editor':'Tạo file theo phần mở rộng, không đổi ngôn ngữ editor');
 setLabel('nbNewFolder','+ Thư mục','Tạo thư mục cho dự án, dùng chung giữa các ngôn ngữ');
 setLabel('nbAddCell',`+ Cell ${name}`,`Tạo cell mới theo ngôn ngữ ${name}`);
 setLabel('nbSave',cell?'Lưu cell':`Lưu ${ext}`,'Lưu thay đổi của dự án vào trình duyệt');
 setLabel('nbDownloadFile',cell?'↓ Chọn file để tải':`↓ File ${ext}`,'Tải riêng file đã chọn; không tải được cell bằng nút này');
 setLabel('nbRemove',cell?'Xóa cell':'Xóa file','Xóa mục đang chọn sau khi xác nhận');
 setLabel('nbUpload','↑ Tải file','Tải file vào dự án; hỗ trợ mọi định dạng được phép');
 setLabel('nbUploadDir','↑ Tải thư mục','Tải thư mục vào dự án');
 setLabel('nbExportProject','↓ ZIP dự án','Xuất tất cả file và cell trong dự án');
 setLabel('nbExportIpynb','↓ .ipynb','Xuất Notebook; các cell có thể chứa nhiều ngôn ngữ');
 const stdin=local.has(lang)||(!spec&&lang!=='text');
 root.dataset.arkLangNoStdin=stdin?'0':'1';
 if($('nbStdin'))$('nbStdin').placeholder=stdin?`Dữ liệu stdin cho ${name} (nếu chương trình có đọc)`:'Không sử dụng stdin ở chế độ này';
 let info=$('arkLangCapabilitiesV37');
 if(!info){info=document.createElement('p');info.id='arkLangCapabilitiesV37';info.setAttribute('role','status');info.setAttribute('aria-live','polite');root.querySelector('.nb-docbar')?.after(info);}
 let help;
 if(spec)help=spec.help;
 else if(local.has(lang))help=`${name}: runtime cục bộ trong trình duyệt; mã sử dụng module/gói ngoài có thể cần runtime tương ứng.`;
 else if(lang==='text')help='Tệp văn bản: có thể chỉnh sửa, lưu và tải xuống; chưa có bộ chạy mã.';
 else help=`${name}: cần runtime ${name} được cấu hình ở máy chủ hoặc bộ biên dịch phù hợp. Không tự nhận đã hỗ trợ.`;
 if(info&&info.textContent!==help)info.textContent=help;
}
function boot(){
 const root=$('arkNotebookV2'),lang=$('nbLang');if(!root||!lang)return false;
 const header=$('nbDocName'),tree=$('nbCells');
 lang.addEventListener('change',()=>{lastKey='';queueMicrotask(sync);setTimeout(sync,50);});
 $('nbNewFileLang98')?.addEventListener('change',()=>{lastKey='';sync();});
 document.addEventListener('ark-nb-language-changed',()=>{lastKey='';sync();});
 $('nbProject')?.addEventListener('change',()=>{lastKey='';setTimeout(sync,0);});
 root.addEventListener('click',e=>{if(e.target.closest('#nbTree,#nbCells,#nbProject,#nbNewFile,#nbAddCell,#arkNbTreeV11'))setTimeout(()=>{lastKey='';sync();},0);});
 // Programmatic file/cell selection changes the heading without dispatching 'change'.
 const obs=new MutationObserver(()=>{lastKey='';sync();});
 if(header)obs.observe(header,{childList:true,characterData:true,subtree:true});
 // Compiler switch must not leave stale buttons or status in the Notebook.
 obs.observe(root,{attributes:true,attributeFilter:['class']});
 window.addEventListener('focus',sync);window.addEventListener('pageshow',sync);
 window.ARKLanguageActionsV37=Object.freeze({sync,version:'V37'});
 sync();return true;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if(!boot())setTimeout(boot,300)},{once:true});
else if(!boot())setTimeout(boot,300);
})();
