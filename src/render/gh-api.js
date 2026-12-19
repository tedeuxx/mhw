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
//                (measured on Claude Code 2.1.337 by the harness-engineer lens of PR #618). Two denies bound it,
//                rendered only beside an allow: "Bash(gh api *hostname*)" (since PR #684, K1c; it read
//                "*--hostname*" until a glob "[-]-hostname" ran past it) and "Bash(gh api *..*)". With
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
// sub-paths are the "deny-subpath" kind, a closed set (SUBPATHS), for ANY repository. The merge endpoint
// left that set with ADR-0070's 2026-12-19 amendment (decision 30, Issue #699): the pulls allow now covers
// "gh api repos/<o>/<r>/pulls/<n>/merge -X PUT" in a named repository, so quality-assurance merges from a
// cloud session; in a repository the overlay does not name a merge is asked.
//
//   Claude Code  deny "Bash(gh api repos/*/<value>*)": the review endpoint (an agent cannot approve), and
//                any issues or pulls call whose text carries "DELETE". The last two
//                read "DELETE" anywhere rather than the four method spellings ("-X DELETE", "-XDELETE",
//                "--method DELETE", "--method=DELETE"), so a quoted method ('-X "DELETE"'), a combined short
//                group ("-iXDELETE") and a method-override header are refused too; the price is that a
//                literal "DELETE" in a field value is refused as well (the safe direction: the owner then
//                acts by hand). A deny beats an allow, so these hold beside the allows. Rendered always,
//                whether or not the overlay names a repository. The
//                "*" crossing "/" and spaces is the documented reading, measured for a mid-pattern deny on
//                2.1.337 ("Bash(gh api *--hostname*)", PR #618 lens); these four rules are modelled, not
//                measured in a session. NOT held (not measured, stated in ADR-0070): a method in another
//                case ("-X delete") and a review path in another case ("pulls/1/REVIEWS") or
//                percent-encoded ("pulls/1/%72eviews"; ADR-0048 measured that "%2e%2e" passes the
//                permission layer) are matched by the issues/pulls allow and by no deny; whether gh and the
//                forge turn them into a delete or a review was not measured. A -F @<file> or --input body publishes a readable
//                local file into an Issue or a pull request of a named repository with no prompt.
//   Codex        nothing: no allow (a token is exact, the number varies) and no sub-path deny (a prefix_rule
//                cannot reach past the endpoint token, and "DELETE" can stand anywhere after it). There an
//                endpoint-first tracker call, a merge and a review included, is left to the sandbox and the
//                approval policy: asked, never refused by a rule of ours. The method-first denies still hold.
//   Kiro         the agent carries no deny, so an allow must never admit a review or a DELETE (nor, as
//                rendered, a merge: Kiro merges stay asked, ADR-0070's 2026-12-19 amendment), and
//                where a pattern cannot say that, less is rendered (asked is acceptable, allowed is not):
//                CLI 2.x  issues(/<n>(/comments)?|/comments/<n>)? and pulls(/<n>)? only, so the merge and
//                         review paths cannot match; the tail admits a method only as the exact pairs
//                         "-X GET|POST|PATCH", "-XGET|POST|PATCH", "--method GET|POST|PATCH" and
//                         "--method=GET|POST|PATCH", no other "-X" or "--m…" token, no short-option token
//                         holding an X or an H (so neither "-iXDELETE" nor a "-H" method override), no
//                         "--h…" token and no "..", and every token is built from a positive character
//                         class (below), so no quote, backslash, whitespace but the space, control or
//                         glob character reaches gh rewritten by bash. Every other issues or pulls path
//                         is asked.
//                V3       no tracker allow at all (PR #684 lens, K1c): a V3 match's "*" admits any text,
//                         a glob such as "*XDELETE" that bash expands into a flag included, and no exclude
//                         can name a literal "*". Every issues and pulls call is asked on V3.
//   RESIDUAL     a flag that bash expands from a glob ("[-]XPUT", "--host*") is not caught by any text
//                deny: Claude Code allows it beside the issues, pulls and milestones allows, and the V3
//                milestones match admits it too. The test names both as rows.
// node: modules only.

