// The latest published release of mhw, beside the installed one (#680, freshness): `mhw status` says
// whether this workstation is current, behind, or has no mhw at all, and what fixes it where it runs.
//
// Read-only: one `gh api repos/tedeuxx/mhw/releases/latest` call, REST, because a Claude Code cloud VM
// refuses gh's GraphQL commands (`gh release view` among them) and serves `gh api`. Bounded by a timeout.
// When the release cannot be read the answer is "not read (<reason>)", never a guess: a false "current"
// would hide the gap this exists to show. gh's error text is classified, never printed.
// gh is the first on PATH, run by absolute path, never through a shell. node: modules only.
import { onPath } from '../onpath.js';
import { REPO, TIMEOUT, ghRun, failure } from './owner-actions.js';

export { REPO };
const RELEASE = /^v(\d+)\.(\d+)\.(\d+)$/;

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {[string | null, string]} Result [tag, reason] */

/**
 * [tag, reason]: tag is the latest release's vX.Y.Z when read, else null and reason says why. Never throws.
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
  const r = ghRun(gh, ['api', 'repos/' + REPO + '/releases/latest', '--jq', '.tag_name'], timeout, env);
  if (typeof r === 'string') return [null, r];
  const [code, out, err] = r;
  if (code !== 0) return [null, failure(code, err)];
  const tag = out.trim();
  return RELEASE.test(tag) ? [tag, ''] : [null, 'gh output not understood'];
}

/** [major, minor, patch] of a plain vX.Y.Z, else null. @param {string} release */
function parts(release) {
  const m = RELEASE.exec(release);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/**
 * How the installed release stands against the latest one.
 *   current        the installed release is the latest (or newer: a release cut after the read)
 *   behind         an older plain release is installed
 *   absent         no user layer of mhw on this machine
 *   not a release  a checkout's 'unreleased, after vX' or stamps that disagree: not compared
 *   not read       the latest release could not be read
 * @param {string} installed keyRelease() of the user stamps: 'vX.Y.Z', 'unreleased, after vX.Y.Z', 'mixed' or 'none'
 * @param {Result} latest
 */
export function verdict(installed, latest) {
  const [tag, reason] = latest;
  if (tag === null) return { state: 'not read', text: 'not read (' + (reason || 'unknown') + ')' };
  if (installed === 'none') return { state: 'absent', text: tag + ', NOT INSTALLED' };
  const have = parts(installed);
  if (have === null) return { state: 'not a release', text: tag + ' (installed ' + installed + ' is not a release; not compared)' };
  const want = /** @type {number[]} */ (parts(tag));
  for (let i = 0; i < 3; i++) {
    if (have[i] < want[i]) return { state: 'behind', text: tag + ', BEHIND (installed ' + installed + ')' };
    if (have[i] > want[i]) break;
  }
  return { state: 'current', text: tag + ' (current)' };
}

/**
 * The one fix for a workstation behind or without mhw, by where it runs. In a Claude Code cloud VM the
 * running session cannot be updated in place: the next session starts from the environment's setup
 * script, whose result is cached until the script itself changes (*documented*), so the fix is a new
 * script naming the latest release as its floor. Only the install line changes: the lines before it put
 * Node.js 26 first on PATH (Issue #711), and a script cut down to the install line alone would drop them.
 * Locally it is the update command.
 * @param {string} state verdict().state
 * @param {string | null} tag the latest release
 * @param {{ remote: boolean, cmd: string }} where
 */
export function fixText(state, tag, where) {
  if ((state !== 'behind' && state !== 'absent') || tag === null) return '';
  const install = "npx -y 'github:" + REPO + '#semver:>=' + tag.slice(1) + "' install --yes --method";
  if (where.remote) {
    const runbook = 'https://github.com/' + REPO + '/blob/main/docs/runbooks/cloud-environment.md';
    const tail = ' (a changed script clears the cached setup; the next session starts on ' + tag + ')';
    if (state === 'absent') {
      return 'cloud: set the environment setup script to the block in ' + runbook + ', with its install line `' + install + '`' + tail;
    }
    return 'cloud: in the environment setup script, set the install line to `' + install + '` and keep the lines before it that put Node.js 26 and mhw on PATH (' + runbook + ')' + tail;
  }
  return state === 'absent' ? 'run `' + install + '`' : 'run `' + where.cmd + ' update`';
}
