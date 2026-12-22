// A model of Claude Code's command-rule matcher, for evaluating RENDERED rules in a test (Issue #593). A
// model is not the harness: what it answers is "written and tested against a model".
//
//   Claude Code  permissions.deny, then permissions.ask, then permissions.allow: the first list holding a
//                matching rule decides; no match asks. "Bash(<p>:*)" matches <p> alone or <p> followed by a
//                space (a token boundary, measured on 2.1.261: "BOUND:*" did not match "BOUNDX"); any other
//                "*" matches any run of characters, spaces and slashes included (documented); a rule with no
//                "*" matches the command exactly.
// node: modules only.

/** @param {string} glob */
const globRe = (glob) => new RegExp('^' + glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 's');

/**
 * Whether one Claude Code Bash rule matches a command.
 * @param {string} rule @param {string} cmd
 */
export function claudeMatches(rule, cmd) {
  const m = /^Bash\((.*)\)$/s.exec(rule);
  if (!m) return false;
  const inner = m[1];
  if (inner.endsWith(':*')) {
    const p = inner.slice(0, -2);
    if (cmd === p || cmd.startsWith(p + ' ')) return true;
    return p.includes('*') && (globRe(p).test(cmd) || globRe(p + ' *').test(cmd));
  }
  return inner.includes('*') ? globRe(inner).test(cmd) : inner === cmd;
}

/**
 * The Claude Code decision for a command under a settings document's permissions.
 * @param {{ allow?: string[], deny?: string[], ask?: string[] }} perms @param {string} cmd
 * @returns {'deny' | 'ask' | 'allow'}
 */
export function claudeDecision(perms, cmd) {
  if ((perms.deny || []).some((r) => claudeMatches(r, cmd))) return 'deny';
  if ((perms.ask || []).some((r) => claudeMatches(r, cmd))) return 'ask';
  if ((perms.allow || []).some((r) => claudeMatches(r, cmd))) return 'allow';
  return 'ask';
}