/** The write methods the source may deny. */
export const METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
/** The endpoints the source may allow: a closed set, reviewed one by one. */
export const ENDPOINTS = ['milestones', 'issues', 'pulls'];
/**
 * The sub-paths denied for every repository (ADR-0070): a closed set, each the glob that follows
 * "gh api repos/*\/" and precedes a final "*". The review endpoint, and DELETE (read anywhere in the text,
 * see the header) on the two tracker endpoints. The merge endpoint left the set on 2026-12-19 (ADR-0070
 * amendment, Issue #699): a "deny-subpath pulls/*\/merge" line is now refused as outside the set.
 */
export const SUBPATHS = ['pulls/*/reviews', 'issues*DELETE', 'pulls*DELETE'];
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
// "*hostname*" rather than "*--hostname*" since PR #684 (lens, K1c): "[-]-hostname" is "--hostname" once
// bash expands it against a file of that name, and holds no "--hostname" text. A flag that bash expands
// from a glob holding none of the word ("--host*") is not caught by any text deny: a residual (ADR-0070).
export const BOUNDS = ['gh api *hostname*', 'gh api *..*'];

// The Kiro CLI 2.x tail after the milestones path, with no look-around (the engine Kiro uses is not
// assumed to have it): space-separated tokens, none holding "..", and none starting "--h" (so
// "--hostname" and "--hostname=<host>" are not admitted; "--help" and "--header" are not either, and the
// skills use neither).
//
// A tail token is built from a POSITIVE character class, letters, digits and _ @ = , : / + % . - and
// nothing else (PR #684, harness-engineer lens, K1c, which ends the K1 series by construction). Each earlier
// refused-character list let a shell rewrite through: quotes and backslashes, which bash removes (K1);
// TAB and the other whitespace bash splits on (K1b); and the glob characters * ? [, which bash expands
// into a flag when a file of that name exists in the working directory ("[-]XDELETE", "?XDELETE",
// "*XDELETE", "[-]-hostname"; K1c, measured by the lens on the Kiro 2.x regex with bash). None of those
// is in the class, nor any other shell metacharacter, control character or non-ASCII character, so the
// plain space is the only separator. The price is that a value holding any other character
// ("reviewers[]=u", "q=a b" quoted, "@~/f") is asked. What is shown is that the pattern refuses those
// strings as raw text (the test's model); whether Kiro matches the raw command string or its own
// word-split argv, and with which regular expression engine, is not measured.
/** The tail's characters, in code-point order, "." aside: letters, digits, _ @ = , : / + % and -. */
const TAIL_CHARS = [...'%+,-/0123456789:=@ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'];
/**
 * The tail class without "." and without the characters of x, as a bracket expression of ranges, "-"
 * last so it is literal; no character in it needs an escape. @param {string} x
 */
const cls = (x) => {
  const cs = TAIL_CHARS.filter((c) => !x.includes(c) && c !== '-');
  let out = '';
  for (let i = 0; i < cs.length;) {
    let j = i;
    while (j + 1 < cs.length && cs[j + 1].charCodeAt(0) === cs[j].charCodeAt(0) + 1) j++;
    out += j - i >= 2 ? cs[i] + '-' + cs[j] : cs.slice(i, j + 1).join('');
    i = j + 1;
  }
  return '[' + out + (x.includes('-') ? '' : '-') + ']';
};
/** A run of tail characters holding no ".." and none of the characters of x. @param {string} x */
const noDots = (x) => cls(x) + '*(?:\\.' + cls(x) + '+)*\\.?';
const B = cls('');
const NODOTS = noDots('');
const REST = '(?:' + B + NODOTS + ')?';
const TOKEN = '(?:' + cls('-') + NODOTS + '|\\.' + REST + '|-(?:' + cls('-') + NODOTS + '|\\.' + REST + ')?'
  + '|--(?:' + cls('h-') + NODOTS + '|\\.' + REST + ')?)';
