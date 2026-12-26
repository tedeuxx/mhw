// The phw command line (#470). S01 (#472) was the strangler's first step; since S24 (#495) every command
// is answered in Node, and the package's ./phw is a Node file that runs bin/phw.js.
// `phw status` prints a NODE line first (D11), naming the running node against engines.node.
//   install, update, uninstall and the usage text are src/commands/lifecycle.js (#495), moved from
//   global/workstation.py (`phw postinstall` left with the npm postinstall, #584).
//   `npx -y github:tedeuxx/phw install` reaches the same install (#584).
// One route on every OS since #606 (ADR-0055): Windows runs phw under WSL or Git Bash, through the same
// commands as macOS and Linux. `phw install-windows` (#497, S27; it was global\install.ps1) left with the native
// Windows path, so the word is refused with a line naming WSL and Git Bash, and nothing maps a command onto it.
// ~~`phw verify` (#429) is new in Node: after an install it measures what needs no person.~~ Since #596
// (ADR-0057, the owner's ruling on #596) that measurement is `phw check --verify`, and the word `verify` is
// refused with a line naming it. The surface is six public commands (PUBLIC below) and two documented
// internals (INTERNAL). ~~`profile` and `chrome-debugging` run inside install, off the help.~~ Since the
// owner's second ruling on #596 («Remover agora») they left the dispatch: phw install-user runs both in
// process, and each word is refused with a line saying it runs inside `phw install`.
// Moved commands (the strangler's later steps) are answered here: `phw profile` (#479), `phw chrome-debugging` (#480), `phw mcp launch` (#483)
// `phw status` (#493, after its NODE line; the PASTE line left with the paste wrapper, #590), `phw check`
// (#494); new in Node: `phw install-user` (#503, S25), the user-layer installer install, update, uninstall,
// check and status run (it was global/install.sh), and `phw install-admin` (#496, S26; macOS and Linux), the
// admin-layer installer phw install, update, uninstall, check and status run (it was global/install-managed.sh).
// Every path is resolved from this file's own location, never from the current directory. Interpreters
// this file runs go by absolute path, never looked up on PATH. A moved command may look a program up on
// PATH through src/lib/onpath.js (absolute entries only) and then run it by that absolute path. node: modules
// only (convention 5 of #470; test/deps-graph.test.js holds that).
// `phw scan` and `phw hook` left the CLI at #600 (CLI native baseline PRD, section 5): the outbound check is
// the fixed-pattern check's hook (src/hooks/pattern-check.js, #588), and CI runs the scan's engine from
// .github/scripts/outbound-scan.js. Both words are unknown subcommands like any other. `phw worklog` (#476)
// left at #594 (section 5 too): the worklog method skill records the event from each agent harness's own
// usage data, and the contract stays method/scripts/worklog-contract/event.schema.json.
// `phw add-term` left the CLI at #589 (the same section): no hashed term list and no salt (since #733 the
// owner lists his own terms by hand in PHW_BLOCK_TERMS), so `add-term` is an unknown subcommand too.
// `phw launch-line` (#476), `phw funnel-review` (#478) and `phw onboard` (#523) left at #599 (the same
// section): /handoff writes the launch command itself or uses the harness's native resume, the
// funnel-review skill writes the report with each figure citing its source, and onboarding is the
// method skill `repository-onboarding`. All three are unknown subcommands.
// `phw milestone` (#475) left at #593 (the same section, ADR-0048): the method skills call `gh api` under
// the baseline's gh api rule set, so `milestone` is an unknown subcommand as well. `phw rite-cadence` (#477)
// left at #598 (the same section): each rite's skill writes a dated line into the iteration's milestone and
// session check 3 reads those lines with `gh api`, so `rite-cadence` is unknown too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enginesNode, nodeLine } from './lib/version.js';
import { runAbsolute } from './lib/run.js';
import { main as installUserMain } from './commands/install-user.js';
import { mcpInstall } from './commands/mcp.js';
import { main as mcpLaunchMain } from './commands/mcp-launch.js';
import { main as mcpCheckMain } from './commands/mcp-check.js';
import { main as statusMain } from './commands/status.js';
import { main as checkMain } from './commands/check.js';
import { main as lifecycleMain } from './commands/lifecycle.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// #606 (ADR-0055): the native Windows installer left the CLI; on Windows phw runs under WSL or Git Bash.
export const INSTALL_WINDOWS_GONE = 'phw: install-windows was removed (#606): on Windows, run phw under WSL or Git Bash, '
  + 'where `phw install`, `check`, `status`, `update` and `uninstall` are the same commands as on macOS and Linux';
