import {DatabaseSync} from 'node:sqlite';
export function openTeamOnboardingStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS onboarding_receipts(project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,digest TEXT NOT NULL,profile_revision INTEGER NOT NULL,ack_at INTEGER,PRIMARY KEY(project,member,generation))");
 const get=(p,m,g)=>db.prepare('SELECT * FROM onboarding_receipts WHERE project=? AND member=? AND generation=?').get(p,m,g)??null;
 return {
 get,
 issue(info,digest){
  if(!/^[a-f0-9]{64}$/.test(digest)||!Number.isSafeInteger(info.generation)||info.generation<1||!Number.isSafeInteger(info.profileRevision))throw Error('invalid_onboarding_receipt');
  db.prepare('INSERT INTO onboarding_receipts VALUES(?,?,?,?,?,NULL) ON CONFLICT(project,member,generation) DO UPDATE SET digest=excluded.digest,profile_revision=excluded.profile_revision,ack_at=CASE WHEN onboarding_receipts.digest=excluded.digest THEN onboarding_receipts.ack_at ELSE NULL END').run(info.projectKey,info.memberId,info.generation,digest,info.profileRevision);
  return get(info.projectKey,info.memberId,info.generation);
 },
 acknowledge(info,digest){
  if(db.prepare('UPDATE onboarding_receipts SET ack_at=COALESCE(ack_at,?) WHERE project=? AND member=? AND generation=? AND digest=? AND profile_revision=?').run(Date.now(),info.projectKey,info.memberId,info.generation,digest,info.profileRevision).changes!==1)throw Error('onboarding_receipt_stale');
  return get(info.projectKey,info.memberId,info.generation);
 },
 ready(p,m,g,revision){const r=get(p,m,g);return !!r&&r.ack_at!==null&&r.profile_revision===revision;},
 close(){db.close();}
 };
}
