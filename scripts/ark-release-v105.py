#!/usr/bin/env python3
"""Operator-only Cloudflare release control. Never invoked by upgrade agent/timer.
All writes require explicit reviewed plan hash and independent credentials.
Worker/Pages are separate resources, not an atomic transaction. D1 restore is destructive.
"""
from __future__ import annotations
import argparse, datetime as dt, importlib.util, json, math, os, re, sys, time, urllib.parse
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('upgrade105',HERE/'ark-upgrade-v105.py');u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
require=u.require
UUID=re.compile(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}')
BOOKMARK=re.compile(r'[a-f0-9]{8}-[a-f0-9]{8}-[a-f0-9]{8}-[a-f0-9]{32}')
PERCENT=(0,5,10,25,50,100)

def uid(v):return isinstance(v,str) and UUID.fullmatch(v)
def finite(v):return type(v) in (int,float) and math.isfinite(v)
class CF:
    def __init__(self,call=u.code.json_call):
        self.account=os.environ.get('ARK105_CF_ACCOUNT_ID','');self.worker=os.environ.get('ARK105_CF_WORKER','');self.database=os.environ.get('ARK105_CF_D1_ID','');self.call=call
        require(re.fullmatch(r'[a-f0-9]{32}',self.account),'Configure operator Cloudflare account')
    def req(self,kind,path,method='GET',body=None):
        token=os.environ.get('ARK105_CF_'+kind+'_TOKEN','');require(24<=len(token)<=256,'Missing dedicated operator '+kind+' token')
        require(token not in (os.environ.get('ARK105_STATUS_TOKEN'),os.environ.get('ARK103_FEED_TOKEN'),os.environ.get('ARK104_CI_RECEIPT_TOKEN'),os.environ.get('ARK102_CODE_API_KEY')),'Operator token must be separate')
        d=self.call('https://api.cloudflare.com/client/v4/accounts/'+self.account+path,{'Authorization':'Bearer '+token},body=body,method=method,timeout=30)
        require(isinstance(d,dict) and d.get('success') is True and isinstance(d.get('result'),dict),'Cloudflare result unconfirmed');return d['result']
    def worker_path(self):
        require(re.fullmatch(r'[a-z0-9_][a-z0-9_-]{0,62}',self.worker),'Configure exact Worker name');return '/workers/scripts/'+self.worker+'/deployments'
    def active(self):
        r=self.req('WORKER',self.worker_path());ds=r.get('deployments');require(isinstance(ds,list) and ds and uid(ds[0].get('id')),'Active Worker deployment not confirmed');d=ds[0];v=d.get('versions');require(isinstance(v,list) and 1<=len(v)<=2 and all(uid(x.get('version_id')) and finite(x.get('percentage')) and 0<x['percentage']<=100 for x in v) and len({x['version_id'] for x in v})==len(v) and sum(x['percentage'] for x in v)==100,'Invalid active version split')
        return {'id':d['id'],'versions':{x['version_id']:x['percentage'] for x in v}}
    def version(self,id,sha):
        require(uid(id) and u.SHA.fullmatch(sha),'Exact Worker version/commit required');self.worker_path();r=self.req('WORKER','/workers/workers/'+self.worker+'/versions/'+id)
        require(r.get('id')==id and (r.get('annotations') or {}).get('workers_tag')==sha,'Worker version is not tagged with the approved Git commit')
    def split(self,expected,versions):
        require(self.active()==expected,'Worker deployment changed; stop')
        result=self.req('WORKER',self.worker_path(),'POST',{'strategy':'percentage','versions':[{'version_id':id,'percentage':p} for id,p in versions.items() if p>0]});require(uid(result.get('id')),'Worker update outcome uncertain')
        after=self.active();require(after['id']==result['id'] and after['versions']==versions,'Worker split not yet confirmed; inspect dashboard before retry');return after
    def dbpath(self):
        require(uid(self.database),'Configure exact D1 UUID');return '/d1/database/'+self.database+'/time_travel/'
    def bookmark(self):
        r=self.req('D1',self.dbpath()+'bookmark');b=r.get('bookmark');require(isinstance(b,str) and BOOKMARK.fullmatch(b),'D1 bookmark unavailable');return b
    def restore(self,bookmark):
        r=self.req('D1',self.dbpath()+'restore?'+urllib.parse.urlencode({'bookmark':bookmark}),'POST');require(BOOKMARK.fullmatch(str(r.get('bookmark',''))) and BOOKMARK.fullmatch(str(r.get('previous_bookmark',''))),'Restore outcome unconfirmed; inspect D1');return {'bookmark':r['bookmark'],'previous_bookmark':r['previous_bookmark']}

