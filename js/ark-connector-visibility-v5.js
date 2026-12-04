(() => {
  'use strict';
  // Vùng Agent riêng (ark-connector-v11) cần đồng bộ với danh mục public.
  const $=id=>document.getElementById(id);
  const mode=new URLSearchParams(location.search).get('embed');
  if(mode==='admin')return; // Admin có giao diện quyền quản trị riêng.
  let refreshing=false;
  function allowed(){
    const api=window.ARKConnector;
    if(!api || api.admin)return [];
    return (Array.isArray(api.platforms)?api.platforms:[]).filter(p=>p&&p.enabled===true&&!p.hidden);
  }
  function sync(){
    const f=$('filter');
    if(f){
      const opt=f.querySelector('option[value="hidden"]');
      if(opt)opt.remove(); // Không chỉ set hidden, phải remove để tránh option được giữ lại.
      if(f.value==='hidden') {f.value='';f.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    const section=$('arkUniversalActions');if(!section)return;
    const names=new Set(allowed().map(p=>String(p.id).toLowerCase()));
    // Nếu không có provider được phép, toàn bộ khu vực Agent phải biến mất.
    if(!names.size){section.hidden=true;section.style.display='none';return;}
    const providerSelect=section.querySelector('select');
    if(!providerSelect){section.hidden=true;section.style.display='none';return;}
    for(const op of [...providerSelect.options]){
      if(!names.has(String(op.value).toLowerCase()))op.remove();
    }
    if(!providerSelect.options.length){section.hidden=true;section.style.display='none';return;}
    if(!names.has(String(providerSelect.value).toLowerCase()))providerSelect.selectedIndex=0;
    section.hidden=false;section.style.removeProperty('display');
  }
  function deferSync(){if(refreshing)return;refreshing=true;requestAnimationFrame(()=>{refreshing=false;sync();});}
  window.addEventListener('ark:catalog',deferSync);
  document.addEventListener('DOMContentLoaded',()=>{
    deferSync();const section=$('arkUniversalActions');
    if(section)new MutationObserver(deferSync).observe(section,{subtree:true,childList:true});
    setTimeout(deferSync,400);setTimeout(deferSync,1600);
  });
  // Cấm thao tác trong vùng Agent khi provider không còn trong danh mục cho phép.
  document.addEventListener('click',e=>{
    const section=$('arkUniversalActions');if(!section||!section.contains(e.target))return;
    if(!e.target.closest('button'))return;
    const providers=allowed();
    const choices=[...section.querySelectorAll('select')];
    const selected=choices.find(s=>providers.some(p=>String(p.id)===String(s.value)));
    if(!selected||!providers.some(p=>p.id===selected.value)){
      e.preventDefault();e.stopImmediatePropagation();
      window.ARKConnNotify?.('Nền tảng này không còn khả dụng.','warn');
    }
  },true);
})();
// ARK_CONNECTIONS_V59_ARRAY
