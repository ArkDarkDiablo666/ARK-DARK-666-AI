"""Git fixture and fake model/GitHub responses. No remote write or AI call."""
import importlib.util,tempfile,subprocess,json,os,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('code102',ROOT/'scripts/ark-autonomy-code-v102.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def rejects(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('Expected rejection')
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)/'repo';root.mkdir();paths={'index.html':'<html></html>','functions/api/generate.js':'export {};','ark66-worker/test-all74.mjs':'export {};','lib/gen/chat.js':'export const value=1;\n','js/chat-notify.js':'export {};'}
    for name,data in paths.items():p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(data)
    subprocess.run(['git','init','-q',str(root)],check=True);subprocess.run(['git','-C',str(root),'add','.'],check=True);subprocess.run(['git','-C',str(root),'-c','user.email=fixture@example.com','-c','user.name=Fixture','commit','-qm','fixture'],check=True)
    commit=m.head(root);source=m.source(root,commit,['lib/gen/chat.js']);assert source['lib/gen/chat.js']=='export const value=1;\n';rejects(lambda:m.source(root,commit,['index.html']));rejects(lambda:m.source(root,commit,['js/chat-notify.js']));rejects(lambda:m.make_plan(source,[{'path':'lib/gen/chat.js','old':'missing','new':'x'}]));rejects(lambda:m.make_plan(source,[{'path':'../secret','old':'1','new':'2'}]));
    m.model_request=lambda sys,user:{'edits':[{'path':'lib/gen/chat.js','old':'value=1','new':'value=2'}]};plan=Path(tmp)/'plan.json';rejects(lambda:m.propose(root,['lib/gen/chat.js'],'fix',plan,False));m.propose(root,['lib/gen/chat.js'],'fix',plan,True);raw=plan.read_bytes();assert json.loads(raw)['base_commit']==commit;assert (root/'lib/gen/chat.js').read_text()==paths['lib/gen/chat.js'];
    os.environ.update(ARK102_GITHUB_REPOSITORY='example/ark',ARK102_GITHUB_BASE_BRANCH='main');m.github_token=lambda repo:'fixture-token';calls=[]
    def fake(repo,token,path,body=None,method=None):
        calls.append((path,body));responses={'/git/ref/heads/main':{'object':{'sha':commit}},'/git/commits/'+commit:{'tree':{'sha':'tree'}},'/git/blobs':{'sha':'blob'},'/git/trees':{'sha':'candidate-tree'},'/git/commits':{'sha':'candidate'},'/git/refs':{},'/pulls':{'html_url':'https://github.com/example/ark/pull/1'}};return responses[path]
    m.github=fake;rejects(lambda:m.publish(root,plan,'wrong','main'));assert not calls;m.publish(root,plan,hashlib.sha256(raw).hexdigest(),'main');assert calls[-1][0]=='/pulls' and calls[-1][1]['draft'];assert calls[-2][1]['ref'].startswith('refs/heads/ark/evolution/v102-');assert (root/'lib/gen/chat.js').read_text()==paths['lib/gen/chat.js'];assert not any('/merge' in path or '/deployments' in path for path,_ in calls)
    if __import__('shutil').which('node'):
        assert m.candidate_static(root,plan)['passed']
        report=Path(tmp)/'report.json';report.write_text(json.dumps({'status':'done','nodes':[{'op':'diagnose','status':'done','result':{'findings':[{'task':'chat','severity':'high','key':'error:chat','evidence':'fixture','action':'fix'}]}}]}));cycle_out=Path(tmp)/'cycle.json'
        m.model_request=lambda sys,user,*args: {'decision':'approve','risk':'low'} if 'Review this' in sys else {'edits':[{'path':'lib/gen/chat.js','old':'value=1','new':'value=2'}]}
        before=len(calls);m.cycle(root,report,cycle_out,True,False);assert cycle_out.exists() and len(calls)==before
print('PASS V102 candidate generation: real Git, exact replacements, path protection, explicit source consent and SHA/base approval; fake GitHub draft PR only.')
