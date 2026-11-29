#!/usr/bin/env node
// Local operator maintenance for an already-renamed checkout. Never enrolls an Agent.
import {lstat, readFile, readdir, rename, unlink, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {ComputerTaskStore, operationId} from '../integrations/chatgpt-openclaw/computer-task-store.mjs';
import {inspectExecutionRepository} from '../integrations/chatgpt-openclaw/execution-repository.mjs';
import {currentExecutionStatus} from '../integrations/chatgpt-openclaw/execution-status.mjs';
import {InferenceLane} from '../integrations/chatgpt-openclaw/inference-lane.mjs';
import {registeredProjectBindings} from '../integrations/chatgpt-openclaw/project-binding.mjs';
import {EXECUTION_PARENT} from '../integrations/chatgpt-openclaw/project-execution-policy.mjs';
import {ProjectExecutionStore, privateExecutionPath} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {REPOSITORY_TASK_GRANT, readRepositoryTaskGrants, validateRepositoryTaskGrants} from '../integrations/chatgpt-openclaw/repository-task-policy.mjs';
import {loadWorkspaceAccess, PROJECT_KEY, verifyWorkspaceRoot} from '../integrations/chatgpt-openclaw/workspace-access.mjs';

async function requireIdle(binding, receiptId) {
  const key = binding.projectKey;
  const executions = await currentExecutionStatus(new ProjectExecutionStore(binding));
  const lane = new InferenceLane();
  const inference = await lane.snapshot();
  if (executions.state !== 'idle' || !Array.isArray(inference.jobs) ||
      inference.jobs.some(job => !job.project || job.project === key)) throw Error('project_work_not_settled');
  if (inference.activeOrUnsettled && (await lane.read('active.json')).project === key)
    throw Error('project_work_not_settled');
  const computer = new ComputerTaskStore(join(EXECUTION_PARENT, 'direct-computer-' + key));
  await privateExecutionPath(computer.dir, true);
  const ids = (await readdir(computer.dir)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
  if (!ids.includes(receiptId)) throw Error('required_computer_receipt_missing');
  for (const id of ids) {
    if ((await computer.get(id))?.state !== 'finished') throw Error('project_computer_receipt_unsettled');
  }
  return {computerReceipts: ids.length};
}

let lock;
try {
  const [mode, key, oldPath, newPath, slug, commit, receiptId] = process.argv.slice(2);
  if (process.argv.length !== 9 || !['--dry-run', '--apply'].includes(mode) ||
      !PROJECT_KEY.test(key ?? '') || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug ?? '') ||
      !/^[a-f0-9]{40}$/.test(commit ?? '') || !operationId.test(receiptId ?? '') ||
      !oldPath?.startsWith('/') || !newPath?.startsWith('/') || oldPath === newPath)
    throw Error('explicit_repository_rename_input_required');
  const parent = dirname(REPOSITORY_TASK_GRANT);
  await privateExecutionPath(parent, true);
  await privateExecutionPath(REPOSITORY_TASK_GRANT);
  if (mode === '--apply') {
    const path = join(parent, '.repository-grants.lock');
    await writeFile(path, 'repository binding migration\n', {mode: 0o600, flag: 'wx'});
    lock = path;
  }
  const beforeBytes = await readFile(REPOSITORY_TASK_GRANT);
  const before = readRepositoryTaskGrants();
  const previous = before.projects[key];
  if (!previous || previous.repo !== oldPath || dirname(oldPath) !== dirname(newPath) ||
      !previous.repository.startsWith('github.com/' + slug.split('/')[0] + '/') ||
      previous.repository === 'github.com/' + slug) throw Error('existing_repository_binding_mismatch');
  const access = await loadWorkspaceAccess();
  if (!access?.roots.some(root => root.path === dirname(newPath))) throw Error('repository_outside_approved_workspaces');
  await verifyWorkspaceRoot(dirname(newPath));
  await verifyWorkspaceRoot(newPath);
  await verifyWorkspaceRoot(join(newPath, '.git'));
  try {
    await lstat(oldPath);
    throw Error('old_checkout_still_exists');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const next = structuredClone(before);
  const policy = next.projects[key] = {
    ...previous, repo: newPath, repository: 'github.com/' + slug, origins: ['git@github.com:' + slug + '.git'],
  };
  validateRepositoryTaskGrants(next);
  const binding = registeredProjectBindings({load: () => next})[key];
  const checkout = await inspectExecutionRepository(policy, {allowDirty: true, requireIdle: true});
  if (checkout.head !== commit) throw Error('unexpected_checkout_commit');
  const settled = await requireIdle(binding, receiptId);
  let backup;
  if (lock) {
    const stamp = randomUUID();
    backup = join(parent, '.grants-before-rename-' + stamp + '.json');
    const temporary = join(parent, '.repository-grants-' + stamp + '.tmp');
    await writeFile(backup, beforeBytes, {mode: 0o600, flag: 'wx'});
    await writeFile(temporary, JSON.stringify(next) + '\n', {mode: 0o600, flag: 'wx'});
    await requireIdle(binding, receiptId);
    if (!(await readFile(REPOSITORY_TASK_GRANT)).equals(beforeBytes)) throw Error('repository_grants_changed_before_publish');
    await rename(temporary, REPOSITORY_TASK_GRANT);
    if (!isDeepStrictEqual(readRepositoryTaskGrants(), next)) throw Error('repository_grants_readback_failed');
  }
  console.log(JSON.stringify({state: lock ? 'migrated' : 'validated', projectKey: key,
    agent: binding.agentId, repository: policy.repository, repo: policy.repo, origin: checkout.origin,
    commit: checkout.head, receiptId, ...settled, ...(backup ? {backup} : {})}));
} catch (error) {
  console.log(JSON.stringify({state: 'blocked', reason: /^[a-z_]+$/.test(error.message) ?
    error.message : error.code === 'EEXIST' ? 'repository_enrollment_busy' : 'repository_migration_requires_review'}));
  process.exitCode = 1;
} finally {
  if (lock) await unlink(lock);
}
