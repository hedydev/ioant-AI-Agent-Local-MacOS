#!/usr/bin/env node
import {projectBinding} from '../integrations/chatgpt-openclaw/project-binding.mjs';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {taskStop} from '../integrations/chatgpt-openclaw/task-stop.mjs';
const [mode,key,operationId,reviewDigest,...extra]=process.argv.slice(2);
if(extra.length||!['inspect','stop'].includes(mode)||mode==='inspect'&&reviewDigest)throw Error('invalid_stop_arguments');
const binding=projectBinding(key);
console.log(JSON.stringify(await taskStop({mode,operationId,reviewDigest},{binding,store:new ProjectExecutionStore(binding)})));
