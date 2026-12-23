import hashlib, pathlib, tempfile, unittest
from router import Queue
DIG='a'*64
class Test(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(); self.p=pathlib.Path(self.tmp.name)/'q.sqlite';self.q=Queue(self.p)
  self.v={'authenticated':True,'owner_authorized':True,'project':'lab','capabilities':['git.inspect','repo.test','provider.health','provider.restart','operation.retry','reason.text','reason.visual'],'worker_routes':['fixed','dot_queue']}
 def tearDown(self): self.q.db.close();self.tmp.cleanup()
 def req(self,action='git.inspect',id='job1',project='lab'):return {'id':id,'project':project,'action':action,'task_ref':'registered_fixture','input_digest':DIG}
 def test_fixed(self):
  self.assertEqual(self.q.submit(self.v,self.req())['route'],'fixed')
 def test_dot(self):self.assertEqual(self.q.submit(self.v,self.req('reason.visual'))['route'],'dot_queue')
 def test_review(self):
  self.assertEqual(self.q.submit(self.v,self.req('provider.restart'))['state'],'awaiting_review'); self.assertIsNone(self.q.claim(self.v,'job1','fixed'))
 def test_cross_scope(self):
  with self.assertRaises(PermissionError):self.q.submit(self.v,self.req(project='other'))
 def test_spoof(self):
  with self.assertRaises(ValueError):self.q.submit(self.v,{**self.req(),'owner_authorized':True})
 def test_unverified(self):
  with self.assertRaises(PermissionError):self.q.submit({**self.v,'owner_authorized':False},self.req())
 def test_replay(self):
  a=self.q.submit(self.v,self.req());self.assertEqual(a,self.q.submit(self.v,self.req()))
  with self.assertRaises(ValueError):self.q.submit(self.v,self.req('repo.test'))
 def test_claim_fence(self):
  self.q.submit(self.v,self.req());c=self.q.claim(self.v,'job1','fixed');self.assertIsNotNone(c);self.assertIsNone(self.q.claim(self.v,'job1','fixed'))
  with self.assertRaises(ValueError):self.q.finish({**self.v,'effect_verifier':True},'job1','wrong',{'status':'ok','evidence_digest':DIG},True)
  self.assertEqual(self.q.finish({**self.v,'effect_verifier':True},'job1',c,{'status':'ok','evidence_digest':DIG},True)['state'],'complete')
 def test_worker_cannot_self_verify(self):
  self.q.submit(self.v,self.req());c=self.q.claim(self.v,'job1','fixed')
  with self.assertRaises(PermissionError):self.q.finish(self.v,'job1',c,{'status':'ok','evidence_digest':DIG},True)
  self.assertEqual(self.q.status(self.v,'job1')['state'],'running')
 def test_uncertain_no_replay(self):
  self.q.submit(self.v,self.req());c=self.q.claim(self.v,'job1','fixed');self.assertTrue(self.q.mark_uncertain(self.v,'job1',c));self.assertEqual(self.q.submit(self.v,self.req())['state'],'uncertain');self.assertIsNone(self.q.claim(self.v,'job1','fixed'))
 def test_false_receipt(self):
  self.q.submit(self.v,self.req());c=self.q.claim(self.v,'job1','fixed');self.assertEqual(self.q.finish(self.v,'job1',c,{'status':'ok'},False)['state'],'uncertain')
 def test_persists(self):
  self.q.submit(self.v,self.req());self.q.db.close();self.q=Queue(self.p);self.assertEqual(self.q.status(self.v,'job1')['state'],'queued')
 def test_no_cross_read(self):
  self.q.submit(self.v,self.req());self.assertIsNone(self.q.status({**self.v,'project':'other'},'job1'))
if __name__=='__main__':unittest.main()
