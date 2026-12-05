// The baseline's `gh api` rule set (Issue #593, ADR-0048, owner decisions of 2026-11-23): mhw renders the
// `gh api` rules itself, the same intent in Claude Code, Codex and Kiro, and retires the owner's hand-kept
// "Bash(gh api:*)" deny from the Claude Code user settings. The source is global/gh-api.conf, read here;
// src/render/allow-list.js renders it when run with --gh-api=<that file> (mhw install-user passes it
// whenever the file is beside the other sources). A tree without the file renders none of it, so the
// recorded transcripts whose frozen inputs predate it (test/golden/S19, S25) still apply unchanged.
//
// The intent: a `gh api` read is not denied; a write is denied, except to the allowed endpoint, which is
// pre-authorised. What a prefix rule can hold of that, per harness (ADR-0048, "What the rules hold"):
//
//   Claude Code  allow "Bash(gh api repos/<owner>/<repo>/milestones*)", one per repository the overlay names
//                (<overlay>/gh-api.conf, "allow-repo <owner>/<repo>"; PR #618 finding P1, the owner's route 2):
//                the milestone family of those repositories, read and write, in the spelling the method
//                skills use (the endpoint first, then -X). The owner and repository are literal, but the
//                "*" after them admits any text, so the allow alone also admitted "--hostname <host>" (the
//                request and any -F @<file> body go to that host) and a "milestones/../.." traversal
//                (measured on Claude Code 2.1.337 by the agents-lead lens of PR #618). Two denies bound it,
//                rendered only beside an allow: "Bash(gh api *--hostname*)" and "Bash(gh api *..*)". With
//                no repository named, no allow is rendered: a milestone call is then asked like any other write.
//                deny the method-first write spellings. A deny beats an allow, so a milestone write spelled
//                method-first ("gh api -X PATCH repos/o/r/milestones/3") is denied: the skills spell the
//                endpoint first.
//   Codex        forbidden: the same method-first spellings. No allow: a prefix_rule token is exact, and
//                the milestone number varies, so a milestone call is left to the sandbox and the approval
//                policy.
//   Kiro         an allowedCommands pattern (CLI 2.x) and a V3 match list for the milestone family of the
//                same repositories, the 2.x pattern anchored to the path and an optional number, its tail
//                admitting no ".." and no token starting "--h"; the V3 rule's exclude list carries the same
//                two bounds as globs. No deny:
//                the Kiro agent carries none, and the floor no longer lists gh api (permissions.yaml keeps
//                what an earlier install appended; install never removes a Kiro floor rule).
//
// In every harness a write spelled endpoint-first to another endpoint ("gh api repos/o/r/issues -X POST",
// or with only -f/-F/--input, which switches gh to POST) matches no rule of ours and is ASKED: the
// harness's own permission decision, which under Claude Code's auto mode is its classifier, not a person.
// node: modules only.

/** The write methods the source may deny. */
export const METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
/** The endpoints the source may allow: a closed set, reviewed one by one. */
export const ENDPOINTS = ['milestones'];
/** The source kinds an overlay file may hold: only the repositories, never a change to the rule set. */
export const OVERLAY_KINDS = ['allow-repo'];
/** The hand-kept denies the source may retire: a closed set. */
export const RETIRABLE = ['Bash(gh api:*)'];
/** Beside settings.json: the file as it was before install removed a retired deny. */
export const BACKUP_SUFFIX = '.pmhwc-gh-api-backup';

// One owner/repository pair: GitHub's own character set, and neither half made of dots alone ("." or "..").
const REPO = /^(?!\.+\/)[A-Za-z0-9_.-]+\/(?!\.+$)[A-Za-z0-9_.-]+$/;
/** A literal for a regular expression. @param {string} s */
const reLiteral = (s) => s.replace(/[.+?^${}()|[\]\\*]/g, '\\$&');

/**
 * @typedef {{ methods: string[], endpoints: string[], retire: string[], repos: string[] }} Spec
 * @typedef {{ writePrefixes: string[], claudeAllow: string[], claudeDeny: string[], codexForbidden: string[],
 *   kiroAllowed: string[], kiroMatch: string[], kiroExclude: string[], retire: string[] }} Rules
 */

/**
 * The source, parsed; errors are the lines the step prints. One entry per line:
 *   deny-method <POST|PUT|PATCH|DELETE>   the method-first spellings of that write
 *   allow-endpoint milestones             the endpoint family repos/<owner>/<repo>/milestones[/<number>]
 *   retire-deny Bash(gh api:*)            a hand-kept Claude Code deny that install removes, with a backup
 *   allow-repo <owner>/<repo>             (the overlay's file only) a repository the endpoint allow names
 * The baseline file (global/gh-api.conf) may not name a repository: an owner's repositories are overlay
 * values. The overlay file may hold only allow-repo lines, and may be empty (it then allows nothing).
 * @param {string} text @param {'baseline' | 'overlay'} [origin]
 * @returns {{ spec: Spec, errors: string[] }}
 */
