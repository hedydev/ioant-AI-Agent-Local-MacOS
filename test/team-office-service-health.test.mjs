import test from 'node:test';
import assert from 'node:assert/strict';
import {officeHealthRows,officeHealthTone,paintOfficeHealthBoard} from '../console/web/team-office-health.js';
test('office blackboard shares only normalized Provider rows, distinguishes observed failure and unknown',()=>{
 const rows=officeHealthRows([{id:'black-relay',tone:'success'},{id:'m1',tone:'success'},{id:'i7',tone:'invalid'}]);
 assert.deepEqual(rows.map(r=>[r.id,r.tone]),[['m1','success'],['i7','neutral']]);
 assert.equal(officeHealthTone(rows),'neutral');assert.equal(officeHealthTone([]),'neutral');
 assert.equal(officeHealthTone([{tone:'success'}]),'success');
 assert.equal(officeHealthTone([...rows,{tone:'danger'}]),'danger');
});
test('drawn health signal is restrained and fully static with reduced motion',()=>{
 const paint=(rows,at,fixed)=>{
  const points=[];
  const c=new Proxy({lineTo(x,y){points.push([this.strokeStyle,this.globalAlpha,x,y]);}},{get(o,k){return k in o?o[k]:()=>{};},set(o,k,v){o[k]=v;return true;}});
  paintOfficeHealthBoard(c,0,0,420,225,rows,at,fixed);return points;
 };
 for(const tone of ['success','danger']){
  const rows=[{name:'m1',status:'fixture',tone}];
  assert.notDeepEqual(paint(rows,100,false),paint(rows,900,false));
  assert.deepEqual(paint(rows,100,true),paint(rows,900,true));
  assert.ok(paint(rows,100,false).every(x=>x[1]>.70&&x[1]<.95));
 }
 assert.equal(new Set(paint([],100,true).map(x=>x[3])).size,1);
});
