// The cleanup of what earlier releases installed for Codex and Kiro, which mhw no longer supports: `mhw install`
// runs it before it writes anything, and `mhw check` and `mhw status` run it to say whether something is left.
//
//   node src/render/retired-harnesses.js --mode=install|check|dry-run
//
// Two kinds of file:
//   mhw's own     briefs, deny rules, allow rules, hook files, the permission profile and agent, method skills and
//                 agents: removed when they carry the managed-by line
//   shared        config.toml, cli.json, mcp.json, permissions.yaml: only mhw's entries go, found through the
//                 records and block markers uninstall uses, and through uninstall's own plan functions. A value
//                 mhw replaced comes back. Every other byte stays; the result is parsed and compared first.
//
// Left as it is and reported: a symbolic link, a file that does not parse, a file changed since mhw wrote it (the
// brief's own digest, or the write journal's), and a file at one of mhw's paths that mhw did not write. A changed
// file cannot always be told: with no digest on record it counts as mhw's, and the backup holds its content.
//
// Every file changed or removed is first copied, 0600, into a new directory of its own under
// <data dir>/retired-harnesses/, so no earlier backup is ever replaced. Backups, writes and removals are recorded in
// the write journal. mhw's records go last, so an interrupted run is finished by the next one. node: modules and the
// renderers' own helpers only. The admin files are src/commands/install-admin.js's.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MARKER_ID, isManaged } from '../lib/marker.js';
import { journaled, digest, writtenDigests } from '../lib/journal.js';
import { privateCopy } from '../lib/private-copy.js';
import { editMember, JsonEditError } from '../lib/json-edit.js';
import { loads, dumps, isDict } from '../lib/py.js';
import { parse as parseYaml, Refuse as YamlRefuse } from '../lib/yaml-subset.js';
import { pathsOf } from '../commands/install-user.js';
import { planCodex, planKiro, validRecord, MARK as OFF_MARK } from '../commands/mcp-active.js';
import {
  Refuse, codexPlan, policyCodexText, jsonPlan, loadManifestDoc, manifestPath, manifestText, MANIFEST_KEYS, get, has, dict, isD, keysOf,
  pyEq, truthy,
} from './mcp.js';
import { NativeFile, readRecord, recordText, UNREADABLE } from './model-defaults.js';
import {
  context as kiroContext, readOwned, ownedPath, matchEntries, emit, same, target as kiroTarget, withKiroLock, Refuse as KiroRefuse,
} from './kiro-permissions.js';
import { ours as methodFile } from './method.js';
import { USER_LEFT } from '../lib/retired.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ file: string, text: string | null, base: string | null, what: string, lock?: boolean }} Change text null removes the file; base is its digest when planned */
/** @typedef {{ file: string, why: string }} Left */
/** @typedef {{ own: Change[], shared: Change[], records: Change[], left: Left[], notes: Left[], foreign: Left[] }} Plan */

/** The first word of every line that tells the owner what the retirement did; `mhw install` always shows it. */
export const RETIRED = 'RETIRED ';
export const LEFT = 'LEFT    ';
/** What an owner who still runs either harness must know. */
export const UNPROTECTED = 'Codex and Kiro are no longer supported: if either is still installed, mhw\'s protections no longer cover it (no deny floor, no hooks, no brief)';
const MODES = ['install', 'check', 'dry-run'];
/** The MCP active set with nothing declared: what mhw turned off is turned back on. */
const NOTHING_OFF = /** @type {import('../commands/mcp-active.js').ActiveSet} */ (/** @type {unknown} */ ({ declared: false, outside: () => false }));

/** @param {string} p */
function lstat(p) {
  try {
    return fs.lstatSync(p);
  } catch {
    return null;
  }
}

/** The names in a directory, none when it cannot be listed. @param {string} dir */
function names(dir) {
  try {
    return fs.readdirSync(dir).sort();
  } catch {
    return [];
  }
}

