/* ARK_AGENT_MESH_V1: reusable bounded scheduler. No agent is run unless a call site opts in. */
export const AGENT_ROLES={code:['architect','implementer','test-reviewer'],image:['prompt','composition','quality'],video:['storyboard','continuity','quality'],review:['syntax','security','regression'],research:['retriever','factchecker','writer']};
export async function runMesh({task,jobs,invoke,concurrency=2,maxTokens=2500,deadlineMs=18000}){
 if(typeof invoke!=='function'||!AGENT_ROLES[task])throw Error('Mesh không hợp lệ');
 const arr=(Array.isArray(jobs)?jobs:[]).filter(x=>x&&AGENT_ROLES[task].includes(x.role)).slice(0,3);
 const limit=Math.max(1,Math.min(3,Number(concurrency)||2)),per=Math.max(200,Math.min(1200,Math.floor(maxTokens/Math.max(1,arr.length))));
 let index=0;const cutoff=Date.now()+Math.max(1000,Math.min(60000,deadlineMs)),result=Array(arr.length);
 async function worker(){while(index<arr.length){const n=index++,j=arr[n];try{const remaining=cutoff-Date.now();if(remaining<600)throw Error('Hết thời gian');const r=await invoke({role:j.role,input:String(j.input||'').slice(0,6000),maxTokens:per,deadlineMs:remaining});result[n]={role:j.role,ok:true,text:String(r?.text||'').slice(0,7000),usage:r?.usage||null};}catch(e){result[n]={role:j.role,ok:false,error:String(e.message||e).slice(0,180)};}}}
 await Promise.all(Array.from({length:Math.min(arr.length,limit)},worker));return{task,results:result,ok:result.filter(x=>x?.ok).length,failed:result.filter(x=>x&&!x.ok).length};
}
