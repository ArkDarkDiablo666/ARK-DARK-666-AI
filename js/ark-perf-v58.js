// ARK_PERF_V58 — lazy Rust WASM, never affects auth/network calls.
(()=>{'use strict';if(window.ARKPerfV58)return;
const table=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0;}
function js(a){let c=0xffffffff;for(let i=0;i<a.length;i++)c=table[(c^a[i])&255]^(c>>>8);return (c^0xffffffff)>>>0;}
let wasm=null,loading=null,status='not-requested',calls=0,wasmCalls=0,jsCalls=0,bench=null;
const slow=[];let observer;
try{observer=new PerformanceObserver(l=>{for(const e of l.getEntries()){slow.push(Math.round(e.duration));if(slow.length>100)slow.shift();}});observer.observe({type:'longtask',buffered:true});}catch(_){}
function rust(a){const x=wasm,cap=x.scratch_cap(),ptr=x.scratch_ptr();let c=0xffffffff;
 for(let i=0;i<a.length;i+=cap){const part=a.subarray(i,Math.min(i+cap,a.length));new Uint8Array(x.memory.buffer,ptr,part.length).set(part);c=x.crc32_update(c,part.length)>>>0;}return(c^0xffffffff)>>>0;}
async function warm(){if(loading)return loading;if(status!=='not-requested')return status;status='loading';
 loading=(async()=>{try{const r=await fetch('/wasm/ark-perf-v58.wasm',{credentials:'same-origin'});if(!r.ok)throw Error('HTTP '+r.status);
 const m=await WebAssembly.instantiate(await r.arrayBuffer(),{});wasm=m.instance.exports;
 const cap=wasm.scratch_cap(),ptr=wasm.scratch_ptr();if(cap!==1048576||ptr<0||ptr+cap>wasm.memory.buffer.byteLength)throw Error('WASM ABI');
 const text=new TextEncoder().encode('123456789');if(rust(text)!==0xcbf43926||rust(new Uint8Array(0))!==0)throw Error('CRC vector');
 const data=new Uint8Array(1048576+19);for(let i=0;i<data.length;i++)data[i]=(i*31+i>>>7)&255;
 if(rust(data)!==js(data))throw Error('CRC multi-chunk');
 // Include copying JS -> WASM, compare against optimized JS. Never switch on a loss.
 js(data);rust(data);const times=(fn)=>{const a=[];for(let j=0;j<3;j++){let t=performance.now();fn(data);a.push(performance.now()-t);}return a.sort((x,y)=>x-y)[1];};
 const j=times(js),w=times(rust);bench={jsMs:j,wasmMs:w};status=w<j*.9?'wasm-ready':'js-faster';if(status!=='wasm-ready')wasm=null;
 }catch(e){status='js-fallback';wasm=null;}return status;})();return loading;}
function crc32(a,original){calls++;if(!(a instanceof Uint8Array))return original(a);
 if(a.length>=262144&&status==='not-requested'){if('requestIdleCallback'in window)requestIdleCallback(()=>warm(),{timeout:2000});else setTimeout(warm,0);status='queued';}
 if(status==='wasm-ready'&&a.length>=1048576){try{const v=rust(a);wasmCalls++;return v;}catch(_){wasm=null;status='js-fallback';}}
 jsCalls++;return js(a);}
 // Reset the queued state only when scheduled callback actually starts.
 const start=warm;warm=function(){if(status==='queued')status='not-requested';return start();};
 function inspect(){const n=performance.getEntriesByType('navigation')[0];const rs=performance.getEntriesByType('resource');return {version:'V58',engine:status,crcCalls:calls,wasmCalls,jsCalls,benchmark:bench,domContentLoadedMs:n?Math.round(n.domContentLoadedEventEnd):null,loadMs:n?Math.round(n.loadEventEnd):null,longTasks:slow.length,longTaskTotalMs:slow.reduce((a,b)=>a+b,0),scripts:document.scripts.length,styles:document.querySelectorAll('link[rel=stylesheet]').length,resources:rs.length,slowResources:rs.slice().sort((a,b)=>b.duration-a.duration).slice(0,8).map(e=>({file:new URL(e.name,location.href).pathname.split('/').pop(),ms:Math.round(e.duration)}))};}
 window.ARKPerfV58=Object.freeze({crc32,warm,inspect,benchmark:()=>bench});
})();