/** @param {Env} env */
function where(env) {
  const home = env.HOME || os.homedir();
  const p = pathsOf(home, env);
  const codex = env.CODEX_HOME || home + '/.codex';
  return { home, p, codex, agents: home + '/.agents', kiro: home + '/.kiro' };
}

/**
 * The files mhw rendered whole for either harness: the fixed paths, then the method's, by the names it gave them.
 * @param {ReturnType<typeof where>} w @returns {{ fixed: string[], method: string[] }}
 */
function ownFiles(w) {
  const { p } = w;
  const fixed = [p.codexBrief, p.codexRules, p.codexHooks, p.allowCodexRules, p.allowCodexProfile, p.kiroBrief, p.kiroHook, p.kiroPattern,
    p.allowKiroAgent];
  const method = [
    ...names(w.codex + '/agents').filter((n) => n.endsWith('.toml')).map((n) => w.codex + '/agents/' + n),
    ...names(w.agents + '/skills').flatMap((n) => [w.agents + '/skills/' + n + '/SKILL.md', w.agents + '/skills/' + n + '/agents/openai.yaml']),
    ...names(w.kiro + '/agents').filter((n) => n.endsWith('.json')).map((n) => w.kiro + '/agents/' + n),
    ...names(w.kiro + '/skills').map((n) => w.kiro + '/skills/' + n + '/SKILL.md'),
  ];
  return { fixed, method: method.filter((f) => !fixed.includes(f)) };
}

/** A file's text and digest, or null when it cannot be read as UTF-8. @param {string} file */
function readStrict(file) {
  try {
    const raw = fs.readFileSync(file);
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw), sha: crypto.createHash('sha256').update(raw).digest('hex') };
  } catch {
    return null;
  }
}

/**
 * Whether the file, or a directory between it and the harness's own, is a symbolic link. The harness's own
 * directory may be one: mhw wrote through it.
 * @param {string} file @param {string[]} stops
 */
function linked(file, stops) {
  const stop = stops.find((s) => file.startsWith(s + '/')) || path.dirname(file);
  for (let p = file; p !== stop && p.length > stop.length; p = path.dirname(p)) if (lstat(p)?.isSymbolicLink()) return true;
  return false;
}

/** Whether a brief's body no longer has the digest its managed-by line records. @param {string} text */
function briefChanged(text) {
  const m = /<!-- managed-by: [^\n]*; sha256: ([0-9a-f]{64});[^\n]*-->\n\n/.exec(text);
  return m !== null && crypto.createHash('sha256').update(text.slice(m.index + m[0].length)).digest('hex') !== m[1];
}

/**
 * One of mhw's own files: planned for removal, left, or not there.
 * @param {Plan} plan @param {string} file @param {boolean} fixed one of mhw's fixed paths, where a file of someone else is worth naming
 * @param {Map<string, Set<string>>} written @param {string[]} stops
 */
function planOwn(plan, file, fixed, written, stops) {
  const st = lstat(file);
  if (!st || st.isDirectory()) return;
  const read = readStrict(file);
  const mine = read !== null && (isManaged(read.text) || methodFile(file, null));
  if (!mine) {
    if (fixed) plan.foreign.push({ file, why: read === null ? 'mhw cannot read it' : 'not written by mhw' });
  } else if (linked(file, stops)) plan.left.push({ file, why: 'a symbolic link' });
  else if (briefChanged(read.text) || (written.has(path.resolve(file)) && !written.get(path.resolve(file))?.has(read.sha))) {
    plan.left.push({ file, why: 'changed since mhw wrote it; delete it, or its managed-by line to keep it as yours' });
  } else plan.own.push({ file, text: null, base: read.sha, what: '' });
}

/**
 * The new text on the old text's bytes: a line that is still there keeps its own ending, and a last line that had
 * none stays without one.
 * @param {string} raw the text as read @param {string} next the new text, with \n endings
 */
