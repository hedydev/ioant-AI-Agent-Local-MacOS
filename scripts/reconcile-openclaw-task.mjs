#!/usr/bin/env node
import {projectBinding} from '../integrations/chatgpt-openclaw/project-binding.mjs';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {localTaskRecovery} from '../integrations/chatgpt-openclaw/local-task-recovery.mjs';
const [mode,project,operationId,reviewDigest,...extra]=process.argv.slice(2);
if(extra.length)throw Error('invalid_local_recovery_arguments');
const binding=projectBinding(project);
console.log(JSON.stringify(await localTaskRecovery({mode,project,operationId,reviewDigest},{binding,store:new ProjectExecutionStore(binding)})));