// #596 (ADR-0057): `phw verify` (#429) is `phw check --verify`, so the CLI keeps its six public commands.
export const VERIFY_GONE = 'phw: verify is now an option of check (#596): run `phw check --verify`';
// #596 (ADR-0057, the owner's ruling «Remover agora»): the profile compiler and the Chrome toggle run inside install.
export const PROFILE_GONE = 'phw: profile runs inside `phw install` (#596): install checks the overlay\'s profile.json; '
  + 'compile it with `node src/commands/profile.js render` in a checkout, or '
  + '`node "$(npm root -g)/phw/src/commands/profile.js" render` after an npm install (global/profile/README.md); '
  + 'there is no separate command';
export const CHROME_GONE = 'phw: chrome-debugging runs inside `phw install` (#596): install sets Chrome\'s remote-debugging key, '
  + 'and `phw status` reports it; there is no separate command';

/**
 * @param {{ code: number, error?: Error }} r
 */
function exitWith(r) {
  if (r.error) {
    console.error('phw: ' + r.error.message);
    return 2;
  }
  return r.code;
}

/**
 * The NODE line, on stdout, before status runs (D11). It never changes the exit code.
 * @param {string} nodeVersion
 */
function printNodeLine(nodeVersion) {
  fs.writeSync(1, nodeLine(nodeVersion, enginesNode(ROOT)).line + '\n');
}

// The CLI's surface (#596, ADR-0057; section 4 of the CLI native baseline PRD): six public commands and the
// internals the installers run. The public six are the interface ADR-0002's 2026-11-23 amendment declares;
// a word in neither table is answered by the lifecycle module, which refuses it as an unknown subcommand.
// test/cli-surface.test.js holds both tables to these exact lists.

/**
 * The public commands, in the order the help names them. Each gets the whole argv, its own word first.
 * @type {Record<string, (argv: string[], env: Record<string, string | undefined>, opts: { nodeVersion?: string }) => number>}
 */
const PUBLIC = {
  // #495 (S24): install, update and uninstall are src/commands/lifecycle.js.
  install: (argv, env) => lifecycleMain(argv, env),
  update: (argv, env) => lifecycleMain(argv, env),
  uninstall: (argv, env) => lifecycleMain(argv, env),
  // #493 (S22): the status view is Node; the NODE line goes first (D11).
  status: (argv, env, opts) => {
    printNodeLine(opts.nodeVersion || process.version);
    return statusMain(argv.slice(1), env);
  },
  // #494 (S23); `phw check --verify` is the post-install measurement (#429), `phw verify` until #596.
  check: (argv, env) => checkMain(argv.slice(1), env),
  // #750: `phw mcp` alone is install's MCP step. #483, S12: `phw mcp launch`, the MCP launcher the renderer
  // installs a copy of; `phw mcp render` (#484) left the public surface with #759;
  // #595: `phw mcp check`, the connection test (`phw status --mcp-connect` until v11).
  mcp: (argv, env) => mcpMain(argv.slice(1), env),
};

/**
 * The internals: commands `phw install`, `check`, `status` and `uninstall` run, documented and outside the
 * public interface (ADR-0057). They stay in this table because the installers spawn them through
 * bin/phw.js; they are not in the help. Each gets the arguments after its word.
 * @type {Record<string, (argv: string[], env: Record<string, string | undefined>) => number>}
 */
const INTERNAL = {
  // #503, S25: the user-layer installer, moved from global/install.sh.
  'install-user': installUserMain,
  // #496, S26: the admin-layer installer, moved from global/install-managed.sh. A child process, not an
  // import: it loads the vendored TOML parser, which must stay off the import graph of the hook path
  // (convention 5 of #470, test/deps-graph.test.js).
  'install-admin': (argv, env) => exitWith(runAbsolute(process.execPath, [path.join(ROOT, 'src', 'commands', 'install-admin.js'), ...argv], { stdio: 'inherit', env })),
  // `profile` (#479) and `chrome-debugging` (#480) left this table at #596 (the owner's ruling «Remover
  // agora»): phw install-user imports both and runs them in process. They are refused by name (REFUSED).
};

