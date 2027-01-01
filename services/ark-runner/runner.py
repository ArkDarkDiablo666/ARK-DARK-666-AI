#!/usr/bin/env python3
"""Dedicated runner VM only. Trusted gateway, untrusted code runs in preconfigured runsc containers.
No network, no host secrets, no arbitrary commands or images from requests. Runtime isolation must be validated on host.
"""
from __future__ import annotations
import argparse, hashlib, hmac, json, os, re, shutil, sqlite3, subprocess, tempfile, threading, time, uuid
from pathlib import Path, PurePosixPath
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
MAX_BODY=196608; MAX_OUTPUT=24000; MAX_FILES=40; MAX_JOBS=2
NAME=re.compile(r'^[a-z][a-z0-9_-]{0,31}$'); ID=re.compile(r'^[a-f0-9]{32}$'); OWNER=re.compile(r'^[a-f0-9]{64}$')
IMAGE=re.compile(r'^[a-zA-Z0-9._:/-]+@sha256:[a-f0-9]{64}$')
class RunnerError(Exception):
    def __init__(self,message,status=400): super().__init__(message);self.status=status

def safe_files(files):
    if not isinstance(files,list) or not 1<=len(files)<=MAX_FILES:raise RunnerError('Invalid file list')
    result={}; total=0
    for row in files:
        if not isinstance(row,dict):raise RunnerError('Invalid file')
        name=row.get('path');content=row.get('content')
        if not isinstance(name,str) or len(name)>180 or not re.fullmatch(r'[A-Za-z0-9_./-]+',name) or not isinstance(content,str) or '\0' in content:raise RunnerError('Invalid file')
        parts=name.split('/')
        if any(not p or p in ('.','..') or p.startswith('.') or p.lower() in ('node_modules','credentials','secrets','id_rsa') for p in parts):raise RunnerError('Protected or unsafe path')
        key=name.lower()
        if any(key==k or key.startswith(k+'/') or k.startswith(key+'/') for k in result):raise RunnerError('Duplicate or conflicting path')
        data=content.encode();total+=len(data)
        if total>130000:raise RunnerError('File data too large',413)
        result[key]=(name,data)
    return list(result.values())

def load_profiles(path):
    raw=json.loads(Path(path).read_text());profiles={}
    if not isinstance(raw,dict) or not 1<=len(raw)<=20:raise RunnerError('Configure at least one approved runtime profile')
    for key,p in raw.items():
        if not NAME.fullmatch(key) or not isinstance(p,dict) or not IMAGE.fullmatch(str(p.get('image',''))) or not isinstance(p.get('argv'),list) or not 1<=len(p['argv'])<=20 or any(not isinstance(x,str) or not x or len(x)>2000 or '\0' in x for x in p['argv']):raise RunnerError('Invalid profile configuration')
        timeout=p.get('timeout',90);memory=p.get('memory_mb',512)
        if type(timeout) is not int or not 1<=timeout<=300 or type(memory) is not int or not 128<=memory<=2048:raise RunnerError('Invalid runtime resource configuration')
        profiles[key]={'image':p['image'],'argv':p['argv'],'timeout':timeout,'memory_mb':memory}
    return profiles

def docker_cmd(profile,source,job):
    if not ID.fullmatch(job) or ',' in str(source):raise RunnerError('Invalid mount path')
    return ['docker','run','--rm','--pull','never','--name','ark102-'+job,'--label','ark102.runner=1','--runtime','runsc','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--user','65534:65534','--pids-limit','128','--memory',str(profile['memory_mb'])+'m','--memory-swap',str(profile['memory_mb'])+'m','--cpus','1.5','--ulimit','nofile=512:512','--log-driver','none','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777','--tmpfs','/work:rw,exec,nosuid,nodev,size=256m,mode=1777','--mount','type=bind,src='+str(source)+',dst=/input,readonly','--workdir','/work','--env','HOME=/work','--entrypoint',profile['argv'][0],profile['image'],*profile['argv'][1:]]

