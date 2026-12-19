const actors={lead:'Lead 负责跟进；需要授权时再提交给产品负责人。',system:'系统等待回执；Lead 负责异常跟进。',none:'无需处理'};
const prerequisites={verified:'已核验',member:'员工已登记',reserved:'原操作已登记',provider_receipt:'已收到会话创建回执',
 candidate:'已有候选会话',scope_verified:'项目归属已核验',bound:'已验证绑定'};
export function renderEnrollmentStatus({m,container,node,leadName,expanded=false}){
 const state=m.enrollmentStatus;
 if(!state?.open)return;
 const owner=leadName(state.leadOwnerId)||'项目负责人（尚无 Lead）';
 const block=node('div',undefined,'employee-enrollment-status');
 block.append(node('strong',state.label,'pill'),node('small','跟进负责人：'+owner),node('p',state.reason));
 if(expanded){
  block.append(node('small','上一已确认步骤：'+(prerequisites[state.lastVerified]??'待核查')),
   node('p','下一步：'+state.nextAction),node('small',actors[state.nextActor]??actors.lead));
  if(state.operationId)block.append(node('code','操作 ID：'+state.operationId));
 }
 container.append(block);
}
export function renderOpenEnrollmentIssues({container,members,node}){
 if(!container)return;
 container.replaceChildren();
 const active=members.filter(x=>x.enrollmentStatus?.open);
 const leadName=id=>members.find(m=>m.id===id)?.name;
 for(const m of active.slice(0,8)){
  const row=node('article',undefined,'lobby-row');
  row.append(node('strong',m.name));
  renderEnrollmentStatus({m,container:row,node,leadName,expanded:true});
  container.append(row);
 }
 if(!active.length)container.append(node('p','暂无待处理入职事项。','lobby-hint'));
}
