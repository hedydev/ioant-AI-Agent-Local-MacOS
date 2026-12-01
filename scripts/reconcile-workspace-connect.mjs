#!/usr/bin/env node
import {reconcileWorkspaceConnect} from '../integrations/chatgpt-openclaw/workspace-connect-recovery.mjs';
const [mode,repository_id,operation_id,review_digest,...extra]=process.argv.slice(2);
if(extra.length||mode==='inspect'&&review_digest)throw Error('usage_inspect_or_resolve_repository_operation_digest');
const result=await reconcileWorkspaceConnect({mode,repository_id,operation_id,review_digest});
console.log(JSON.stringify(result));if(result.state==='blocked')process.exitCode=1;
