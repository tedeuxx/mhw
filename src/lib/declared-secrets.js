// The secrets a declaration outside phw asks the credential launcher for (#749), and whether each is there.
// `phw status` prints it. A declaration is an MCP server started through the launcher, by its installed copy
// (mcp-launch.mjs: run by node, run directly, or inside a `sh -c` line) or by `phw mcp launch`, in the workspace's
// .mcp.json or in ~/.claude.json (the user's own servers, and the ones of this workspace). An entry that names the
// launcher in a form not read here is said to be unread, never passed over. Only presence is read: a variable's
// value is never kept, and the Keychain is asked whether the item exists, never for its value. What a declaration
// holds after `env:` or `keychain:` may be a value typed by mistake, so no line shows it: a line names the server,
// the secret's NAME and the kind of source. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SECURITY = '/usr/bin/security';
const RUNBOOK = 'https://github.com/tedeuxx/phw/blob/main/docs/runbooks/declared-secret.md';
const VAR = String.raw`[A-Za-z_]\w*`;
const SERVICE = '[A-Za-z0-9][A-Za-z0-9._@:+-]{0,127}';
const SOURCE_RE = new RegExp(`^(${VAR})=(?:env:(${VAR})(?:,keychain:(${SERVICE}))?|keychain:(${SERVICE}))$`);
const NAME_RE = new RegExp(`^${VAR}$`);
const SERVER_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

