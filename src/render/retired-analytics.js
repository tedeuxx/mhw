// Takes out the site-analytics read server an earlier release brought, which mhw no longer has: the site that uses it
// keeps its own. Its file left this package, so an entry that still starts it could only fail. retired-harnesses.js
// runs this after its own cleanup, in the same modes and into the same directory of copies.
//
// An MCP server entry goes when it starts <any path>/src/mcp/analytics-read.js, through mhw's launcher or not, whatever
// its name: in Claude Code's ~/.claude.json, in Claude desktop's configuration, and in the owner's own definition,
// <data dir>/local-overlay/mcp-servers.json. Its name then leaves mhw's record of the servers it wrote. Nothing else in
// those files moves. A symbolic link and a file mhw cannot parse are left and named, only when they name the server.
//
// Every file is copied first, 0600 (src/lib/retire-files.js); no value of an entry is ever printed. The credential in
// the Keychain is not read and not removed: the last line names it. node: modules only.
import path from 'node:path';
import { Changed, lstat, readStrict, linked, applyChange, copyName } from '../lib/retire-files.js';
import { editMember, JsonEditError } from '../lib/json-edit.js';
import { ANALYTICS_LEFT } from '../lib/retired.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ file: string, text: string, base: string, names: string[] }} Edit */
/** @typedef {{ file: string, why: string }} Left */

const FILE = 'analytics-read.js';
const STARTS = /(?:^|[\\/])src[\\/]mcp[\\/]analytics-read\.js$/;
const KEY_ITEM = 'mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY';

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The servers of an object that start the removed file. @param {unknown} servers */
const starting = (servers) => (isObject(servers) ? Object.keys(servers).filter((n) => {
  const s = servers[n];
  return isObject(s) && [s.command, ...(Array.isArray(s.args) ? s.args : [])].some((a) => typeof a === 'string' && STARTS.test(a));
}) : []);

/**
 * What one file needs: an edit, nothing, or why it is left. It throws nothing.
 * @param {string} file @param {string} member the object that holds the servers @param {string[]} stops
 * @returns {Edit | Left | null}
 */
function editOf(file, member, stops) {
  const st = lstat(file);
  if (!st) return null;
  const read = readStrict(file);
  if (read === null || !read.text.includes(FILE)) return null;
  const left = (/** @type {string} */ why) => ({ file, why: why + '; take the server that starts ' + FILE + ' out by hand' });
  if (!st.isFile() || linked(file, stops)) return left('reached through a symbolic link, so it is not touched');
  try {
    const names = starting(JSON.parse(read.text)?.[member]);
    let { text } = read;
    for (const n of names) text = editMember(text, [member, n]);
    return names.length ? { file, text, base: read.sha, names } : null;
  } catch (e) {
    return left(e instanceof JsonEditError ? e.message : 'mhw cannot parse it');
  }
}

/** @param {string} home @param {string} dataDir @param {Env} env @returns {Array<{ file: string, member: string, surface?: string }>} */
function files(home, dataDir, env) {
  const desktop = process.platform === 'win32' ? (env.APPDATA || home + '/AppData/Roaming') + '/Claude' : home + '/Library/Application Support/Claude';
  return [
    { file: home + '/.claude.json', member: 'mcpServers', surface: 'claude-code' },
    { file: desktop + '/claude_desktop_config.json', member: 'mcpServers', surface: 'claude-desktop' },
    { file: dataDir + '/local-overlay/mcp-servers.json', member: 'servers' },
  ];
}

/**
 * mhw's record of the servers it wrote, without the names this run takes out of each surface; null when it says
 * nothing about them.
 * @param {string} dataDir @param {Map<string, string[]>} gone the names, by surface @returns {Edit | null}
 */
