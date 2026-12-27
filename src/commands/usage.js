// The usage text of phw (#495, S24 of #470), first the docstring global/workstation.py printed:
// `phw --help` (and -h, help) prints USAGE, its usage paragraph; `phw` with no argument prints DOC, the
// whole text, and exits 2. Generated once from workstation.py; edit it here now. Rewritten for the final
// surface at #596 (ADR-0057): the six public commands of src/cli.js, and the internals named in DOC.

/** The public commands (ADR-0057), in the order src/cli.js's PUBLIC table and this help name them. */
export const PUBLIC_COMMANDS = Object.freeze(['install', 'update', 'uninstall', 'status', 'check', 'mcp']);

export const USAGE = [
  '    ./phw install [--yes] [--verbose]   say what will change, wait for RETURN, ask for the administrator',
  '                                          password once (only when the admin layer changes), install the',
  '                                          admin layer and then the user layer, the working method (its',
  '                                          agents and skills) included, end with the next steps',
  '                                          (Issue #113); without a terminal it only informs, unless --yes',
  '    ./phw install --no-admin            the user layer only, no password asked',
  '    ./phw install --admin               the admin layer only',
  '    ./phw status [--verbose]            what is installed, which layers and protections',
  '    ./phw status --summary              the session-start runtime summary an agent harness relays (#80)',
  '    ./phw mcp                           the MCP step of phw install alone: say what will change, wait for',
  '                                          RETURN, write it; without a terminal it only informs (#750)',
  '    ./phw mcp check [--timeout=SECONDS] connection test: start each MCP active-set server and say whether',
  '                                          it answers (it starts processes; exit 1 when one fails; #219,',
  '                                          #595); on a Windows node',
  '                                          (Git Bash) it prints SKIP and starts nothing',
  '    ./phw check                         exit non-zero when an installed target differs from this checkout',
  '                                          (the admin layer included, stamped or from an earlier release),',
  '                                          or a required prerequisite is missing (global/prerequisites.json)',
  '    ./phw check --verify                after an install, measure each check that needs no person, one line',
  '                                          each, and print the one manual step for each item it cannot measure;',
  '                                          it writes nothing in HOME; exit 1 when a check fails (Issue #429; it',
  '                                          was a command of its own until #596)',
  '    ./phw update [vX.Y.Z] [--yes]       fetch tags, check out the newest release (or the one given), install;',
  '                                          in an npm install (no .git, Issue #68) run the npm update, then',
  '                                          the new package\'s install (Issue #113)',
  '    ./phw uninstall [--yes]             remove the admin layer (password asked once) and the user layer;',
  '                                          in an npm install, run it before npm uninstall -g phw (npm runs',
  '                                          no uninstall script, measured with npm 11.13.0)',
  '    WORKSTATION_OVERLAY=DIR|repository|none in the environment names the profile to install or compare:',
  '    your folder, this copy\'s overlay/, or none (as an empty value). Unset: the profile the installed brief',
  '    names, and none on a machine phw was never installed on. phw renders one MCP server, chrome-devtools.',
].join('\n');

export const DOC = [
  [
    'phw, a governance reference for working with AI agents: its one entry point (Issue #67), run through ./phw in a',
    'checkout and as phw after an npm install (Issue #68). Its deprecated alias, ./workstation and the npm',
    '`workstation` command, was removed in v7 (Issue #206).',
  ].join('\n'),
  USAGE,
  'status reports on the project it runs in: the git root of the current directory.',
  [
    'The public commands are install, update, uninstall, status, check and mcp (ADR-0057, #596). The',
    'internals, outside that interface, are install-user and install-admin: phw install runs them,',
    'decides their flags and summarises their output; it renders nothing itself. The profile check',
    'and the Chrome toggle run inside install-user, with no command of their own; a profile is compiled',
    'with node src/commands/profile.js render.',
  ].join('\n'),
  [
    'Environment, tests and probes only: WORKSTATION_MANAGED_ROOT prefixes every admin-layer path.',
    'node: modules only, Node 26 or later (engines.node). Never writes outside what the installers write. sudo runs only for',
    'install-admin --apply or --remove, after the owner confirmed in a terminal (or passed --yes) and',
    'sudo itself asked for the password (Issue #113).',
    '',
  ].join('\n'),
].join('\n\n');
