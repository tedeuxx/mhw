// Takes out the site-analytics read server an earlier release brought, which phw no longer has: the site that uses it
// keeps its own. Its file left this package, so an entry that still starts it could only fail. retired-harnesses.js
// runs this after its own cleanup, in the same modes and into the same directory of copies.
//
// An MCP server entry goes when it starts phw's own copy, <phw>/src/mcp/analytics-read.js, through phw's launcher or not,
// whatever its name: in Claude Code's ~/.claude.json, in Claude desktop's configuration, and in the owner's own
// definition, <data dir>/local-overlay/mcp-servers.json. The copy is phw's when <phw> is phw's package (its package.json,
// or npm's node_modules/mhw: every release that had the server used that name), or when nothing is at that path any more and phw's record says phw wrote that entry. Its
// name then leaves that record. Nothing else in those files moves.
//
// Named, never touched: an entry that starts a file of that name phw cannot show to be its own (a site's own server, for
// one), an entry of one project in ~/.claude.json, a symbolic link, and a file phw cannot parse that names the server.
//
// Every file is copied first, 0600 (src/lib/retire-files.js); no value of an entry is ever printed. The credential in
// the Keychain is not read and not removed: the last line names it. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { Changed, lstat, readStrict, linked, applyChange, copyName } from '../lib/retire-files.js';
import { editMember, JsonEditError } from '../lib/json-edit.js';
import { ANALYTICS_LEFT } from '../lib/retired.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ file: string, text: string, base: string, names: string[], left: Left[] }} Edit names: the servers that go; none when the file only holds some to name */
/** @typedef {{ file: string, why: string }} Left */

const FILE = 'analytics-read.js';
const STARTS = /(?:^|[\\/])src[\\/]mcp[\\/]analytics-read\.js$/;
const KEY_ITEM = 'mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY';

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The servers of an object that start a file of that name, each with the file's path. @param {unknown} servers @returns {Array<[string, string]>} */
const starting = (servers) => (isObject(servers) ? Object.keys(servers).flatMap((n) => {
  const s = servers[n];
  const at = isObject(s) ? [s.command, ...(Array.isArray(s.args) ? s.args : [])].find((a) => typeof a === 'string' && STARTS.test(a)) : undefined;
  return at === undefined ? [] : [/** @type {[string, string]} */ ([n, at])];
}) : []);

/**
 * Is the file at this path phw's own? Its package says so: package.json, or the place npm gave it when that is gone.
 * Else only phw's record can, and only when nothing is there any more: a file that exists outside phw is somebody's.
 * @param {string} at @param {boolean} recorded phw's record names the entry
 */
function isPhws(at, recorded) {
  const root = at.replace(STARTS, '');
  if (/(?:^|[\\/])node_modules[\\/]mhw$/.test(root)) return true;
  try {
    const name = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))?.name;
    // A checkout that has moved past the rename says phw.
    if (name === 'mhw' || name === 'phw') return path.isAbsolute(at);
  } catch {
    // no package there, or not one phw can read
  }
  return recorded && path.isAbsolute(at) && !lstat(at);
}

/** The servers of single projects in ~/.claude.json that start a file of that name. @param {string} file @param {unknown} projects @returns {Left[]} */
const inProjects = (file, projects) => (isObject(projects) ? Object.entries(projects).flatMap(([dir, p]) => (isObject(p) ? starting(p.mcpServers) : [])
  .map(([n]) => ({ file, why: 'the server ' + n + ' of the project ' + dir + ' starts a file named ' + FILE + '; phw does not touch a project\'s entry. If it was phw\'s, take it out by hand' }))) : []);

/**
 * What one file needs: an edit, nothing, or why it is left. It throws nothing.
 * @param {string} file @param {string} member the object that holds the servers @param {string[]} stops
 * @param {string[]} recorded the servers phw's record names for this file
 * @param {boolean} rendered a file phw rendered into: the MCP step takes out, or names, each recorded server (#759)
 * @returns {Edit | Left | null}
 */
