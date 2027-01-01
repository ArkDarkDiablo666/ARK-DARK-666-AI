from pathlib import Path
import importlib.util,os,tempfile,subprocess,json,hashlib,unittest
from unittest.mock import patch
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('ops104',HERE/'ark-operations-v104.py');ops=importlib.util.module_from_spec(spec);spec.loader.exec_module(ops)
class Tests(unittest.TestCase):
 def test_smoke(self):
  with tempfile.TemporaryDirectory() as td,patch.dict(os.environ,{'ARK104_SMOKE_ORIGIN':'https://fixture.example'}):
   d=Path(td);(d/'.ark74-build.json').write_text('{"complete":true}');expected={}
   for n in ops.FILES:
    p=d/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(n.encode());expected[n]=n.encode()
   self.assertTrue(ops.smoke(d,lambda u:expected[u.split('fixture.example/',1)[1]])['passed']);self.assertFalse(ops.smoke(d,lambda u:b'wrong')['passed']);self.assertFalse(ops.smoke(d,lambda u:(_ for _ in ()).throw(OSError()))['passed']);(d/'index.html').unlink();self.assertRaises(ValueError,ops.fingerprint,d)
 def test_ci(self):
  head='a'*40;ev={'passed':True,'head':head};sent=[]
  def post(url,headers,**kwargs):
   sent.append((url,headers,kwargs));return {'id':'ark/demo:1:1'}
  with patch.dict(os.environ,{'ARK104_RECEIPT_ORIGIN':'https://fixture.example','ARK104_CI_RECEIPT_TOKEN':'x'*40,'ARK103_FEED_TOKEN':'y'*40}):
   self.assertEqual(ops.ci_record(Path('.'),1,head,lambda *_:ev,post)['receipt']['id'],'ark/demo:1:1');self.assertEqual(sent[0][0],'https://fixture.example/api/ark-ci-receipt-v104');self.assertRaises(ValueError,ops.ci_record,Path('.'),1,head,lambda *_:{'passed':True,'head':'b'*40},post)
 def test_impact(self):
  with tempfile.TemporaryDirectory() as td:
   r=Path(td);subprocess.run(['git','init','-q',str(r)],check=True);(r/'lib').mkdir();(r/'lib/a.js').write_text('import b from "./b.js";\nexport default b;');(r/'lib/b.js').write_text('export {c} from "./c.js";');(r/'lib/c.js').write_text('export const c=1;');subprocess.run(['git','-C',str(r),'add','.'],check=True);subprocess.run(['git','-C',str(r),'-c','user.name=Fixture','-c','user.email=fixture@example.com','commit','-qm','fixture'],check=True);v=ops.impact(r,'lib/b.js');self.assertEqual(v['dependencies'],[{'path':'lib/c.js','depth':1}]);self.assertEqual(v['dependents'],[{'path':'lib/a.js','depth':1}]);(r/'lib/a.js').write_text('');self.assertEqual(ops.impact(r,'lib/b.js')['dependents'],v['dependents'])
 def test_rollback(self):
  a='11111111-1111-1111-1111-111111111111';b='22222222-2222-2222-2222-222222222222';sha='a'*40;active=[a];calls=[]
  def remote(url,headers,**kw):
   calls.append((url,kw.get('method')))
   if url.endswith('/rollback'):active[0]=b;d={'id':b}
   elif url.endswith('/'+b):d={'id':b,'project_name':'ark-test','environment':'production','is_skipped':False,'latest_stage':{'name':'deploy','status':'success'},'deployment_trigger':{'metadata':{'commit_hash':sha,'commit_dirty':False}}}
   else:d={'canonical_deployment':{'id':active[0],'environment':'production'}}
   return {'success':True,'result':d}
  with patch.dict(os.environ,{'ARK104_CF_ACCOUNT_ID':'1'*32,'ARK104_CF_PAGES_PROJECT':'ark-test','ARK104_CF_ROLLBACK_TOKEN':'x'*40,'ARK104_ALLOW_PAGES_ROLLBACK':'1'}):
   self.assertEqual(ops.rollback_pages(a,b,sha,call=remote)['mode'],'plan');self.assertFalse(any(x[1]=='POST' for x in calls));self.assertRaises(ValueError,ops.rollback_pages,a,b,sha,True,'wrong',remote);self.assertFalse(any(x[1]=='POST' for x in calls));self.assertTrue(ops.rollback_pages(a,b,sha,True,a+':'+b,remote)['targetObserved']);self.assertRaises(ValueError,ops.rollback_pages,a,b,sha,call=remote)
if __name__=='__main__':unittest.main()
