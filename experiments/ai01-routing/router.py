"""Isolated execution routing proof. No production installation or Dot API."""
import hashlib,json,re,sqlite3,time,uuid
FIXED={'git.inspect','repo.fetch','repo.test','provider.health','receipt.query'}
REVIEW={'provider.restart','operation.retry','repo.delete_branch','member.bind'}
REASON={'reason.text','reason.visual'}
ID=re.compile(r'^[A-Za-z0-9_.:-]{1,96}$')
class Queue:
 def __init__(self,path):
  self.db=sqlite3.connect(path,isolation_level=None,timeout=5)
  self.db.execute('PRAGMA journal_mode=WAL')
  self.db.execute('PRAGMA synchronous=FULL')
  self.db.execute('CREATE TABLE IF NOT EXISTS jobs (project TEXT NOT NULL,id TEXT NOT NULL,digest TEXT NOT NULL,request TEXT NOT NULL,route TEXT NOT NULL,state TEXT NOT NULL,claim TEXT,receipt TEXT,PRIMARY KEY(project,id))')
 def _read(self,project,id):
  row=self.db.execute('SELECT digest,request,route,state,claim,receipt FROM jobs WHERE project=? AND id=?',(project,id)).fetchone()
  if not row:return None
  return dict(zip(('digest','request','route','state','claim','receipt'),row))
 def submit(self,verified,req):
  # 'verified' is supplied by the trusted authenticated transport, never the request body.
  if not verified.get('authenticated') or not verified.get('owner_authorized') or req.get('project')!=verified.get('project'):raise PermissionError('unverified project or principal')
  if set(req)!= {'project','id','action','task_ref','input_digest'}:raise ValueError('strict request schema')
  if not all(isinstance(req[k],str) and ID.fullmatch(req[k]) for k in ['project','id','action','task_ref']):raise ValueError('invalid identifier')
  if not re.fullmatch(r'[0-9a-f]{64}',req['input_digest']):raise ValueError('missing input digest')
  action=req['action']
  if action not in verified.get('capabilities',()):raise PermissionError('action outside verified capability')
  if action in REVIEW:route='review';state='awaiting_review'
  elif action in FIXED:route='fixed';state='queued'
  elif action in REASON:route='dot_queue';state='queued'
  else:raise ValueError('unsupported typed action; no arbitrary commands')
  canonical=json.dumps(req,sort_keys=True,separators=(',',':')); dig=hashlib.sha256(canonical.encode()).hexdigest()
  self.db.execute('BEGIN IMMEDIATE')
  try:
   old=self._read(req['project'],req['id'])
   if old and old['digest']!=dig:raise ValueError('request ID conflict')
   if not old:self.db.execute('INSERT INTO jobs VALUES (?,?,?,?,?,?,NULL,NULL)',(req['project'],req['id'],dig,canonical,route,state))
   self.db.execute('COMMIT')
  except:self.db.execute('ROLLBACK');raise
  return self.status(verified,req['id'])
 def status(self,verified,id):
  if not verified.get('authenticated') or not verified.get('owner_authorized'):raise PermissionError('unverified principal')
  r=self._read(verified['project'],id)
  return None if not r else {'id':id,'route':r['route'],'state':r['state'],'receipt':json.loads(r['receipt']) if r['receipt'] else None}
 def claim(self,verified,id,route):
  if not verified.get('authenticated') or not verified.get('owner_authorized') or route not in ('fixed','dot_queue') or route not in verified.get('worker_routes',()):raise PermissionError('worker not authorized')
  claim=uuid.uuid4().hex
  result=self.db.execute("UPDATE jobs SET state='running',claim=? WHERE project=? AND id=? AND route=? AND state='queued'",(claim,verified['project'],id,route))
  return claim if result.rowcount==1 else None
 def finish(self,verified,id,claim,result,verified_effect):
  if not verified.get('authenticated') or not verified.get('owner_authorized'):raise PermissionError('worker not authenticated')
  r=self._read(verified['project'],id)
  if not r or r['route'] not in verified.get('worker_routes',()):raise PermissionError('worker route mismatch')
  if not isinstance(result,dict) or set(result)-{'status','evidence_digest','detail'}:raise ValueError('invalid result')
  # An agent's own claim is not action evidence. Only a trusted verifier can mark success.
  if verified_effect and not verified.get('effect_verifier'):raise PermissionError('independent effect verifier required')
  if verified_effect and not re.fullmatch(r'[0-9a-f]{64}',result.get('evidence_digest','')):raise ValueError('missing execution evidence')
  state='complete' if verified_effect and result.get('status')=='ok' else 'uncertain'
  rr=json.dumps(result,sort_keys=True)
  q=self.db.execute("UPDATE jobs SET state=?,receipt=? WHERE project=? AND id=? AND claim=? AND state='running'",(state,rr,verified['project'],id,claim))
  if q.rowcount!=1:raise ValueError('unknown/already consumed claim')
  return self.status(verified,id)
 def mark_uncertain(self,verified,id,claim):
  r=self._read(verified['project'],id)
  if not verified.get('authenticated') or not verified.get('owner_authorized') or not r or r['route'] not in verified.get('worker_routes',()):raise PermissionError('unverified worker')
  q=self.db.execute("UPDATE jobs SET state='uncertain' WHERE project=? AND id=? AND claim=? AND state='running'",(verified['project'],id,claim))
  return q.rowcount==1
