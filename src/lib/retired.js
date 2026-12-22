// The words that say something an earlier release installed for Codex or Kiro is still there. The user-layer cleanup
// (src/render/retired-harnesses.js) and the admin installer print them; mhw install, check and status read them,
// so those views carry one leftovers line per layer and nothing else about either harness. node: modules only.

/** The start of the user layer's line, after STALE (install clears it) or NOTE (left for the owner). */
export const USER_LEFT = 'Codex and Kiro, no longer supported: ';
/** The start of the admin layer's line, after STALE or NOTE in the same way. */
export const ADMIN_LEFT = 'Codex and Kiro admin files: ';
/** The start of a project's line, in an install or a user-layer check that names one with --project. */
export const PROJECT_LEFT = 'Codex and Kiro project files: ';

/** The start of the NOTE that names the files Claude Code reaches through a link; install and uninstall always show it. */
export const LINKED = 'A link makes these files Claude Code\'s too, so mhw does not remove them here; it may update or remove them '
  + 'with Claude Code\'s other files, edited or not, without a copy: ';

/** Whether a --check line is about those leftovers. @param {string} line */
export const isLeftover = (line) => /^(STALE|NOTE) /.test(line) && [USER_LEFT, ADMIN_LEFT].some((w) => line.slice(8).startsWith(w));

/** What each leftover line says, one per layer. @param {string[]} lines */
export const leftoverTexts = (lines) => lines.filter(isLeftover).map((l) => l.slice(8));
