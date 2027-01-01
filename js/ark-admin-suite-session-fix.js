(()=>{'use strict';
let embed=false;try{embed=window.parent!==window&&window.frameElement?.id==='arkUsFrame'&&window.parent.location.origin===location.origin&&/^\/admin(?:\.html)?\/?$/.test(window.parent.location.pathname);}catch(_){}
if(!embed)return;
document.documentElement.classList.add('ark-suite-fix');
const nativeFetch=window.fetch.bind(window);let user=null,ready=null;
function warn(msg){const text=msg||'Phiên Admin đã hết hạn. Vui lòng đăng nhập lại tại trang quản trị.';try{if(window.ARKUIV71)window.ARKUIV71.notify(text,'warn');else if(typeof Toast!=='undefined')Toast.notify(text,'warn');else console.warn(text);}catch(_){}return text;}
function refresh(){if(ready)return ready;const before=user?.email||'';ready=nativeFetch('/api/admin/session',{credentials:'same-origin',cache:'no-store'}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok||!d.email){user=null;return null;}user={email:String(d.email),name:String(d.email),picture:''};return user;}).catch(()=>{user=null;return null;}).finally(()=>{ready=null;const after=user?.email||'';if(before&&before!==after)window.dispatchEvent(new Event('ark:admin-suite-identity'));});return ready;}
window.ARKSuiteSession=Object.freeze({get user(){return user;},refresh,warn,async expired(){user=null;await refresh();if(!user)warn();}});
window.fetch=async function(input,init){const req=new Request(input instanceof Request?input:new URL(String(input),location.href),init);const url=new URL(req.url);
if(url.origin!==location.origin||url.pathname!=='/api/generate'||req.method!=='POST')return nativeFetch(input,init);
if(!await refresh())return new Response(JSON.stringify({error:warn()}),{status:401,headers:{'Content-Type':'application/json'}});
const headers=new Headers(req.headers);headers.delete('x-google-id');headers.set('x-ark-admin-suite','1');const result=await nativeFetch(new Request(req,{headers,credentials:'same-origin'}));if(result.status===401){user=null;warn();}return result;};
refresh().then(()=>{try{if(typeof renderAcct==='function')renderAcct();}catch(_){} });
})();