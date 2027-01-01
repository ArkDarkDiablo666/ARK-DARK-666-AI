from pathlib import Path
import importlib.util
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import urllib.error

ROOT=Path(__file__).resolve().parents[1]
SERVICE=ROOT/'services'/'ark-evolution'
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('audit',SERVICE/'audit.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

def main():
    if not shutil.which('git'):
        raise SystemExit('FAIL: Git is required for V101 audit tests.')
    with tempfile.TemporaryDirectory() as tmp:
        r=Path(tmp);repo=r/'repo';repo.mkdir()
        def git(*args):subprocess.run(['git','-C',str(repo),*args],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        git('init');git('config','user.email','test@example.com');git('config','user.name','Test');git('config','commit.gpgsign','false');
        (repo/'good.py').write_text("raise RuntimeError('must never execute')\n",encoding='utf8');(repo/'bad.py').write_text('def broken(\n',encoding='utf8');(repo/'.env').write_text('SECRET=not-in-report\n');(repo/'app.mjs').write_text('throw Error("must never execute");\n');git('add','.');git('commit','-m','fixture')
        # Dirty working tree must not influence audit: checks committed Git objects only.
        (repo/'bad.py').write_text('x=1\n');report=mod.audit(repo);assert report['syntaxFailed']==1,report;assert report['files']==3,report;assert report['failures']==[{'path':'bad.py','kind':'python'}];assert 'SECRET' not in json.dumps(report);assert report['syntaxChecked']+report['syntaxSkipped']==3
        with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
        token='test-token-'+('z'*40);env=dict(os.environ,ARK101_AUDIT_TOKEN=token,ARK101_AUDIT_REPO=str(repo),ARK101_AUDIT_PORT=str(port),PYTHONDONTWRITEBYTECODE='1');p=subprocess.Popen([sys.executable,str(SERVICE/'server.py')],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        def req(path,auth=True,method='GET',data=None):
            q=urllib.request.Request(f'http://127.0.0.1:{port}'+path,data=data,method=method,headers={'Authorization':'Bearer '+token} if auth else {});return urllib.request.urlopen(q,timeout=25)
        try:
            for _ in range(60):
                try:
                    with req('/health') as res:assert json.load(res)['repoReady'];break
                except (OSError,urllib.error.URLError):time.sleep(.1)
            else:raise AssertionError('service not ready')
            try:req('/health',False);raise AssertionError('accepted no token')
            except urllib.error.HTTPError as e:assert e.code==401
            try:req('/v1/audit',True,'POST',b'{}');raise AssertionError('accepted body')
            except urllib.error.HTTPError as e:assert e.code==400
            with req('/v1/audit',True,'POST',b'') as res:remote=json.load(res)
            assert remote['commit']==report['commit'] and remote['syntaxFailed']==1
            try:req('/v1/execute',True,'POST',b'');raise AssertionError('accepted arbitrary execution route')
            except urllib.error.HTTPError as e:assert e.code==404
        finally:
            p.terminate();p.wait(timeout=5)
    print('PASS V101 Git snapshot audit + live local HTTP service: no code execution, no dirty-tree or secret leak, token required, fixed routes, no arbitrary body.')
if __name__=='__main__':main()
