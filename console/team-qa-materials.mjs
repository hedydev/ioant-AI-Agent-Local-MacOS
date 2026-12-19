const validFileId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{10,150}$/.test(value);
const validRevision=value=>typeof value==='string'&&/^[A-Za-z0-9_.:-]{1,180}$/.test(value);
const materialKinds=new Set(['screenshot','report','other']);

export function validQaMaterials(materials){
 return Array.isArray(materials)&&materials.length<=20&&materials.every(row=>row&&
  Object.keys(row).length===3&&validFileId(row.fileId)&&validRevision(row.revision)&&materialKinds.has(row.kind))&&
  new Set(materials.map(row=>row.fileId)).size===materials.length;
}

// This argument is for backend observations from an authorized content reader.
// Do not pass browser previews, message fields, or model-authored JSON as observations.
export function evaluateQaMaterials(handoff,qa,trustedFileReads){
 const pins=handoff.requiredMaterials??[];
 const rows=Array.isArray(trustedFileReads)&&trustedFileReads.length<=100?trustedFileReads:[];
 const scoped=rows.filter(row=>row?.projectKey===handoff.projectKey&&row.handoffId===handoff.handoffId&&
  row.memberId===qa.memberId&&row.generation===qa.generation&&
  row.candidate?.commit===handoff.candidate.commit&&row.candidate?.buildId===handoff.candidate.buildId);
 return pins.map(({fileId,revision,kind})=>{
  const matches=scoped.filter(row=>row.fileId===fileId);
  let state='read_unverified';
  if(matches.length===1){
   const row=matches[0];
   if(row.status==='access_denied'&&row.contentRead===false)state='access_denied';
   else if(row.status==='unavailable'&&row.contentRead===false)state='unavailable';
   else if(row.status==='read'&&row.contentRead===true&&validRevision(row.revision))
    state=row.revision===revision?'verified_read':'revision_mismatch';
  }
  return {fileId,kind,state};
 });
}
