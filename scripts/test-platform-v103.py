from pathlib import Path
import base64,hashlib,importlib.util,json,os,subprocess,sys,tempfile
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('ark103',here/'ark-platform-v103.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def reject(f):
    try:f()
    except (ValueError,OSError):return
    raise AssertionError('Expected rejection')
with tempfile.TemporaryDirectory() as td:
    p=Path(td);root=p/'repo';root.mkdir();content={'index.html':'<html></html>','functions/api/generate.js':'export {};','ark66-worker/test-all74.mjs':'export {};','lib/gen/chat.js':'export const searchable=1;\n','lib/secret.txt':'hidden','lib/gen/leaked-fixture.js':'const key = "ghp_0123456789abcdef";','scripts/unsafe.py':'bad'}
    for name,text in content.items():f=root/name;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(text)
    subprocess.run(['git','init','-q',str(root)],check=True);subprocess.run(['git','-C',str(root),'add','.'],check=True);subprocess.run(['git','-C',str(root),'-c','user.name=Fixture','-c','user.email=fixture@example.com','commit','-qm','test'],check=True)
    out=p/'index.sqlite';info=m.build_index(root,out);assert info['commit']==m.code.head(root);hits=m.search_index(out,'searchable')['hits'];assert hits and hits[0]['path']=='lib/gen/chat.js';assert not m.search_index(out,'ghp')['hits'];assert not m.search_index(out,'hidden')['hits'];reject(lambda:m.build_index(root,out))
    assert info['suspected_or_binary_skips']==1
    sha='a'*40;base='b'*40;repo='example/ark';wf='.github/workflows/ark.yml';wf_bytes=b'name: trusted';digest=hashlib.sha256(wf_bytes).hexdigest()
    os.environ.update(ARK102_GITHUB_REPOSITORY=repo,ARK102_GITHUB_BASE_BRANCH='main',ARK103_CI_WORKFLOW_ID='42',ARK103_CI_WORKFLOW_PATH=wf,ARK103_CI_WORKFLOW_SHA256=digest,ARK103_CI_REQUIRED_JOBS='verify',ARK103_CI_REQUIRED_STEPS='Build,Regression tests')
    fixture={'bad':None};calls=[]
    def api(r,t,path):
        calls.append(path);assert r==repo and t=='read-only-fixture'
        if path=='/pulls/1':return {'state':'open','head':{'sha':sha,'repo':{'full_name':repo}},'base':{'sha':base,'ref':'main','repo':{'full_name':repo}},'changed_files':1}
        if path.startswith('/pulls/1/files'):return [{'filename':'index.html' if fixture['bad']=='path' else 'lib/gen/chat.js','status':'modified'}]
        if path.startswith('/contents/'):
            return {'type':'file','encoding':'base64','content':base64.b64encode(b'bad' if fixture['bad']=='workflow' else wf_bytes).decode()}
        if path.startswith('/actions/workflows/'):
            good={'head_sha':sha,'workflow_id':42,'event':'pull_request','path':wf+'@refs/heads/main','pull_requests':[{'number':1}],'run_number':2,'run_attempt':1,'status':'completed','conclusion':'success','id':90};return {'workflow_runs':[good,{**good,'run_number':3,'conclusion':'failure'}] if fixture['bad']=='latest' else [good]}
        if path.startswith('/actions/runs/'):
            return {'total_count':1,'jobs':[{'name':'verify','head_sha':base if fixture['bad']=='sha' else sha,'status':'completed','conclusion':'success','steps':[{'name':'Build','status':'completed','conclusion':'success'},{'name':'Regression tests','status':'completed','conclusion':'skipped' if fixture['bad']=='skip' else 'success'}]}]}
        raise AssertionError(path)
    check=lambda:m.release_check(root,1,sha,api,lambda repo:'read-only-fixture')
    assert check()['passed'];assert all(not any(k in x for k in ('/merge','/deployments')) for x in calls)
    for bad in ('workflow','path','latest','sha','skip'):fixture['bad']=bad;reject(check)
    spec2=importlib.util.spec_from_file_location('controller103',here/'ark-controller-v103.py');c=importlib.util.module_from_spec(spec2);spec2.loader.exec_module(c);import time
    state=p/'controller';state.mkdir();os.environ['ARK103_ALLOW_AUTO_CYCLE']='1';now=int(time.time()*1000);data={'schema':'ark103-evidence-feed','at':now,'findings':[{'key':'error:chat','task':'chat','severity':'high','evidence':'8/20 requests failed','action':'investigate','observed':now}]};seen=[]
    def execute(root,report,output,consent,pr):
        assert consent and not pr;seen.append(report);output.write_text('{}')
    reject(lambda:c.cycle(root,state,False,fetch=lambda:data,execute=execute));r=c.cycle(root,state,True,fetch=lambda:data,execute=execute);assert r['state']=='candidate_prepared';assert c.cycle(root,state,True,fetch=lambda:data,execute=execute)['state']=='deduplicated';assert len(seen)==1;reject(lambda:c.select({**data,'at':0}));
    spec3=importlib.util.spec_from_file_location('security103',here/'ark-security-v103.py');sec=importlib.util.module_from_spec(spec3);spec3.loader.exec_module(sec);rules=p/'rules.yml';rules.write_text('rules: []');res=sec.gate(root,rules,which=lambda name:None);assert not res['passed'] and len(res['scanners'])==3
    from types import SimpleNamespace
    res=sec.gate(root,rules,which=lambda name:'/fixture/'+name,execute=lambda *a,**kw:SimpleNamespace(returncode=0));assert res['passed'];res=sec.gate(root,rules,which=lambda name:'/fixture/'+name,execute=lambda *a,**kw:SimpleNamespace(returncode=1));assert not res['passed']
print('PASS V103: real committed Git/SQLite FTS index; protected scope, exact workflow hash and head SHA, rejects skipped/failed/latest CI (GitHub fixture).')
