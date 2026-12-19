import {DatabaseSync} from 'node:sqlite';
export function openTeamOrganizationGraph(file,{members}={}){
 if(!members)throw Error('organization_members_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS reporting_edges(project TEXT NOT NULL,superior TEXT NOT NULL,subordinate TEXT NOT NULL,kind TEXT NOT NULL,scope TEXT NOT NULL,priority INTEGER NOT NULL,PRIMARY KEY(project,superior,subordinate,kind,scope))');
 db.exec('CREATE TABLE IF NOT EXISTS reporting_defaults_seen(project TEXT NOT NULL,member TEXT NOT NULL,PRIMARY KEY(project,member))');
 db.exec('CREATE TABLE IF NOT EXISTS reporting_default_lead(project TEXT PRIMARY KEY,lead TEXT NOT NULL)');
 const active=(p,id)=>{try{const r=members.get(p,id);return r&&r.state!=='retired';}catch(e){if(e.message==='member_not_found')return false;throw e;}};
 const list=p=>db.prepare('SELECT superior,subordinate,kind,scope,priority FROM reporting_edges WHERE project=? ORDER BY priority DESC,superior,subordinate,kind,scope').all(p).filter(e=>active(p,e.superior)&&active(p,e.subordinate));
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
 return {
  list,
  ensureDefaults(p){
   const roster=members.list(p),leads=roster.filter(m=>m.role==='lead');
   if(leads.length!==1)return 0;
   const lead=leads[0];let count=0;
   db.exec('BEGIN IMMEDIATE');
   try{
    const priorLead=db.prepare('SELECT lead FROM reporting_default_lead WHERE project=?').get(p);
    if(priorLead&&priorLead.lead!==lead.id)db.prepare('DELETE FROM reporting_defaults_seen WHERE project=?').run(p);
    db.prepare('INSERT INTO reporting_default_lead(project,lead) VALUES (?,?) ON CONFLICT(project) DO UPDATE SET lead=excluded.lead').run(p,lead.id);
    const edges=list(p);
    for(const m of roster){
     if(m.id===lead.id||db.prepare('SELECT 1 FROM reporting_defaults_seen WHERE project=? AND member=?').get(p,m.id))continue;
     if(!edges.some(e=>e.subordinate===m.id)){
      const pending=[m.id],seen=new Set();let cycle=false;
      while(pending.length){const id=pending.pop();if(id===lead.id){cycle=true;break;}if(seen.has(id))continue;seen.add(id);for(const e of edges)if(e.superior===id)pending.push(e.subordinate);}
      if(!cycle){db.prepare('INSERT INTO reporting_edges VALUES(?,?,?,?,?,?)').run(p,lead.id,m.id,'reporting','project',0);edges.push({superior:lead.id,subordinate:m.id});count++;}
     }
     db.prepare('INSERT INTO reporting_defaults_seen VALUES(?,?)').run(p,m.id);
    }
    db.exec('COMMIT');return count;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  add(p,{superior,subordinate,kind,scope='project',priority=0}={}){
   if(![p,superior,subordinate,kind,scope].every(valid)||superior===subordinate||!Number.isSafeInteger(priority)||priority<0||priority>1000)throw Error('invalid_reporting_edge');
   if(!active(p,superior)||!active(p,subordinate))throw Error('reporting_member_missing');
   db.exec('BEGIN IMMEDIATE');
   try{
    const edges=list(p),seen=new Set(),pending=[subordinate];
    while(pending.length){const id=pending.pop();if(id===superior)throw Error('reporting_cycle');if(seen.has(id))continue;seen.add(id);for(const e of edges)if(e.superior===id)pending.push(e.subordinate);}
    db.prepare('INSERT INTO reporting_edges VALUES(?,?,?,?,?,?) ON CONFLICT(project,superior,subordinate,kind,scope) DO UPDATE SET priority=excluded.priority').run(p,superior,subordinate,kind,scope,priority);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return {superior,subordinate,kind,scope,priority};
  },
  setDirectSuperior(p,{subordinate,superior}={}){
   if(![p,subordinate].every(valid)||!(superior===null||valid(superior))||superior===subordinate)throw Error('invalid_reporting_edge');
   if(!active(p,subordinate)||(superior!==null&&!active(p,superior)))throw Error('reporting_member_missing');
   db.exec('BEGIN IMMEDIATE');
   try{
    db.prepare("DELETE FROM reporting_edges WHERE project=? AND subordinate=? AND kind='reporting' AND scope='project'").run(p,subordinate);
    if(superior!==null){const edges=list(p),seen=new Set(),pending=[subordinate];while(pending.length){const id=pending.pop();if(id===superior)throw Error('reporting_cycle');if(seen.has(id))continue;seen.add(id);for(const e of edges)if(e.superior===id)pending.push(e.subordinate);}
     db.prepare('INSERT INTO reporting_edges VALUES(?,?,?,?,?,?)').run(p,superior,subordinate,'reporting','project',100);}
    db.prepare('INSERT OR IGNORE INTO reporting_defaults_seen VALUES(?,?)').run(p,subordinate);
    db.exec('COMMIT');return {subordinate,superior};
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  remove(p,{superior,subordinate,kind,scope='project'}){return db.prepare('DELETE FROM reporting_edges WHERE project=? AND superior=? AND subordinate=? AND kind=? AND scope=?').run(p,superior,subordinate,kind,scope).changes===1;},
  relationships(p,id){const edges=list(p);const superiors=edges.filter(e=>e.subordinate===id),subordinates=edges.filter(e=>e.superior===id);const parents=new Set(superiors.map(e=>e.superior));return {superiors,subordinates,peers:[...new Set(edges.filter(e=>parents.has(e.superior)&&e.subordinate!==id).map(e=>e.subordinate))]};},
  close(){db.close();}
 };
}
