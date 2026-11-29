// ARK_APP_NATIVE_V4
(()=>{'use strict';
const p=new URLSearchParams(location.hash.slice(1)),role=p.get('role'),state=p.get('state'),encodedKey=p.get('key');
// Remove temporary key from address bar/history as soon as possible.
history.replaceState(null,'',location.pathname);
const status=document.getElementById('status'),login=document.getElementById('login'),back=document.getElementById('return');
const fail=s=>{status.textContent=s;login.disabled=false;};
const enc=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
if(!['user','admin'].includes(role)||!state||!(/^[A-Za-z0-9_-]{32}$/.test(state))||!encodedKey||!(/^[A-Za-z0-9_-]{43}$/.test(encodedKey))||!crypto.subtle){status.textContent='Phiên không hợp lệ. Hãy mở lại đăng nhập từ app.';return;}
let key;try{key=dec(encodedKey);if(key.length!==32)throw Error();}catch{status.textContent='Phiên không hợp lệ.';return;}
let client=null,busy=false,done=false;const started=Date.now();
document.getElementById('role').textContent=role==='admin'?'ARK AI Admin':'ARK AI User';
const init=()=>{if(done||client)return;if(!window.google?.accounts?.oauth2){if(Date.now()-started<20000)setTimeout(init,250);else status.textContent='Không tải được Google Sign-In. Hãy thử lại từ app.';return;}
client=google.accounts.oauth2.initTokenClient({client_id:document.body.dataset.client,scope:'openid email profile',callback:async r=>{busy=false;if(r.error||!r.access_token){fail('Đăng nhập chưa thành công.');return;}if(Date.now()-started>300000){fail('Phiên đã hết hạn. Hãy quay lại app.');return;}try{const k=await crypto.subtle.importKey('raw',key,{name:'AES-GCM'},false,['encrypt']);const iv=crypto.getRandomValues(new Uint8Array(12));const payload=new TextEncoder().encode(JSON.stringify({token:r.access_token,expiresIn:Math.min(3600,Math.floor(Number(r.expires_in)||3600))}));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(role+':'+state),tagLength:128},k,payload);payload.fill(0);key.fill(0);r.access_token='';done=true;login.hidden=true;back.hidden=false;const target='arkai-'+role+'://auth/complete?state='+state+'&iv='+enc(iv)+'&data='+enc(data);back.addEventListener('click',()=>location.assign(target));status.textContent='Đã xác thực Google. Nhấn Quay lại ứng dụng để hoàn tất.';}catch{fail('Không thể chuẩn bị phiên. Hãy thử lại từ app.');}},error_callback:()=>{busy=false;fail('Cửa sổ Google chưa hoàn tất.');}});login.disabled=false;status.textContent='Chọn tài khoản Google của bạn.';};
login.addEventListener('click',()=>{if(!client||busy||done)return;busy=true;login.disabled=true;try{client.requestAccessToken({prompt:'select_account'});}catch{busy=false;fail('Không mở được Google Sign-In.');}});init();
})();
