// The baseline's `gh api` rule set (Issue #593, ADR-0048, owner decisions of 2026-11-23): mhw renders the
// `gh api` rules itself and retires the owner's hand-kept
// "Bash(gh api:*)" deny from the Claude Code user settings. The source is global/gh-api.conf, read here;
// src/render/allow-list.js renders it when run with --gh-api=<that file> (mhw install-user passes it
// whenever the file is beside the other sources). A tree without the file renders none of it, so the
// recorded transcripts whose frozen inputs predate it (test/golden/S19, S25) still apply unchanged.
//
// The intent: a `gh api` read is not denied; a write is denied, except to the allowed endpoints, which are
// pre-authorised (milestones since ADR-0048; issues and pulls since ADR-0070, below). What a prefix rule
// can hold of that for milestones (ADR-0048, "What the rules hold"):
//
//   allow "Bash(gh api repos/<owner>/<repo>/milestones*)", one per repository the overlay names
//   (<overlay>/gh-api.conf, "allow-repo <owner>/<repo>"; PR #618 finding P1, the owner's route 2):
//   the milestone family of those repositories, read and write, in the spelling the method
//   skills use (the endpoint first, then -X). The owner and repository are literal, but the
//   "*" after them admits any text, so the allow alone also admitted "--hostname <host>" (the
//   request and any -F @<file> body go to that host) and a "milestones/../.." traversal
//   (measured on Claude Code 2.1.337 by the harness-engineer lens of PR #618). Two denies bound it,
//   rendered only beside an allow: "Bash(gh api *hostname*)" (since PR #684, K1c; it read
//   "*--hostname*" until a glob "[-]-hostname" ran past it) and "Bash(gh api *..*)". With
//   no repository named, no allow is rendered: a milestone call is then asked like any other write.
//   deny the method-first write spellings. A deny beats an allow, so a milestone write spelled
//   method-first ("gh api -X PATCH repos/o/r/milestones/3") is denied: the skills spell the
//   endpoint first.
//
// A write spelled endpoint-first to another endpoint ("gh api repos/o/r/labels -X POST",
// or with only -f/-F/--input, which switches gh to POST) matches no rule of ours and is ASKED: Claude Code's
// own permission decision, which under its auto mode is its classifier, not a person.
//
// The tracker endpoints (Issue #682, ADR-0070, the owner's "Liberar só atos de tracker"): "allow-endpoint
// issues" and "allow-endpoint pulls" are rendered like milestones, per overlay repository, endpoint first,
// so an agent closes, reopens and comments on Issues and opens and edits pull requests. Their irreversible
// sub-paths are the "deny-subpath" kind, a closed set (SUBPATHS), for ANY repository. The merge endpoint
// left that set with ADR-0070's 2026-12-19 amendment (decision 30, Issue #699): the pulls allow now covers
// "gh api repos/<o>/<r>/pulls/<n>/merge -X PUT" in a named repository, so quality-assurance merges from a
// cloud session; in a repository the overlay does not name a merge is asked.
//
//   deny "Bash(gh api repos/*/<value>*)": the review endpoint (an agent cannot approve), and
//   any issues or pulls call whose text carries "DELETE". The last two
//   read "DELETE" anywhere rather than the four method spellings ("-X DELETE", "-XDELETE",
//   "--method DELETE", "--method=DELETE"), so a quoted method ('-X "DELETE"'), a combined short
//   group ("-iXDELETE") and a method-override header are refused too; the price is that a
//   literal "DELETE" in a field value is refused as well (the safe direction: the owner then
//   acts by hand). A deny beats an allow, so these hold beside the allows. Rendered always,
//   whether or not the overlay names a repository. The
//   "*" crossing "/" and spaces is the documented reading, measured for a mid-pattern deny on
//   2.1.337 ("Bash(gh api *--hostname*)", PR #618 lens); these four rules are modelled, not
//   measured in a session. NOT held (not measured, stated in ADR-0070): a method in another
//   case ("-X delete") and a review path in another case ("pulls/1/REVIEWS") or
//   percent-encoded ("pulls/1/%72eviews"; ADR-0048 measured that "%2e%2e" passes the
//   permission layer) are matched by the issues/pulls allow and by no deny; whether gh and the
//   forge turn them into a delete or a review was not measured. A -F @<file> or --input body publishes a readable
//   local file into an Issue or a pull request of a named repository with no prompt.
//   RESIDUAL: a flag that bash expands from a glob ("[-]XPUT", "--host*") is not caught by any text
//   deny: it is allowed beside the issues, pulls and milestones allows. The test names it as a row.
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
/** The source kinds an overlay file may hold: only the repositories, never a change to the rule set. */
export const OVERLAY_KINDS = ['allow-repo'];
/** The hand-kept denies the source may retire: a closed set. */
export const RETIRABLE = ['Bash(gh api:*)'];
/** Beside settings.json: the file as it was before install removed a retired deny. */
export const BACKUP_SUFFIX = '.pmhwc-gh-api-backup';

// One owner/repository pair: GitHub's own character set, and neither half made of dots alone ("." or "..").
const REPO = /^(?!\.+\/)[A-Za-z0-9_.-]+\/(?!\.+$)[A-Za-z0-9_.-]+$/;
/**
 * @typedef {{ methods: string[], endpoints: string[], subpaths: string[], retire: string[], repos: string[] }} Spec
 * @typedef {{ writePrefixes: string[], claudeAllow: string[], claudeDeny: string[], retire: string[] }} Rules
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

/**
 * The rules of a source.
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
  // review approval and a DELETE stay refused whether or not an allow is rendered.
  const subGlobs = spec.subpaths.map((v) => 'gh api repos/*/' + v + '*');
  return {
    writePrefixes,
    claudeAllow: paths.map((p) => 'Bash(gh api ' + p + '*)'),
    claudeDeny: [...writePrefixes.map((w) => 'Bash(' + w + ':*)'), ...subGlobs.map((g) => 'Bash(' + g + ')'), ...bounds.map((b) => 'Bash(' + b + ')')],
    retire: spec.retire,
  };
}

/** No rules at all: the step without --gh-api. */
export const NONE = rules({ methods: [], endpoints: [], subpaths: [], retire: [], repos: [] });
