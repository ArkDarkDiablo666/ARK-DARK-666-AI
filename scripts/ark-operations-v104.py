#!/usr/bin/env python3
"""Trusted operational tools: CI receipt, static deployment smoke, bounded committed code impact. No deployment or candidate execution."""
from __future__ import annotations
import argparse,hashlib,importlib.util,json,os,posixpath,re,sys,urllib.parse,urllib.request
from pathlib import Path,PurePosixPath
HERE=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('platform103',HERE/'ark-platform-v103.py'); platform=importlib.util.module_from_spec(spec);spec.loader.exec_module(platform)
code=platform.code
FILES=('index.html','admin.html','js/notify.js','js/ark-ui-v71.js','js/ark-ui-unified.js','js/ark-operations-v104.js')
MAX_ASSET=4*1024*1024

def origin(raw):
    u=urllib.parse.urlsplit(raw)
    if u.scheme!='https' or not u.hostname or u.port or u.username or u.password or u.query or u.fragment or u.path not in ('','/') or not re.fullmatch(r'[a-zA-Z0-9.-]+',u.hostname):raise ValueError('Configure exact HTTPS origin without path, port or credentials')
    return 'https://'+u.hostname

def ci_record(root,number,sha,verify=platform.release_check,post=code.json_call):
    target=origin(os.environ.get('ARK104_RECEIPT_ORIGIN',''));token=os.environ.get('ARK104_CI_RECEIPT_TOKEN','')
    if not 32<=len(token)<=256 or token==os.environ.get('ARK103_FEED_TOKEN'):raise ValueError('Configure a distinct machine CI receipt token')
    receipt=verify(root,number,sha)
    if receipt.get('passed') is not True or receipt.get('head')!=sha:raise ValueError('CI verification did not pass for exact SHA')
    result=post(target+'/api/ark-ci-receipt-v104',{'Authorization':'Bearer '+token},body=receipt,timeout=20,method='POST')
    if not isinstance(result,dict) or not isinstance(result.get('id'),str) or 'error' in result:raise ValueError('Receipt not accepted')
    return {'ci':receipt,'receipt':result,'scope':'CI observed by trusted verifier; no release or deployment performed'}