export function onBytes(raw, next) {
  const old = raw.split(/(?<=\n)/);
  const bare = (/** @type {string} */ l) => l.replace(/\r?\n$/, '');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  let at = 0;
  const out = next.split(/(?<=\n)/).map((line) => {
    const i = old.findIndex((l, k) => k >= at && bare(l) === bare(line));
    if (i < 0) return bare(line) + eol;
    at = i + 1;
    return old[i];
  });
  return out.join('');
}

/**
 * The recorded model pins of one file, undone on nf: the replaced value comes back, or the key goes. A key that
 * holds another value now is the owner's.
 * @param {NativeFile} nf @param {unknown} entry @returns {{ undone: Array<[string, string | null]>, his: string[] }}
 */
function undoPins(nf, entry) {
  const rec = isDict(entry) ? /** @type {Record<string, any>} */ (entry) : {};
  const keys = isDict(rec.keys) ? rec.keys : {};
  const replaced = isDict(rec.replaced) ? rec.replaced : {};
  /** @type {Array<[string, string | null]>} */
  const undone = [];
  /** @type {string[]} */
  const his = [];
  for (const [key, pin] of Object.entries(keys)) {
    const now = nf.get(key);
    const back = typeof replaced[key] === 'string' ? replaced[key] : null;
    if (now === pin) {
      nf.put(key, back);
      undone.push([key, back]);
    } else if (now === UNREADABLE || (now !== null && now !== back)) his.push(key);
  }
  return { undone, his };
}

/** @param {Array<[string, string | null]>} undone */
const pinWords = (undone) => undone.map(([k, v]) => k + (v === null ? ' removed' : ' back to ' + JSON.stringify(v)));

/**
 * One Codex config.toml: the servers mhw turned off back on, both server blocks out, the pins undone.
 * @param {string} file @param {string} raw @param {{ active: any, pins: unknown }} rec
 * @returns {{ text: string, what: string[], his: string[] }}
 */
function codexConfig(file, raw, rec) {
  let text = raw.replaceAll('\r\n', '\n');
  /** @type {string[]} */
  const what = [];
  const off = planCodex(text, NOTHING_OFF, rec.active);
  if (off.restore.length) what.push('MCP server(s) turned back on: ' + off.restore.join(', '));
  text = off.newText;
  for (const plan of [policyCodexText, codexPlan]) {
    const [next, before] = plan(text, dict());
    if (next !== text) what.push('MCP server(s) removed: ' + keysOf(isD(before) ? before : dict()).join(', '));
    text = next;
  }
  const nf = new NativeFile('codex', file, { text });
  const { undone, his } = undoPins(nf, rec.pins);
  if (undone.length) {
    // The line reader also splits on these, and would write each back as a newline.
    if (/[\v\f\x1c-\x1e\x85\u2028\u2029]/.test(text)) throw new Refuse(3, 'it holds a line separator mhw would not keep');
    if (nf.invalid()) throw new Refuse(3, 'undoing the model defaults would make it unparseable');
    text = nf.text();
    what.push(...pinWords(undone));
  }
  return { text: text === raw.replaceAll('\r\n', '\n') ? raw : onBytes(raw, text), what, his };
}

/**
 * Kiro's cli.json: the model pin undone in place.
 * @param {string} file @param {string} raw @param {unknown} pins
 * @returns {{ text: string, what: string[], his: string[] }}
 */
function kiroCli(file, raw, pins) {
  const nf = new NativeFile('kiro-cli', file, { text: raw });
  const { undone, his } = undoPins(nf, pins);
  let text = raw;
  for (const [key, back] of undone) text = editMember(text, [key], back === null ? undefined : JSON.stringify(back));
  if (!pyEq(loads(text, { ordered: true }), loads(nf.text(), { ordered: true }))) throw new JsonEditError('the edit would change another value');
  return { text, what: pinWords(undone), his };
}

/**
 * Kiro's mcp.json: the servers mhw turned off back on, and mhw's own servers out.
 * @param {string} raw @param {any} active @param {string[]} managed
 * @returns {{ text: string, what: string[] }}
 */