function recordOf(dataDir, gone) {
  const file = dataDir + '/mcp-managed.json';
  const read = lstat(file)?.isFile() ? readStrict(file) : null;
  if (read === null) return null;
  try {
    const doc = JSON.parse(read.text);
    let { text } = read;
    for (const [surface, names] of gone) {
      const list = isObject(doc.surfaces) ? doc.surfaces[surface] : null;
      if (!Array.isArray(list) || !list.some((n) => names.includes(n))) continue;
      text = editMember(text, ['surfaces', surface], JSON.stringify(list.filter((n) => !names.includes(n))));
    }
    return text === read.text ? null : { file, text, base: read.sha, names: [] };
  } catch {
    return null; // the MCP step says the record cannot be read; a name with no server there does nothing
  }
}

/** The check line; 1 when install would change a file. @param {Edit[]} edits @param {Left[]} left @param {Env} env @param {(line: string) => void} say */
function sayCheck(edits, left, env, say) {
  const kept = left.length ? left.length + ' file(s) left for you: ' + left.map((l) => l.file + ' (' + l.why + ')').join(', ') : '';
  if (edits.length) say('STALE   ' + ANALYTICS_LEFT + edits.length + ' file(s) still start it; ' + (env.MHW_CMD || './mhw') + ' install takes it out' + (kept ? '; ' + kept : ''));
  else if (kept) say('NOTE    ' + ANALYTICS_LEFT + kept);
  return edits.length ? 1 : 0;
}

/**
 * What to change, what stays, and the names that go, by surface.
 * @param {string} home @param {string} dataDir @param {Env} env @param {string[]} stops
 */
function plan(home, dataDir, env, stops) {
  /** @type {Edit[]} */
  const edits = [];
  /** @type {Left[]} */
  const left = [];
  /** @type {Map<string, string[]>} */
  const gone = new Map();
  for (const { file, member, surface } of files(home, dataDir, env)) {
    const e = editOf(file, member, stops);
    if (e === null) continue;
    if ('why' in e) left.push(e);
    else {
      edits.push(e);
      if (surface) gone.set(surface, e.names);
    }
  }
  return { edits, left, gone };
}

/**
 * @param {string} mode install, uninstall, check or dry-run @param {Env} env @param {(line: string) => void} say
 * @param {{ home: string, dataDir: string, copies: () => string }} at copies gives the run's directory of copies
 * @returns {number} 0 nothing to do or done, 1 install would clean something (check), 3 a file could not be changed
 */
export function retireAnalytics(mode, env, say, { home, dataDir, copies }) {
  const stops = [home, dataDir];
  const { edits, left, gone } = plan(home, dataDir, env, stops);
  if (mode === 'check') return sayCheck(edits, left, env, say);
  if (mode === 'dry-run') {
    for (const e of edits) say('WOULD CHANGE ' + e.file + ' (the MCP server ' + e.names.join(', ') + ', which starts ' + FILE + ', out; mhw no longer has it)');
    for (const l of left) say('LEFT    ' + l.file + ': ' + l.why);
    return 0;
  }
  let dir = '';
  let done = 0;
  /** @type {Left[]} */
  const failed = [];
  /** @param {Edit} e */
  const one = (e) => {
    try {
      dir ||= copies();
      applyChange(e, path.join(dir, copyName(home, e.file)), env, stops);
      done++;
      if (e.names.length) say('RETIRED ' + e.file + ': the MCP server ' + e.names.join(', ') + ' (' + FILE + ') is out; the rest is as it was');
    } catch (x) {
      failed.push({ file: e.file, why: x instanceof Changed ? x.message : 'could not be changed (' + (/** @type {NodeJS.ErrnoException} */ (x).code || 'error') + ')' });
    }
  };
  edits.forEach(one);
  // The record says what mhw wrote there: it stays whole while a file it describes could not be changed.
  const record = failed.length ? null : recordOf(dataDir, gone);
  if (record) one(record);
  if (done) {
    say('RETIRED the site-analytics read server is no longer part of mhw: a site that uses it declares its own. Its credential, if you stored '
      + 'one, is still in the login Keychain as ' + KEY_ITEM + '; mhw does not remove it');
    say('RETIRED a copy of each file, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
  }
  for (const l of [...left, ...failed]) say('LEFT    ' + l.file + ': ' + l.why);
  return failed.length ? 3 : 0;
}
