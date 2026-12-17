// Parsing a URL establishes identity syntax, not provider authorization.
export function parseChatGPTSessionUrl(value){
 if(typeof value!=='string'||value.length>2048)throw new Error('invalid_chat_url');
 let url;try{url=new URL(value);}catch{throw new Error('invalid_chat_url');}
 if(url.origin!=='https://chatgpt.com'||url.username||url.password||url.search||url.hash)throw new Error('invalid_chat_url');
 const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
 const project=new RegExp('^/g/(g-p-[0-9a-f]{32})(?:-([a-zA-Z0-9_-]{1,200}))?/c/('+uuid+')/?$','i').exec(url.pathname);
 const standalone=new RegExp('^/c/('+uuid+')/?$','i').exec(url.pathname);
 if(!project&&!standalone)throw new Error('invalid_chat_url');
 const projectId=project?project[1].toLowerCase():null;
 const projectSlug=project?.[2]??null;
 const chatId=(project?project[3]:standalone[1]).toLowerCase();
 const path=projectId?'/g/'+projectId+(projectSlug?'-'+projectSlug:'')+'/c/'+chatId:'/c/'+chatId;
 return {provider:'chatgpt',projectId,projectSlug,chatId,url:'https://chatgpt.com'+path,authorizationVerified:false};
}
export function assertChatProjectBinding(session,expectedProjectId){
 if(!session||session.provider!=='chatgpt'||typeof expectedProjectId!=='string'||!/^g-p-[0-9a-f]{32}$/.test(expectedProjectId)||session.projectId!==expectedProjectId)throw new Error('chat_project_mismatch');
 return session;
}
