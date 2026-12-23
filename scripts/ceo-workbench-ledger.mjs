import {openCeoWorkbench} from '../console/ceo-workbench-store.mjs';
import {readFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
const [mode,file,input]=process.argv.slice(2);if(!isAbsolute(file??''))throw Error('absolute ledger path required');
const ledger=openCeoWorkbench(file);
try{
 if(mode==='import'){if(!isAbsolute(input??''))throw Error('absolute input path required');console.log(JSON.stringify(ledger.importMarkdown(readFileSync(input,'utf8'))));}
 else if(mode==='list')console.log(JSON.stringify(ledger.list(),null,2));
 else if(mode==='export'){
  const {rows}=ledger.list();const esc=x=>String(x).replaceAll('|','\\|').replace(/[\r\n]+/g,' ');
  console.log('# CEO 助理工作台 — 导出备份\n\n| 编号 | 项目 | 工作内容 | 优先级 | 状态 | 最后更新 | 验收记录 |\n|---|---|---|---|---|---|---|');
  for(const r of rows)console.log('| '+[r.id,r.project,r.title,r.priority,r.status,new Date(r.updated_at).toISOString(),r.evidence].map(esc).join(' | ')+' |');
 }else if(mode==='update')console.log(JSON.stringify(ledger.update(JSON.parse(input))));
 else if(mode==='activity')console.log(JSON.stringify(ledger.reportActivity(JSON.parse(input))));
 else if(mode==='add')console.log(JSON.stringify(ledger.add(JSON.parse(input))));
 else throw Error('use import/list/export/update/add/activity');
}finally{ledger.close();}
