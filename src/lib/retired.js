// The words that say something an earlier release installed for Codex or Kiro is still there. The user-layer cleanup
// (src/render/retired-harnesses.js) and the admin installer print them; mhw install, check and status read them,
// so those views carry one leftovers line and nothing else about either harness. node: modules only.

/** The start of the user layer's line, after STALE (install clears it) or NOTE (left for the owner). */
export const USER_LEFT = 'Codex and Kiro, no longer supported: ';
/** The start of the admin layer's STALE line. */
export const ADMIN_LEFT = 'Codex and Kiro admin files: ';

/** Whether a --check line is about those leftovers. @param {string} line */
export const isLeftover = (line) => /^(STALE|NOTE) /.test(line) && [USER_LEFT, ADMIN_LEFT].some((w) => line.slice(8).startsWith(w));

/** What the leftover lines say, joined in one text; '' when there is none. @param {string[]} lines */
export const leftoverText = (lines) => lines.filter(isLeftover).map((l) => l.slice(8)).join('; ');
