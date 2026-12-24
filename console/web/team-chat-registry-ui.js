const connections={verified:'连接就绪',not_ready:'节点未就绪',unreachable:'节点离线',incompatible:'接口不兼容',account_unverified:'账号未核验',unknown:'连接未知'};
const scopes={verified:'会话归属已核对',not_found:'本节点未找到会话',different_account:'账号不同，不观察',unverified:'暂无法核对会话',catalog_observed:'已登记 · 发送前核验账号',not_bound:'未绑定此会话'};
const activity={idle:'空闲',active:'正在工作',uncertain:'结果待核对',unknown:'活动未知'};

export function bindChatRegistry({root,request}){
 const button=root.querySelector('#loadChatRegistry'),status=root.querySelector('#chatRegistryStatus'),list=root.querySelector('#chatRegistryList');
 if(!button||!status||!list)return;
 const doc=button.ownerDocument;
 const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
 function renderProject(p){
  const group=el('details',null,'chat-registry-project');group.append(el('summary',p.label+' · '+p.rows.length+' 个会话'));
  for(const member of p.rows){
   const row=el('article',null,'chat-registry-row'),heading=el('div',null,'chat-registry-heading'),label=el('div'),check=el('button','核对节点'),result=el('p');
   label.append(el('strong',member.name),el('small','写入节点：'+(member.writerNodeLabel??(member.route==='default'?'项目默认连接':'尚未核验'))+(member.profileLabel?' · '+member.profileLabel:'')+(member.localBusy?' · 有在途操作':'')));
   check.type='button';result.setAttribute('role','status');result.hidden=true;
   heading.append(label,check);row.append(heading,result);group.append(row);
   check.onclick=async()=>{
    check.disabled=true;result.hidden=false;result.textContent='正在核对节点与原会话…';
    row.querySelector('ul')?.remove();
    try{
     const data=await request({action:'readEmployeeChatRegistry',projectKey:p.projectKey,memberId:member.memberId,expectedGeneration:member.generation});
     if(!row.isConnected)return;
     if(data.state!=='registered'){
      result.textContent='当前员工绑定已变化或暂不可核验，请刷新登记清单。';
      return;
     }
     result.textContent=data.nodes.length?'按节点显示最近一次实际观察。':'当前没有可提供观察的节点。';
     if(data.state==='registered'){
      const writer=data.nodes.find(n=>data.route==='ordinary_chrome'?n.selected===true:n.id===data.writerNodeId);
      label.querySelector('small').textContent='写入节点：'+(writer?.label??member.writerNodeLabel??'项目默认连接')+(data.localBusy?' · 有在途操作':'');
     }
     const items=el('ul');
     for(const n of data.nodes){
      const item=el('li');item.append(el('strong',n.label+((data.route==='ordinary_chrome'?n.selected===true:n.id===data.writerNodeId)?' · 写入节点':' · 仅观察')),
       el('small',[connections[n.connection]??'连接未知',scopes[n.scope]??'归属未知',activity[n.activity]??'活动未知'].join(' · ')));
      if(Number.isSafeInteger(n.checkedAt)&&n.checkedAt>0){
       const checked=new Date(n.checkedAt),time=el('time','核对于 '+checked.toLocaleTimeString());time.dateTime=checked.toISOString();item.append(time);
      }
      items.append(item);
     }
     row.append(items);
    }catch{if(row.isConnected)result.textContent='当前无法核对；不会因此切换或关闭任何节点。';}
    finally{check.disabled=false;}
   };
  }
  return group;
 }
 button.onclick=async()=>{
  button.disabled=true;status.textContent='正在读取登记清单…';
  try{
   const {projects}=await request({action:'listChatRegistry'});
   list.replaceChildren(...projects.map(renderProject));
   button.textContent='刷新登记清单';
   status.textContent=projects.length?'已读取 '+projects.length+' 个项目。展开项目可按员工核对。':'还没有已核验并登记的员工会话。';
  }catch{status.textContent='暂时无法读取登记清单。';}
  finally{button.disabled=false;}
 };
}
