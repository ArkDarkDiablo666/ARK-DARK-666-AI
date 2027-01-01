// Explicit live smoke only: one synthetic text request, no project data, no retries, no secret logging.
import {fileURLToPath} from 'node:url';import {resolve} from 'node:path';
export async function smoke97(env,{confirm=false,fetcher=fetch}={}){
 if(!confirm)throw Error('Live smoke may cost money. Explicit --confirm is required.');
 const model=String(env.CLAUDE_MODEL||'').trim(),key=String(env.ANTHROPIC_API_KEY||''),format=String(env.MODEL_FORMAT||env.API_FORMAT||'').toLowerCase();
 if(!model||!key||!env.API_BASE_URL||!['openai','anthropic'].includes(format))throw Error('Set existing API_BASE_URL, ANTHROPIC_API_KEY, CLAUDE_MODEL and MODEL_FORMAT/API_FORMAT in the local environment.');
 const url=new URL(env.API_BASE_URL);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Gateway must be an explicit HTTPS URL without credentials/query.');
 const openai=format==='openai',headers={'content-type':'application/json'},payload={model,messages:[{role:'user',content:'Reply with exactly ARK_SMOKE_OK.'}]};
 if(openai){headers.authorization='Bearer '+key;payload[/^(gpt-5|o\d)/i.test(model)?'max_completion_tokens':'max_tokens']=256;}
 else{headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';if(url.hostname!=='api.anthropic.com')headers.authorization='Bearer '+key;payload.max_tokens=256;}
 url.pathname=url.pathname.replace(/\/+$/,'')+(openai?'/chat/completions':'/messages');const t=performance.now();
 let r;try{r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(30000),redirect:'error'});}catch{throw Error('Gateway connection failed or timed out. No retry.');}
 if(!r.ok){await r.body?.cancel().catch(()=>{});throw Error('Gateway HTTP '+r.status+'; no retry.');}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty response.');let n=0,parts=[];try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>1024*1024){await reader.cancel();throw Error('Response too large.');}parts.push(x.value);}}finally{reader.releaseLock()}
 let d;try{d=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Error('Invalid provider JSON.')}
 const text=openai?d.choices?.[0]?.message?.content:d.content?.filter(x=>x.type==='text').map(x=>x.text).join('');const exact=typeof text==='string'&&text.trim()==='ARK_SMOKE_OK';return {ok:exact,http:r.status,format,elapsedMs:Math.round(performance.now()-t),scope:'One direct text request, not end-to-end ARK/provider media validation.'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const r=await smoke97(process.env,{confirm:process.argv.includes('--confirm')});console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=1;}catch(e){console.error('Smoke failed: '+(e instanceof TypeError?'Invalid configuration.':String(e.message).slice(0,180)));process.exitCode=1;}}
