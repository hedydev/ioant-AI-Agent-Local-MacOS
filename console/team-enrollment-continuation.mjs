// The queue only observes the immutable request already authorized by the owner.
export function createEnrollmentContinuation({store,advance,onError=()=>{}}){
 let running=null;
 async function next(){
  const row=store.nextEnrollmentContinuation();
  if(!row)return;
  try{
   const result=await advance(row);
   if(result==='done')store.finishEnrollmentContinuation(row.request_id);
  }catch(e){onError(e);}
 }
 return {poll(){if(!running)running=next().finally(()=>{running=null;});return running;},drain(){return running;}};
}
