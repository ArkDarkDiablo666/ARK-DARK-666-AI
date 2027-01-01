#!/usr/bin/env python3
"""Independent quality matrix, dependency proposal, and narrowly scoped local service healing.
Do not run candidate code on the trusted controller. CI and operator modes are separate.
"""
from __future__ import annotations
import argparse, difflib, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path
sys.dont_write_bytecode=True
import importlib.util
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('upgrade105',HERE/'ark-upgrade-v105.py');u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
require=u.require
NPM_NAME=re.compile(r'(?:@[a-z0-9][a-z0-9._-]{0,80}/)?[a-z0-9][a-z0-9._-]{0,100}')
VERSION=re.compile(r'(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)')
LICENSES={'MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC','0BSD'}

def isolated_env(home):
    env={k:v for k,v in os.environ.items() if k.upper() in ('PATH','SYSTEMROOT','WINDIR','LANG','LC_ALL','SSL_CERT_FILE','SSL_CERT_DIR','PLAYWRIGHT_BROWSERS_PATH','PYTHONPATH')}
    env.update(HOME=str(home),USERPROFILE=str(home),TMPDIR=str(home),TMP=str(home),TEMP=str(home),GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL=os.devnull,GIT_TERMINAL_PROMPT='0',CI='true',PYTHONDONTWRITEBYTECODE='1',WRANGLER_SEND_METRICS='false',NPM_CONFIG_UPDATE_NOTIFIER='false',NPM_CONFIG_USERCONFIG=os.devnull,NPM_CONFIG_GLOBALCONFIG=os.devnull,NPM_CONFIG_REGISTRY='https://registry.npmjs.org/',NPM_CONFIG_IGNORE_SCRIPTS='true',NPM_CONFIG_CACHE=str(home/'npm-cache'))
    return env

def package_metadata(name,version,fetch=u.code.json_call):
    require(isinstance(name,str) and NPM_NAME.fullmatch(name) and isinstance(version,str) and VERSION.fullmatch(version),'Exact npm package and stable version required')
    d=fetch('https://registry.npmjs.org/'+urllib.parse.quote(name,safe='')+'/'+version,{},timeout=20)
    require(d.get('name')==name and d.get('version')==version and not d.get('deprecated'),'Registry identity mismatch or deprecated version')
    require(d.get('license') in LICENSES,'License outside approved list; manual review required')
    dist=d.get('dist') or {};url=urllib.parse.urlsplit(str(dist.get('tarball','')))
    require(url.scheme=='https' and url.hostname=='registry.npmjs.org' and not url.username and not url.password and re.fullmatch(r'sha512-[A-Za-z0-9+/=]+',str(dist.get('integrity',''))),'Package distribution/integrity not approved')
    require(not d.get('bin') and not d.get('gypfile') and not any(k in (d.get('scripts') or {}) for k in ('preinstall','install','postinstall','prepare')),'Package requires executable installation review')
    return {'name':name,'version':version,'license':d['license'],'integrity':dist['integrity'],'engines':d.get('engines',{}),'repository':d.get('repository')}

def validate_lock(lock,baseline=None):
    require(isinstance(lock,dict) and lock.get('lockfileVersion') in (2,3) and isinstance(lock.get('packages'),dict),'Unsupported lockfile')
    for name,p in lock['packages'].items():
        if name=='':continue
        require(isinstance(p,dict) and not p.get('link') and (not p.get('hasInstallScript') or baseline is None or baseline['packages'].get(name)==p),'Local or installation-script dependency requires manual review')
        url=urllib.parse.urlsplit(str(p.get('resolved','')))
        existing_sheetjs=name=='node_modules/xlsx' and p.get('resolved')=='https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz' and (baseline is None or baseline['packages'].get(name)==p)
        require(url.scheme=='https' and (url.hostname=='registry.npmjs.org' or existing_sheetjs) and not url.username and not url.password and isinstance(p.get('integrity'),str) and p['integrity'].startswith(('sha512-','sha256-','sha1-')),'Non-registry or unverifiable lock entry')

