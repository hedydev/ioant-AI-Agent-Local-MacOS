const readActions = new Set(['ceoRunnerStatus','ceoWorkbenchList','ceoWorkbenchHistory','secretaryDashboard','secretaryList','secretaryStatus','secretarySettings','inspectChatHandoffSwitch','readChatHandoffPackage','dashboard','listOwnerWorkChat','readSkillVersion','listProjectDocuments','readProjectDocument','projectSetupOptions','standaloneChatProjectOptions','board','talentCatalog','teamTemplates','listBehavior',
 'listEmployeeChats','listProductSkillDrafts','reconcileEmployeeChatCreation','reconcileEmployeeInitialization','chatdockStatus','providerNodeSignals','providerConnectionStatus','readProviderNodeBindingHealth','listChatRegistry','readEmployeeChatRegistry','employeeProviderNodeOptions','employeeOrdinaryProfileOptions','listPlanRooms','readPlanRoom']);
const validToken = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const authFailure = 'local_session_required';

export function createTeamSession({
 token, refreshToken, fetchImpl = globalThis.fetch,
} = {}) {
 let current = token, refreshing;
 const refresh = () => {
  if (!refreshing) refreshing = Promise.resolve().then(refreshToken).then(value => {
   if (!validToken(value)) throw Error('team_session_unavailable');
   current = value;
   return value;
  }).finally(() => { refreshing = undefined; });
  return refreshing;
 };
 async function send(payload, value) {
  const native=payload?.action==='sendOwnerWorkChatAttachments';
  const {action,...body}=payload;
  const response = await fetchImpl(native?'/api/team/owner-dm-attachments':'/api/team/operator', {
   method:'POST', mode:'same-origin', referrerPolicy:'same-origin', redirect:'error', cache:'no-store',
   headers:{'content-type':'application/json','x-console-token':value},
   body:JSON.stringify(native?body:payload),
  });
  const data = await response.json();
  return {response,data};
 }
 return async payload => {
  const used = validToken(current) ? current : await refresh();
  let {response,data} = await send(payload,used);
  if (response.status===403 && data.reason===authFailure) {
   const next = current!==used ? current : await refresh();
   if (next===used) throw Error('team_browser_origin_required');
   // A changed token confirms a restart. Never automatically replay a write.
   if (!readActions.has(payload.action)) throw Error('team_session_renewed_retry_manually');
   ({response,data} = await send(payload,next));
  }
  if (!response.ok) throw Error(data.reason || '请求失败');
  return data;
 };
}

export function bindTeamSession() {
 return createTeamSession({
  token: document.querySelector('meta[name=console-token]')?.content,
  async refreshToken() {
   const response = await fetch('/autonomous',{
    mode:'same-origin',referrerPolicy:'same-origin',redirect:'error',cache:'no-store',
    headers:{accept:'text/html'},
   });
   if (response.status===403) throw Error('tailnet_owner_required');
   if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html'))
    throw Error('team_session_unavailable');
   const page = new DOMParser().parseFromString(await response.text(),'text/html');
   return page.querySelector('meta[name=console-token]')?.content;
  },
 });
}

