// The secrets a declaration outside mhw asks the credential launcher for (#749), and whether each is there.
// `mhw status` prints it. A declaration is an MCP server started through the launcher, by its installed copy
// (mcp-launch.mjs) or by `mhw mcp launch`, in the workspace's .mcp.json or in ~/.claude.json (the user's own
// servers, and the ones of this workspace). Only presence is read: a variable's value is never kept, and the
// Keychain is asked whether the item exists, never for its value. A source that is not one of the launcher's
// forms may be a value written by mistake, so it is said to be wrong and never shown. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SECURITY = '/usr/bin/security';
const VAR = String.raw`[A-Za-z_]\w*`;
const SERVICE = '[A-Za-z0-9][A-Za-z0-9._@:+-]{0,127}';
const SOURCE_RE = new RegExp(`^(${VAR})=(?:env:(${VAR})(?:,keychain:(${SERVICE}))?|keychain:(${SERVICE}))$`);
const NAME_RE = new RegExp(`^${VAR}$`);
const SERVER_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** @typedef {{ server: string, name: string, variable?: string, service?: string }} Declared no source: not one of the launcher's forms */

/** A JSON object read from file, or null. @param {string} file @returns {any} */
function readObject(file) {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** The arguments the launcher gets, or null when the entry does not start it. @param {any} entry @returns {string[] | null} */
function launcherArgs(entry) {
  const args = Array.isArray(entry?.args) ? entry.args.filter((/** @type {unknown} */ a) => typeof a === 'string') : [];
  const copy = args.findIndex((/** @type {string} */ a) => a.split(/[\\/]/).pop() === 'mcp-launch.mjs');
  if (copy >= 0) return args.slice(copy + 1);
  const word = args.findIndex((/** @type {string} */ a, /** @type {number} */ i) => a === 'mcp' && args[i + 1] === 'launch');
  return word >= 0 ? args.slice(word + 2) : null;
}

/** The secrets of one mcpServers object. @param {any} servers @returns {Declared[]} */
export function declaredIn(servers) {
  /** @type {Declared[]} */
  const out = [];
  for (const [key, entry] of Object.entries(servers && typeof servers === 'object' ? servers : {})) {
    const args = launcherArgs(entry) || [];
    const server = SERVER_RE.test(key) ? key : 'a server';
    for (let i = 0; i + 1 < args.length && ['--secret', '--keychain'].includes(args[i]); i += 2) {
      if (args[i] !== '--secret') continue;
      const spec = args[i + 1];
      const m = SOURCE_RE.exec(spec);
      const name = spec.slice(0, Math.max(spec.indexOf('='), 0));
      if (m) out.push({ server, name: m[1], variable: m[2], service: m[3] || m[4] });
      else out.push({ server, name: NAME_RE.test(name) ? name : 'a secret' });
    }
  }
  return out;
}

/** Does the login Keychain hold an item for service? Its value is not asked for. @param {string} service */
function keychainHas(service) {
  return spawnSync(SECURITY, ['find-generic-password', '-s', service], { stdio: 'ignore' }).status === 0;
}

/**
 * The lines of the status item: none when nothing is declared, else the count, then one per missing secret.
 * @param {{ env: Record<string, string | undefined>, home: string, root: string | null, remote?: boolean, platform?: string,
 *   has?: (service: string) => boolean }} o
 * @returns {{ missing: number, lines: string[] }}
 */
export function secretLines({ env, home, root, remote = false, platform = process.platform, has = keychainHas }) {
  const user = readObject(path.join(home, '.claude.json'));
  const declared = [root && readObject(path.join(root, '.mcp.json'))?.mcpServers, user?.mcpServers, root && user?.projects?.[root]?.mcpServers]
    .flatMap(declaredIn);
  const mac = platform === 'darwin';
  /** @type {string[]} */
  const missing = [];
  for (const { server, name, variable, service } of declared) {
    if (!variable && !service) {
      missing.push(server + ': ' + name + ' has a source the launcher does not take (not shown); use env:VAR,keychain:SERVICE');
      continue;
    }
    if ((variable && env[variable]) || (service && mac && has(service))) continue;
    const tried = [variable && 'env:' + variable + ' not set here', service && (mac ? 'no Keychain item ' + service : 'keychain:' + service + ' is macOS only')];
    let fix = 'declare env:VAR first, for a machine with no Keychain';
    if (mac && service) fix = 'add it yourself, typed at the prompt: security add-generic-password -s ' + service + ' -a "$USER" -w';
    else if (variable) fix = 'set ' + variable + (remote ? " in the cloud environment's settings, then start a new session" : ' in the environment the app starts with');
    missing.push(server + ': ' + name + ' MISSING (' + tried.filter(Boolean).join(', ') + '); fix: ' + fix);
  }
  if (!declared.length) return { missing: 0, lines: [] };
  return { missing: missing.length, lines: [declared.length + ' declared, ' + (missing.length || 'none') + ' missing', ...missing] };
}
