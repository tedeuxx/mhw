// The baseline's `gh api` rule set (Issue #593, ADR-0048, owner decisions of 2026-11-23): mhw renders the
// `gh api` rules itself, the same intent in Claude Code, Codex and Kiro, and retires the owner's hand-kept
// "Bash(gh api:*)" deny from the Claude Code user settings. The source is global/gh-api.conf, read here;
// src/render/allow-list.js renders it when run with --gh-api=<that file> (mhw install-user passes it
// whenever the file is beside the other sources). A tree without the file renders none of it, so the
// recorded transcripts whose frozen inputs predate it (test/golden/S19, S25) still apply unchanged.
//
// The intent: a `gh api` read is not denied; a write is denied, except to the allowed endpoints, which are
// pre-authorised (milestones since ADR-0048; issues and pulls since ADR-0070, below). What a prefix rule
// can hold of that for milestones, per harness (ADR-0048, "What the rules hold"):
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
// In every harness a write spelled endpoint-first to another endpoint ("gh api repos/o/r/labels -X POST",
// or with only -f/-F/--input, which switches gh to POST) matches no rule of ours and is ASKED: the
// harness's own permission decision, which under Claude Code's auto mode is its classifier, not a person.
//
// The tracker endpoints (Issue #682, ADR-0070, the owner's "Liberar só atos de tracker"): "allow-endpoint
// issues" and "allow-endpoint pulls" are rendered like milestones, per overlay repository, endpoint first,
// so an agent closes, reopens and comments on Issues and opens and edits pull requests. Their irreversible
// sub-paths are the "deny-subpath" kind, a closed set (SUBPATHS), for ANY repository:
//
//   Claude Code  deny "Bash(gh api repos/*/<value>*)": the merge endpoint, the review endpoint (an agent
//                cannot approve), and any issues or pulls call whose text carries "DELETE". The last two
//                read "DELETE" anywhere rather than the four method spellings ("-X DELETE", "-XDELETE",
//                "--method DELETE", "--method=DELETE"), so a quoted method ('-X "DELETE"'), a combined short
//                group ("-iXDELETE") and a method-override header are refused too; the price is that a
//                literal "DELETE" in a field value is refused as well (the safe direction: the owner then
//                acts by hand). A deny beats an allow, so these hold beside the allows. Rendered always,
//                whether or not the overlay names a repository: merging stays the owner's everywhere. The
//                "*" crossing "/" and spaces is the documented reading, measured for a mid-pattern deny on
//                2.1.337 ("Bash(gh api *--hostname*)", PR #618 lens); these four rules are modelled, not
//                measured in a session. NOT held (not measured, stated in ADR-0070): a method in another
//                case ("-X delete"), a path in another case ("pulls/1/MERGE") and a percent-encoded path
//                ("pulls/1/%6derge"; ADR-0048 measured that "%2e%2e" passes the permission layer) are
//                matched by the issues/pulls allow and by no deny; whether gh and the forge turn them into
//                a delete or a merge was not measured. A -F @<file> or --input body publishes a readable
//                local file into an Issue or a pull request of a named repository with no prompt.
//   Codex        nothing: no allow (a token is exact, the number varies) and no sub-path deny (a prefix_rule
//                cannot reach past the endpoint token, and "DELETE" can stand anywhere after it). There an
//                endpoint-first tracker call, a merge and a review included, is left to the sandbox and the
//                approval policy: asked, never refused by a rule of ours. The method-first denies still hold.
//   Kiro         the agent carries no deny, so an allow must never admit a merge, a review or a DELETE, and
//                where a pattern cannot say that, less is rendered (asked is acceptable, allowed is not):
//                CLI 2.x  issues(/<n>(/comments)?|/comments/<n>)? and pulls(/<n>)? only, so the merge and
//                         review paths cannot match; the tail admits a method only as the exact pairs
//                         "-X GET|POST|PATCH", "-XGET|POST|PATCH", "--method GET|POST|PATCH" and
//                         "--method=GET|POST|PATCH", no other "-X" or "--m…" token, no short-option token
//                         holding an X or an H (so neither "-iXDELETE" nor a "-H" method override), no
//                         "--h…" token and no "..". Every other issues or pulls path is asked.
//                V3       the same three match globs as milestones, and an exclude list that refuses the
//                         four sub-path globs and ANY "-" after the issues or pulls path: a V3 glob cannot
//                         separate PATCH from "-X dElEtE", so V3 admits only an option-free call, a GET.
//                         Closing, commenting and editing are asked on V3.
// node: modules only.

