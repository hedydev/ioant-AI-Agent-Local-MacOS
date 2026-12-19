import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTaskPlanReviews} from '../console/web/team-plan-review-ui.js';

const element=tag=>({tag,children:[],textContent:'',append(...kids){this.children.push(...kids);},replaceChildren(){this.children=[];}});
const allText=e=>[e.textContent,...e.children.flatMap(allText)];

test('task board shows nested planning separately, with ownership and prerequisite titles',t=>{
 const original=globalThis.document;
 globalThis.document={createElement:element};
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
 const root=element('div');
 const plan={requestId:'r',version:2,state:'finalized',nodes:[
  {id:'build',parentId:null,kind:'phase',title:'实现'},
  {id:'group',parentId:'build',kind:'group',title:'模块'},
  {id:'logic',parentId:'group',kind:'task',title:'规则',memberId:'a',generation:1,requirements:'产出状态机',acceptance:['测试通过'],dependsOn:[]},
  {id:'merge',parentId:'build',kind:'task',title:'集成',memberId:'b',generation:1,requirements:'接口对齐',acceptance:['可玩'],dependsOn:['logic']}
 ],feedback:[{nodeId:'logic',decision:'accept'},{nodeId:'merge',decision:'accept'}]};
 renderTaskPlanReviews(root,{taskPlanReviews:[plan],productRequests:[{id:'r',body:'贪吃蛇'}],
  members:[{id:'a',name:'Dev A',generation:1},{id:'b',name:'Dev B',generation:2}]});
 const text=allText(root).join('\n');
 assert.match(text,/贪吃蛇 · 第 2 版 · 已定稿 · 未生成任务/);
 assert.match(text,/阶段：实现[\s\S]*子任务组：模块[\s\S]*规则 · Dev A · 已接受/);
 assert.match(text,/集成 · Dev B · 人员绑定已变更[\s\S]*依赖：规则/);
 renderTaskPlanReviews(root,{taskPlanReviews:[]});
 assert.equal(root.children.length,0);
});