def assess(metrics,active,stable,candidate,now=None):
    now=int(time.time()) if now is None else now
    require(isinstance(metrics,dict) and metrics.get('schema')=='ark105-canary-metrics' and metrics.get('deployment')==active['id'] and metrics.get('versions')==active['versions'],'Metrics not bound to active deployment')
    start,end=metrics.get('start'),metrics.get('end');require(type(start) is int and type(end) is int and 600<=end-start<=86400 and 0<=now-end<=1800,'Use recent 10+ minute observation window')
    require(set(metrics.get('stats',{}))=={stable,candidate},'Need separate measurements for both versions')
    out={}
    for id in (stable,candidate):
        x=metrics['stats'][id];require(isinstance(x,dict) and type(x.get('requests')) is int and type(x.get('errors')) is int and x['requests']>=100 and 0<=x['errors']<=x['requests'] and finite(x.get('p95_ms')) and x['p95_ms']>0,'Insufficient or invalid version-specific metrics')
        out[id]={'error_rate':x['errors']/x['requests'],'p95_ms':x['p95_ms'],'requests':x['requests']}
    a,b=out[stable],out[candidate];bad=b['error_rate']>max(.02,a['error_rate']+.01) or b['p95_ms']>a['p95_ms']*1.2
    return {'decision':'rollback' if bad else 'advance','metrics':out,'scope':'Operator-provided, version-specific monitoring measurements; not a direct Cloudflare analytics query.'}

def canary_plan(cf,store,m,metrics=None):
    require(isinstance(m,dict) and m.get('schema')=='ark105-canary' and m.get('schemaCompatible') is True and m.get('pagesCompatible') is True and m.get('bindingsCompatible') is True,'Operator must verify Pages, Worker, bindings and backward-compatible DB schema')
    require(m.get('worker')==cf.worker and m.get('account')==cf.account,'Wrong configured account/Worker');id=m.get('job');r=store.get(id);require(r and r['phase']=='complete','Exact job must pass CI and staging');d=r['data'];require(d.get('head')==m.get('candidateSha') and d.get('ci',{}).get('passed') is True and d.get('staging',{}).get('passed') is True,'Missing exact independent evidence')
    stable=m.get('stableVersion');candidate=m.get('candidateVersion');sha=m.get('candidateSha');require(uid(stable) and uid(candidate) and stable!=candidate and u.SHA.fullmatch(str(m.get('stableSha',''))),'Invalid canary versions')
    cf.version(stable,m['stableSha']);cf.version(candidate,sha);a=cf.active();require(a['id']==m.get('currentDeployment') and set(a['versions'])<={stable,candidate} and stable in a['versions'],'Unexpected active deployment')
    percent=a['versions'].get(candidate,0);require(percent in PERCENT[:-1],'Unsupported canary percentage');decision={'decision':'start'}
    if percent:
        decision=assess(metrics,a,stable,candidate);nextp=0 if decision['decision']=='rollback' else PERCENT[PERCENT.index(percent)+1]
    else:nextp=5
    split={k:v for k,v in {stable:100-nextp,candidate:nextp}.items() if v>0}
    return {'schema':'ark105-release-plan','action':'canary','account':cf.account,'worker':cf.worker,'expected':a,'target':split,'job':id,'candidate_sha':sha,'decision':decision,'manifest_sha256':u.digest(m),'scope':'Worker traffic only. Pages stays compatible. No D1 schema mutation.'}

def rollback_plan(cf,m,pages=u.ops.rollback_pages):
    require(isinstance(m,dict) and m.get('schema')=='ark105-rollback' and m.get('account')==cf.account and m.get('worker')==cf.worker and m.get('schemaCompatible') is True and m.get('maintenanceReviewed') is True,'Coordinated code rollback requires operator compatibility check; use separate D1 recovery runbook for incompatible schema')
    a=cf.active();require(a['id']==m.get('currentDeployment') and uid(m.get('stableVersion')) and u.SHA.fullmatch(str(m.get('stableSha',''))),'Wrong current/stable Worker');cf.version(m['stableVersion'],m['stableSha'])
    pp=pages(m['currentPages'],m['stablePages'],m['stableSha']);require(pp.get('mode')=='plan' and pp.get('target')==m['stablePages'] and pp.get('current')==m['currentPages'],'Pages rollback target unconfirmed')
    require(m.get('pagesProject')==pp.get('project') and os.environ.get('ARK104_CF_ACCOUNT_ID')==cf.account,'Pages target account/project mismatch')
    return {'schema':'ark105-release-plan','action':'rollback','account':cf.account,'worker':cf.worker,'expected':a,'target':{m['stableVersion']:100},'pages':pp,'manifest_sha256':u.digest(m),'scope':'Worker then Pages, no automatic database restore, not atomic. Keep maintenance until live verification.'}

