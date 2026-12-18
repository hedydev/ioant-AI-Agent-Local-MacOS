// Environment selection is independent of role and project type.
// Adapters are trusted server configuration, not supplied by workers.
export function createTeamExecutionEnvironments({adapters,resolveKind}={}){
 if(!(adapters instanceof Map)||typeof resolveKind!=='function')throw Error('environment_dependencies_required');
 const registry=new Map(adapters);
 for(const [kind,a] of registry)if(!/^[a-z][a-z0-9_-]{0,63}$/.test(kind)||!a||['acquire','verify','freeze'].some(k=>typeof a[k]!=='function'))throw Error('invalid_environment_adapter');
 const select=async scope=>{
  const kind=await resolveKind(scope);
  const adapter=registry.get(kind);
  if(!adapter)throw Error('execution_environment_unavailable');
  return {kind,adapter};
 };
 return {
  async acquire(scope){
   const {kind,adapter}=await select(scope);
   const proof=await adapter.acquire(scope);
   if(!proof||await adapter.verify(scope,proof)!==true)throw Error('environment_unverified');
   return {kind,proof};
  },
  async verify(scope,environment){
   const {kind,adapter}=await select(scope);
   return environment?.kind===kind&&await adapter.verify(scope,environment.proof)===true;
  },
  async freeze(scope){
   const {adapter}=await select(scope);
   return await adapter.freeze(scope)===true;
  }
 };
}