/** The two tables' words, for the surface test and the help. */
export const COMMANDS = Object.freeze({
  public: Object.freeze(Object.keys(PUBLIC)),
  internal: Object.freeze(Object.keys(INTERNAL)),
});

/**
 * Words that left the CLI and are refused by name, with the route that replaced them (exit 2, nothing run).
 * Every other removed word is an unknown subcommand.
 * @type {Record<string, string>}
 */
export const REFUSED = {
  // #606 (ADR-0055): the native Windows installer left the CLI; on Windows phw runs under WSL or Git Bash.
  'install-windows': INSTALL_WINDOWS_GONE,
  // #596 (ADR-0057, the owner's ruling on #596): the post-install measurement is an option of check.
  verify: VERIFY_GONE,
  // #596 (ADR-0057, the owner's ruling «Remover agora»): both run inside phw install, with no command of their own.
  profile: PROFILE_GONE,
  'chrome-debugging': CHROME_GONE,
};
// `phw paste-wrapper` (#487) left the CLI at #590 with the wrapper itself: a pasted credential is caught by
// the fixed-pattern check on submit (#588), which blocks and shows a redacted copy, so the word is unknown.
// An option that left a public command is refused by name too: src/lib/removed-options.js.
// `phw docs-baseline check`, `phw policy check` and `phw delivery-gate` left the CLI at #592 (ADR-0046), and what
// they checked left phw with the project structures they read. `phw onboard` (#523) left at #599: it is
// the method skill `repository-onboarding`. Each word is an unknown subcommand like any other.

// `mcp check` tests connections (it starts processes); `phw check` compares the installed configuration (it starts none).
export const MCP_USAGE = 'usage: phw mcp                              say what will change in the MCP servers, wait for RETURN, write it\n'
  + '                                          (the MCP step of phw install; without a terminal it only informs)\n'
  + '       phw mcp check [--timeout=SECONDS]   connection test: start each MCP active-set server and say\n'
  + '                                          whether it answers (default 30 seconds per server; exit 1 when one fails)';
export const MCP_RENDER_GONE = 'phw: mcp render left the CLI (#759): phw renders chrome-devtools only. Run phw mcp, or phw install, which includes it. Drift: phw check.\n'
  + 'Other servers are connectors in your claude.ai account, or servers you add with claude mcp add.';

/**
 * `phw mcp` alone (#750) runs install's MCP step; `phw mcp check` (#595) tests connections. `launch` (#483) is
 * internal, what a declaration starts, and out of the help. `mcp render` is refused by name, with the route that
 * replaced it; anything else is a usage error.
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} env
 */
function mcpMain(argv, env) {
  if (!argv.length) return mcpInstall(env);
  if (argv[0] === 'launch') return mcpLaunchMain(argv.slice(1), env);
  if (argv[0] === 'render') {
    console.error(MCP_RENDER_GONE);
    return 2;
  }
  if (argv[0] === 'check') return mcpCheckMain(argv.slice(1), env);
  if (argv[0] === '-h' || argv[0] === '--help') {
    console.log(MCP_USAGE);
    return 0;
  }
  console.error(MCP_USAGE);
  return 2;
}

/**
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} env
 * @param {{ nodeVersion?: string }} [opts]
 * @returns {number}
 */
export function main(argv, env, opts = {}) {
  // `phw delivery` (#474) left the CLI at #591 (ADR-0045): GitHub rulesets and the github skill
  // carry the delivery route, so the word is an unknown subcommand like any other; so did `phw scan` and
  // `phw hook` at #600, and `phw worklog` at #594.
  const word = argv[0];
  // own keys only, so `phw constructor` is answered like any unknown word
  if (argv.length && Object.hasOwn(REFUSED, word)) {
    console.error(REFUSED[word]);
    return 2;
  }
  if (argv.length && Object.hasOwn(PUBLIC, word)) return PUBLIC[word](argv, env, opts);
  if (argv.length && Object.hasOwn(INTERNAL, word)) return INTERNAL[word](argv.slice(1), env);
  // #495 (S24): the usage text (no argument, -h, --help, help) and the unknown-subcommand refusal.
  return lifecycleMain(argv, env);
}