/** The write methods the source may deny. */
export const METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
/** The endpoints the source may allow: a closed set, reviewed one by one. */
export const ENDPOINTS = ['milestones', 'issues', 'pulls'];
/**
 * The sub-paths denied for every repository (ADR-0070): a closed set, each the glob that follows
 * "gh api repos/*\/" and precedes a final "*". The merge and review endpoints, and DELETE (read anywhere in
 * the text, see the header) on the two tracker endpoints.
 */
export const SUBPATHS = ['pulls/*/merge', 'pulls/*/reviews', 'issues*DELETE', 'pulls*DELETE'];
/** The endpoints whose Kiro allow is the tracker form (see the header): issues and pulls. */
const TRACKER = ['issues', 'pulls'];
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
 * @typedef {{ methods: string[], endpoints: string[], subpaths: string[], retire: string[], repos: string[] }} Spec
 * @typedef {{ writePrefixes: string[], claudeAllow: string[], claudeDeny: string[], codexForbidden: string[],
 *   kiroAllowed: string[], kiroMatch: string[], kiroExclude: string[], retire: string[] }} Rules
 */

/**
 * The source, parsed; errors are the lines the step prints. One entry per line:
 *   deny-method <POST|PUT|PATCH|DELETE>   the method-first spellings of that write
 *   allow-endpoint <milestones|issues|pulls>  the endpoint family repos/<owner>/<repo>/<endpoint>[/...]
 *   deny-subpath <one of SUBPATHS>        "gh api repos/<any>/<value>" and anything after, any repository (ADR-0070)
 *   retire-deny Bash(gh api:*)            a hand-kept Claude Code deny that install removes, with a backup
 *   allow-repo <owner>/<repo>             (the overlay's file only) a repository the endpoint allow names
 * The baseline file (global/gh-api.conf) may not name a repository: an owner's repositories are overlay
 * values. The overlay file may hold only allow-repo lines, and may be empty (it then allows nothing).
 * @param {string} text @param {'baseline' | 'overlay'} [origin]
 * @returns {{ spec: Spec, errors: string[] }}
 */
export function parseSpec(text, origin = 'baseline') {
  /** @type {Spec} */
  const spec = { methods: [], endpoints: [], subpaths: [], retire: [], repos: [] };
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
          : key === 'deny-subpath' ? [(v) => SUBPATHS.includes(v), spec.subpaths]
            : key === 'retire-deny' ? [(v) => RETIRABLE.includes(v), spec.retire]
              : key === 'allow-repo' ? [(v) => REPO.test(v), spec.repos] : null;
    if (!slot || !slot[0](value) || slot[1].includes(value)) {
      const known = ['deny-method', 'allow-endpoint', 'deny-subpath', 'retire-deny', ...OVERLAY_KINDS].includes(key);
      const why = !slot ? (known ? 'not allowed in the ' + origin + ' file' : 'unknown kind') : slot[1].includes(value) ? 'repeated'
        : key === 'allow-repo' ? 'not an owner/repository name' : 'not in the reviewed set';
      errors.push('invalid gh-api entry (' + why + '): ' + line + '\n');
      continue;
    }
    slot[1].push(value);
  }
  if (origin === 'baseline' && !errors.length && !spec.methods.length && !spec.endpoints.length && !spec.subpaths.length && !spec.retire.length) errors.push('the gh-api source has no entry\n');
  return { spec, errors };
}

/** The globs that bound the milestones allow: another host, and a path traversal. */
export const BOUNDS = ['gh api *--hostname*', 'gh api *..*'];

// The Kiro CLI 2.x tail after the milestones path, with no look-around (the engine Kiro uses is not
// assumed to have it): space-separated tokens of the characters the other patterns admit, none holding
// "..", and none starting "--h" (so "--hostname" and "--hostname=<host>" are not admitted; "--help" and
// "--header" are not either, and the skills use neither). No quote and no backslash either (PR #684,
// agents-lead lens, K1): bash removes them before gh reads its argv, so '"-XDELETE"', "''-XDELETE",
// '\-XDELETE', '"--method=DELETE"' and '"--hostname" host' reach gh as the flags a token check refuses,
// while the raw string shows a token that does not start with "-". The tail refuses ', " and \ anywhere,
// which holds against the raw command string (the test's model); whether Kiro matches that string or its
// own word-split argv is not measured, and nothing is claimed for the latter. This bounds the milestones tail and the tracker tail alike.
// The plain space is the tail's only whitespace (PR #684 lens, K1b): bash also splits words on TAB, so
// "-f a=b<TAB>-XDELETE" was one token to the pattern and two to gh. Every control character (\x00-\x1f,
// TAB, newline, CR, VT and FF among them, and \x7f) is refused, and so is every other Unicode whitespace,
// which bash does not split on but which a refusal costs nothing to keep out. The \xHH and \uHHHH forms are
// read alike by JavaScript and the Rust regex syntax; which engine Kiro runs the pattern with is not measured.
const M = ' ;&|<>$`(){}\\x00-\\x1f\\x7f\\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff\'"\\\\';
const B = '[^' + M + '.]';
const NODOTS = B + '*(?:\\.' + B + '+)*\\.?';
const REST = '(?:' + B + NODOTS + ')?';
const TOKEN = '(?:[^' + M + '.-]' + NODOTS + '|\\.' + REST + '|-(?:[^' + M + '.-]' + NODOTS + '|\\.' + REST + ')?'
  + '|--(?:[^' + M + '.h-]' + NODOTS + '|\\.' + REST + ')?)';
