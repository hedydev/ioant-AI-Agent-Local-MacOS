import {DatabaseSync} from 'node:sqlite';
import {validRole} from './team-project-types.mjs';

const defaults=[
 ['lead','技术负责人','Technical Lead','架构设计、需求分析、团队协调','organization'],
 ['developer','开发工程师','Developer','代码开发、重构、问题修复','tasks'],
 ['qa','测试工程师','QA Engineer','功能测试、回归测试、质量验收','permissions'],
 ['devops','运维工程师','DevOps Engineer','构建、部署、日志与服务维护','runtime'],
 ['designer','UI/UX 设计师','UI/UX Designer','界面设计、交互体验','skills'],
 ['writer','文档专员','Technical Writer','技术文档、知识整理','knowledge'],
 ['reviewer','代码审查员','Code Reviewer','独立审查、风险检查','roles']
].map(([role,label,english,responsibilities,icon])=>({role,label,english,responsibilities,icon,skills:[],requestedCapabilities:[],revision:0,builtin:true}));
const builtin=new Map(defaults.map(t=>[t.role,t]));
const identifier=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
function string(v,max){return typeof v==='string'&&v.trim()&&v.trim().length<=max;}
export function openTeamTalentCatalog(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_talent_catalog(role TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const get=role=>builtin.get(role)??JSON.parse(db.prepare('SELECT data FROM team_talent_catalog WHERE role=?').get(role)?.data??'null');
 return {
  get,
  list(){return [...defaults,...db.prepare('SELECT data FROM team_talent_catalog ORDER BY role').all().map(r=>JSON.parse(r.data))];},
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