def fingerprint(dist):
    marker=dist/'.ark74-build.json'
    if dist.is_symlink() or marker.is_symlink() or not marker.is_file() or json.loads(marker.read_text()).get('complete') is not True:raise ValueError('Build marker absent or incomplete; build first')
    records={}
    for name in FILES:
        p=dist/name
        if any(x.is_symlink() for x in (p,*p.parents) if x!=dist.parent) or not p.is_file() or p.stat().st_size>MAX_ASSET:raise ValueError('Missing, oversized or unsafe build asset: '+name)
        data=p.read_bytes();records[name]={'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)}
    return {'schema':'ark104-static-fingerprint','files':records,'scope':'Static asset identity only; no API or model health claim'}

def download(url):
    req=urllib.request.Request(url,headers={'Accept-Encoding':'identity','Cache-Control':'no-cache','User-Agent':'ARK-Operations-Smoke/104'})
    with code.OPENER.open(req,timeout=15) as r:
        if r.status!=200:raise ValueError('HTTP status '+str(r.status))
        data=r.read(MAX_ASSET+1)
        if len(data)>MAX_ASSET:raise ValueError('Asset too large')
        return data

def smoke(dist,fetch=download):
    base=origin(os.environ.get('ARK104_SMOKE_ORIGIN',''));manifest=fingerprint(dist);rows=[]
    for name,expected in manifest['files'].items():
        try:
            data=fetch(base+'/'+urllib.parse.quote(name,safe='/'));ok=hashlib.sha256(data).hexdigest()==expected['sha256'] and len(data)==expected['bytes'];rows.append({'asset':name,'status':'matched' if ok else 'mismatch'})
        except (OSError,ValueError,TimeoutError):rows.append({'asset':name,'status':'blocked'})
    return {'passed':all(x['status']=='matched' for x in rows),'origin':base,'assets':rows,'scope':'Static bytes only; API, auth, providers, DB, media and full browser journeys require separate live smoke.'}

IMPORT_RE=re.compile(r'''(?:\b(?:import|export)\b[^;\n]{0,220}?\bfrom\s*|\bimport\s*|\b(?:import|require)\s*\(\s*)["'](\.[^"'\n]{1,200})["']''')
def impact(root,path,depth=2):
    if not 1<=depth<=4:raise ValueError('Depth must be 1-4')
    commit=code.head(root);entries={};total=0;partial=False
    for name,oid,size in platform.tree_entries(root,commit):
        if not platform.source_ok(name,size) or PurePosixPath(name).suffix not in ('.js','.mjs','.cjs','.ts','.tsx'):continue
        if len(entries)>=1000 or total+size>8_000_000:partial=True;break
        entries[name]=(oid,size);total+=size
    if path not in entries:raise ValueError('File not in bounded committed JS/TS inventory')
    edges={k:set() for k in entries};reverse={k:set() for k in entries};skipped=0
    for name,(oid,size) in entries.items():
        try:src=code.git(root,'cat-file','blob',oid).decode('utf-8-sig')
        except UnicodeError:skipped+=1;continue
        if code.legacy.SECRET.search(src):skipped+=1;continue
        for spec in IMPORT_RE.findall(src):
            v=posixpath.normpath(posixpath.join(posixpath.dirname(name),spec));candidates=[v,*[v+x for x in ('.js','.mjs','.cjs','.ts','.tsx','/index.js','/index.ts')]]
            target=next((x for x in candidates if x in entries),None)
            if target:edges[name].add(target);reverse[target].add(name)
    def walk(graph):
        found={path};front={path};out=[]
        for hop in range(1,depth+1):
            nxt=set().union(*(graph[x] for x in front))-found if front else set()
            for name in sorted(nxt):
                if len(out)>=100:return out,True
                out.append({'path':name,'depth':hop})
            found.update(nxt);front=nxt
        return out,False
    deps,dcut=walk(edges);users,ucut=walk(reverse)
    return {'commit':commit,'file':path,'dependencies':deps,'dependents':users,'indexed':len(entries),'skipped':skipped,'partial':partial or dcut or ucut,'scope':'Heuristic static relative JS/TS imports only; dynamic aliases, package imports and runtime dependencies are not inferred.'}

def rollback_pages(current,target,target_sha,apply=False,confirm='',call=code.json_call):
    # Operator-only, separate Pages token. No use by Evolution, runner, browser or cron.
    account=os.environ.get('ARK104_CF_ACCOUNT_ID','');project=os.environ.get('ARK104_CF_PAGES_PROJECT','');token=os.environ.get('ARK104_CF_ROLLBACK_TOKEN','')
    uid=r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
    if not re.fullmatch(r'[a-f0-9]{32}',account) or not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,62}',project) or len(token)<24:raise ValueError('Configure operator account/project and dedicated Pages token')
    if not re.fullmatch(uid,current) or not re.fullmatch(uid,target) or target==current or not re.fullmatch(r'[a-f0-9]{40}',target_sha):raise ValueError('Explicit distinct current/target deployment IDs and target commit SHA required')
    base='https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+project;headers={'Authorization':'Bearer '+token}
    def get(path='',method='GET'):
        r=call(base+path,headers,timeout=25,method=method)
        if not isinstance(r,dict) or r.get('success') is not True or not isinstance(r.get('result'),dict):raise ValueError('Cloudflare operation was not confirmed')
        return r['result']
    def active():
        d=get().get('canonical_deployment') or {}
        if d.get('environment')!='production':raise ValueError('Cannot confirm canonical production deployment')
        return d.get('id')
    if active()!=current:raise ValueError('Current production deployment differs; stop and inspect dashboard')
    d=get('/deployments/'+target);meta=(d.get('deployment_trigger') or {}).get('metadata') or {};stage=d.get('latest_stage') or {}
    if d.get('id')!=target or d.get('project_name')!=project or d.get('environment')!='production' or d.get('is_skipped') is not False or stage.get('name')!='deploy' or stage.get('status')!='success' or meta.get('commit_hash')!=target_sha or meta.get('commit_dirty') is not False:raise ValueError('Target is not an exact clean successful production deployment')
    result={'project':project,'current':current,'target':target,'target_commit':target_sha,'mode':'plan','scope':'Pages only; Worker and database compatibility must be checked separately'}
    if not apply:return result
    if os.environ.get('ARK104_ALLOW_PAGES_ROLLBACK')!='1' or confirm!=current+':'+target:raise ValueError('Explicit operator enable and exact current:target confirmation required')
    if active()!=current:raise ValueError('Production changed during preflight; no rollback attempted')
    # No retries: a failed response could still have changed production. Check dashboard.
    try:
        response=get('/deployments/'+target+'/rollback','POST')
        result.update(mode='requested',apiDeployment=response.get('id'),canonicalAfter=active())
    except Exception:raise ValueError('Rollback outcome uncertain; inspect dashboard before any retry') from None
    result['targetObserved']=result['canonicalAfter']==target;result['scope']='Pages rollback requested; verify propagation, Worker, DB and live smoke. No automatic repeat.'
    return result

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,required=True);s=p.add_subparsers(dest='action',required=True)
    x=s.add_parser('ci-record');x.add_argument('--number',type=int,required=True);x.add_argument('--sha',required=True)
    s.add_parser('fingerprint');s.add_parser('smoke');r=s.add_parser('rollback-pages');r.add_argument('--current',required=True);r.add_argument('--target',required=True);r.add_argument('--target-sha',required=True);r.add_argument('--apply',action='store_true');r.add_argument('--confirm',default='');x=s.add_parser('impact');x.add_argument('--file',required=True);x.add_argument('--depth',type=int,default=2)
    a=p.parse_args(argv)
    try:
        root=code.legacy.root_check(a.root)
        if a.action=='ci-record':v=ci_record(root,a.number,a.sha)
        elif a.action=='rollback-pages':v=rollback_pages(a.current,a.target,a.target_sha,a.apply,a.confirm)
        elif a.action=='impact':v=impact(root,a.file,a.depth)
        elif a.action=='fingerprint':v=fingerprint(root/'.ark74-dist')
        else:v=smoke(root/'.ark74-dist')
        print(json.dumps(v,ensure_ascii=False,indent=2));return 2 if a.action=='smoke' and not v['passed'] else 0
    except (ValueError,OSError,KeyError,TypeError,AttributeError) as e:print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