const KIRO_TAIL = '(?: +' + TOKEN + ')* *';

// The Kiro CLI 2.x tail after an issues or pulls path (ADR-0070). The agent carries no deny, so this tail
// is what keeps a DELETE out: a method is admitted only as an exact upper-case pair naming GET, POST or
// PATCH; a lone "-X", "--method" or any other "--m…" token is not admitted, so no other method (another
// case included) can be named; a short-option token may hold no X and no H, so neither a combined group
// ("-iXDELETE") nor a "-H" method-override header is admitted. The value tokens and the "..", "--h…"
// bounds are the milestones tail's.
/** A run of tail characters holding no ".." and none of the extra characters x. @param {string} x */
const noDots = (x) => '[^' + M + '.' + x + ']*(?:\\.[^' + M + '.' + x + ']+)*\\.?';
const PAIR = '(?:-X ?|--method[ =])(?:GET|POST|PATCH)';
const SHORT = '-(?:[^' + M + '.XH-]' + noDots('XH') + '|\\.(?:[^' + M + '.XH]' + noDots('XH') + ')?)?';
const TRACKER_TOKEN = '(?:' + PAIR + '|[^' + M + '.-]' + NODOTS + '|\\.' + REST + '|' + SHORT
  + '|--(?:[^' + M + '.hm-]' + NODOTS + '|\\.' + REST + ')?)';
const TRACKER_TAIL = '(?: +' + TRACKER_TOKEN + ')* *';
/** The 2.x paths per tracker endpoint: only the acts ADR-0070 names, so no merge or review path matches. */
const TRACKER_PATH = /** @type {Record<string, string>} */ ({
  issues: '(/[0-9]+(/comments)?|/comments/[0-9]+)?',
  pulls: '(/[0-9]+)?',
});
/** The V3 exclude that keeps a tracker call option-free there (see the header). @param {string} e */
const optionFree = (e) => 'gh api repos/*/' + e + '*-*';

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
  // The irreversible sub-paths (ADR-0070), for any repository: Claude Code denies them always, since a
  // merge stays the owner's whether or not an allow is rendered; Kiro V3 excludes them beside an allow.
  const subGlobs = spec.subpaths.map((v) => 'gh api repos/*/' + v + '*');
  const trackers = spec.repos.length ? spec.endpoints.filter((e) => TRACKER.includes(e)) : [];
  /** The 2.x pattern of one endpoint of one repository. @param {string} e @param {string} r */
  const kiro2 = (e, r) => '^gh api ' + reLiteral('repos/' + r + '/' + e)
    + (TRACKER.includes(e) ? TRACKER_PATH[e] + TRACKER_TAIL : '(/[0-9]+)?' + KIRO_TAIL) + '$';
  return {
    writePrefixes,
    claudeAllow: paths.map((p) => 'Bash(gh api ' + p + '*)'),
    claudeDeny: [...writePrefixes.map((w) => 'Bash(' + w + ':*)'), ...subGlobs.map((g) => 'Bash(' + g + ')'), ...bounds.map((b) => 'Bash(' + b + ')')],
    codexForbidden: writePrefixes,
    kiroAllowed: spec.endpoints.flatMap((e) => spec.repos.map((r) => kiro2(e, r))),
    kiroMatch: paths.flatMap((p) => ['gh api ' + p, 'gh api ' + p + ' *', 'gh api ' + p + '/*']),
    kiroExclude: [...bounds, ...(paths.length ? subGlobs : []), ...trackers.map(optionFree)],
    retire: spec.retire,
  };
}

/** No rules at all: the step without --gh-api. */
export const NONE = rules({ methods: [], endpoints: [], subpaths: [], retire: [], repos: [] });