// The launcher named anywhere in an entry: its installed copy, or the subcommand.
const COPY = 'mcp-launch.mjs';
const MENTION_RE = /mcp-launch\.mjs|\bmcp["',\s]+launch\b/;
const SHELL_RE = /^(?:ba|da|k|z)?sh$/;

/**
 * no variable and no service: not one of the launcher's forms. unread: the entry's form was not read.
 * @typedef {{ server: string, name: string, variable?: string, service?: string, unread?: boolean }} Declared
 */

/** A JSON object read from file, or null. @param {string} file @returns {any} */
function readObject(file) {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** @param {string} word */
const base = (word) => word.split(/[\\/]/).pop() || '';

// A stretch of blanks, of operators, or one word: quoted parts, escaped characters and plain ones, joined.
const PARTS = [/\s+/y, /[;&|<>()\n]+/y, /(?:'[^']*'|"(?:[^"\\`]|\\.)*"|\\.|[^\s;&|<>()'"\\`])+/sy];

/** The part that starts at this index, and whether it is a word; or null. @param {string} text @param {number} at @returns {[string, boolean] | null} */
function partAt(text, at) {
  for (const [i, re] of PARTS.entries()) {
    re.lastIndex = at;
    const m = re.exec(text);
    if (m) return [m[0], i === 2];
  }
  return null;
}

/**
 * The words of a one-line shell command, with an unquoted operator as null; or null when a word holds what only a
 * shell can work out (a substitution, a variable outside the launcher's own path, a glob, a comment).
 * @param {string} text @returns {Array<string | null> | null}
 */
function shellWords(text) {
  /** @type {Array<string | null>} */
  const words = [];
  let at = 0;
  for (let m = partAt(text, at); m; m = partAt(text, at)) {
    const [raw, word] = m;
    at += raw.length;
    if (!word) {
      if (raw.trim() || raw.includes('\n')) words.push(null);
      continue;
    }
    const plain = raw.replaceAll(/'([^']*)'|"((?:[^"\\]|\\.)*)"|\\(.)/gs, (_all, single, double, one) => single ?? double?.replaceAll(/\\(["\\$`])/g, '$1') ?? one);
    const live = raw.replaceAll(/'[^']*'/g, '');
    if (/[$*?[{]|^[#~]/.test(live) && base(plain) !== COPY) words.push('$');
    else words.push(plain);
  }
  return at === text.length ? words : null;
}

/** Where the launcher's own arguments start among these words, or -1. @param {Array<string | null>} words */
function afterLauncher(words) {
  const copy = words.findIndex((w) => w !== null && base(w) === COPY);
  if (copy >= 0) return copy + 1;
  const word = words.findIndex((w, i) => w === 'mcp' && words[i + 1] === 'launch');
  return word >= 0 ? word + 2 : -1;
}

/**
 * The --secret declarations the launcher gets from an entry: [] for an entry that does not start it, null for one
 * that names it in a form not read here. @param {any} entry @returns {string[] | null}
 */
function launcherSecrets(entry) {
  if (!MENTION_RE.test(JSON.stringify(entry) ?? '')) return [];
  const given = [entry?.command, ...(Array.isArray(entry?.args) ? entry.args : [null])];
  if (!given.every((w) => typeof w === 'string')) return null;
  /** @type {Array<string | null> | null} */
  let words = given;
  // A shell after the launcher is the server's own command, not what starts the launcher.
  const direct = afterLauncher(given);
  const shell = given.findIndex((w, i) => SHELL_RE.test(base(w)) && (direct < 0 || i < direct - 1));
  const flag = shell < 0 ? -1 : given.findIndex((w, i) => i > shell && /^-[a-z]*c$/.test(w));
  if (flag >= 0) {
    words = shellWords(given[flag + 1] ?? '');
    // Two mentions are two ways to start it: which one runs is the shell's to say.
    if (!words || words.filter((w) => w !== null && base(w) === COPY).length > 1) return null;
  }
  let i = afterLauncher(words);
  if (i < 0) return null;
  /** @type {string[]} */
  const specs = [];
  for (; words[i] !== '--'; i += 2) {
    const spec = words[i + 1];
    if (typeof spec !== 'string' || !['--secret', '--keychain'].includes(words[i] ?? '') || (flag >= 0 && spec === '$')) return null;
    if (words[i] === '--secret') specs.push(spec);
  }
  return specs;
}

/** The secrets of one mcpServers object. @param {any} servers @returns {Declared[]} */
export function declaredIn(servers) {
  /** @type {Declared[]} */
  const out = [];
  for (const [key, entry] of Object.entries(servers && typeof servers === 'object' ? servers : {})) {
    const server = SERVER_RE.test(key) ? key : 'a server';
    const specs = launcherSecrets(entry);
    if (!specs) out.push({ server, name: '', unread: true });
    for (const spec of specs || []) {
      const m = SOURCE_RE.exec(spec);
      const [, name = '', source = ''] = /^([^=]*)=(.*)$/s.exec(spec) || [];
      if (m) out.push({ server, name: m[1], variable: m[2], service: m[3] || m[4] });
      // Nothing after the "=" but another "=" is a base64 value typed alone: its "name" is not shown either.
      else out.push({ server, name: NAME_RE.test(name) && !/^=?$/.test(source) ? name : 'a secret' });
    }
  }
  return out;
}

/** Does the login Keychain hold an item for service? Its value is not asked for. @param {string} service */
function keychainHas(service) {
  return spawnSync(SECURITY, ['find-generic-password', '-s', service], { stdio: 'ignore' }).status === 0;
}

/**
 * The lines of the status item: none when nothing is declared, else the count, then one per secret missing or server unread.
 * @param {{ env: Record<string, string | undefined>, home: string, root: string | null, remote?: boolean, platform?: string,
 *   has?: (service: string) => boolean }} o
 * @returns {{ missing: number, unread: number, lines: string[] }}
 */
export function secretLines({ env, home, root, remote = false, platform = process.platform, has = keychainHas }) {
  const user = readObject(path.join(home, '.claude.json'));
  const declared = [root && readObject(path.join(root, '.mcp.json'))?.mcpServers, user?.mcpServers, root && user?.projects?.[root]?.mcpServers]
    .flatMap(declaredIn);
  const mac = platform === 'darwin';
  /** @type {string[]} */
  const missing = [];
  const unread = declared.filter((d) => d.unread).map((d) => d.server + ': NOT READ, it starts the launcher in a form this check cannot read; '
    + 'give node as the command, and the launcher, --secret and NAME=SOURCE as separate args');
  const read = declared.filter((d) => !d.unread);
  for (const { server, name, variable, service } of read) {
    if (!variable && !service) {
      missing.push(server + ': ' + name + ' has a source the launcher does not take (not shown); use env:VAR,keychain:SERVICE');
      continue;
    }
    if ((variable && env[variable]) || (service && mac && has(service))) continue;
    const tried = [variable && 'the variable of its env: source is not set here', service && (mac ? 'no Keychain item for its keychain: source' : 'keychain: is macOS only')];
    let fix = 'declare env:VAR first, for a machine with no Keychain';
    if (mac && service) fix = 'add the item yourself, typed at the prompt: security add-generic-password -s <service in the declaration> -a "$USER" -w; a key file, or more than 128 characters: ' + RUNBOOK;
    else if (variable) fix = 'set the variable its declaration names' + (remote ? " in the cloud environment's settings, then start a new session" : ' in the environment the app starts with');
    missing.push(server + ': ' + name + ' MISSING (' + tried.filter(Boolean).join(', ') + '); fix: ' + fix);
  }
  if (!declared.length) return { missing: 0, unread: 0, lines: [] };
  const count = read.length + ' declared, ' + (missing.length || 'none') + ' missing' + (unread.length ? ', ' + unread.length + ' server(s) not read' : '');
  return { missing: missing.length, unread: unread.length, lines: [count, ...missing, ...unread] };
}
