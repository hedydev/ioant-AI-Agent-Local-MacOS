import {DatabaseSync} from 'node:sqlite';
export function openTeamResourcePool(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS resource_limits(provider TEXT PRIMARY KEY,capacity INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS resource_leases(id TEXT PRIMARY KEY,provider TEXT NOT NULL,project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,state TEXT NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS resource_member_active ON resource_leases(project,member) WHERE state IN ('active','uncertain')");
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
 const get=id=>db.prepare('SELECT * FROM resource_leases WHERE id=?').get(id);
 const used=p=>db.prepare("SELECT count(*) AS n FROM resource_leases WHERE provider=? AND state IN ('active','uncertain')").get(p).n;
 return {
  get,
  configure(provider,capacity){if(!valid(provider)||!Number.isSafeInteger(capacity)||capacity<0||capacity>10000)throw Error('invalid_resource_capacity');db.prepare('INSERT INTO resource_limits VALUES(?,?) ON CONFLICT(provider) DO UPDATE SET capacity=excluded.capacity').run(provider,capacity);},
  acquire({id,provider,projectKey,memberId,generation}={}){
   if(![id,provider,projectKey,memberId].every(valid)||!Number.isSafeInteger(generation)||generation<1)throw Error('invalid_resource_lease');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(id);
    if(old){if(old.provider!==provider||old.project!==projectKey||old.member!==memberId||old.generation!==generation)throw Error('resource_identity_conflict');db.exec('COMMIT');return old;}
    const limit=db.prepare('SELECT capacity FROM resource_limits WHERE provider=?').get(provider)?.capacity??0;
    if(used(provider)>=limit)throw Error('resource_capacity_exhausted');
    if(db.prepare("SELECT id FROM resource_leases WHERE project=? AND member=? AND state IN ('active','uncertain')").get(projectKey,memberId))throw Error('resource_member_busy');
    db.prepare("INSERT INTO resource_leases VALUES(?,?,?,?,?,'active')").run(id,provider,projectKey,memberId,generation);
    const row=get(id);db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  transition(id,{expectedState,state,verified=false}={}){
   if(!({active:['uncertain','released'],uncertain:['released']}[expectedState]?.includes(state))||(state==='released'&&verified!==true))throw Error('resource_transition_denied');
   if(db.prepare('UPDATE resource_leases SET state=? WHERE id=? AND state=?').run(state,id,expectedState).changes!==1)throw Error('resource_transition_conflict');
   return get(id);
  },
  status(provider){const capacity=db.prepare('SELECT capacity FROM resource_limits WHERE provider=?').get(provider)?.capacity??0;const active=used(provider);return {provider,capacity,active,available:Math.max(0,capacity-active)};},
  close(){db.close();}
 };
}