function kiroMcp(raw, active, managed) {
  const data = /** @type {Map<string, any>} */ (loads(raw, { ordered: true }));
  const servers = isD(data) ? get(data, 'mcpServers', dict()) : null;
  if (!isD(servers)) throw new JsonEditError('no mcpServers object');
  const { next, back } = planKiro(data, NOTHING_OFF, active);
  const gone = managed.filter((n) => has(servers, n));
  const want = jsonPlan(next, dict(), managed, false);
  let text = raw;
  for (const n of back.filter((x) => !gone.includes(x))) {
    const was = get(active, n);
    text = editMember(text, ['mcpServers', n, 'disabled'], was.length ? dumps(was[0]) : undefined);
  }
  for (const n of gone) text = editMember(text, ['mcpServers', n]);
  if (!pyEq(loads(text, { ordered: true }), want)) throw new JsonEditError('the edit would change another value');
  return { text, what: [...(back.length ? ['MCP server(s) turned back on: ' + back.join(', ')] : []), ...(gone.length ? ['MCP server(s) removed: ' + gone.join(', ')] : [])] };
}

/** The comment lines the Kiro floor renderer writes above the document, without the one that carries the stamp. */
const KIRO_HEADER = emit({ rules: [], policies: null }, '', '').split('\n').filter((l) => l.startsWith('# ') && !l.includes(MARKER_ID));

/**
 * The lines of each rule in a permissions.yaml, as [first, after the last], in order.
 * @param {string[]} lines
 */
function ruleLines(lines) {
  const at = lines.findIndex((l) => /^rules:\s*$/.test(l));
  /** @type {Array<[number, number]>} */
  const out = [];
  if (at < 0) return { at, out };
  let indent = -1;
  for (let i = at + 1; i < lines.length; i++) {
    const l = lines[i].replace(/\r?\n$/, '');
    if (!l.trim() || l.trimStart().startsWith('#')) continue;
    const lead = l.length - l.trimStart().length;
    if (indent < 0 && l.trimStart().startsWith('- ')) indent = lead;
    if (indent < 0 || lead < indent || (lead === indent && !l.trimStart().startsWith('- '))) break;
    if (lead === indent) out.push([i, i + 1]);
    else out[out.length - 1][1] = i + 1;
  }
  return { at, out };
}

/**
 * Kiro's permissions.yaml without the deny rules mhw appended and without its header.
 * @param {string} raw @param {{ appended: any[] }} owned
 * @returns {{ text: string, what: string[], his: number, empty: boolean }}
 */
function kiroRules(raw, owned) {
  const doc = parseYaml(raw.replaceAll('\r\n', '\n'));
  const found = matchEntries(doc.rules, owned.appended);
  const drop = new Set(found.filter((i) => i !== null));
  const rules = doc.rules.filter((_, i) => !drop.has(i));
  const lines = raw.split(/(?<=\n)/);
  const { at, out } = ruleLines(lines);
  if (drop.size && out.length !== doc.rules.length) throw new KiroRefuse('its rules are not laid out as one item per rule');
  const cut = new Set();
  for (const i of drop) for (let k = out[i][0]; k < out[i][1]; k++) cut.add(k);
  if ([...cut].some((k) => lines[k].trimStart().startsWith('#'))) throw new KiroRefuse('a comment sits inside a rule mhw wrote');
  const kept = lines.map((l, k) => (k === at && drop.size && !rules.length ? l.replace('rules:', 'rules: []') : l))
    .filter((l, k) => !cut.has(k) && !(l.startsWith('# ') && (l.includes(MARKER_ID) || KIRO_HEADER.includes(l.trimEnd()))));
  const text = kept.join('');
  const want = { rules, policies: doc.policies };
  if (!same(parseYaml(text.replaceAll('\r\n', '\n')), want)) throw new KiroRefuse('the edit would change another rule');
  const n = [...drop].reduce((s, i) => s + (doc.rules[/** @type {number} */ (i)].match?.length || 0), 0);
  return {
    text, what: drop.size ? [n + ' deny pattern(s) removed'] : ['mhw\'s header removed'], his: found.filter((i) => i === null).length,
    empty: !rules.length && !doc.policies?.length && !kept.some((l) => l.startsWith('#')),
  };
}

