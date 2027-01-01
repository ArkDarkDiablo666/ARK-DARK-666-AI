import base64,copy,importlib.util,json,os,shutil,subprocess,tempfile,time,unittest
from pathlib import Path
from unittest.mock import patch
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('up105',HERE/'ark-upgrade-v105.py');u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
quality=u.load('quality105','ark-quality-v105.py');release=u.load('release105','ark-release-v105.py');smoke=u.load('smoke105','ark-stage-smoke-v105.py')
A='a'*40;B='b'*40;C='c'*40;D='d'*64
V1='11111111-1111-1111-1111-111111111111';V2='22222222-2222-2222-2222-222222222222';DEP='33333333-3333-3333-3333-333333333333';DEP2='44444444-4444-4444-4444-444444444444'
def git(root,*args):return subprocess.check_output(['git','-C',str(root),*args],stderr=subprocess.DEVNULL).decode().strip()
def fixture(root):
 root.mkdir();subprocess.run(['git','init','-qb','main',str(root)],check=True)
 for n in ('index.html','functions/api/generate.js','ark66-worker/test-all74.mjs','lib/gen/chat.js','js/chat-scroll.js'):
  p=root/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_text('export const value = 1;\n',encoding='utf8')
 git(root,'add','.');git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.test','commit','-qm','fixture');return git(root,'rev-parse','HEAD')
def manifest(base,id='job-1'):
 return {'schema':'ark-upgrade-v105','id':id,'base':base,'goal':'Fix a fixture product issue','sourceConsent':True,'allowDraft':False,'requireStaging':True,'stages':[{'goal':'first','acceptance':'test value','files':['lib/gen/chat.js']},{'goal':'second','acceptance':'test scroll','files':['js/chat-scroll.js']}]}
