import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const read=(name)=>readFileSync(new URL('../console/web/'+name,import.meta.url),'utf8');
const {listOwnerActions,orderWorkContacts}=await import('data:text/javascript;base64,'+Buffer.from(read('team-owner-inbox.js')).toString('base64'));

test('Lead is pinned without mutating provider roster or replacing employee identity',()=>{
 const members=Object.freeze([{id:'dev-a',role:'developer'},{id:'lead-c',role:'lead'},{id:'dev-b',role:'developer'}]);
 assert.deepEqual(orderWorkContacts(members).map(m=>m.id),['lead-c','dev-a','dev-b']);
 assert.equal(members[0].id,'dev-a');
 assert.deepEqual(orderWorkContacts([]),[]);
});

test('owner totals exclude approved work but include its live acceptance report',()=>{
 const r={id:'r',revision:2,state:'proposed',body:'需求：工作台'};
 const next={...r,state:'approved'};
 const count=(board)=>listOwnerActions(board,id=>id).length;
 assert.equal(count({productRequests:[r]}),1);
 assert.equal(count({productRequests:[next]}),0);
 assert.equal(count({productRequests:[next],productReports:[{request_id:'r',approved_revision:1,state:'submitted'}]}),0);
 assert.equal(count({productRequests:[next],productReports:[{request_id:'r',approved_revision:2,state:'submitted'}]}),1);
});

test('primary navigation and mobile flows share the same routes and IDs',()=>{
 const html=read('team-autonomous.html');
 const routes=markup=>[...markup.matchAll(/data-view="([^"]+)"/g)].map(m=>m[1]);
 const primary=html.split('<h2>当前项目</h2>');
 const route=['overview','office','approvals','work-chat','tasks','people','knowledge','behavior'];
 assert.deepEqual(routes(primary[0]),['dashboard','projects','talent','secretary','providers','runtime']);
 assert.deepEqual(routes(primary[1]).slice(0,route.length),route);
 assert.match(primary[1],/data-view="execution" href="#execution"/);
 assert.match(primary[1],/data-view="permissions" href="#permissions"/);
 for(const id of ['workbenchPending','ownerInboxBadge','mobileInboxBadge','approvalDetails','approvalSource','workChatBack','planRoomBack']){
  assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 }
 const css=read('team-console-density.css');
 assert.match(css,/#workChatSearch,.autonomous #workChatDraft,.autonomous #planRoomDraft\{font-size:16px\}/);
});

test('mobile shortcuts reuse sidebar navigation glyphs without changing link labels',()=>{
 const html=read('team-autonomous.html'),js=read('team-autonomous.js'),css=read('team-console-density.css');
 const footer=html.match(/<nav id="mobileTeamNav"[^>]*>([\s\S]*?)<\/nav>/)[1];
 for(const [route,label] of [['overview','工作台'],['approvals','待办'],['work-chat','聊天']]){
  assert.match(footer,new RegExp('href="#'+route+'"[^>]*>'+label));
  assert.match(html,new RegExp('data-view="'+route+'"'));
 }
 assert.match(js,/sidebarLink\.dataset\.view/);
 assert.match(js,/\$\('#mobileMore'\)\.prepend\(navIcon\('menu'\)\)/);
 assert.match(css,/#mobileTeamNav \.nav-icon\{width:17px;height:17px/);
});

test('formal roster preserves real IDs, pins Lead, and does not show retired records',async()=>{
 const {formalChatRoster}=await import('data:text/javascript;base64,'+Buffer.from(read('team-owner-inbox.js')).toString('base64'));
 assert.deepEqual(formalChatRoster({members:[{id:'a',name:'A',role:'developer'},{id:'c',name:'C',role:'lead'},{id:'b',name:'B',role:'developer',state:'retired'}]}).map(m=>m.id),['c','a']);
 assert.deepEqual(formalChatRoster(null),[]);
});

test('IM never invents a send time from missing historical data',async()=>{
 const {appendMessageTime}=await import('data:text/javascript;base64,'+Buffer.from(read('team-owner-inbox.js')).toString('base64'));
 const nodes=[];
 const holder={append(value){nodes.push(value)}};
 const mk=(tag,label)=>({tag,label});
 appendMessageTime(holder,undefined,mk);
 assert.deepEqual(nodes[0],{tag:'small',label:'时间未记录'});
 appendMessageTime(holder,Date.parse('2026-12-20T18:45:00Z'),mk,{recorded:true});
 assert.equal(nodes[1].dateTime,'2026-12-20T18:45:00.000Z');
 assert.match(nodes[1].title,/不代表投递/);
});

test('project selector stays at top of project content; project creation is not nested',()=>{
 const html=read('team-autonomous.html');
 const scope=html.match(/<div id="projectScopeBar"([\s\S]*?)<\/div>/)[1];
 assert.match(scope,/hidden[\s\S]*id="project"/);
 assert.doesNotMatch(html,/newWorkspaceDevelopment|setupParentProject|projectWorkspaceChildren/);
 const js=read('team-autonomous.js');
 assert.match(js,/#projectScopeBar'\).hidden=global/);
 assert.match(read('team-project-setup-ui.js'),/parentProjectKey:null/);
});

test('group avatar uses exact active plan revision and real participant roles without duplicates',async()=>{
 const {roomParticipantsForAvatar}=await import('data:text/javascript;base64,'+Buffer.from(read('team-owner-inbox.js')).toString('base64'));
 const room={requestId:'r',requestRevision:3,version:2};
 const board={members:[{id:'a',role:'qa'},{id:'b',role:'developer'}],taskPlanReviews:[
  {requestId:'r',requestRevision:2,version:2,nodes:[{memberId:'b'}]},
  {...room,nodes:[{memberId:'a'},{memberId:'b'},{memberId:'a'},{memberId:'unknown'}]}
 ]};
 assert.deepEqual(roomParticipantsForAvatar(room,board).map(m=>m.role),['qa','developer']);
 assert.deepEqual(roomParticipantsForAvatar({...room,version:99},board),[]);
});

test('direct chat has one message scroll region and both composer footers are outside their logs',()=>{
 const html=read('team-autonomous.html'),css=read('team-console-density.css');
 assert.match(html,/id="workChatScroll"[^>]*>[\s\S]*?id="workChatMessages"[^>]*>[\s\S]*?id="workChatCards"[^>]*><\/div><\/div>\s*<footer class="im-composer">[\s\S]*?id="workChatForm"/);
 assert.match(html,/id="planRoomTimeline"[^>]*>[\s\S]*?id="planRoomInvitations"[^>]*><\/div><\/div>\s*<footer class="im-composer">[\s\S]*?id="planRoomForm"/);
 assert.match(css,/data-console-view=work-chat\] \.im-scroll\{[\s\S]*?overflow:auto/);
 assert.match(css,/height:var\(--team-visible-height,100dvh\)/);
});

test('chat width is set by the workspace, independent of the conversation length',()=>{
 const css=read('team-console-density.css');
 assert.match(css,/data-console-view=work-chat\] \.workspace>main\{\s*inline-size:100%;max-inline-size:none;margin-inline:0;align-self:stretch/);
 assert.match(css,/grid-template-columns:13rem minmax\(0,1fr\)/);
 assert.match(css,/max-width:700px[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
});
