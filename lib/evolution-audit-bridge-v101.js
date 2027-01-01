import {EvolutionError,validateAudit101} from './evolution-v101.js';
import {boundedBytes} from './ark-data-service-v74.js';
export async function remoteAudit101(env,action,fetcher=fetch){
 const token=String(env.ARK101_AUDIT_TOKEN||'');let url;try{url=new URL(String(env.ARK101_AUDIT_URL||''))}catch{}
 if(!url||url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.port||url.pathname!=='/'||token.length<32||!/^[a-z0-9.-]+$/i.test(url.hostname)||!url.hostname.includes('.')||/^\d+(?:\.\d+){3}$/.test(url.hostname)||/(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid)$/.test(url.hostname))throw new EvolutionError('Chưa cấu hình URL HTTPS và token Audit Service V101.',503);
 if(!['health','audit'].includes(action))throw new EvolutionError('Action không hợp lệ.');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),action==='health'?8000:25000);
 try{const response=await fetcher(url.origin+(action==='health'?'/health':'/v1/audit'),{method:action==='health'?'GET':'POST',headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'error',signal:ctl.signal});
 if(!response.ok)throw new EvolutionError('Audit Service chưa sẵn sàng (HTTP '+response.status+').',503);
 const value=JSON.parse(new TextDecoder().decode(await boundedBytes(response.body,65536)));
 if(action==='health'){if(value?.service!=='ark-audit-v101'||value.ok!==true)throw new EvolutionError('Audit Service trả schema không đúng.',502);return {ok:true,service:value.service,repoReady:value.repoReady===true,readOnly:true};}
 return validateAudit101(value);
 }catch(e){if(e instanceof EvolutionError)throw e;throw new EvolutionError('Không kết nối hoặc xác minh được Audit Service.',503);}finally{clearTimeout(timer);}
}
