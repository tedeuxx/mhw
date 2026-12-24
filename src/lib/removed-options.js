// The options that left the public commands. Each is refused by name, with what to run instead (exit 2, nothing
// run), as the removed commands are (REFUSED in src/cli.js). The one exception is `install --method`: the setup script
// mhw documented up to 11.4.0 passes it, under `set -e`, and takes any later release, so a refusal would stop a cloud
// session from opening. It changes nothing and says so (ADR-0057, amendment of 2026-12-24). No imports.

export const OVERLAY_ENV = 'WORKSTATION_OVERLAY';

/** @param {string} command */
const overlay = (command) => 'set ' + OVERLAY_ENV + ' to a directory or none instead, for example: ' + OVERLAY_ENV + '=none mhw ' + command;

/** By command, then option: what to do instead. @type {Record<string, Record<string, string>>} */
export const REMOVED_OPTIONS = {
  install: {
    '--project': 'mhw writes nothing into a project. A project\'s own agents and skills are files it keeps in its .claude directory; for this workstation run `mhw install`',
    '--overlay': overlay('install'),
  },
  update: { '--overlay': overlay('update') },
  uninstall: { '--overlay': overlay('uninstall') },
  status: {
    '--project': 'status reads the project you run it in, so run `mhw status` from that project\'s directory',
    '--overlay': overlay('status'),
    '--mcp-connect': 'the MCP connection test is now `mhw mcp check [--timeout=SECONDS]`',
  },
  check: {
    '--project': 'mhw no longer checks a project\'s own brief, and a project declares nothing to it; run `mhw check` for this workstation',
    '--prerequisites': '`mhw check` always checks them, so run `mhw check`',
    '--overlay': overlay('check'),
  },
};

/** The option `install` still takes and does nothing with, and the line it prints for it. */
export const METHOD_OPTION = '--method';
export const METHOD_LINE = 'mhw: --method does nothing now: the working method is part of every install\n';

/**
 * What to say about an argument that was removed from a command, or null when it is not one.
 * @param {string} command @param {string} arg
 */
export function removedOption(command, arg) {
  const name = arg.split('=', 1)[0];
  const options = Object.hasOwn(REMOVED_OPTIONS, command) ? REMOVED_OPTIONS[command] : {};
  return Object.hasOwn(options, name) ? 'mhw: ' + command + ' ' + name + ' was removed: ' + options[name] : null;
}
