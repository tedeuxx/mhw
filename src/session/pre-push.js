// The outbound check before a push inside a container session (#622; the runtime requirements document, section
// 4.5). git runs it as its pre-push hook (core.hooksPath, set by the launcher's start command); it is mounted
// read-only at /opt/mhw/pre-push.js. It adds no check of its own: it hands the commits the push would send to the
// fixed-pattern check mhw install placed (src/hooks/pattern-check.js, mounted read-only at /opt/mhw/pattern-check),
// in that check's own pre-tool form, as if an agent harness's PreToolUse hook had seen `git push`. Since #621 the
// managed layer's own PreToolUse hook runs in the container too, rewritten (ADR-0069); when it starts, this runs after it.
//
// git gives it, on stdin, one line per ref: <local ref> <local sha> <remote ref> <remote sha>. Each local sha
// that is not all zeros (a deletion sends nothing) is a revision the check reads, against `--not --remotes`.
// It fails closed, as the check does: a finding, a malformed line, a check that is not placed or that does not
// start refuses the push (exit 1). It prints what the check prints, never a matched text.
// What it does not hold: an agent inside the container can skip it (git push --no-verify, or another
// core.hooksPath), as the owner can push from his own terminal on the host. It is a check placed, not a wall.
// node: modules only; it is copied beside the launcher by mhw install-user.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const CHECK = '/opt/mhw/pattern-check/src/hooks/pattern-check.js';
export const CONF = '/opt/mhw/pattern-check.conf';
/** The check's own deadline is 20 s (pattern-check.js DEADLINE_MS); this is the margin over it. */
const TIMEOUT_MS = 30000;
const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The local revisions a push sends, from git's pre-push stdin; a deletion (all zeros) sends nothing. Throws on a
 * line that is not four fields with a hexadecimal local sha.
 * @param {string} input
 * @returns {string[]}
 */
export function revisionsOf(input) {
  /** @type {string[]} */
  const revs = [];
  for (const line of input.split('\n')) {
    if (!line.trim()) continue;
    const f = line.trim().split(/\s+/);
    if (f.length !== 4 || !SHA.test(f[1])) throw new Error('not a pre-push line');
    if (!/^0+$/.test(f[1]) && !revs.includes(f[1])) revs.push(f[1]);
  }
  return revs;
}

/**
 * Run the check on what this push sends. code 0 lets the push go; 1 refuses it.
 * @param {string} input git's pre-push stdin
 * @param {{ check?: string, conf?: string, cwd?: string, env?: Record<string, string | undefined>, node?: string }} [d] tests only
 * @returns {{ code: number, err: string }}
 */
export function prePush(input, d = {}) {
  const check = d.check || CHECK;
  const conf = d.conf || CONF;
  const refuse = (/** @type {string} */ why) => ({ code: 1, err: 'mhw pre-push: ' + why + '; this push was NOT sent.\n' });
  let revs;
  try {
    revs = revisionsOf(input);
  } catch {
    return refuse('the refs git passed could not be read');
  }
  if (!revs.length) return { code: 0, err: '' };
  if (!isFile(check)) return refuse('the outbound check is not placed in this container (' + check + ')');
  const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push mhw-pre-push ' + revs.join(' ') }, cwd: d.cwd || process.cwd() });
  const env = { ...(d.env || process.env) };
  for (const k of ['NODE_OPTIONS', 'NODE_ICU_DATA', 'NODE_PATH', 'NODE_COMPILE_CACHE']) delete env[k];
  const r = spawnSync(d.node || process.execPath, [check, 'pre-tool', '--harness', 'claude', ...(isFile(conf) ? ['--config', conf] : [])], {
    input: payload, env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: TIMEOUT_MS, killSignal: 'SIGKILL',
  });
  const said = String(r.stderr || '');
  if (r.error || r.signal) return { code: 1, err: said + 'mhw pre-push: the outbound check did not finish; this push was NOT sent.\n' };
  return r.status === 0 ? { code: 0, err: said } : { code: 1, err: said };
}

/** @param {string} p */
function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let input = '';
  try {
    input = fs.readFileSync(0, 'utf8');
  } catch {
    input = '\0';
  }
  const r = prePush(input);
  if (r.err) process.stderr.write(r.err);
  process.exitCode = r.code;
}
