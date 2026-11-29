(()=>{'use strict';const $=id=>document.getElementById(id);const platformBox=$('platforms');if(!platformBox||$('arkAppChooser'))return;
const el=document.createElement('section');el.id='arkAppChooser';
el.innerHTML='<h2>Danh mục kết nối ứng dụng</h2><p>Chọn ứng dụng để xem chi tiết. Kết nối thực tế vẫn cần OAuth và adapter backend.</p><div class="ark-app-tools"><input id="arkAppQuery" type="search" placeholder="Tìm ứng dụng…" aria-label="Tìm ứng dụng"><select id="arkAppCategory" aria-label="Nhóm ứng dụng"><option value="">Tất cả nhóm</option></select><button type="button" id="arkAppAdd" class="ark-add" hidden>+ Thêm nền tảng (Admin)</button></div><div class="ark-app-grid" id="arkAppGrid"></div><p id="arkAppCount" aria-live="polite"></p>';
platformBox.before(el);$('arkAppAdd').onclick=()=>$('newPlatform')?.click();
const low=x=>String(x??'').toLocaleLowerCase('vi');
function render(){const api=window.ARKConnector;if(!api)return;const admin=!!api.admin;
const list=(api.platforms||[]).filter(p=>p&&!p.hidden&&(admin||p.enabled));$('arkAppAdd').hidden=!admin;
const group=$('arkAppCategory'),prev=group.value,groups=[...new Set(list.map(p=>String(p.category||'Khác')))].sort((a,b)=>a.localeCompare(b,'vi'));
group.replaceChildren(new Option('Tất cả nhóm',''),...groups.map(g=>new Option(g,g)));group.value=groups.includes(prev)?prev:'';
const q=low($('arkAppQuery').value.trim()),items=list.filter(p=>(!group.value||String(p.category||'Khác')===group.value)&&(!q||low([p.name,p.id,p.category,p.description].join(' ')).includes(q)));
$('arkAppCount').textContent=items.length+' / '+list.length+' ứng dụng';const grid=$('arkAppGrid');grid.replaceChildren();
if(!items.length){grid.textContent='Chưa có nền tảng phù hợp hoặc chưa được Admin bật.';return;}
for(const p of items){const btn=document.createElement('button');btn.type='button';btn.className='ark-app';const logo=document.createElement('span');logo.className='ark-app-logo';logo.textContent=String(p.name||'?').slice(0,1).toUpperCase();
const body=document.createElement('span'),title=document.createElement('span'),status=document.createElement('small');title.className='ark-app-name';title.textContent=p.name||p.id;status.className='ark-app-state'+(p.connected?' connected':'');status.textContent=p.connected?'Đã kết nối':!p.enabled?'Admin chưa bật':!p.supported?'Thiếu adapter':!p.configured?'Chưa cấu hình OAuth':'Sẵn sàng kết nối';body.append(title,status);btn.append(logo,body);
btn.onclick=()=>{const search=$('search');if(search){search.value=p.name||p.id;search.dispatchEvent(new Event('input',{bubbles:true}))}for(const id of ['category','filter']){const s=$(id);if(s){s.value='';s.dispatchEvent(new Event('change',{bubbles:true}))}}setTimeout(()=>platformBox.scrollIntoView({block:'start',behavior:'smooth'}),180)};grid.append(btn)}}
let tm;const update=()=>{clearTimeout(tm);tm=setTimeout(render,80)};$('arkAppQuery').addEventListener('input',update);$('arkAppCategory').addEventListener('change',update);window.addEventListener('ark:catalog',update);setTimeout(render,500);
})();