// Loaded on demand from the Admin Evolution card; no polling/model calls.
export async function collect97(){
 const nav=performance.getEntriesByType('navigation')[0],resources=performance.getEntriesByType('resource');
 const sum=key=>resources.reduce((n,r)=>n+(Number.isFinite(r[key])?r[key]:0),0);
 const browser={scope:'Phiên Admin hiện tại; byte bằng 0 có thể là cache hoặc không có Timing-Allow-Origin.',entries:resources.length,transferBytes:sum('transferSize'),decodedBytes:sum('decodedBodySize'),domNodes:document.getElementsByTagName('*').length,domContentLoadedMs:nav?.domContentLoadedEventEnd||null,loadMs:nav?.loadEventEnd||null};
 const start=performance.now(),r=await fetch('/api/admin/performance-v97',{credentials:'same-origin',cache:'no-store'}),data=await r.json();if(!r.ok)throw Error(data.error||'HTTP '+r.status);
 return {browser,apiMs:Math.round(performance.now()-start),usage:data};
}
export function render97(host,data){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};const fmt=x=>x==null?'Chưa đo':Number(x).toLocaleString('vi-VN');
 const summary=el('p',`Trình duyệt: ${fmt(data.browser.entries)} tài nguyên · ${fmt(data.browser.domNodes)} DOM nodes · ${fmt(data.browser.transferBytes)} byte được ghi nhận · API ${fmt(data.apiMs)} ms.`);summary.className='msg';
 const note=el('p',data.browser.scope+' '+data.usage.scope);note.className='msg';
 const wrap=el('div');wrap.style.overflowX='auto';const table=el('table'),thead=el('thead'),tr=el('tr');for(const label of ['Tác vụ','Request','Lỗi','p50 ms','p95 ms','Có ms','Lượt gọi','Token'])tr.append(el('th',label));thead.append(tr);table.append(thead);const body=el('tbody');for(const r of data.usage.groups){const row=el('tr');for(const v of [r.task,...[r.requests,r.failed,r.p50,r.p95,r.measured,r.calls,r.tokens].map(fmt)])row.append(el('td',v));body.append(row)}table.append(body);wrap.append(table);host.replaceChildren(summary,note,el('p',`Mẫu: ${fmt(data.usage.sample)}/${fmt(data.usage.maxSample)} request trong ${data.usage.hours} giờ.`),wrap);
}
