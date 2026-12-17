// Provider-independent title policy. This does not rename remote sessions.
export function managedSessionTitle({projectAlias,memberLabel,createdAt,generation,sequence,timeZone='Asia/Shanghai',override}={}){
 const label=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\p{Cc}\p{Cf}]/u.test(v);
 if((!label(projectAlias,20)||!/^[a-zA-Z0-9_-]+$/.test(projectAlias))||!Number.isSafeInteger(sequence)||sequence<1||(!label(memberLabel,40)||!/^[a-zA-Z0-9_-]+$/.test(memberLabel))||!Number.isSafeInteger(generation)||generation<1||!Number.isSafeInteger(createdAt)||createdAt<0)throw new Error('invalid_session_title');
 const date=new Date(createdAt);
 if(!Number.isFinite(date.getTime()))throw new Error('invalid_session_date');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const part=k=>parts.find(p=>p.type===k)?.value;
 const day=part('month')+'/'+part('day');
 const generatedTitle='oc.'+projectAlias.toLowerCase()+'.'+memberLabel.toLowerCase()+'.'+day+'.'+String(sequence).padStart(3,'0');
 if(override!==undefined&&!label(override,160))throw new Error('invalid_title_override');
 return {generatedTitle,desiredTitle:override===undefined?generatedTitle:override.trim(),generation,sequence,createdAt,timeZone};
}
export function sessionTitleStatus({desiredTitle,observedTitle,providerVerified=false,renameSupported=false}={}){
 if(providerVerified&&typeof observedTitle==='string'&&observedTitle===desiredTitle)return 'confirmed';
 return renameSupported?'pending_verification':'manual_rename_required';
}