def d1_plan(cf,m):
    require(isinstance(m,dict) and m.get('schema')=='ark105-d1-recovery' and m.get('account')==cf.account and m.get('database')==cf.database and m.get('writesFrozen') is True and m.get('lossReviewed') is True,'D1 restore requires confirmed write freeze and reviewed potential data loss')
    target=m.get('targetBookmark');require(isinstance(target,str) and BOOKMARK.fullmatch(target),'Exact D1 bookmark required');current=cf.bookmark();require(current==m.get('currentBookmark') and target<current,'D1 current bookmark differs or target is not older')
    return {'schema':'ark105-release-plan','action':'d1-restore','account':cf.account,'database':cf.database,'current':current,'target':target,'manifest_sha256':u.digest(m),'scope':'Destructive restore: writes after target may be lost. Separate operator confirmation; never automatic.'}

def journal_append(p,event):
    with p.open('a',encoding='utf-8') as f:f.write(json.dumps(event,ensure_ascii=False,separators=(',',':'))+'\n');f.flush();os.fsync(f.fileno())
def apply_plan(cf,state,plan,approval,ack='',pages=u.ops.rollback_pages):
    require(os.environ.get('ARK105_ALLOW_RELEASE')=='1' and approval==u.digest(plan),'Explicit operator release enable and exact plan SHA-256 required')
    require(plan.get('account')==cf.account,'Wrong account');path=state/('release-'+approval+'.jsonl');require(not path.exists() and not path.is_symlink(),'Existing release journal; inspect outcome, never blindly repeat')
    action=plan['action'];require(action in ('canary','rollback','d1-restore'),'Invalid plan action')
    if action=='d1-restore':require(ack=='I_ACCEPT_D1_DATA_LOSS' and os.environ.get('ARK105_ALLOW_D1_RESTORE')=='1','Separate D1 data loss authorization required')
    u.write_once(path,u.canonical({'event':'started','at':int(time.time()),'plan':plan})+b'\n')
    try:
        if action=='d1-restore':
            require(cf.bookmark()==plan['current'],'D1 bookmark changed; stop');r=cf.restore(plan['target']);journal_append(path,{'event':'d1_api_confirmed','result':r});return {'state':'d1_restore_requested','result':r,'journal':str(path),'scope':'Keep write freeze and validate data before reopening.'}
        r=cf.split(plan['expected'],plan['target']);journal_append(path,{'event':'worker_confirmed','result':r})
        if action=='rollback':
            p=plan['pages'];r2=pages(p['current'],p['target'],p['target_commit'],True,p['current']+':'+p['target']);journal_append(path,{'event':'pages_response','result':r2});require(r2.get('targetObserved') is True,'Pages rollback not observed')
        journal_append(path,{'event':'api_confirmed','at':int(time.time())});return {'state':'api_confirmed','worker':r,'journal':str(path),'scope':'Not production-health confirmation. Run live smoke and inspect observability.'}
    except Exception:
        journal_append(path,{'event':'uncertain_or_partial','at':int(time.time())});raise ValueError('Release may be partial or outcome uncertain. Inspect journal and Cloudflare; never retry automatically.') from None

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--state',type=Path,required=True);s=p.add_subparsers(dest='action',required=True)
    for name in ('canary','rollback','d1-restore'):
        q=s.add_parser(name);q.add_argument('--manifest',type=Path,required=True);q.add_argument('--apply',action='store_true');q.add_argument('--approve',default='')
        if name=='canary':q.add_argument('--metrics',type=Path)
        if name=='d1-restore':q.add_argument('--ack',default='')
    q=s.add_parser('inspect');q.add_argument('--d1',action='store_true')
    a=p.parse_args(argv);os.umask(0o077)
    try:
        state=u.private_dir(a.state,create=True);cf=CF()
        if a.action=='inspect':u.emit({'worker':cf.active(),**({'d1_bookmark':cf.bookmark()} if a.d1 else {})});return 0
        m=u.read_json(a.manifest);plan=canary_plan(cf,u.Store(state),m,u.read_json(a.metrics) if a.metrics else None) if a.action=='canary' else rollback_plan(cf,m) if a.action=='rollback' else d1_plan(cf,m)
        if a.apply:u.emit(apply_plan(cf,state,plan,a.approve,getattr(a,'ack','')))
        else:u.emit({'plan':plan,'approve_sha256':u.digest(plan),'applied':False})
        return 0
    except (ValueError,OSError,KeyError,TypeError,AttributeError) as e:print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
