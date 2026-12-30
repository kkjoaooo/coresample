import { spawn } from 'node:child_process';

/** Run git without a shell and resolve with raw stdout. */
export function git(args, { cwd, onChunk } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', ['-c', 'core.quotepath=off', ...args], {
      cwd,
      windowsHide: true,
      env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out = [];
    let err = '';
    child.stdout.on('data', (chunk) => (onChunk ? onChunk(chunk) : out.push(chunk)));
    child.stderr.on('data', (chunk) => { if (err.length < 4000) err += chunk; });
    child.on('error', (e) => {
      reject(e.code === 'ENOENT' ? new Error('git was not found. Install git and make sure it is on your PATH.') : e);
    });
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new Error(err.trim() || `git ${args[0]} exited with code ${code}`));
    });
  });
}

export const gitText = async (args, opts) => (await git(args, opts)).toString('utf8');

/** Run `worker` over `items`, at most `limit` at a time. */
export async function pool(items, limit, worker) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await worker(items[i], i);
    }
  });
  await Promise.all(lanes);
}
