"""Real SQLite store and loopback HTTP; Docker execution is deliberately a fixture."""
import importlib.util,json,tempfile,threading,time,urllib.request,urllib.error,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('runner102',ROOT/'services/ark-runner/runner.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def raises(fn):
    try:fn()
    except m.RunnerError:return
    raise AssertionError('Expected RunnerError')
for path in ('../secret','/etc/passwd','a/../b','a/.env','a\\b','.git/config','a//b'):
    raises(lambda:m.safe_files([{'path':path,'content':'x'}]))
raises(lambda:m.safe_files([{'path':'a','content':'x'},{'path':'a/b','content':'y'}]));raises(lambda:m.safe_files([{'path':'A','content':'x'},{'path':'a','content':'y'}]))
profile={'image':'example/image@sha256:'+'a'*64,'argv':['/bin/sh','-c','fixture'],'timeout':2,'memory_mb':512}
args=m.docker_cmd(profile,Path('/tmp/source'),'a'*32)
for k in ('--read-only','--cap-drop','--network','none','runsc','--pids-limit','--memory','--cpus','--pull','never','65534:65534'):assert k in args
assert 'type=bind,src=/tmp/source,dst=/input,readonly' in args;assert '--privileged' not in args and '-p' not in args
with tempfile.TemporaryDirectory() as tmp:
    seen=[];gate=threading.Event()
    def fixture(profile,source,job,stop):
        seen.append((profile['argv'],(source/'main.py').read_text()));gate.set()
        for _ in range(100):
            if stop.is_set():return ('cancelled',None,'fixture cancelled')
            time.sleep(.01)
        return ('passed',0,'fixture output')
    store=m.Store(Path(tmp)/'state',{'python':profile},fixture);owner='b'*64;job='a'*32;body={'profile':'python','id':job,'files':[{'path':'main.py','content':'print(123)'}],'argv':['not trusted']};store.submit(owner,body);assert gate.wait(2);assert seen[0][0]==profile['argv'];assert store.submit(owner,body)['id']==job;raises(lambda:store.get('c'*64,job));store.cancel(owner,job)
    for _ in range(200):
        if store.get(owner,job)['status']=='cancelled':break
        time.sleep(.01)
    assert store.get(owner,job)['status']=='cancelled';assert store.get(owner,job)['output']=='fixture cancelled'
    server=m.ThreadingHTTPServer(('127.0.0.1',0),m.Handler);server.token='x'*40;server.store=store;thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();url=f'http://127.0.0.1:{server.server_port}/v1/jobs'
    def call(token,owner):
        req=urllib.request.Request(url,data=json.dumps({'action':'get','owner':owner,'id':job}).encode(),headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'});return json.load(urllib.request.urlopen(req,timeout=3))
    try:
        assert call(server.token,owner)['job']['status']=='cancelled'
        for token,user,status in [('bad',owner,401),(server.token,'c'*64,404)]:
            try:call(token,user)
            except urllib.error.HTTPError as e:assert e.code==status
            else:raise AssertionError('Unauthorized result')
    finally:server.shutdown();server.server_close();thread.join(2)
    assert m.Store(Path(tmp)/'state',{'python':profile},fixture).get(owner,job)['status']=='cancelled'
print('PASS V102 runner: path validation, fixed runsc command, SQLite job ownership/cancel/persistence, actual local HTTP auth. Container execution mocked; no isolation claim.')