def propose_dependency(root,state,name,version,fetch=u.code.json_call,execute=subprocess.run):
    require(os.environ.get('ARK105_ALLOW_DEPENDENCY_RESEARCH')=='1','Explicit dependency metadata/lockfile opt-in required')
    meta=package_metadata(name,version,fetch);commit=u.code.head(root);prefix='ark66-worker/';raw={n:u.code.git(root,'show',commit+':'+prefix+n) for n in ('package.json','package-lock.json')}
    require(all(len(v)<=3000000 and not u.code.legacy.SECRET.search(v.decode('utf8')) for v in raw.values()),'Manifest oversized or possible secret');pkg=json.loads(raw['package.json']);lock=json.loads(raw['package-lock.json']);validate_lock(lock)
    require(not pkg.get('workspaces'),'Workspaces require isolated manual integration')
    for k in ('dependencies','devDependencies','optionalDependencies','peerDependencies'):
        for dep,v in (pkg.get(k) or {}).items():
            require(isinstance(v,str) and (not re.search(r'^(?:file:|link:|git|https?:|workspace:|npm:|/|\.\.)',v) or dep=='xlsx' and v=='https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz'),'Non-registry dependency requires manual review')
    require(shutil.which('npm'),'npm required');state=u.private_dir(state,create=True)
    with tempfile.TemporaryDirectory(prefix='ark105-deps-') as td:
        d=Path(td);home=d/'home';home.mkdir();work=d/'work';work.mkdir();env=isolated_env(home)
        for n,b in raw.items():(work/n).write_bytes(b)
        # Lockfile-only; no package lifecycle, no package execution, no local npmrc.
        cmd=['npm','install','--package-lock-only','--ignore-scripts','--save-exact','--engine-strict','--no-audit','--no-fund','--registry=https://registry.npmjs.org/',name+'@'+version]
        r=execute(cmd,cwd=work,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=180,check=False);require(r.returncode==0,'Lockfile resolution/engine compatibility failed')
        newer={n:(work/n).read_bytes() for n in raw};require(all(len(v)<=4000000 for v in newer.values()),'Candidate lockfile too large');new_pkg=json.loads(newer['package.json']);new_lock=json.loads(newer['package-lock.json']);validate_lock(new_lock,lock)
        # Only the explicitly approved package version in dependencies may change.
        expected=json.loads(raw['package.json']);expected.setdefault('dependencies',{})[name]=version;require(new_pkg==expected,'Unexpected manifest modification')
        entry=new_lock['packages'].get('node_modules/'+name,{});require(entry.get('version')==version and entry.get('integrity')==meta['integrity'],'Resolved package differs from registry metadata')
        r=execute(['npm','audit','--package-lock-only','--ignore-scripts','--audit-level=high','--json'],cwd=work,env=env,stdin=subprocess.DEVNULL,capture_output=True,timeout=120,check=False);require(r.returncode==0 and len(r.stdout)<=2000000,'Audit failed or high/critical vulnerabilities detected')
        audit=json.loads(r.stdout);v=(audit.get('metadata') or {}).get('vulnerabilities');require(isinstance(v,dict) and all(type(v.get(k)) is int and v[k]>=0 for k in ('high','critical')) and v['high']==0 and v['critical']==0,'Audit evidence incomplete')
        result={'schema':'ark105-dependency-proposal','base':commit,'package':{k:meta[k] for k in ('name','version','license','integrity','engines')},'audit':v,'files':[{'path':prefix+n,'original_sha256':u.code.hash256(raw[n]),'patched_sha256':u.code.hash256(newer[n]),'content':newer[n].decode('utf8')} for n in raw],'scope':'Resolved lockfile and registry advisory check only. Full CI, license review of transitive dependencies and operator approval required. Never auto-applied or published by Evolution.'}
        h=u.digest(result);path=state/('dependency-'+h+'.json');u.write_once(path,u.canonical(result));return {'candidate':str(path),'sha256':h,'base':commit,'audit':v,'package':name+'@'+version}

