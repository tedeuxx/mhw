// The `gh api` calls phw pre-authorises. The source is global/gh-api.conf, read here; src/render/allow-list.js
// renders it when run with --gh-api=<that file>. Only the spelling with the endpoint first is allowed, and only
// for the repositories <overlay>/gh-api.conf names ("allow-repo <owner>/<repo>"): with none named, no rule is
// rendered and every such call is judged like any other command.
//
//   allow "Bash(gh api repos/<owner>/<repo>/<endpoint>*)": the milestones, issues and pulls of that repository,
//   read and write. The "*" admits any text after it, and an allowed command is judged by nothing else, so the
//   deny list bounds it: DELETE, the review endpoint, another host ("hostname") and a path walk ("/..") are denied
//   there (global/permissions.json, "GitHub API"). A deny beats an allow.
//
// What no rule holds: a flag bash expands from a glob ("[-]XPUT", "--host*"), and a review path in another
// spelling ("pulls/1/REVIEWS"). A -F @<file> or --input body can publish a readable local file into an Issue or a
// pull request of a named repository with no prompt.
// node: modules only.

/** The endpoints the source may allow: a closed set, reviewed one by one. */
export const ENDPOINTS = ['milestones', 'issues', 'pulls'];
/** The source kinds an overlay file may hold: only the repositories, never a change to the rule set. */
export const OVERLAY_KINDS = ['allow-repo'];
/** The hand-kept denies the source may retire: a closed set. */
export const RETIRABLE = ['Bash(gh api:*)'];
/** Beside settings.json: the file as it was before install removed a retired deny. */
export const BACKUP_SUFFIX = '.pmhwc-gh-api-backup';

// One owner/repository pair: GitHub's own character set, and neither half made of dots alone ("." or "..").
const REPO = /^(?!\.+\/)[A-Za-z0-9_.-]+\/(?!\.+$)[A-Za-z0-9_.-]+$/;
/**
 * @typedef {{ endpoints: string[], retire: string[], repos: string[] }} Spec
 * @typedef {{ claudeAllow: string[], retire: string[] }} Rules
 */

/**
 * The source, parsed; errors are the lines the step prints. One entry per line:
 *   allow-endpoint <milestones|issues|pulls>  the endpoint family repos/<owner>/<repo>/<endpoint>[/...]
 *   retire-deny Bash(gh api:*)            a hand-kept Claude Code deny that install removes, with a backup
 *   allow-repo <owner>/<repo>             (the overlay's file only) a repository the endpoint allow names
 * The baseline file (global/gh-api.conf) may not name a repository: an owner's repositories are overlay
 * values. The overlay file may hold only allow-repo lines, and may be empty (it then allows nothing).
 * @param {string} text @param {'baseline' | 'overlay'} [origin]
 * @returns {{ spec: Spec, errors: string[] }}
 */
export function parseSpec(text, origin = 'baseline') {
  /** @type {Spec} */
  const spec = { endpoints: [], retire: [], repos: [] };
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
      : key === 'allow-endpoint' ? [(v) => ENDPOINTS.includes(v), spec.endpoints]
        : key === 'retire-deny' ? [(v) => RETIRABLE.includes(v), spec.retire]
          : key === 'allow-repo' ? [(v) => REPO.test(v), spec.repos] : null;
    if (!slot || !slot[0](value) || slot[1].includes(value)) {
      const known = ['allow-endpoint', 'retire-deny', ...OVERLAY_KINDS].includes(key);
      const why = !slot ? (known ? 'not allowed in the ' + origin + ' file' : 'unknown kind') : slot[1].includes(value) ? 'repeated'
        : key === 'allow-repo' ? 'not an owner/repository name' : 'not in the reviewed set';
      errors.push('invalid gh-api entry (' + why + '): ' + line + '\n');
      continue;
    }
    slot[1].push(value);
  }
  if (origin === 'baseline' && !errors.length && !spec.endpoints.length && !spec.retire.length) errors.push('the gh-api source has no entry\n');
  return { spec, errors };
}

/**
 * The rules of a source: one allow per endpoint and named repository, none when the overlay names no repository.
 * @param {Spec} spec
 * @returns {Rules}
 */
export function rules(spec) {
  return {
    claudeAllow: spec.endpoints.flatMap((x) => spec.repos.map((r) => 'Bash(gh api repos/' + r + '/' + x + '*)')),
    retire: spec.retire,
  };
}

/** No rules at all: the step without --gh-api. */
export const NONE = rules({ endpoints: [], retire: [], repos: [] });