const KIRO_TAIL = '(?: +' + TOKEN + ')* *';

// The Kiro CLI 2.x tail after an issues or pulls path (ADR-0070). The agent carries no deny, so this tail
// is what keeps a DELETE out: a method is admitted only as an exact upper-case pair naming GET, POST or
// PATCH; a lone "-X", "--method" or any other "--m…" token is not admitted, so no other method (another
// case included) can be named; a short-option token may hold no X and no H, so neither a combined group
// ("-iXDELETE") nor a "-H" method-override header is admitted. The value tokens, the positive class and
// the "..", "--h…" bounds are the milestones tail's.
const PAIR = '(?:-X ?|--method[ =])(?:GET|POST|PATCH)';
const SHORT = '-(?:' + cls('XH-') + noDots('XH') + '|\\.(?:' + cls('XH') + noDots('XH') + ')?)?';
const TRACKER_TOKEN = '(?:' + PAIR + '|' + cls('-') + NODOTS + '|\\.' + REST + '|' + SHORT
  + '|--(?:' + cls('hm-') + NODOTS + '|\\.' + REST + ')?)';
const TRACKER_TAIL = '(?: +' + TRACKER_TOKEN + ')* *';
/** The 2.x paths per tracker endpoint: only the acts ADR-0070 names, so no merge or review path matches. */
const TRACKER_PATH = /** @type {Record<string, string>} */ ({
  issues: '(/[0-9]+(/comments)?|/comments/[0-9]+)?',
  pulls: '(/[0-9]+)?',
});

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
  // What bounds the allow (PR #618, harness-engineer lens at f109419): "--hostname" sends the request, and any
  // -F @<file> body, to another host; ".." walks the path out of the milestones endpoint. Both are denied
  // to every gh api call wherever an allow is rendered, so they hold whatever the allow's tail admits.
  const bounds = paths.length ? BOUNDS : [];
  // The irreversible sub-paths (ADR-0070), for any repository: Claude Code denies them always, since a
  // review approval and a DELETE stay refused whether or not an allow is rendered. Kiro needs none: no Kiro allow reaches
  // those sub-paths (the 2.x paths do not name them, and V3 renders no tracker allow).
  const subGlobs = spec.subpaths.map((v) => 'gh api repos/*/' + v + '*');
  // Kiro V3 renders the milestones only (PR #684 lens, K1c): a V3 glob's "*" admits any text, so it also
  // admits "*XDELETE", which bash expands to "-XDELETE" when such a file exists, and no exclude can name a
  // literal "*". Every V3 tracker call is therefore asked.
  const v3paths = spec.endpoints.filter((e) => !TRACKER.includes(e)).flatMap((x) => spec.repos.map((r) => 'repos/' + r + '/' + x));
  /** The 2.x pattern of one endpoint of one repository. @param {string} e @param {string} r */
  const kiro2 = (e, r) => '^gh api ' + reLiteral('repos/' + r + '/' + e)
    + (TRACKER.includes(e) ? TRACKER_PATH[e] + TRACKER_TAIL : '(/[0-9]+)?' + KIRO_TAIL) + '$';
  return {
    writePrefixes,
    claudeAllow: paths.map((p) => 'Bash(gh api ' + p + '*)'),
    claudeDeny: [...writePrefixes.map((w) => 'Bash(' + w + ':*)'), ...subGlobs.map((g) => 'Bash(' + g + ')'), ...bounds.map((b) => 'Bash(' + b + ')')],
    codexForbidden: writePrefixes,
    kiroAllowed: spec.endpoints.flatMap((e) => spec.repos.map((r) => kiro2(e, r))),
    kiroMatch: v3paths.flatMap((p) => ['gh api ' + p, 'gh api ' + p + ' *', 'gh api ' + p + '/*']),
    kiroExclude: bounds,
    retire: spec.retire,
  };
}

/** No rules at all: the step without --gh-api. */
export const NONE = rules({ methods: [], endpoints: [], subpaths: [], retire: [], repos: [] });
