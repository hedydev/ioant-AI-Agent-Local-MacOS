// The trusted host supplies identity from authenticated transport enrollment.
export function createEmployeeToolsFactory({service,resolveEnrollment,verifyEnrollment,developmentOptions={}}={}){
 if(typeof service?.createBoundDevelopmentTools!=='function'||typeof resolveEnrollment!=='function'||typeof verifyEnrollment!=='function')throw Error('employee_factory_dependencies_required');
 return async function createEmployeeTools({binding}={}){
  if(typeof binding?.projectKey!=='string'||!binding.projectKey)throw Error('employee_project_required');
  const identity=await resolveEnrollment(binding);
  if(identity?.projectKey!==binding.projectKey||await verifyEnrollment(identity)!==true)throw Error('employee_enrollment_unverified');
  return service.createBoundDevelopmentTools({...developmentOptions,identity,verifyBinding:verifyEnrollment});
 };
}
