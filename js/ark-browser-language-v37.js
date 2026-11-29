/* ARK_BROWSER_LANGUAGE_ACTIONS_V37: executable actions follow active runtime + manifest. */
(() => {
'use strict';
if(window.ARKBrowserLanguageActionsV37)return;
const $ = id => document.getElementById(id);
const spec={
 python:{name:'Python',ext:'.py',run:'▶ Chạy Python',check:'Kiểm tra cú pháp Python',engine:'python',stdin:true},
 javascript:{name:'JavaScript',ext:'.js',run:'▶ Chạy JavaScript',check:'Kiểm tra JavaScript',engine:'javascript',stdin:false},
 typescript:{name:'TypeScript',ext:'.ts',run:'▶ Chạy TypeScript',check:'Biên dịch TypeScript',engine:'javascript',stdin:false},
 sql:{name:'SQL',ext:'.sql',run:'▶ Chạy truy vấn SQL',check:'Kiểm tra SQL',engine:'sql',stdin:false},
 c:{name:'C',ext:'.c',run:'▶ Biên dịch & chạy C',check:'Biên dịch thử C',engine:'wasmoj',stdin:true},
 cpp:{name:'C++',ext:'.cpp',run:'▶ Biên dịch & chạy C++',check:'Biên dịch thử C++',engine:'wasmoj',stdin:true},
 rust:{name:'Rust',ext:'.rs',run:'▶ Biên dịch & chạy Rust',check:'Biên dịch thử Rust',engine:'wasmoj',stdin:true},
 go:{name:'Go',ext:'.go',run:'▶ Biên dịch & chạy Go',check:'Biên dịch thử Go',engine:'wasmoj',stdin:true},
 java:{name:'Java',ext:'.java',run:'▶ Biên dịch & chạy Java',check:'Biên dịch thử Java',engine:'wasmoj',stdin:true}
};
const extensionMap={py:'python',js:'javascript',mjs:'javascript',cjs:'javascript',jsx:'javascript',ts:'typescript',tsx:'typescript',sql:'sql',c:'c',cpp:'cpp',cc:'cpp',cxx:'cpp',rs:'rust',go:'go',java:'java'};
let lastKey='';
function lang(){const raw=$('v9Language')?.value;if(raw&&raw!=='auto')return raw;const file=$('v9Current')?.textContent||'';const ext=file.split('/').pop().split('.').pop().toLowerCase();return extensionMap[ext]||'javascript';}
function change(id,label,title){const b=$(id);if(!b)return;if(b.textContent!==label)b.textContent=label;if(title&&b.title!==title)b.title=title;}
function sync(){
 if(!$('v9Language'))return;
 const key=lang(),p=spec[key],sel=$('v9Language'),caption=$('v9Current')?.textContent||'';
 if(!p)return;
 const caps=$('v9Caps'),loaded=!!caps&&(!caps.textContent.includes('Đang kiểm tra'));
 const cap=caps?.querySelectorAll('.cap')||[];
 const engineIndex={javascript:0,python:1,sql:2,wasmoj:3};
 const block=cap[engineIndex[p.engine]];
 // No inference that missing assets exist: provider capability panel is authoritative.
 const unavailable=loaded&&!!block?.classList.contains('off');
 const mismatch=sel.value!=='auto'&&extensionMap[caption.split('/').pop().split('.').pop().toLowerCase()]!==key;
 const message=unavailable
  ? `${p.name}: chưa có engine ${p.engine} được đóng gói; không thể biên dịch/chạy tại trình duyệt này.`
  : `${p.name}: nút Chạy/Kiểm tra dùng ${p.engine}${p.engine==='wasmoj'?' (yêu cầu WASM-OJ và COOP/COEP)':''}.${mismatch?' File đang mở có phần mở rộng khác ngôn ngữ đã chọn.':''}`;
 const stateKey=[key,caption,unavailable,mismatch].join('|');
 if(stateKey===lastKey)return;
 lastKey=stateKey;
 const ai=$('ark32AiBar');
 const ask=ai?.querySelector('button:not(#ark32AiToggle)');
 if(ask)ask.textContent=`✦ Gợi ý ${p.name} (Ctrl+Space)`;
 const toggle=$('ark32AiToggle');if(toggle)toggle.title=`Bật/tắt AI gợi ý ${p.name}`;
 change('v9Run',p.run,message);
 change('v9Check',p.check,message);
 change('v9Stop','■ Dừng '+p.name,'Dừng tác vụ hiện tại (WASM có thể không thể ngắt tức thì)');
 change('v9New','+ File '+p.ext,`Tạo file mới với phần mở rộng ${p.ext}`);
 change('v9NewDir','+ Thư mục','Tạo thư mục dự án, dùng chung cho mọi ngôn ngữ');
 change('v9Save','Lưu '+p.ext,'Lưu thay đổi trong phiên; xuất ZIP để tải về máy');
 change('v9Import','↑ Tải file','Nhập file thuộc bất kỳ ngôn ngữ phù hợp');
 change('v9ImportFolder','↑ Tải thư mục','Nhập thư mục dự án');
 change('v9Export','↓ ZIP dự án','Xuất tất cả file trong phiên Browser Compiler');
 change('v9Reset','Làm mới phiên','Xóa file phiên Browser Compiler sau khi xác nhận');
 const field=$('v9Stdin'),label=field?.closest('label');if(label)label.hidden=!p.stdin;
 if(field)field.placeholder=`Dữ liệu nhập cho ${p.name}`;
 let info=$('v9LangCapabilitiesV37');
 if(!info){info=document.createElement('div');info.id='v9LangCapabilitiesV37';info.setAttribute('role','status');info.setAttribute('aria-live','polite');$('v9Language')?.closest('.editorHead')?.after(info);}
 if(info&&info.textContent!==message)info.textContent=message;
 const run=$('v9Run'),check=$('v9Check');
 if(run)run.disabled=unavailable;
 if(check)check.disabled=unavailable;
}
function boot(){
 const el=$('v9Language');if(!el)return false;
 const obs=new MutationObserver(()=>{lastKey='';sync();});
 for(const id of ['v9Current','v9Caps']){const e=$(id);if(e)obs.observe(e,{childList:true,subtree:true,attributes:id==='v9Caps',attributeFilter:id==='v9Caps'?['class']:undefined});}
 el.addEventListener('change',()=>{lastKey='';sync();});
 window.addEventListener('pageshow',sync);
 window.ARKBrowserLanguageActionsV37=Object.freeze({sync,language:lang,version:'V37'});
 sync();return true;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