function editOf(file, member, stops, recorded, rendered) {
  const st = lstat(file);
  if (!st) return null;
  const read = readStrict(file);
  if (!read?.text.includes(FILE)) return null;
  const left = (/** @type {string} */ why) => ({ file, why: why + '; it names ' + FILE + ', so if a server there starts phw\'s own, take that one out by hand' });
  if (!st.isFile() || linked(file, stops)) return left('reached through a symbolic link, so it is not touched');
  try {
    const doc = JSON.parse(read.text);
    const found = starting(doc?.[member]);
    const names = found.filter(([n, at]) => isPhws(at, recorded.includes(n))).map(([n]) => n);
    const others = found.filter(([n]) => !names.includes(n) && !(rendered && recorded.includes(n))).map(([n]) => ({ file, why: 'the server ' + n + ' starts a file named ' + FILE
      + ' that phw cannot show to be its own, so it stays' }));
    let { text } = read;
    for (const n of names) text = editMember(text, [member, n]);
    return { file, text, base: read.sha, names, left: [...others, ...inProjects(file, doc?.projects)] };
  } catch (e) {
    return left(e instanceof JsonEditError ? e.message : 'phw cannot parse it');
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
 * phw's record of the servers it wrote, without the names this run takes out of each surface; null when it says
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
    return text === read.text ? null : { file, text, base: read.sha, names: [], left: [] };
  } catch {
    return null; // the MCP step says the record cannot be read; a name with no server there does nothing
  }
}

/** The names phw's record holds, by surface; {} when there is no record it can read. @param {string} dataDir @returns {Record<string, string[]>} */
function recordedNames(dataDir) {
  try {
    const surfaces = JSON.parse(readStrict(dataDir + '/mcp-managed.json')?.text ?? '{}')?.surfaces;
    return isObject(surfaces) ? Object.fromEntries(Object.entries(surfaces).map(([s, l]) => [s, Array.isArray(l) ? l.filter((n) => typeof n === 'string') : []])) : {};
  } catch {
    return {};
  }
}

/** The check line; 1 when install would change a file. @param {Edit[]} edits @param {Left[]} left @param {Env} env @param {(line: string) => void} say */
function sayCheck(edits, left, env, say) {
  const kept = left.length ? left.length + ' left for you: ' + left.map((l) => l.file + ' (' + l.why + ')').join(', ') : '';
  if (edits.length) say('STALE   ' + ANALYTICS_LEFT + edits.length + ' file(s) still start it; ' + (env.PHW_CMD || './phw') + ' install takes it out' + (kept ? '; ' + kept : ''));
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
  const recorded = recordedNames(dataDir);
  for (const { file, member, surface } of files(home, dataDir, env)) {
    // The definition is what phw rendered every surface from, so a name recorded for any of them is one it read there.
    const e = editOf(file, member, stops, surface ? recorded[surface] ?? [] : Object.values(recorded).flat(), Boolean(surface));
    if (e === null) continue;
    if ('why' in e) {
      left.push(e);
      continue;
    }
    left.push(...e.left);
    if (!e.names.length) continue;
    edits.push(e);
    if (surface) gone.set(surface, e.names);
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
    for (const e of edits) say('WOULD CHANGE ' + e.file + ' (the MCP server ' + e.names.join(', ') + ', which starts ' + FILE + ', out; phw no longer has it)');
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
    } catch (error_) {
      failed.push({ file: e.file, why: error_ instanceof Changed ? error_.message : 'could not be changed (' + (/** @type {NodeJS.ErrnoException} */ (error_).code || 'error') + ')' });
    }
  };
  edits.forEach(one);
  // The record says what phw wrote there: it stays whole while a file it describes could not be changed.
  const record = failed.length ? null : recordOf(dataDir, gone);
  if (record) one(record);
  if (done) {
    say('RETIRED the site-analytics read server is no longer part of phw: a site that uses it declares its own. Its credential, if you stored '
      + 'one, is still in the login Keychain as ' + KEY_ITEM + '; phw does not remove it');
    say('RETIRED a copy of each file, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
  }
  for (const l of [...left, ...failed]) say('LEFT    ' + l.file + ': ' + l.why);
  return failed.length ? 3 : 0;
}
