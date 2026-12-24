// The owner-action queue (ADR-0035, decision 9), moved from global/owner_actions.py (#493, S22 of #470):
// how many OPEN issues in the mhw repository carry the `owner-action` label, for `mhw status` and
// `mhw status --summary`.
//
// Read-only and REST, through `gh api` (#680): a Claude Code cloud session refuses gh's GraphQL commands
// (`gh issue list` and `gh label list` among them) and serves `gh api`. The open issues with the label are
// read page by page until a page holds fewer than PAGE entries: gh's own paging can stop early there without
// an error, and a cut list would read as a lower count. Any page that fails means no count. A last call
// confirms the label exists, only when the count is zero. Each call is bounded by a
// timeout. When the count cannot be read (gh missing, not authenticated, offline, timed out, output not
// understood, or the label itself absent) the answer is "not read (<reason>)", never a 0: a false 0 would
// tell the owner his queue is empty when nobody looked. gh's own error text is classified, never printed.
// gh is the first on PATH, run by absolute path, never through a shell. node: modules only.
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { onPath } from '../onpath.js';

export const REPO = 'tedeuxx/mhw';
export const LABEL = 'owner-action';
export const TIMEOUT = 5; // seconds, per gh call
export const PAGE = 100; // entries per page, the most the endpoint serves
export const MAX_PAGES = 20; // a gh that never serves a short page must not hold `mhw status` for ever
export const AUTH_EXIT = 4; // gh's documented exit code for "authentication required" (measured with gh 2.93.0)

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {[number | null, string]} Result [count, reason] */

class Timeout extends Error {}
class CouldNotRun extends Error {}

/**
 * One gh call: [exit code, stdout, stderr]. A child killed by a signal reads as minus its number, as
 * Python's returncode did. Throws Timeout or CouldNotRun.
 * @param {string} gh
 * @param {string[]} args
 * @param {number} timeout seconds
 * @param {Env} env
 * @returns {[number, string, string]}
 */
function call(gh, args, timeout, env) {
  const p = spawnSync(gh, args, {
    env: { ...env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: timeout * 1000,
    maxBuffer: 256 * 1024 * 1024,
    shell: false,
    windowsHide: true,
  });
  const err = /** @type {NodeJS.ErrnoException | undefined} */ (p.error);
  if (err?.code === 'ETIMEDOUT') throw new Timeout();
  if (err) throw new CouldNotRun();
  // Bytes that are not UTF-8 become U+FFFD, as errors="replace" made them.
  const stdout = (p.stdout || Buffer.alloc(0)).toString('utf8');
  const stderr = (p.stderr || Buffer.alloc(0)).toString('utf8');
  const sig = p.signal ? os.constants.signals[p.signal] : undefined;
  return [p.status === null ? -(sig || 1) : p.status, stdout, stderr];
}

/**
 * One bounded gh call for a reader: [exit code, stdout, stderr], or the reason it could not run, as a
 * string. Shared by this reader and latest-release.js (#680).
 * @param {string} gh @param {string[]} args @param {number} timeout seconds @param {Env} env
 * @returns {[number, string, string] | string}
 */
export function ghRun(gh, args, timeout, env) {
  try {
    return call(gh, args, timeout, env);
  } catch (e) {
    if (e instanceof Timeout) return 'gh timed out after ' + String(timeout) + 's';
    if (e instanceof CouldNotRun) return 'gh could not run';
    throw e;
  }
}

/** @param {number} code @param {string} err */
export function failure(code, err) {
  const low = err.toLowerCase();
  if (code === AUTH_EXIT || low.includes('http 401') || low.includes('bad credentials')) return 'gh not authenticated';
  if (low.includes('error connecting') || low.includes('could not resolve') || low.includes('no such host')) return 'offline, GitHub unreachable';
  return 'gh exited ' + code;
}

/**
 * [count, reason]. count is a number when read, else null and reason says why. Never throws: `mhw status`
 * must exit 0 whatever gh does. Anything not classified reads as "gh output not understood"; the error
 * text is never shown.
 * @param {{ gh?: string | null, timeout?: number, env?: Env }} [o]
 * @returns {Result}
 */
export function read(o = {}) {
  try {
    return readOrThrow(o);
  } catch {
    return [null, 'gh output not understood'];
  }
}

/** @param {{ gh?: string | null, timeout?: number, env?: Env }} o @returns {Result} */
function readOrThrow(o) {
  const env = o.env || process.env;
  const timeout = o.timeout ?? TIMEOUT;
  const gh = o.gh || onPath('gh', env);
  if (!gh) return [null, 'gh not found'];
  // The issues endpoint lists pull requests too; only an issue carries no pull_request key. A body that is
  // not a list makes gh fail: `.[]` on an empty object would print nothing and read as zero.
  // The first line is how many entries the page held, pull requests included: that says whether to go on.
  /** @type {Set<string>} */
  const found = new Set();
  for (let page = 1, held = PAGE; held === PAGE; page++) {
    if (page > MAX_PAGES) return [null, 'more than ' + MAX_PAGES + ' pages of issues'];
    const r = ghRun(gh, ['api', 'repos/' + REPO + '/issues?labels=' + LABEL + '&state=open&per_page=' + PAGE + '&page=' + page,
      '--jq', 'if type=="array" then length,(.[]|select(.pull_request|not)|.number) else error("not a list") end'], timeout, env);
    if (typeof r === 'string') return [null, r];
    const [code, out, err] = r;
    if (code !== 0) return [null, failure(code, err)];
    const [size, ...numbers] = out.split('\n').filter(Boolean);
    held = /^\d+$/.test(size ?? '') ? Number(size) : NaN;
    if (!(held <= PAGE && numbers.length <= held) || !numbers.every((l) => /^\d+$/.test(l))) return [null, 'gh output not understood'];
    for (const n of numbers) found.add(n); // an issue opened between two reads can appear on both pages
  }
  if (found.size) return [found.size, ''];
  // An absent label also lists nothing, with exit 0 (measured): confirm it exists before saying 0. A 404
  // here means the label, not the repository: the calls above have just read that repository.
  const r = ghRun(gh, ['api', 'repos/' + REPO + '/labels/' + LABEL, '--jq', '.name'], timeout, env);
  if (typeof r === 'string') return [null, r];
  const [code, out, err] = r;
  if (code !== 0) return [null, err.includes('HTTP 404') ? 'label ' + LABEL + ' absent in ' + REPO : failure(code, err)];
  if (out.trim() !== LABEL) return [null, 'gh output not understood'];
  return [0, ''];
}

/**
 * The short form both views print: '3 open', '0 open' or 'not read (<reason>)'.
 * @param {Result} result
 */
export function text(result) {
  const [count, reason] = result;
  if (count === null) return 'not read (' + (reason || 'unknown') + ')';
  return count + ' open';
}