export function parseSpec(text, origin = 'baseline') {
  /** @type {Spec} */
  const spec = { methods: [], endpoints: [], retire: [], repos: [] };
  const errors = [];
  for (let line of text.split('\n')) {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    const t = line.trim();
    if (t === '' || t.startsWith('#')) continue;
    const at = t.indexOf(' ');
    const key = at < 0 ? t : t.slice(0, at);
    const value = at < 0 ? '' : t.slice(at + 1).trim();
    /** @type {[(v: string) => boolean, string[]] | null} */
    const slot = (origin === 'overlay') !== OVERLAY_KINDS.includes(key) ? null
      : key === 'deny-method' ? [(v) => METHODS.includes(v), spec.methods]
        : key === 'allow-endpoint' ? [(v) => ENDPOINTS.includes(v), spec.endpoints]
          : key === 'retire-deny' ? [(v) => RETIRABLE.includes(v), spec.retire]
            : key === 'allow-repo' ? [(v) => REPO.test(v), spec.repos] : null;
    if (!slot || !slot[0](value) || slot[1].includes(value)) {
      const known = ['deny-method', 'allow-endpoint', 'retire-deny', ...OVERLAY_KINDS].includes(key);
      const why = !slot ? (known ? 'not allowed in the ' + origin + ' file' : 'unknown kind') : slot[1].includes(value) ? 'repeated'
        : key === 'allow-repo' ? 'not an owner/repository name' : 'not in the reviewed set';
      errors.push('invalid gh-api entry (' + why + '): ' + line + '\n');
      continue;
    }
    slot[1].push(value);
  }
  if (origin === 'baseline' && !errors.length && !spec.methods.length && !spec.endpoints.length && !spec.retire.length) errors.push('the gh-api source has no entry\n');
  return { spec, errors };
}

/** The globs that bound the milestones allow: another host, and a path traversal. */
export const BOUNDS = ['gh api *--hostname*', 'gh api *..*'];

// The Kiro CLI 2.x tail after the milestones path, with no look-around (the engine Kiro uses is not
// assumed to have it): space-separated tokens of the characters the other patterns admit, none holding
// "..", and none starting "--h" (so "--hostname" and "--hostname=<host>" are not admitted; "--help" and
// "--header" are not either, and the skills use neither).
const M = ' ;&|<>$`(){}\\n\\r';
const B = '[^' + M + '.]';
const NODOTS = B + '*(?:\\.' + B + '+)*\\.?';
const REST = '(?:' + B + NODOTS + ')?';
const TOKEN = '(?:[^' + M + '.-]' + NODOTS + '|\\.' + REST + '|-(?:[^' + M + '.-]' + NODOTS + '|\\.' + REST + ')?'
  + '|--(?:[^' + M + '.h-]' + NODOTS + '|\\.' + REST + ')?)';
const KIRO_TAIL = '(?: +' + TOKEN + ')* *';

/**
 * The per-harness rules of a source.
 * @param {Spec} spec
 * @returns {Rules}
 */
export function rules(spec) {
  // gh reads pflag options, so "-XPOST" and "--method=POST" are the same request as the spaced forms.
  const writePrefixes = spec.methods.flatMap((m) => ['-X ' + m, '-X' + m, '--method ' + m, '--method=' + m]).map((w) => 'gh api ' + w);
  // One path per allowed endpoint and named repository; none when the overlay names no repository.
  const paths = spec.endpoints.flatMap((x) => spec.repos.map((r) => 'repos/' + r + '/' + x));
  // What bounds the allow (PR #618, agents-lead lens at f109419): "--hostname" sends the request, and any
  // -F @<file> body, to another host; ".." walks the path out of the milestones endpoint. Both are denied
  // to every gh api call wherever an allow is rendered, so they hold whatever the allow's tail admits.
  const bounds = paths.length ? BOUNDS : [];
  return {
    writePrefixes,
    claudeAllow: paths.map((p) => 'Bash(gh api ' + p + '*)'),
    claudeDeny: [...writePrefixes.map((w) => 'Bash(' + w + ':*)'), ...bounds.map((b) => 'Bash(' + b + ')')],
    codexForbidden: writePrefixes,
    kiroAllowed: paths.map((p) => '^gh api ' + reLiteral(p) + '(/[0-9]+)?' + KIRO_TAIL + '$'),
    kiroMatch: paths.flatMap((p) => ['gh api ' + p, 'gh api ' + p + ' *', 'gh api ' + p + '/*']),
    kiroExclude: bounds,
    retire: spec.retire,
  };
}

/** No rules at all: the step without --gh-api. */
export const NONE = rules({ methods: [], endpoints: [], retire: [], repos: [] });