/** Why a shared file was not edited, in a few words that never quote its content. @param {unknown} e */
function whyNot(e) {
  if (e instanceof Refuse || e instanceof KiroRefuse || e instanceof YamlRefuse || e instanceof JsonEditError) {
    return /not valid TOML|does not parse/.test(e.message) ? 'mhw cannot parse it' : e.message;
  }
  return 'mhw cannot parse it';
}

/** @param {unknown} v @returns {string[]} */
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/**
 * What a run would do, read-only.
 * @param {Env} env @returns {Plan}
 */
export function planRetire(env) {
  const w = where(env);
  /** @type {Plan} */
  const plan = { own: [], shared: [], records: [], left: [], notes: [], foreign: [] };
  const written = writtenDigests(env);
  const { fixed, method } = ownFiles(w);
  const stops = [w.codex, w.agents, w.kiro];
  for (const f of fixed) planOwn(plan, f, true, written, stops);
  for (const f of method) planOwn(plan, f, false, written, stops);

  /**
   * One shared file. Its records may go when it was cleaned, is absent, or held nothing of mhw's.
   * @param {string} file @param {(raw: string) => { text: string, what: string[], empty?: boolean, notes?: string[] }} edit
   * @param {boolean} [lock] taken under Kiro's own lock @returns {boolean}
   */
  const shared = (file, edit, lock = false) => {
    const st = lstat(file);
    if (!st) return true;
    if (linked(file, stops)) {
      plan.left.push({ file, why: 'a symbolic link' });
      return false;
    }
    const read = readStrict(file);
    if (read === null || !st.isFile()) {
      plan.left.push({ file, why: 'mhw cannot read it' });
      return false;
    }
    try {
      const { text, what, empty, notes } = edit(read.text);
      for (const why of notes || []) plan.notes.push({ file, why });
      if (text !== read.text) plan.shared.push({ file, text: empty || !text.trim() ? null : text, base: read.sha, what: what.join('; '), lock });
      return true;
    } catch (e) {
      plan.left.push({ file, why: whyNot(e) });
      return false;
    }
  };
  const hisPins = (/** @type {string[]} */ his) => his.map((k) => k + ' holds a value of yours, not mhw\'s; kept');

  // The records first: they say which entries are mhw's.
  const mctx = { env, platform: process.platform, cwd: process.cwd(), out: () => {}, err: () => {} };
  const mfile = manifestPath(mctx);
  /** @type {Map<string, any>} */
  let manifest = dict();
  let manifestOk = true;
  const config = w.codex + '/config.toml';
  const kiroServers = w.kiro + '/settings/mcp.json';
  const holdsAny = [config, kiroServers, w.kiro + '/settings/cli.json'].some((f) => lstat(f));
  try {
    manifest = loadManifestDoc(mctx);
    if (!validRecord(get(manifest, 'active', dict()))) throw new Refuse(3, 'unexpected shape');
  } catch {
    manifestOk = false;
    if (holdsAny) plan.left.push({ file: mfile, why: 'mhw cannot read its record of MCP servers, so the servers it wrote for Codex and Kiro stay' });
  }
  const active = (/** @type {string} */ s) => get(get(manifest, 'active', dict()), s, dict());
  const managed = (/** @type {string} */ s) => [...new Set([...strings(get(get(manifest, 'surfaces', dict()), s, [])), ...strings(get(get(manifest, 'policy', dict()), s, []))])];

  const rfile = w.p.dataDir + '/model-defaults.json';
  const record = readRecord(rfile);
  const set = /** @type {Record<string, any>} */ (record.record);
  if (record.state === 'foreign' && holdsAny) plan.left.push({ file: rfile, why: 'mhw cannot read its record of model defaults, so the values it set for Codex and Kiro stay' });
  // One file per path, however its record spells it (a Windows node mixes separators).
  const pinned = (/** @type {string} */ h) => Object.keys(set).filter((f) => isDict(set[f]) && set[f].harness === h && path.resolve(f) !== path.resolve(config));
  const configKey = Object.keys(set).find((f) => path.resolve(f) === path.resolve(config)) || config;
  /** @type {Set<string>} */
  const undoneFiles = new Set();
  const roots = [w.home, w.codex].map((d) => path.resolve(d) + path.sep);
  /** @param {string} f */
  const reachable = (f) => {
    if (roots.some((r) => path.resolve(f).startsWith(r))) return true;
    plan.left.push({ file: f, why: 'recorded, but outside your home' });
    return false;
  };

  let codexDone = manifestOk;
  for (const [f, key] of [[config, configKey], ...pinned('codex').map((k) => [k, k])]) {
    if (f !== config && !reachable(f)) continue;
    const mine = f === config && manifestOk;
    const cleaned = shared(f, (raw) => {
      if (!raw.includes(MARKER_ID) && !Object.hasOwn(set, key)) return { text: raw, what: [] };
      if (!manifestOk && raw.includes(OFF_MARK)) throw new Refuse(3, 'mhw cannot read its record of the MCP servers it turned off');
      const r = codexConfig(f, raw, { active: mine ? active('codex') : dict(), pins: set[key] });
      return { ...r, notes: hisPins(r.his) };
    });
    if (cleaned) undoneFiles.add(key);
    else if (f === config) codexDone = false;
  }
  for (const f of pinned('kiro-cli')) {
    if (!reachable(f)) continue;
    if (shared(f, (raw) => {
      const r = kiroCli(f, raw, set[f]);
      return { ...r, empty: r.what.length > 0 && !keysOf(/** @type {any} */ (loads(r.text, { ordered: true }))).length, notes: hisPins(r.his) };
    })) undoneFiles.add(f);
  }
  let kiroDone = manifestOk;
  if (manifestOk && (managed('kiro').length || truthy(active('kiro')))) {
    kiroDone = shared(kiroServers, (raw) => {
      const r = kiroMcp(raw, active('kiro'), managed('kiro'));
      const left = /** @type {Map<string, any>} */ (loads(r.text, { ordered: true }));
      return { ...r, empty: r.what.length > 0 && [...left].every(([k, v]) => k === 'mcpServers' && !keysOf(v).length) };
    });
  }

  const kctx = kiroContext({ env, out: () => {}, err: () => {} });
  const owned = readOwned(kctx);
  const kfile = ownedPath(kctx);
  if (owned === null && lstat(kfile)) plan.left.push({ file: kfile, why: 'mhw cannot read its record of Kiro deny rules, so they stay' });
  if (owned !== null) {
    const done = shared(kiroTarget(kctx), (raw) => {
      const r = kiroRules(raw, owned);
      return { ...r, empty: owned.created && r.empty, notes: r.his ? [r.his + ' deny rule(s) mhw added were changed since; kept as yours'] : [] };
    }, true);
    if (done) planRecord(plan, kfile, null);
  }

  if (record.state === 'ours') {
    const keep = Object.fromEntries(Object.entries(set).filter(([f]) => !undoneFiles.has(f)));
    if (Object.keys(keep).length !== Object.keys(set).length) {
      planRecord(plan, rfile, Object.keys(keep).length ? recordText(keep, record.stamp || 'release: unknown; commit: unknown') : null);
    }
  }
  if (manifestOk) {
    const gone = [...(codexDone ? ['codex'] : []), ...(kiroDone ? ['kiro'] : [])];
    const next = dict(MANIFEST_KEYS.map((k) => [k, dict([...get(manifest, k, dict())].filter(([s]) => !gone.includes(s)))]));
    if (keysOf(next.get('active')).every((k) => k === 'stamp')) next.set('active', dict());
    const before = dict(MANIFEST_KEYS.map((k) => [k, get(manifest, k, dict())]));
    if (!pyEq(next, before)) planRecord(plan, mfile, MANIFEST_KEYS.some((k) => truthy(next.get(k))) ? manifestText(next) : null);
  }
  const holds = w.p.dataDir + '/method/project-holds.json';
  if (lstat(holds)) planRecord(plan, holds, null);
  return plan;
}

