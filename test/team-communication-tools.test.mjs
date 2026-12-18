import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamCommunicationTools} from '../console/team-communication-tools.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
test('communication derives sender from verified identity and rejects spoofed arguments',async()=>{
 let generation=1;
 const members={get:(p,id)=>p==='p'&&['a','b'].includes(id)?{id,generation,session_key:'s',state:'idle',role:'developer'}:null,list:()=>[]};
 const mailbox=openTeamMailbox(':memory:',{members});
 try{
 const tools=createTeamCommunicationTools({members,profiles:{get:()=>null},organization:{relationships:()=>({superiors:[]})},mailbox,resolveIdentity:async()=>({verified:true,projectKey:'p',memberId:'a',generation:1,sessionKey:'s'}),authorizeProject:async()=>true});
 const input={recipient:'b',requestKey:'1',type:'question',body:'Help'};
 const msg=await tools.call('openclaw_team_message_send',input,{});
 assert.equal(msg.sender,'a');
 await assert.rejects(tools.call('openclaw_team_message_send',{...input,sender:'b'},{}),/invalid_communication/);
 assert.deepEqual(await tools.call('openclaw_team_message_inbox',{},{}),[]);
 generation=2;
 await assert.rejects(tools.call('openclaw_team_message_send',input,{}),/stale/);
 }finally{mailbox.close();}
});