def docker_ready(profiles):
    try:
        output=subprocess.check_output(['docker','info','--format','{{json .Runtimes}}'],timeout=8,stderr=subprocess.DEVNULL)
        if 'runsc' not in json.loads(output):return False
        subprocess.run(['docker','image','inspect',*[p['image'] for p in profiles.values()]],timeout=8,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        return True
    except (OSError,ValueError,subprocess.SubprocessError):return False

class Store:
    def __init__(self,root,profiles,execute=None):
        self.root=Path(root).resolve();self.root.mkdir(mode=0o700,parents=True,exist_ok=True);self.profiles=profiles;self.execute=execute or self.docker_execute;self.lock=threading.Lock();self.jobs={};self.db=self.root/'jobs.sqlite3'
        with self.conn() as db:
            db.execute('CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,owner TEXT NOT NULL,profile TEXT NOT NULL,status TEXT NOT NULL,created REAL NOT NULL,updated REAL NOT NULL,exit_code INTEGER,output TEXT NOT NULL DEFAULT "")')
            interrupted=db.execute("SELECT id FROM jobs WHERE status IN ('queued','running','cancelling','cleanup_failed','interrupted')").fetchall();db.execute("UPDATE jobs SET status='interrupted',updated=? WHERE status IN ('queued','running','cancelling')",(time.time(),))
        if execute is None:
            for row in interrupted:
                if not self.remove_container(row['id']):
                    with self.conn() as db:db.execute("UPDATE jobs SET status='cancelling' WHERE id=?",(row['id'],))
                    raise RunnerError('Cannot verify cleanup of interrupted container; inspect dedicated host before restart',503)
            for leftover in self.root.glob('ark102-input-*'):
                if leftover.is_dir() and not leftover.is_symlink():shutil.rmtree(leftover)
    def conn(self):
        db=sqlite3.connect(self.db,timeout=5);db.row_factory=sqlite3.Row;return db
    def get(self,owner,job):
        if not isinstance(job,str) or not ID.fullmatch(job):raise RunnerError('Invalid job id')
        with self.conn() as db: r=db.execute('SELECT id,profile,status,created,updated,exit_code,output FROM jobs WHERE owner=? AND id=?',(owner,job)).fetchone()
        if not r:raise RunnerError('Job not found',404)
        return dict(r)
    def submit(self,owner,body):
        profile=body.get('profile');job=body.get('id');files=safe_files(body.get('files'))
        if not isinstance(profile,str) or profile not in self.profiles or not isinstance(job,str) or not ID.fullmatch(job):raise RunnerError('Unknown runtime or job id')
        with self.lock:
            with self.conn() as db:
                old=db.execute('SELECT owner FROM jobs WHERE id=?',(job,)).fetchone()
                if old:
                    if old['owner']!=owner:raise RunnerError('Job not found',404)
                    return self.get(owner,job)
                if len(self.jobs)>=MAX_JOBS:raise RunnerError('Runner busy',429)
                db.execute("DELETE FROM jobs WHERE updated<? AND status NOT IN ('queued','running','cancelling')",(time.time()-7*86400,))
                db.execute('INSERT INTO jobs(id,owner,profile,status,created,updated) VALUES(?,?,?,?,?,?)',(job,owner,profile,'queued',time.time(),time.time()))
            stop=threading.Event();self.jobs[job]=stop
            threading.Thread(target=self.work,args=(job,profile,files,stop),daemon=True).start()
        return self.get(owner,job)
    def cancel(self,owner,job):
        r=self.get(owner,job)
        with self.lock:
            if job in self.jobs:
                self.jobs[job].set()
                with self.conn() as db:db.execute("UPDATE jobs SET status='cancelling',updated=? WHERE id=? AND status IN ('queued','running')",(time.time(),job))
        return self.get(owner,job)
    def work(self,job,profile,files,stop):
        status='failed';code=None;out='Runner failed before execution.'
        try:
            with self.conn() as db:db.execute("UPDATE jobs SET status='running',updated=? WHERE id=? AND status='queued'",(time.time(),job))
            if stop.is_set():status='cancelled';out='Cancelled before execution.'
            else:
                with tempfile.TemporaryDirectory(prefix='ark102-input-',dir=self.root) as tmp:
                    source=Path(tmp);source.chmod(0o755)
                    for name,data in files:
                        p=source.joinpath(*PurePosixPath(name).parts);p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data);p.chmod(0o444)
                    # Container uid must traverse nested directories through its mount.
                    for p in source.rglob('*'):
                        if p.is_dir():p.chmod(0o755)
                    status,code,out=self.execute(self.profiles[profile],source,job,stop)
        except Exception:pass
        finally:
            with self.lock:
                if stop.is_set() and status!='cleanup_failed':status='cancelled'
                with self.conn() as db:db.execute('UPDATE jobs SET status=?,exit_code=?,output=?,updated=? WHERE id=?',(status,code,str(out)[-MAX_OUTPUT:],time.time(),job))
                self.jobs.pop(job,None)
    @staticmethod
    def remove_container(job):
        if ID.fullmatch(job):
            try:
                # If container auto-removed, inspect reports no such container. Verify daemon is reachable.
                subprocess.run(['docker','rm','-f','ark102-'+job],timeout=10,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                names=subprocess.check_output(['docker','ps','-a','--filter','name=^/ark102-'+job+'$','--format','{{.Names}}'],timeout=8,stderr=subprocess.DEVNULL).decode().splitlines()
                return 'ark102-'+job not in names
            except (OSError,subprocess.SubprocessError):return False
        return False
    def docker_execute(self,profile,source,job,stop):
        if stop.is_set():return 'cancelled',None,''
        if not docker_ready({'current':profile}):return 'blocked',None,'runsc runtime or approved local image unavailable.'
        p=subprocess.Popen(docker_cmd(profile,source,job),stdout=subprocess.PIPE,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL)
        output=bytearray()
        def drain():
            try:
                while True:
                    chunk=p.stdout.read(4096)
                    if not chunk:break
                    output.extend(chunk)
                    if len(output)>MAX_OUTPUT:del output[:-MAX_OUTPUT]
            except OSError:pass
        reader=threading.Thread(target=drain,daemon=True);reader.start();deadline=time.monotonic()+profile['timeout'];status='failed'
        try:
            while p.poll() is None and not stop.is_set() and time.monotonic()<deadline:time.sleep(.15)
            if stop.is_set():status='cancelled'
            elif p.poll() is None:status='timeout'
            else:status='passed' if p.returncode==0 else 'failed'
        finally:
            # Terminate client first, then remove the exact named container; cleanup also on timeout.
            if p.poll() is None:
                p.terminate()
                try:p.wait(timeout=3)
                except subprocess.TimeoutExpired:p.kill();p.wait()
            clean=self.remove_container(job);reader.join(timeout=3)
            if not clean:status='cleanup_failed'
        return status,p.returncode,bytes(output).decode('utf-8','replace')

class Handler(BaseHTTPRequestHandler):
    def setup(self):super().setup();self.connection.settimeout(10)
    def log_message(self,*args):pass
    def reply(self,status,data):
        raw=json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def do_POST(self):
        try:
            if not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+self.server.token):raise RunnerError('Unauthorized',401)
            if self.path!='/v1/jobs':raise RunnerError('Not found',404)
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX_BODY:raise RunnerError('Body too large or missing',413)
            b=json.loads(self.rfile.read(n));owner=b.get('owner');action=b.get('action')
            if not isinstance(owner,str) or not OWNER.fullmatch(owner):raise RunnerError('Invalid owner')
            s=self.server.store
            if action=='health':result={'service':'ark-runner-v102','ready':docker_ready(s.profiles),'profiles':list(s.profiles),'isolation':'configured runsc only; host validation required'}
            elif action=='submit':result={'job':s.submit(owner,b)}
            elif action=='get':result={'job':s.get(owner,b.get('id'))}
            elif action=='cancel':result={'job':s.cancel(owner,b.get('id'))}
            else:raise RunnerError('Unknown action')
            self.reply(200,result)
        except RunnerError as e:self.reply(e.status,{'error':str(e)})
        except (ValueError,AttributeError,UnicodeError):self.reply(400,{'error':'Invalid JSON or data'})
        except Exception:self.reply(503,{'error':'Runner unavailable'})

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');a=p.parse_args();profiles=load_profiles(os.environ.get('ARK102_RUNNER_PROFILES','/etc/ark-ai/runner-profiles.json'))
    if not docker_ready(profiles):raise SystemExit('runsc runtime or pinned local image unavailable')
    if a.check:print('Runtime and images detected; isolation is not independently verified.');return
    token=os.environ.get('ARK102_RUNNER_TOKEN','');
    if len(token)<32:raise SystemExit('Set runner token')
    s=ThreadingHTTPServer(('127.0.0.1',int(os.environ.get('ARK102_RUNNER_PORT','8742'))),Handler);s.token=token;s.store=Store(os.environ.get('ARK102_RUNNER_STATE','/var/lib/ark-runner'),profiles);s.serve_forever()
if __name__=='__main__':main()