/** @param {Plan} plan @param {string} file @param {string | null} text */
function planRecord(plan, file, text) {
  if (lstat(file)?.isFile()) plan.records.push({ file, text, base: digest(file), what: 'mhw\'s own record' });
}

/** A backup directory no run has used: <data dir>/retired-harnesses/<n>. @param {string} dataDir */
function backupDir(dataDir) {
  const base = path.join(dataDir, 'retired-harnesses');
  fs.mkdirSync(dataDir, { recursive: true }); // with the mode every other step gives it
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  for (let n = 1; ; n++) {
    try {
      fs.mkdirSync(path.join(base, String(n)), { mode: 0o700 });
      return path.join(base, String(n));
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
    }
  }
}

/** Remove the directories a removal left empty, up to and not including the harness's own. @param {string} file @param {string[]} stops */
function prune(file, stops) {
  const stop = stops.find((s) => file.startsWith(s + '/'));
  if (!stop) return;
  for (let d = path.dirname(file); d !== stop && d.startsWith(stop + '/'); d = path.dirname(d)) {
    try {
      fs.rmdirSync(d);
    } catch {
      return;
    }
  }
}

/**
 * Back one file up, then write or remove it. Refuses a file that changed since the plan.
 * @param {Change} c @param {string} bak @param {Env} env @param {string[]} stops
 */
