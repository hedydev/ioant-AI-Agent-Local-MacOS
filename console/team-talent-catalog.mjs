import {DatabaseSync} from 'node:sqlite';
import {validRole} from './team-project-types.mjs';
import {roleSpecialties} from './team-role-methods.mjs';
import {productTalent} from './team-product-talent.mjs';

const defaults=[
 ['lead','技术负责人','Technical Lead','把需求拆成可验收的任务，协调分工、依赖和风险。','organization','技术方案、任务依赖、人员缺口和验收结论'],
 ['developer','开发工程师','Developer','在约定的代码范围内实现功能、定位故障并验证修改。','tasks','代码变更、测试记录和待验证事项'],
 ['qa','测试工程师','QA Engineer','从用户视角独立验证指定版本，复现缺陷并检查回归。','permissions','验收用例、环境与版本、复现步骤和测试结论'],
 ['devops','运维工程师','DevOps Engineer','核对构建产物、发布条件与运行状态，准备故障恢复。','runtime','制品版本、部署回执、健康检查和回滚方案'],
 ['designer','UI/UX 设计师','UI/UX Designer','从用户目标出发，设计操作流程、界面层级和多端交互。','skills','交互原型、高保真关键屏、组件状态、标注和验收要点'],
 ['audio_designer','音频设计师','Audio Designer','设计原创游戏声音：UI、战斗、怪物和环境音效、背景音乐、动态混音。','skills','声音事件表、原创音频、授权清单、混音规格和测试证据'],
 ['writer','文档专员','Technical Writer','核对实现与版本证据，把操作步骤和限制写清楚。','knowledge','使用指南、版本说明和交接记录'],
 ['reviewer','代码审查员','Code Reviewer','独立检查变更是否满足需求，找出边界条件和回归风险。','roles','按影响排序的问题、代码位置、复现证据和修改建议']
].map(([role,label,english,responsibilities,icon,outputs])=>({role,label,english,responsibilities,icon,outputs,specialties:roleSpecialties(role),skills:[],requestedCapabilities:[],revision:0,builtin:true}));

// Static role information only. Do not expose other projects or custom templates.
export function builtinRoleDetails(role){
 const item=defaults.find(t=>t.role===role&&t.outputs);
 if(!item)return null;
 return {label:item.label,intro:item.responsibilities,outputs:item.outputs,methods:roleSpecialties(role)};
}
const teamDefaults=[
 ['development-standard','标准开发小组','完整的软件项目开发',['lead','developer','developer','qa','devops']],
 ['development-light','轻量开发小组','小型项目及独立产品',['lead','developer']],
 ['development-design','界面设计与开发小组','从交互原型、高保真设计到前端实现和独立验收',['lead','designer','developer','qa']],
 ['development-full','完整研发小组','复杂产品及长期维护',['lead','developer','developer','developer','qa','devops','designer','reviewer']]
].map(([id,label,description,roles])=>({id,label,description,revision:0,builtin:true,slots:roles.map((role,i)=>({id:'slot-'+(i+1),role,superior:i?'slot-1':null}))}));
defaults.push(productTalent);
const builtinTeams=new Map(teamDefaults.map(t=>[t.id,t]));
const builtin=new Map(defaults.map(t=>[t.role,t]));
const identifier=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
function string(v,max){return typeof v==='string'&&v.trim()&&v.trim().length<=max;}
export function openTeamTalentCatalog(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_talent_catalog(role TEXT PRIMARY KEY,data TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS team_group_templates(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const getTeam=id=>builtinTeams.get(id)??JSON.parse(db.prepare('SELECT data FROM team_group_templates WHERE id=?').get(id)?.data??'null');
 const get=role=>builtin.get(role)??JSON.parse(db.prepare('SELECT data FROM team_talent_catalog WHERE role=?').get(role)?.data??'null');
 return {
  get,
  getTeam,
  listTeams(){return [...teamDefaults,...db.prepare('SELECT data FROM team_group_templates ORDER BY id').all().map(r=>JSON.parse(r.data))];},
  saveTeam(input){
   const {id,label,description,slots,expectedRevision}=input??{};
   if(!identifier(id)||builtinTeams.has(id)||!string(label,100)||!string(description,4000)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!Array.isArray(slots)||slots.length<1||slots.length>12)throw Error('invalid_team_template');
   const byId=new Map();
   for(const slot of slots){if(!slot||!identifier(slot.id)||byId.has(slot.id)||!validRole(slot.role)||!get(slot.role)||!(slot.superior===null||identifier(slot.superior)))throw Error('invalid_team_slot');byId.set(slot.id,slot);}
   const roots=slots.filter(s=>s.superior===null);
   if(roots.length!==1||roots[0].role!=='lead'||slots.filter(s=>s.role==='lead').length!==1)throw Error('invalid_team_lead');
   for(const slot of slots){const seen=new Set();let current=slot;while(current){if(seen.has(current.id))throw Error('team_template_cycle');seen.add(current.id);if(current.superior===null)break;current=byId.get(current.superior);if(!current)throw Error('team_template_superior_missing');}}
   db.exec('BEGIN IMMEDIATE');
   try{
    if((getTeam(id)?.revision??0)!==expectedRevision)throw Error('stale_team_template');
    const t={id,label:label.trim(),description:description.trim(),slots:slots.map(({id,role,superior})=>({id,role,superior})),revision:expectedRevision+1,builtin:false};
    db.prepare('INSERT INTO team_group_templates VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id,JSON.stringify(t));db.exec('COMMIT');return t;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  list(){return [...defaults,...db.prepare('SELECT data FROM team_talent_catalog ORDER BY role').all().map(r=>JSON.parse(r.data)).filter(t=>!builtin.has(t.role))];},
  save(input){
   const {role,label,english,responsibilities,skills=[],requestedCapabilities=[],expectedRevision}=input??{};
   if(!validRole(role)||builtin.has(role)||!string(label,100)||!string(english,100)||!string(responsibilities,4000)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||![skills,requestedCapabilities].every(a=>Array.isArray(a)&&a.length<=100&&a.every(identifier)))throw Error('invalid_talent_template');
   db.exec('BEGIN IMMEDIATE');
   try{
    if((get(role)?.revision??0)!==expectedRevision)throw Error('stale_talent_template');
    const t={role,label:label.trim(),english:english.trim(),responsibilities:responsibilities.trim(),skills:[...new Set(skills)],requestedCapabilities:[...new Set(requestedCapabilities)],icon:'people',revision:expectedRevision+1,builtin:false};
    db.prepare('INSERT INTO team_talent_catalog VALUES(?,?) ON CONFLICT(role) DO UPDATE SET data=excluded.data').run(role,JSON.stringify(t));db.exec('COMMIT');return t;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  close(){db.close();}
 };
}
