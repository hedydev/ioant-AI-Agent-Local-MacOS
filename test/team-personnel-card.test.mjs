import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../console/web/team-personnel-card.js',import.meta.url),'utf8');
const {createPersonnelCard}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('career and employee share only the frame and keep both supplied icons',t=>{
 const previous=globalThis.document;
 const element=tag=>({tag,attributes:{},children:[],dataset:{},append(...children){this.children.push(...children);},setAttribute(k,v){this.attributes[k]=v;}});
 globalThis.document={createElement:element};
 t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 for(const [kind,title,subtitle,status] of [['template','开发工程师','Developer','职业模板'],['employee','Dev A','开发工程师','工作中']]){
  const robot=element('robot'),occupation=element('occupation');
  const {card,body,actions}=createPersonnelCard({kind,title,subtitle,status,robot,occupation});
  assert.equal(card.dataset.personnelKind,kind);
  assert.equal(card.className,'talent-card personnel-card');
  const [head,realBody,realActions]=card.children;
  assert.equal(realBody,body);assert.equal(realActions,actions);
  const [icons,identity,badge]=head.children;
  assert.equal(icons.children[0].children[0],robot);
  assert.equal(icons.children[1].children[0],occupation);
  assert.equal(identity.children[0].textContent,title);
  assert.equal(identity.children[1].textContent,subtitle);
  assert.equal(badge.textContent,status);
  assert.equal(actions.children.length,0);
 }
});
