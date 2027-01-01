/* ARK V87 shared task lifecycle: scoped locks, cooperative cancellation, bounded read retry. */
(()=>{'use strict';if(window.ARKTaskV87)return;
const tasks=new Map();let seq=0;
const cancelled=()=>Object.assign(Error('Đã hủy thao tác.'),{arkCancelled:true});
function check(signal){if(signal?.aborted)throw signal.reason||cancelled();}
async function run(key,fn,{timeout=0,cancellable=false,onState=()=>{}}={}){
 if(tasks.has(key))throw Error('Tác vụ này đang chạy.');const ctl=new AbortController(),task={id:++seq,ctl,cancellable};tasks.set(key,task);
 let timer;try{onState(true,task.id);if(timeout>0)timer=setTimeout(()=>ctl.abort(Error('Tác vụ quá thời gian. Hãy thử lại.')),timeout);return await fn(ctl.signal,task.id);}finally{clearTimeout(timer);if(tasks.get(key)===task){tasks.delete(key);onState(false,task.id);}}
}
function stop(key){const task=tasks.get(key);if(!task||!task.cancellable)return false;task.ctl.abort(cancelled());return true;}
function invalidate(){for(const task of tasks.values())task.ctl.abort(cancelled());}
async function readRetry(fn,signal){check(signal);try{return await fn();}catch(e){check(signal);if(!(e?.retryable===true))throw e;await new Promise((resolve,reject)=>{const stop=()=>{clearTimeout(t);reject(signal.reason||cancelled());};const t=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},350);signal?.addEventListener('abort',stop,{once:true});});check(signal);return fn();}}
window.ARKTaskV87=Object.freeze({run,stop,invalidate,check,readRetry,busy:key=>tasks.has(key)});
})();
