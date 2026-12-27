// The lifecycle commands of phw on macOS and Linux, read from argv the way global/workstation.py read them
// (#495, S24 of #470): phw install, update and uninstall, the usage text, and the answer to an unknown
// subcommand. `phw postinstall` was removed by #584 with the npm postinstall it ran: it is an unknown
// subcommand now. src/cli.js sends here every POSIX command that no other module answers.
//
// Every argument is read before any command runs, in workstation.py's order: a word the command does not
// take is refused (exit 2), then WORKSTATION_OVERLAY is validated (exit 2 unless 'none', 'repository' or an existing
// directory) and the profile resolved, once (src/lib/admin-paths.js; install and update exit 2 on one that cannot be
// used, update on one that is not known, and install on that one after its roll-back offer), then the command runs. The installers read the profile from WORKSTATION_OVERLAY; PHW_CMD (the command an instruction names: phw in an npm install, ./phw in a checkout) and
// PHW_NODE (the node running this file) go with it. node: modules only.
import { STDIO } from '../lib/lifecycle.js';
import { install } from './install.js';
import { update } from './update.js';
import { uninstall } from './uninstall.js';
import { ROOT } from '../lib/package.js';
import { wordsOf, overlayOf } from './status.js';
import { profileRefusal, PROFILE_UNKNOWN } from '../lib/admin-paths.js';
import { removedOption, METHOD_OPTION, METHOD_LINE } from '../lib/removed-options.js';
import { USAGE, DOC, PUBLIC_COMMANDS } from './usage.js';
import { JOURNAL_ENV } from '../lib/journal.js';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {import('../lib/lifecycle.js').Io} Io */

const UX = new Set(['install', 'update', 'uninstall']);

/**
 * @typedef {{ command: string, verbose: boolean, admin: boolean, wanted: string | undefined, yes: boolean, noAdmin: boolean, method: boolean }} Parsed
 */

/**
 * The arguments after the command, or the refusal of the first one it does not take.
 * @param {string} command @param {string[]} rest
 * @returns {Parsed | { err: string }}
 */
export function parse(command, rest) {
  /** @type {Parsed} */
  const p = { command, verbose: false, admin: false, wanted: undefined, yes: false, noAdmin: false, method: false };
  for (const arg of rest) {
    const removed = removedOption(command, arg);
    if (removed !== null) return { err: removed };
    if ((arg === '-v' || arg === '--verbose') && UX.has(command)) p.verbose = true;
    else if (arg === '--admin' && command === 'install') p.admin = true;
    else if ((arg === '-y' || arg === '--yes') && UX.has(command)) p.yes = true;
    else if (arg === '--no-admin' && command === 'install') p.noAdmin = true;
    else if (arg === METHOD_OPTION && command === 'install') p.method = true;
    else if (command === 'update' && p.wanted === undefined && !arg.startsWith('-')) p.wanted = arg;
    else return { err: 'phw: unknown argument for ' + command + ': ' + arg };
  }
  return p;
}

/**
 * @param {string[]} argv the whole argument list (the command first)
 * @param {Env} env
 * @param {{ io?: Io, cwd?: string }} [o]
 * @returns {number}
 */
export function main(argv, env, o = {}) {
  const io = o.io || STDIO;
  const cwd = o.cwd || process.cwd();
  if (!argv.length || ['-h', '--help', 'help'].includes(argv[0])) {
    io.out((argv.length ? USAGE : DOC) + '\n');
    return argv.length ? 0 : 2;
  }
  const p = parse(argv[0], argv.slice(1));
  if ('err' in p) {
    io.err(p.err + '\n');
    return 2;
  }
  // The installers' messages name the same command this process was reached by (Issue #68).
  /** @type {Env} */
  const child = { ...env, PHW_CMD: wordsOf(ROOT).cmd, PHW_NODE: process.execPath };
  // Only install opens a write journal (#550); an inherited PHW_JOURNAL never reaches update or uninstall.
  delete child[JOURNAL_ENV];
  const overlay = overlayOf(env, cwd);
  if ('err' in overlay) {
    io.err(overlay.err + '\n');
    return 2;
  }
  Object.assign(child, overlay.env);
  // Never another profile than the recorded one. uninstall removes what is there whatever the record says.
  if (p.command === 'install' || p.command === 'update') {
    const { profile } = overlay;
    // install refuses a profile that is not known itself, after it has offered to roll back a run that stopped.
    const refusal = profile.problem ? profileRefusal(profile.problem) : (profile.value === null && p.command === 'update' ? PROFILE_UNKNOWN : '');
    if (refusal) {
      io.err('phw: ' + refusal + '\n');
      return 2;
    }
  }
  if (p.command === 'install') {
    if (p.admin && p.noAdmin) {
      io.err('phw: --admin and --no-admin exclude each other\n');
      return 2;
    }
    if (p.method) io.out(METHOD_LINE);
    return install({ adminOnly: p.admin, verbose: p.verbose, yes: p.yes, noAdmin: p.noAdmin }, child, io);
  }
  if (p.command === 'update') return update(p.wanted, { verbose: p.verbose, yes: p.yes }, child, io);
  if (p.command === 'uninstall') return uninstall({ verbose: p.verbose, yes: p.yes }, child, io);
  // The public commands of src/cli.js, in its order (#596, ADR-0057); test/cli-surface.test.js holds the two equal.
  io.err('phw: unknown subcommand ' + p.command + ' (' + PUBLIC_COMMANDS.join(', ') + ')\n');
  return 2;
}
