(()=>{'use strict';
const f=document.getElementById('arkUsFrame'),p=document.getElementById('v-user-suite'),app=document.getElementById('app');if(!f||!p||!app)return;
let queued=false;function size(){queued=false;if(p.hidden||app.hidden||f.hidden||!f.getClientRects().length)return;const r=f.getBoundingClientRect(),h=window.visualViewport?.height||innerHeight;f.style.setProperty('--ark-suite-height',Math.max(innerWidth<=900?460:360,Math.floor(h-r.top-14))+'px');}
function schedule(){if(!queued){queued=true;requestAnimationFrame(size);}}
new MutationObserver(schedule).observe(p,{attributes:true,attributeFilter:['hidden','class']});new MutationObserver(schedule).observe(app,{attributes:true,attributeFilter:['hidden']});new MutationObserver(schedule).observe(f,{attributes:true,attributeFilter:['hidden','src','class']});
if(window.ResizeObserver){const o=new ResizeObserver(schedule);const tabs=document.getElementById('arkUsTabs');if(tabs)o.observe(tabs);const header=document.querySelector('header');if(header)o.observe(header);}
window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);f.addEventListener('load',schedule);document.getElementById('arkUsTabs')?.addEventListener('click',schedule);schedule();
})();