class Tests(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory();self.d=Path(self.t.name);self.state=u.private_dir(self.d/'state',True);self.s=u.Store(self.state);self.repo=self.d/'repo';self.sha=fixture(self.repo);self.env=patch.dict(os.environ,{'ARK102_GITHUB_REPOSITORY':'fixture/demo','ARK102_GITHUB_BASE_BRANCH':'main','ARK105_SOURCE_CONSENT':'1','ARK102_CODE_MODEL':'model-a','ARK102_REVIEW_MODEL':'model-b','ARK105_SEND_CI_RECEIPT':'0','ARK105_AUTO_DRAFT':'0','ARK105_CF_ACCOUNT_ID':'1'*32,'ARK105_CF_WORKER':'ark-test','ARK105_CF_D1_ID':DEP,'ARK105_ALLOW_RELEASE':'1','ARK105_ALLOW_D1_RESTORE':'1','ARK101_AUDIT_TOKEN':'x'*40,'ARK105_ALLOW_AUDIT_HEAL':'1'});self.env.start()
 def tearDown(self):self.env.stop();self.t.cleanup()
 def sync(self,state,base):
  self.assertEqual(base,self.sha);p=state/'snapshots'/base;p.parent.mkdir(exist_ok=True);shutil.copytree(self.repo,p);return p,base
 def model(self,system,body,override=None):
  if override:return {'decision':'approve','risk':'low'}
  path=next(iter(body['files']));return {'edits':[{'path':path,'old':'value = 1','new':'value = 2'}]}
 def engine(self,**kw):
  return u.Engine(self.s,sync=self.sync,develop_fn=lambda root,d,lessons:u.develop(root,d,self.model,lessons),review_fn=lambda root,d,path:u.review(root,d,path,self.model),publish_fn=kw.pop('publish_fn',lambda *a:{'pr':10,'head':B}),ci_fn=kw.pop('ci_fn',lambda *a:{'passed':True,'head':B,'base':self.sha,'pull_request':10,'run_id':50}),stage_fn=kw.pop('stage_fn',lambda *a:{'passed':True,'head':B,'run_id':60}),**kw)
 def test_manifest_policy(self):
  m=manifest(self.sha);self.s.enroll(m);self.s.enroll(m);bad=copy.deepcopy(m);bad['goal']='other';self.assertRaises(ValueError,self.s.enroll,bad)
  for path in ('lib/auth.js','admin.html','js/notify.js','scripts/ark-upgrade-v105.py','lib/gen/agent-v86.js','../x','ark66-worker/package.json'):
   b=manifest(self.sha,'bad');b['stages'][0]['files']=[path];self.assertRaises(ValueError,u.validate_manifest,b)
  self.assertRaises(ValueError,self.s.enroll,manifest(self.sha,'job-2'))
 def test_snapshot_sync_git(self):
  def api(repo,token,path):return {'name':'main','protected':True,'commit':{'sha':self.sha}}
  def execute(args,**kw):
   if args[1]=='clone':
    # Local Git fixture replaces ONLY the remote transport.
    return subprocess.run(['git','clone','--no-checkout','--no-hardlinks','--branch','main',str(self.repo),args[-1]],capture_output=True)
   return subprocess.run(args,**kw)
  p,sha=u.snapshot(self.state,self.sha,api,lambda *_:'fixture-token',execute);self.assertEqual(sha,self.sha);self.assertEqual(git(p,'rev-parse','HEAD'),sha);self.assertEqual(git(self.repo,'status','--porcelain'),'');self.assertRaises(ValueError,u.snapshot,self.state,B,api,lambda *_:'fixture-token',execute)
  self.assertRaises(ValueError,u.snapshot,self.state,self.sha,lambda *a:{'name':'main','protected':False,'commit':{'sha':self.sha}},lambda *_:'fixture',execute)
 def test_full_workflow_restart(self):
  self.s.enroll(manifest(self.sha));e=self.engine();out=e.tick('job-1');self.assertEqual(out['phase'],'ready');self.assertEqual(out['milestone'],2);h=out['candidateHash'];p=u.candidate_path(self.state,'job-1');plan=json.loads(p.read_bytes());self.assertEqual(len(plan['files']),2);self.assertTrue(all('value = 2' in f['content'] for f in plan['files']));self.assertEqual(git(self.repo,'status','--porcelain'),'');self.assertRaises(ValueError,e.step,'job-1','wrong')
  self.s=u.Store(self.state);e=self.engine();self.assertEqual(e.tick('job-1',h)['phase'],'waiting_ci');self.assertEqual(e.tick('job-1')['phase'],'waiting_staging');self.assertEqual(e.tick('job-1')['phase'],'complete');self.assertEqual(self.s.lessons()[0]['ci_run'],50);self.assertEqual(self.s.lessons()[0]['stage_run'],60);self.assertEqual(e.tick('job-1')['phase'],'complete')
 def test_wrong_ci_blocks(self):
  self.s.enroll(manifest(self.sha));e=self.engine(ci_fn=lambda *a:{'passed':True,'head':C,'base':self.sha,'pull_request':10,'run_id':50});r=e.tick('job-1');e.tick('job-1',r['candidateHash']);out=e.tick('job-1');self.assertEqual(out['phase'],'waiting_ci');self.assertEqual(out['error'],'operation_blocked');self.assertEqual(self.s.lessons(),[])
 def test_uncertain_publish_no_retry(self):
  attempts=[]
  def pub(*a):attempts.append(1);raise OSError('timeout after request')
  self.s.enroll(manifest(self.sha));e=self.engine(publish_fn=pub);out=e.tick('job-1');self.assertEqual(e.tick('job-1',out['candidateHash'])['phase'],'uncertain');self.assertEqual(e.tick('job-1')['phase'],'uncertain');self.assertEqual(len(attempts),1)
 def test_recovery_and_lock(self):
  self.s.enroll(manifest(self.sha));self.s.claim('job-1','queued','queued');self.assertRaises(ValueError,self.s.claim,'job-1','queued','queued');self.assertRaises(ValueError,self.s.recover,'job-1');
  with self.s.db() as db:db.execute('UPDATE jobs SET updated=0')
  self.assertEqual(self.s.recover('job-1')['phase'],'blocked')
 def test_benchmark(self):
  samples=[{'case':str(i),'ms':100,'ok':True,'score':1} for i in range(20)];v={'schema':'ark105-benchmark','dataset_sha256':D,'model':'m','baseline':{'commit':A,'samples':samples},'candidate':{'commit':B,'samples':[dict(x,ms=80) for x in samples]}};self.assertTrue(u.benchmark(v)['recommended']);v['candidate']['samples'][0]['ok']=False;self.assertFalse(u.benchmark(v)['recommended']);v['candidate']['samples'][0]['case']='duplicate';self.assertRaises(ValueError,u.benchmark,v)
 def test_package_metadata_and_lock(self):
  p={'name':'fixture','version':'1.0.0','license':'MIT','dist':{'tarball':'https://registry.npmjs.org/fixture/-/fixture-1.0.0.tgz','integrity':'sha512-'+('A'*86)+'=='},'engines':{'node':'>=20'}}
  self.assertEqual(quality.package_metadata('fixture','1.0.0',lambda *a,**k:p)['license'],'MIT');self.assertRaises(ValueError,quality.package_metadata,'fixture','latest',lambda *a,**k:p);p['scripts']={'postinstall':'x'};self.assertRaises(ValueError,quality.package_metadata,'fixture','1.0.0',lambda *a,**k:p)
  lock=json.loads((HERE.parent/'ark66-worker/package-lock.json').read_bytes());quality.validate_lock(lock);bad=copy.deepcopy(lock);bad['packages']['node_modules/evil']={'resolved':'https://bad.test/a','integrity':'sha512-x'};self.assertRaises(ValueError,quality.validate_lock,bad,lock)
 def test_healing_cooldown(self):
  calls=[]
  for t in (10000,10001,10002,10003):quality.heal(self.s,True,lambda:False,lambda:calls.append(1) or True,lambda:t)
  self.assertEqual(calls,[1]);self.assertTrue(quality.heal(self.s,False,lambda:True,clock=lambda:10004)['healthy'])
 def test_staging_gate(self):
  wf='.github/workflows/stage.yml';raw=b'workflow';h=u.code.hash256(raw);job={'name':'staging','head_sha':B,'status':'completed','conclusion':'success','steps':[{'name':n,'status':'completed','conclusion':'success'} for n in ('Verify candidate SHA','Build and test','Deploy isolated staging','Live integration smoke')]}
  def api(repo,token,path):
   if path.startswith('/branches/'):return {'protected':True,'commit':{'sha':B}}
   if path.startswith('/contents/'):return {'type':'file','encoding':'base64','content':base64.b64encode(raw).decode()}
   if path.startswith('/actions/workflows/'):return {'workflow_runs':[{'head_sha':B,'head_branch':'ark-staging','workflow_id':3,'event':'workflow_dispatch','path':wf,'run_number':1,'run_attempt':1,'status':'completed','conclusion':'success','id':4}]}
   return {'total_count':1,'jobs':[job]}
  with patch.dict(os.environ,{'ARK105_STAGING_BRANCH':'ark-staging','ARK105_STAGING_WORKFLOW_ID':'3','ARK105_STAGING_WORKFLOW_PATH':wf,'ARK105_STAGING_WORKFLOW_SHA256':h,'ARK105_STAGING_JOB':'staging'}):
   self.assertTrue(u.staging_check(self.repo,B,api,lambda *_:'fixture')['passed']);job['steps'][3]['conclusion']='skipped';self.assertRaises(ValueError,u.staging_check,self.repo,B,api,lambda *_:'fixture')
 def test_canary_and_rollback_journal(self):
  active={'id':DEP,'versions':{V1:95,V2:5}};now=int(time.time());metrics={'schema':'ark105-canary-metrics','deployment':DEP,'versions':active['versions'],'start':now-900,'end':now,'stats':{V1:{'requests':100,'errors':0,'p95_ms':100},V2:{'requests':100,'errors':5,'p95_ms':100}}};self.assertEqual(release.assess(metrics,active,V1,V2,now)['decision'],'rollback');metrics['stats'][V2]['errors']=0;self.assertEqual(release.assess(metrics,active,V1,V2,now)['decision'],'advance');metrics['stats'][V2]['requests']=1;self.assertRaises(ValueError,release.assess,metrics,active,V1,V2,now)
  class CF:
   account='1'*32;worker='ark-test'
   def split(self,expected,versions):self.args=(expected,versions);return {'id':DEP2,'versions':versions}
  cf=CF();plan={'action':'canary','account':cf.account,'expected':active,'target':{V1:90,V2:10}};h=u.digest(plan);self.assertRaises(ValueError,release.apply_plan,cf,self.state,plan,'wrong');self.assertEqual(release.apply_plan(cf,self.state,plan,h)['state'],'api_confirmed');self.assertRaises(ValueError,release.apply_plan,cf,self.state,plan,h)
 def test_d1_requires_separate_ack(self):
  current='00000002-00000002-00004e2f-'+'a'*32;target='00000001-00000002-00004e2f-'+'a'*32
  class CF:
   account='1'*32;database=DEP
   def bookmark(self):return current
   def restore(self,b):return {'bookmark':b,'previous_bookmark':current}
  cf=CF();m={'schema':'ark105-d1-recovery','account':cf.account,'database':DEP,'writesFrozen':True,'lossReviewed':True,'targetBookmark':target,'currentBookmark':current};plan=release.d1_plan(cf,m);self.assertRaises(ValueError,release.apply_plan,cf,self.state,plan,u.digest(plan));self.assertEqual(release.apply_plan(cf,self.state,plan,u.digest(plan),'I_ACCEPT_D1_DATA_LOSS')['state'],'d1_restore_requested')
 def test_journey_validation(self):
  f={'schema':'ark105-staging-journeys','journeys':[{'tab':t,'page':'/admin.html' if t=='admin' else '/index.html','steps':[{'op':'click','selector':'#fixture'},{'op':'assert-text','selector':'#output','value':'done'}]} for t in smoke.TABS]};self.assertEqual(len(smoke.validate(f)),12);f['journeys'].pop();self.assertRaises(ValueError,smoke.validate,f)
if __name__=='__main__':unittest.main()
