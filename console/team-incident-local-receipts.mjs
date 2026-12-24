// Read only the original durable locally verified receipt. A missing row or an
// uncertain/cancelled state never proves submission or authorizes another send.
export function createIncidentLocalReceiptReader({dispatches,execution,ownerWorkChat,screenshotTransfers}={}){
 return async function read(project,row){
  if(!row||row.project!==project||row.state!=='open'||typeof row.reference!=='string')return null;
  const scope={id:row.reference,memberId:row.member,generation:row.generation};
  try{
   if(row.source==='dispatch'&&row.code==='dispatch_receipt_unverified'){
    const d=dispatches?.get(project,scope.id);
    if(d?.project_key===project&&d.id===scope.id&&d.member_id===scope.memberId&&d.generation===scope.generation&&['acknowledged','settled'].includes(d.state))return {...scope,source:row.source,state:'receipt_verified'};
   }
   if(row.source==='execution'&&row.code==='execution_receipt_unverified'){
    const d=execution?.get(project,scope.id);
    // Instruction and handoff lanes can settle without a completed response.
    if(d?.project===project&&d.id===scope.id&&d.member===scope.memberId&&d.generation===scope.generation&&['task','message'].includes(d.kind)&&d.state==='settled')return {...scope,source:row.source,state:'receipt_verified'};
   }
   if(row.source==='owner_work_chat'&&['message_receipt_unverified','message_not_submitted'].includes(row.code)){
    const d=await ownerWorkChat?.readIncidentReceipt(project,{memberId:scope.memberId,expectedGeneration:scope.generation,messageId:scope.id});
    if(d?.id===scope.id&&d.memberId===scope.memberId&&d.generation===scope.generation&&['complete','not_sent'].includes(d.state))return {...scope,source:row.source,state:d.state==='complete'?'receipt_verified':'not_submitted_verified'};
   }
   if(row.source==='attachment'&&row.code==='attachment_receipt_unverified'){
    const d=await screenshotTransfers?.readIncidentReceipt(project,{memberId:scope.memberId,generation:scope.generation,messageId:scope.id});
    if(d?.id===scope.id&&d.memberId===scope.memberId&&d.generation===scope.generation&&['synthetic_read_verified','read_reported'].includes(d.state))return {...scope,source:row.source,state:d.state==='synthetic_read_verified'?'attachment_read_verified':'attachment_read_reported'};
   }
  }catch{return null;}
  return null;
 };
}
