import {DatabaseSync} from 'node:sqlite';
export function openTeamOrganizationGraph(file,{members}={}){
 if(!members)throw Error('organization_members_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS reporting_edges(project TEXT NOT NULL,superior TEXT NOT NULL,subordinate TEXT NOT NULL,kind TEXT NOT NULL,scope TEXT NOT NULL,priority INTEGER NOT NULL,PRIMARY KEY(project,superior,subordinate,kind,scope))');
 const list=p=>db.prepare('SELECT superior,subordinate,kind,scope,priority FROM reporting_edges WHERE project=? ORDER BY priority DESC,superior,subordinate,kind,scope').all(p);
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
 return {
  list,
  add(p,{superior,subordinate,kind,scope='project',priority=0}={}){
   if(![p,superior,subordinate,kind,scope].every(valid)||superior===subordinate||!Number.isSafeInteger(priority)||priority<0||priority>1000)throw Error('invalid_reporting_edge');
   if(!members.get(p,superior)||!members.get(p,subordinate))throw Error('reporting_member_missing');
   db.exec('BEGIN IMMEDIATE');
   try{
    const edges=list(p),seen=new Set(),pending=[subordinate];
    while(pending.length){const id=pending.pop();if(id===superior)throw Error('reporting_cycle');if(seen.has(id))continue;seen.add(id);for(const e of edges)if(e.superior===id)pending.push(e.subordinate);}
    db.prepare('INSERT INTO reporting_edges VALUES(?,?,?,?,?,?) ON CONFLICT(project,superior,subordinate,kind,scope) DO UPDATE SET priority=excluded.priority').run(p,superior,subordinate,kind,scope,priority);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return {superior,subordinate,kind,scope,priority};
  },
  remove(p,{superior,subordinate,kind,scope='project'}){return db.prepare('DELETE FROM reporting_edges WHERE project=? AND superior=? AND subordinate=? AND kind=? AND scope=?').run(p,superior,subordinate,kind,scope).changes===1;},
  relationships(p,id){const edges=list(p);const superiors=edges.filter(e=>e.subordinate===id),subordinates=edges.filter(e=>e.superior===id);const parents=new Set(superiors.map(e=>e.superior));return {superiors,subordinates,peers:[...new Set(edges.filter(e=>parents.has(e.superior)&&e.subordinate!==id).map(e=>e.subordinate))]};},
  close(){db.close();}
 };
}
