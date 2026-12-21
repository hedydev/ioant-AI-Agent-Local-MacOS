import {DEVELOPMENT_POLICY_REVISION} from './team-development-policy.mjs';
import {normalizeEmployeePersona} from './team-employee-persona.mjs';
import {DatabaseSync} from 'node:sqlite';
export function openTeamOnboardingStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS onboarding_receipts(project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,digest TEXT NOT NULL,profile_revision INTEGER NOT NULL,ack_at INTEGER,PRIMARY KEY(project,member,generation))");
 if(!db.prepare('PRAGMA table_info(onboarding_receipts)').all().some(c=>c.name==='policy_revision'))db.exec('ALTER TABLE onboarding_receipts ADD COLUMN policy_revision INTEGER NOT NULL DEFAULT 0');
 if(!db.prepare('PRAGMA table_info(onboarding_receipts)').all().some(c=>c.name==='persona_json'))db.exec('ALTER TABLE onboarding_receipts ADD COLUMN persona_json TEXT');
 const get=(p,m,g)=>db.prepare('SELECT * FROM onboarding_receipts WHERE project=? AND member=? AND generation=?').get(p,m,g)??null;
 return {
 get,
 issue(info,digest){
  if(!/^[a-f0-9]{64}$/.test(digest)||!Number.isSafeInteger(info.generation)||info.generation<1||!Number.isSafeInteger(info.profileRevision))throw Error('invalid_onboarding_receipt');
  db.prepare('INSERT INTO onboarding_receipts(project,member,generation,digest,profile_revision,ack_at,policy_revision) VALUES(?,?,?,?,?,NULL,?) ON CONFLICT(project,member,generation) DO UPDATE SET digest=excluded.digest,profile_revision=excluded.profile_revision,policy_revision=excluded.policy_revision,ack_at=CASE WHEN onboarding_receipts.digest=excluded.digest AND onboarding_receipts.policy_revision=excluded.policy_revision THEN onboarding_receipts.ack_at ELSE NULL END').run(info.projectKey,info.memberId,info.generation,digest,info.profileRevision,DEVELOPMENT_POLICY_REVISION);
  return get(info.projectKey,info.memberId,info.generation);
 },
 persona(p,m,g){const r=get(p,m,g);if(!r?.ack_at||!r.persona_json)return null;try{return normalizeEmployeePersona(JSON.parse(r.persona_json));}catch{return null;}},
 acknowledge(info,digest,extra){
  const persona=normalizeEmployeePersona(extra);
  if(db.prepare('UPDATE onboarding_receipts SET ack_at=COALESCE(ack_at,?),persona_json=COALESCE(persona_json,?) WHERE project=? AND member=? AND generation=? AND digest=? AND profile_revision=? AND policy_revision=?').run(Date.now(),persona?JSON.stringify(persona):null,info.projectKey,info.memberId,info.generation,digest,info.profileRevision,DEVELOPMENT_POLICY_REVISION).changes!==1)throw Error('onboarding_receipt_stale');
  return get(info.projectKey,info.memberId,info.generation);
 },
 ready(p,m,g,revision){const r=get(p,m,g);return !!r&&r.ack_at!==null&&r.profile_revision===revision&&r.policy_revision===DEVELOPMENT_POLICY_REVISION;},
 close(){db.close();}
 };
}
