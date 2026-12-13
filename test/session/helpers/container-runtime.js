// The container tests' shared runtime (#621): which runtime MHW_CONTAINER_TEST names, the skip reason when none,
// and one runtime command with stdin closed and a timeout, so nothing waits on a terminal.
import { spawnSync } from 'node:child_process';

export const RUNTIME = process.env.MHW_CONTAINER_TEST || '';
export const SKIP = !RUNTIME ? 'set MHW_CONTAINER_TEST=podman or docker to run it against a built session image' : false;

/** The runtime, with stdin closed and a timeout. @param {string[]} args */
export function rt(args) {
  const r = spawnSync(RUNTIME, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 180000 });
  return { code: r.status ?? 1, out: String(r.stdout || ''), err: String(r.stderr || '') + (r.error ? String(r.error) : '') };
}