function applyChange(c, bak, env, stops) {
  if (lstat(c.file)?.isFile() !== true || digest(c.file) !== c.base) throw new Refuse(3, 'changed while mhw was running; run install again');
  fs.mkdirSync(path.dirname(bak), { recursive: true, mode: 0o700 });
  journaled('backup', bak, () => privateCopy(c.file, bak), { env });
  if (c.text === null) {
    journaled('remove', c.file, () => fs.unlinkSync(c.file), { env, backup: bak });
    prune(c.file, stops);
    return;
  }
  const { text } = c;
  journaled('write', c.file, () => {
    const tmp = c.file + '.new.' + process.pid;
    try {
      fs.writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
      fs.chmodSync(tmp, fs.statSync(c.file).mode & 0o7777);
      fs.renameSync(tmp, c.file);
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      throw e;
    }
  }, { env, backup: bak });
}

/**
 * Apply a plan. Returns what was done, the files left, and the backup directory.
 * @param {Plan} plan @param {Env} env
 */
function applyPlan(plan, env) {
  const w = where(env);
  const stops = [w.codex, w.agents, w.kiro];
  /** @type {Change[]} */
  const done = [];
  /** @type {Left[]} */
  const failed = [];
  let dir = '';
  /** @param {Change} c */
  const one = (c) => {
    try {
      dir ||= backupDir(w.p.dataDir);
      // Under the home, the path below it; anywhere else (a CODEX_HOME), the whole path, a drive letter as a name.
      const below = path.relative(w.home, c.file);
      const rel = below.startsWith('..') || path.isAbsolute(below) ? path.join('root', path.resolve(c.file).replace(':', '')) : below;
      const act = () => applyChange(c, path.join(dir, rel), env, stops);
      if (c.lock) {
        withKiroLock(c.file, kiroContext({ env, out: () => {}, err: () => {} }), act);
        if (c.text === null) prune(c.file, stops); // the lock was still in the directory
      } else act();
      done.push(c);
    } catch (e) {
      const known = e instanceof Refuse || e instanceof KiroRefuse;
      failed.push({ file: c.file, why: known ? e.message : 'could not be changed (' + (/** @type {NodeJS.ErrnoException} */ (e).code || 'error') + ')' });
    }
  };
  [...plan.shared, ...plan.own].forEach(one);
  // The records say what is mhw's: they stay while a file they describe could not be cleaned.
  if (!failed.length) plan.records.forEach(one);
  // A harness directory that is empty now held only mhw's files. One the owner named in CODEX_HOME stays.
  for (const d of [w.home + '/.codex', w.agents, w.kiro]) {
    if (!done.some((c) => c.file.startsWith(d + '/'))) continue;
    try {
      fs.rmdirSync(d);
    } catch {
      // not empty: it is the owner's
    }
  }
  return { done, failed, dir };
}

