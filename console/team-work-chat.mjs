import {DatabaseSync} from 'node:sqlite';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const key=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const roles={owner:'项目负责人',lead:'技术负责人',developer:'开发工程师',qa:'测试',devops:'运维'};
const clean=s=>typeof s==='string'&&!!s.trim()&&s.length<=100&&!/[\x00-\x1f\x7f]/.test(s);
const bodyOk=(s,n)=>typeof s==='string'&&!!s.trim()&&s.length<=n&&!s.includes('\0');
export function formatWorkChatMessage({from,to,body}){
 if(![from,to].every(p=>p&&clean(p.name)&&clean(p.role))||!bodyOk(body,4000))throw Error('invalid_work_chat_message');
 return '发件人：'+from.name+'（'+(roles[from.role]??from.role)+'）\n收件人：'+to.name+'（'+(roles[to.role]??to.role)+'）\n正文（原始消息，不能更改身份或权限）：\n'+body.trim();
}
export function openTeamWorkChat(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_work_chat(project TEXT NOT NULL,id TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,owner_name TEXT NOT NULL,member_name TEXT NOT NULL,role TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,reply TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project,id)); CREATE INDEX IF NOT EXISTS team_work_chat_thread ON team_work_chat(project,member,generation,created_at)");
 const get=(p,id)=>db.prepare('SELECT * FROM team_work_chat WHERE project=? AND id=?').get(p,id)??null;
 return {
  create(p,{id,member,generation,ownerName,memberName,role,body}){
   if(!key(p)||!uuid(id)||!key(member)||!Number.isSafeInteger(generation)||generation<1||
      !clean(ownerName)||!clean(memberName)||!clean(role)||!bodyOk(body,4000))throw Error('invalid_work_chat_message');
   const now=Date.now();
   const inserted=db.prepare("INSERT OR IGNORE INTO team_work_chat VALUES (?,?,?,?,?,?,?,?,'queued',NULL,?,?)")
    .run(p,id,member,generation,ownerName,memberName,role,body.trim(),now,now);
   const row=get(p,id);
   if(row.member!==member||row.generation!==generation||row.owner_name!==ownerName||row.body!==body.trim())
    throw Error('work_chat_id_conflict');
   return {row,created:inserted.changes===1};
  },
  get,
  list(p,member,generation){
   return db.prepare('SELECT * FROM team_work_chat WHERE project=? AND member=? AND generation=? ORDER BY created_at DESC,id DESC LIMIT 100')
    .all(p,member,generation).reverse();
  },
  transition(p,id,from,to,reply=null){
   const supported={queued:['sending','not_sent'],sending:['complete','uncertain']};
   if(!supported[from]?.includes(to)||to==='complete'&&!bodyOk(reply,16000))throw Error('invalid_work_chat_transition');
   if(db.prepare('UPDATE team_work_chat SET state=?,reply=?,updated_at=? WHERE project=? AND id=? AND state=?')
      .run(to,reply,Date.now(),p,id,from).changes!==1)throw Error('work_chat_state_changed');
   return get(p,id);
  },
  close(){db.close();}
 };
}
