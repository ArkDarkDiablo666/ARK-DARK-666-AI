#!/usr/bin/env python3
"""One bounded trusted maintenance cycle. Candidate only; no direct merge/deploy or model commands."""
from __future__ import annotations
import argparse, hashlib, importlib.util, json, os, re, sqlite3, subprocess, sys, time, urllib.parse
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('code102',HERE/'ark-autonomy-code-v102.py');code=importlib.util.module_from_spec(spec);spec.loader.exec_module(code)

def feed():
    url=os.environ.get('ARK103_FEED_URL','');token=os.environ.get('ARK103_FEED_TOKEN','');u=urllib.parse.urlsplit(url)
    if u.scheme!='https' or not u.hostname or u.port or u.username or u.password or u.query or u.fragment or u.path!='/api/ark-evolution-feed-v103' or len(token)<32 or len(token)>256:raise ValueError('Configure exact HTTPS evidence feed URL/token')
    return code.json_call(url,{'Authorization':'Bearer '+token},timeout=20)
def select(report):
    if not isinstance(report,dict) or report.get('schema')!='ark103-evidence-feed' or not isinstance(report.get('findings'),list) or len(report['findings'])>12:raise ValueError('Invalid evidence feed')
    at=report.get('at');now=int(time.time()*1000)
    if type(at) is not int or abs(now-at)>300000:raise ValueError('Stale evidence feed')
    for f in report['findings']:
        if not isinstance(f,dict):continue
        if f.get('task') not in code.TASK_FILES or f.get('severity') not in ('high','medium') or type(f.get('observed')) is not int or not now-3*86400000<=f['observed']<=now+60000:continue
        if not all(isinstance(f.get(k),str) and 0<len(f[k])<=1000 and not code.legacy.SECRET.search(f[k]) for k in ('key','evidence','action')):continue
        return {k:f[k] for k in ('key','task','severity','evidence','action')}
    return None

def cycle(root,state,send_source,auto_pr=False,fetch=feed,execute=None,clock=time.time):
    if os.environ.get('ARK103_ALLOW_AUTO_CYCLE')!='1' or not send_source:raise ValueError('Enable ARK103_ALLOW_AUTO_CYCLE and explicitly allow source transmission')
    if auto_pr and os.environ.get('ARK102_ALLOW_AUTO_PR')!='1':raise ValueError('Auto PR disabled by policy')
    if not state.is_dir() or state.is_symlink():raise ValueError('Use dedicated existing private state directory')
    if code.git(root,'status','--porcelain','--untracked-files=no').strip():raise ValueError('Trusted source snapshot must be clean')
    commit=code.head(root);f=select(fetch());
    if not f:return {'state':'no_eligible_findings'}
    # At most one attempted cycle per UTC day and no repeat of the same evidence at the same base.
    fingerprint=hashlib.sha256(json.dumps([commit,f['key'],f['evidence']],ensure_ascii=False,separators=(',',':')).encode()).hexdigest();day=int(clock()//86400);dbfile=state/'controller.sqlite'
    if dbfile.is_symlink():raise ValueError('Unsafe state path')
    with sqlite3.connect(dbfile,timeout=10) as db:
        db.execute('CREATE TABLE IF NOT EXISTS cycles(day INTEGER PRIMARY KEY,fingerprint TEXT UNIQUE,commit_sha TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL)')
        try:db.execute('INSERT INTO cycles VALUES(?,?,?,?,?)',(day,fingerprint,commit,'claimed',int(clock())));db.commit()
        except sqlite3.IntegrityError:return {'state':'deduplicated','fingerprint':fingerprint}
    report=state/('report-'+fingerprint+'.json');output=state/('candidate-'+fingerprint+'.json');status='failed'
    try:
        with report.open('x',encoding='utf-8') as out:json.dump({'status':'done','nodes':[{'op':'diagnose','status':'done','result':{'findings':[f]}}]},out,ensure_ascii=False)
        if code.head(root)!=commit:raise ValueError('Source snapshot changed')
        (execute or code.cycle)(root,report,output,True,auto_pr);status='candidate_prepared'
        return {'state':status,'fingerprint':fingerprint,'base':commit,'candidate':str(output),'scope':'Candidate/draft PR only; independent CI and release approval still required.'}
    finally:
        with sqlite3.connect(dbfile) as db:db.execute('UPDATE cycles SET state=? WHERE day=? AND fingerprint=?',(status,day,fingerprint));db.commit()

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,required=True);p.add_argument('--state',type=Path,required=True);p.add_argument('--send-source',action='store_true');p.add_argument('--auto-pr',action='store_true');p.add_argument('--service',action='store_true',help='Use explicit administrator-provisioned ARK103_SOURCE_CONSENT=1 and optional ARK103_AUTO_PR=1')
    a=p.parse_args(argv)
    try:
        root=code.legacy.root_check(a.root);state=a.state.resolve();consent=a.send_source or a.service and os.environ.get('ARK103_SOURCE_CONSENT')=='1';pr=a.auto_pr or a.service and os.environ.get('ARK103_AUTO_PR')=='1';old=os.umask(0o077)
        try:r=cycle(root,state,consent,pr)
        finally:os.umask(old)
        print(json.dumps(r,ensure_ascii=False,indent=2));return 0
    except (ValueError,OSError,KeyError,TypeError,sqlite3.Error,subprocess.SubprocessError) as e:print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
