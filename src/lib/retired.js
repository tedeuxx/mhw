// The words that say something an earlier release installed, for Codex, Kiro, container sessions or the analytics server, is still there. The
// user-layer cleanups (src/render/retired-harnesses.js, retired-session.js, retired-analytics.js) and the admin installer print them; mhw install, check and status read them,
// so those views carry one leftovers line per layer and subject, and nothing else about them. node: modules only.

/** The start of the user layer's line, after STALE (install clears it) or NOTE (left for the owner). */
export const USER_LEFT = 'Codex and Kiro, no longer supported: ';
/** The start of the admin layer's line, after STALE or NOTE in the same way. */
export const ADMIN_LEFT = 'Codex and Kiro admin files: ';
/** The start of the line about local container sessions, after STALE or NOTE in the same way. */
export const SESSION_LEFT = 'Local container sessions, removed: ';
/** The start of the line about the site-analytics read server, after STALE or NOTE in the same way. */
export const ANALYTICS_LEFT = 'Site-analytics read server, removed: ';

/** The start of the NOTE that names the files Claude Code reaches through a link; install and uninstall always show it. */
export const LINKED = 'A link puts these files in Claude Code\'s directories, so mhw does not remove them here; it may update or remove '
  + 'the ones Claude Code uses with its other files, edited or not, without a copy: ';

/** Where earlier releases rendered the working method for Codex (agents, then skills) and Kiro, under the home. */
export const RETIRED_DIRS = ['.codex', '.agents', '.kiro'];

/** What an overlay written for an earlier release may still call them; an entry with one of these names is ignored. */
export const RETIRED_NAMES = ['codex', 'kiro', 'kiro-cli'];

/** Whether a --check line is about those leftovers. @param {string} line */
export const isLeftover = (line) => /^(STALE|NOTE) /.test(line) && [USER_LEFT, ADMIN_LEFT, SESSION_LEFT, ANALYTICS_LEFT].some((w) => line.slice(8).startsWith(w));

/** What each leftover line says, one per layer and subject. @param {string[]} lines */
export const leftoverTexts = (lines) => lines.filter(isLeftover).map((l) => l.slice(8));
