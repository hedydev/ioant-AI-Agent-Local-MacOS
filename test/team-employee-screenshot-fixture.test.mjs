import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {createEmployeeScreenshotFixture,screenshotChallengePrompt} from '../console/team-employee-screenshot-fixture.mjs';

test('the expected answer is not disclosed in the file metadata or prompt',()=>{
 const f=createEmployeeScreenshotFixture({nextDigit:()=>8});
 const p=screenshotChallengePrompt({requestId:'7'.repeat(8)+'-0000-4000-8000-'+'0'.repeat(12),taskId:'fixture-qa',commit:'a'.repeat(40)});
 assert.ok(p.includes('eight blue digits'));assert.ok(!p.includes('88888888'));
 assert.ok(!JSON.stringify(f.attachment).includes('88888888'));
 assert.equal(f.syntheticAnswerDigest,createHash('sha256').update('88888888').digest('hex'));
 assert.equal(f.attachment.sha256,createHash('sha256').update(f.bytes).digest('hex'));
 assert.ok(f.bytes.length<1024*1024);
});
test('the proof code is in the image pixels; PNG has no textual chunks',()=>{
 const a=createEmployeeScreenshotFixture({nextDigit:()=>8}),b=createEmployeeScreenshotFixture({nextDigit:()=>2});
 const kinds=[],payload=[];
 for(let i=8;i<a.bytes.length;){
  const n=a.bytes.readUInt32BE(i),k=a.bytes.toString('ascii',i+4,i+8);kinds.push(k);
  if(k==='IDAT')payload.push(a.bytes.subarray(i+8,i+8+n));i+=n+12;
 }
 assert.deepEqual(kinds,['IHDR','IDAT','IEND']);
 const p=inflateSync(Buffer.concat(payload));assert.equal(p.length,(520*3+1)*142);
 assert.deepEqual([...p.subarray((33+6)*(520*3+1)+(23+10)*3+1,(33+6)*(520*3+1)+(23+10)*3+4)],[21,44,70]);
 assert.notEqual(a.attachment.sha256,b.attachment.sha256);
});