/** The backups earlier installs kept beside the shared files: they hold the owner's files as they were, so they stay. @param {Env} env */
function oldBackups(env) {
  const w = where(env);
  return [w.codex, w.codex + '/rules', w.kiro + '/settings', w.kiro + '/hooks', w.kiro + '/agents']
    .flatMap((d) => names(d).filter((n) => /\.pmhwc-[a-z-]*backup$/.test(n)).map((n) => d + '/' + n));
}

/** @param {Left[]} left */
const leftWords = (left) => left.map((l) => l.file + ' (' + l.why + ')').join(', ');

/**
 * @param {string} mode @param {Env} env @param {(line: string) => void} say
 * @returns {number} 0 nothing to do or done, 1 install would clean something (check), 3 a file could not be changed
 */
export function retireHarnesses(mode, env, say) {
  const plan = planRetire(env);
  const files = plan.own.length + plan.shared.length + (plan.own.length + plan.shared.length ? 0 : plan.records.length);
  const cmd = (env.MHW_CMD || './mhw') + ' install';
  if (mode === 'check') {
    const left = plan.left.length ? plan.left.length + ' file(s) left for you: ' + leftWords(plan.left) : '';
    if (files) {
      say('STALE   ' + USER_LEFT + files + ' file(s) still hold what an earlier release installed; ' + cmd + ' clears them'
        + (left ? '; ' + left : ''));
      return 1;
    }
    if (left) say('NOTE    ' + USER_LEFT + left + '; ' + cmd + ' clears each one once that is resolved');
    return 0;
  }
  if (mode === 'dry-run') {
    for (const c of [...plan.shared, ...plan.own, ...plan.records]) {
      say((c.text === null ? 'WOULD REMOVE ' : 'WOULD CHANGE ') + c.file + (c.what ? ' (' + c.what + ')' : '') + ' (Codex and Kiro are no longer supported)');
    }
    for (const l of plan.left) say(LEFT + l.file + ': ' + l.why);
    return 0;
  }
  const { done, failed, dir } = applyPlan(plan, env);
  const own = done.filter((c) => plan.own.includes(c));
  const edits = done.filter((c) => plan.shared.includes(c));
  for (const c of own) say('REMOVED ' + c.file);
  for (const c of edits) say(RETIRED + c.file + ': ' + c.what + (c.text === null ? '; nothing else was in it, so the file is gone' : '; the rest is as it was'));
  if (own.length) say(RETIRED + own.length + ' file(s) mhw had installed for Codex and Kiro removed (briefs, deny and allow rules, hooks, skills, agents)');
  const backups = done.length ? oldBackups(env) : [];
  if (backups.length) say(LEFT + backups.length + ' backup file(s) earlier installs kept, with your files as they were: ' + backups.join(', '));
  if (done.length) {
    say(RETIRED + 'a copy of each, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
    say(RETIRED + UNPROTECTED);
  }
  for (const l of [...plan.left, ...failed, ...plan.notes, ...(done.length ? plan.foreign : [])]) say(LEFT + l.file + ': ' + l.why);
  return failed.length ? 3 : 0;
}

/** @param {string} p */
const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const mode = process.argv.length === 3 && process.argv[2].startsWith('--mode=') ? process.argv[2].slice('--mode='.length) : '';
  if (MODES.includes(mode)) process.exitCode = retireHarnesses(mode, process.env, (l) => fs.writeSync(1, l + '\n'));
  else {
    fs.writeSync(2, 'usage: retired-harnesses.js --mode=install|check|dry-run\n');
    process.exitCode = 2;
  }
}