PY_TESTS=('test-evolution-v86.py','test-ui-v87.py','test-ui-v88.py','test-ui-v90.py','test-ui-v91.py','test-ui-v92.py','test-ui-v93.py','test-ui-v94.py','test-ui-v97.py','test-ui-v98.py','test-ui-v99.py','test-source-audit-v101.py','test-branch-v101.py','test-ui-v101.py','test-runner-v102.py','test-code-v102.py','test-ui-v102.py','test-platform-v103.py','test-ui-v103.py','test-operations-v104.py','test-ui-v104.py','test-upgrade-v105.py','test-ui-v105.py')
BASE=('ark66-worker/build69.mjs','ark66-worker/work.js','lib/auth.js','lib/admin-session.js','scripts/ark_v3_memory_test.cjs')
def matrix(root,rules,execute=subprocess.run):
    require(os.environ.get('ARK105_CREDENTIAL_FREE_CI')=='1','Use a disposable, credential-free CI runner only, not controller or production')
    require(not any(re.search(r'(?:TOKEN|SECRET|PASSWORD|PRIVATE_KEY|API_KEY|CREDENTIAL)',k,re.I) and v for k,v in os.environ.items()),'Remove credential environment variables before executing candidate tests')
    require(all((root/p).is_file() for p in BASE),'Full repository checkout required; base files missing')
    require(all((root/'scripts'/p).is_file() for p in PY_TESTS),'Required test file missing')
    for tool in ('node','npm','gitleaks','osv-scanner','semgrep'):require(shutil.which(tool),'Required CI tool missing: '+tool)
    # Fixed commands, never accept executable commands from the candidate/model.
    security=u.load('security105','ark-security-v103.py');g=security.gate(root,rules);require(g.get('passed') is True,'Security gate did not pass')
    results=[]
    with tempfile.TemporaryDirectory(prefix='ark105-ci-home-') as td:
        env=isolated_env(Path(td));commands=[('dependencies',['npm','--prefix','ark66-worker','ci','--ignore-scripts','--no-audit','--no-fund']),('build',['node','ark66-worker/build-all74.mjs']),('node-regression',['node','ark66-worker/test-all74.mjs'])]+[(n,[sys.executable,'scripts/'+n]) for n in PY_TESTS]
        for label,cmd in commands:
            start=time.monotonic();r=execute(cmd,cwd=root,env=env,stdin=subprocess.DEVNULL,capture_output=True,timeout=900,check=False);out=r.stdout+r.stderr
            skip=bool(re.search(rb'(?im)^\s*(?:SKIP(?:PED)?\b|ok\b.*#\s*SKIP\b)|\bskipped=[1-9]\d*',out));passed=r.returncode==0 and not skip
            results.append({'name':label,'passed':passed,'exit':r.returncode,'skip':skip,'ms':round((time.monotonic()-start)*1000)})
            print(label+': '+('PASS' if passed else 'BLOCKED'),flush=True)
            if not passed:return {'passed':False,'tests':results,'security':g,'scope':'Independent local CI. Live integration is separate.'}
    return {'passed':True,'tests':results,'security':g,'scope':'Independent local CI, not provider/production health.'}

# Healing only a single known local trusted Audit service; no shell, no remote URL,
# no docker/runner/production restart; explicitly configured operator privilege.
def heal(store,apply=False,probe=None,restart=None,clock=time.time):
    unit='ark-evolution-audit.service';url='http://127.0.0.1:8741/health';token=os.environ.get('ARK101_AUDIT_TOKEN','');require(32<=len(token)<=256,'Audit token missing')
    def default_probe():
        try:
            with u.code.OPENER.open(urllib.request.Request(url,headers={'Authorization':'Bearer '+token}),timeout=5) as r:d=json.loads(r.read(16385));return r.status==200 and d.get('ok') is True and d.get('repoReady') is True and d.get('service')=='ark-audit-v101'
        except Exception:return False
    healthy=(probe or default_probe)();now=int(clock());due=False
    with store.db() as db:
        db.execute('BEGIN IMMEDIATE');prior=db.execute('SELECT failures,last_restart FROM healing WHERE service=?',(unit,)).fetchone();count=0 if healthy else min(10,(prior['failures'] if prior else 0)+1);last=prior['last_restart'] if prior else 0;due=count>=3 and now-last>=3600
        if apply and due:
            require(os.environ.get('ARK105_ALLOW_AUDIT_HEAL')=='1' and sys.platform.startswith('linux'),'Audit healing not explicitly enabled');last=now
        db.execute('INSERT INTO healing VALUES(?,?,?) ON CONFLICT(service) DO UPDATE SET failures=excluded.failures,last_restart=excluded.last_restart',(unit,count,last))
    if apply and due:
        r=(restart or (lambda:subprocess.run(['/usr/bin/systemctl','restart',unit],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=40,check=False).returncode==0))();return {'healthy_before':healthy,'failures':count,'restart_requested':bool(r),'scope':'Local Audit only. Verify subsequent health; one attempt per hour.'}
    return {'healthy':healthy,'failures':count,'restart_eligible':due,'restart_requested':False}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);s=p.add_subparsers(dest='action',required=True)
    q=s.add_parser('matrix');q.add_argument('--root',type=Path,required=True);q.add_argument('--rules',type=Path,required=True)
    q=s.add_parser('dependency');q.add_argument('--root',type=Path,required=True);q.add_argument('--state',type=Path,required=True);q.add_argument('--package',required=True);q.add_argument('--version',required=True)
    q=s.add_parser('heal-audit');q.add_argument('--state',type=Path,required=True);q.add_argument('--apply',action='store_true')
    a=p.parse_args(argv);os.umask(0o077)
    try:
        if a.action=='matrix':v=matrix(a.root.resolve(),a.rules.resolve());u.emit(v);return 0 if v['passed'] else 2
        if a.action=='dependency':v=propose_dependency(a.root.resolve(),a.state,a.package,a.version)
        else:v=heal(u.Store(u.private_dir(a.state,create=True)),a.apply)
        u.emit(v);return 0
    except (ValueError,OSError,TypeError,KeyError,subprocess.SubprocessError) as e:print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
