// Bounded graph traversal over the existing owner/project graph; edges are untrusted hints.
const norm=x=>String(x||'').normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const safe=x=>typeof x==='string'&&x.length>0&&x.length<=160&&!/[\x00-\x1f]/.test(x)&&!/(?:ghp_|github_pat_|sk-proj-|PRIVATE KEY)/i.test(x);
export function expandGraph104(query,edges){
 const q=' '+norm(query)+' ',pool=edges.slice(0,300).filter(x=>safe(x.subject)&&safe(x.object)&&safe(x.relation)),seeds=new Set();
 for(const e of pool)for(const name of [e.subject,e.object]){const n=norm(name);if(n.length>=3&&q.includes(' '+n+' '))seeds.add(n);}
 const seen=new Set(seeds),visited=new Set(),paths=[],terms=[];let frontier=new Set([...seeds].slice(0,12));
 for(let depth=1;depth<=2&&frontier.size&&paths.length<12;depth++){
  const next=new Set();for(const e of pool){if(visited.has(e.id))continue;const a=norm(e.subject),b=norm(e.object),aHit=frontier.has(a),bHit=frontier.has(b);if(!aHit&&!bHit)continue;visited.add(e.id);paths.push({id:e.id,subject:e.subject,relation:e.relation,object:e.object,source:e.source,depth,verification:'user-authored-graph-hint'});const target=aHit?b:a,display=aHit?e.object:e.subject;if(target.length>=3&&!seen.has(target)){seen.add(target);next.add(target);terms.push(display);}if(paths.length>=12)break;}frontier=next;
 }
 return {paths,terms:terms.slice(0,5),seedCount:seeds.size};
}
