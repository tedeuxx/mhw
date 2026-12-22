// The cleanup of what earlier releases installed for Codex and Kiro, which mhw no longer supports: `mhw install`
// runs it before it writes anything, `mhw uninstall` runs it with the same judgement, and `mhw check` and `mhw status`
// run it to say whether something is left. What may be the owner's stays, and is named.
//
//   node src/render/retired-harnesses.js --mode=install|uninstall|check|dry-run [--project=DIR]
//
// --project=DIR also clears what an earlier release rendered from DIR/.mhw/method/ into DIR's own .codex, .agents and
// .kiro, by the same rules. The copies go to the data directory too, so nothing new lands in the project.
//
// Two kinds of file:
//   mhw's own     briefs, deny rules, allow rules, hook files, the permission profile and agent, method skills and
//                 agents: removed when they carry the managed-by line
//   shared        config.toml, cli.json, mcp.json, permissions.yaml: only mhw's entries go, found through the
//                 records and block markers. A value mhw replaced comes back, and the owner's entries and comments
//                 stay. config.toml is edited by whole lines and the JSON files member by member, no other byte
//                 moved; permissions.yaml by whole lines, a comment on a removed line going with it. Every edit
//                 is parsed and compared first.
//
// Left as it is and reported: a symbolic link, a file that does not parse, a file changed since mhw wrote it (the
// brief's own digest, or the write journal's), and a file at one of mhw's paths that mhw did not write. A copy of one of
// mhw's files under another name stays too. A file Claude Code reaches through a link is Claude Code's own: it is
// named and never touched here, and method.js treats it like Claude Code's other files. An edit cannot always be told: with no digest on record the file
// goes, is named, and the backup holds its content.
//
// Every file changed or removed is first copied, 0600, into a new directory of its own under
// <data dir>/retired-harnesses/, so no earlier backup is ever replaced. Backups, writes and removals are recorded in
// the write journal. mhw's records go last, so an interrupted run is finished by the next one. node: modules, the
// vendored TOML parser and the renderers' own helpers only. The admin files are src/commands/install-admin.js's.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { NAME, MARKER_ID, isManaged } from '../lib/marker.js';
import { journaled, digest, writtenDigests } from '../lib/journal.js';
import { privateCopy } from '../lib/private-copy.js';
import { editMember, JsonEditError } from '../lib/json-edit.js';
import { loads, dumps, isDict } from '../lib/py.js';
import { parse as parseYaml, Refuse as YamlRefuse } from '../lib/yaml-subset.js';
import { pathsOf } from '../commands/install-user.js';
import {
  Refuse, jsonPlan, loadManifestDoc, manifestPath, manifestText, MANIFEST_KEYS, get, has, dict, isD, keysOf,
  pyEq, truthy,
} from './mcp.js';
import { readRecord, recordText } from './model-defaults.js';
import { HEADER as KIRO_HEADER, permissionsPath, ownedPath, readOwned, matchEntries, same, withKiroLock } from './retired-kiro.js';
import { tomlInvalid } from './toml-guard.js';
import { parse as parseToml } from '../vendor/smol-toml/dist/index.js';
import { projectRefusal, retiredRoots, PROJECT_PREFIX } from './method.js';
import { tomlLines, eolOf, commentOnly } from '../lib/toml-lines.js';
import { USER_LEFT, PROJECT_LEFT, LINKED, RETIRED_DIRS } from '../lib/retired.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {import('../lib/toml-lines.js').Line} Line */
/** @typedef {{ file: string, text: string | null, base: string | null, what: string, lock?: boolean, unsure?: boolean }} Change
 *   text null removes the file; base is its digest when planned; unsure: no record says what mhw wrote there */
/** @typedef {{ file: string, why: string }} Left */
/** @typedef {{ own: Change[], shared: Change[], records: Change[], left: Left[], notes: Left[], linked: string[], foreign: Left[], stops: string[],
 *   project: { own: Change[], left: Left[], stops: string[] } }} Plan linked: files Claude Code reaches through a link; stops: the harness directories the run may work in; project: --project's files */

/** The first word of every line that tells the owner what the retirement did; `mhw install` always shows it. */
export const RETIRED = 'RETIRED ';
export const LEFT = 'LEFT    ';
/** What an owner who still runs either harness must know. */
export const UNPROTECTED = 'Codex and Kiro are no longer supported: do not rely on mhw to protect either one. '
  + 'The deny rules, hooks and brief removed here no longer apply; a file mhw left, or a system-wide file still there, may still apply but is no longer updated';
const MODES = ['install', 'check', 'dry-run', 'uninstall'];
/** The two blocks mhw wrote in a Codex config.toml: the local MCP definition's, and the policy servers'. */
const LOCAL_BLOCK = { prefix: '# >>> ' + MARKER_ID + ' (mcp servers)', end: '# <<< ' + MARKER_ID + ' (mcp servers)', name: 'the managed block' };
const POLICY_BLOCK = {
  prefix: '# >>> ' + MARKER_ID + ' (policy mcp servers)', end: '# <<< ' + MARKER_ID + ' (policy mcp servers)', name: "the policy servers' managed block",
};
/** The comment on a line where mhw turned an MCP server off. */
const OFF_MARK = '# ' + MARKER_ID + ' (mcp active set)';

/** The document a TOML 1.0 text holds; throws when it does not parse. @param {string} text @returns {any} */
function tomlLoads(text) {
  const why = tomlInvalid(text);
  if (why) throw new Error(why);
  return parseToml(text, { integersAsBigInt: 'asNeeded' });
}

/** @param {string} p */
function lstat(p) {
  try {
    return fs.lstatSync(p);
  } catch {
    return null;
  }
}

/** The order sort() gives by default, by code unit, whatever the locale. @param {string} a @param {string} b */
const byCode = (a, b) => {
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

/** The names in a directory, none when it cannot be listed. @param {string} dir */
function names(dir) {
  try {
    return fs.readdirSync(dir).sort(byCode);
  } catch {
    return [];
  }
}

/** @param {Env} env */
function where(env) {
  const home = env.HOME || os.homedir();
  return { home, p: { dataDir: pathsOf(home, env).dataDir }, codex: env.CODEX_HOME || home + '/.codex', agents: home + '/.agents', kiro: home + '/.kiro' };
}

/**
 * The files mhw rendered whole for either harness: the fixed paths, then the method's, by the names it gave them.
 * The allow rules come before the deny rules, so a stopped run never leaves them alone.
 * @param {ReturnType<typeof where>} w @param {string[]} codexHomes every Codex directory mhw may have written to
 * @returns {{ fixed: string[], method: string[] }}
 */
function ownFiles(w, codexHomes) {
  /** @type {string[]} */
  const fixed = [w.kiro + '/agents/workstation.json'];
  /** @type {string[]} */
  const method = [];
  for (const d of codexHomes) {
    fixed.push(...['rules/workstation-allow-list.rules', 'workstation.config.toml', 'AGENTS.md', 'rules/workstation-deny-floor.rules', 'hooks.json'].map((f) => d + '/' + f));
    method.push(...names(d + '/agents').filter((n) => n.endsWith('.toml')).map((n) => d + '/agents/' + n));
  }
  fixed.push(...['steering/workstation-global-brief.md', 'hooks/' + NAME + '-paste-filter.json', 'hooks/' + NAME + '-pattern-check.json'].map((f) => w.kiro + '/' + f));
  method.push(
    ...names(w.agents + '/skills').flatMap((n) => [w.agents + '/skills/' + n + '/SKILL.md', w.agents + '/skills/' + n + '/agents/openai.yaml']),
    ...names(w.kiro + '/agents').filter((n) => n.endsWith('.json')).map((n) => w.kiro + '/agents/' + n),
    ...names(w.kiro + '/skills').map((n) => w.kiro + '/skills/' + n + '/SKILL.md'),
  );
  return { fixed, method: method.filter((f) => !fixed.includes(f)) };
}

/**
 * Whether a method file stands under the name mhw gave it: its managed-by line names the source it was rendered
 * from, and the skill's directory or the agent's file carries that name. A copy under another name is the owner's.
 * @param {string} file @param {string} text @param {string} [prefix] where its source is: method/, or a project's
 */
function ownName(file, text, prefix = 'method/') {
  const line = text.split('\n').slice(0, 5).find((l) => l.includes(MARKER_ID)) || '';
  const from = line.split('source: ' + prefix)[1] || '';
  const source = /^(?:skills\/([^/;]+)\/SKILL|(?:agents|commands)\/([^/;]+))\.md;/.exec(from);
  const at = /\/skills\/([^/]+)\/(?:SKILL\.md|agents\/openai\.yaml)$/.exec(file) || /\/agents\/([^/]+)\.(?:toml|json)$/.exec(file);
  return source !== null && at !== null && (source[1] || source[2]) === at[1];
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

/** A brief's managed-by line, with the digest of the body below it. */
const BRIEF = /<!-- managed-by: [^\n]*; sha256: ([0-9a-f]{64});[^\n]*-->\n\n/;
/** Whether a brief's body no longer has the digest its managed-by line records. @param {string} text */
function briefChanged(text) {
  const m = BRIEF.exec(text);
  return m !== null && crypto.createHash('sha256').update(text.slice(m.index + m[0].length)).digest('hex') !== m[1];
}

/**
 * What Claude Code's skills and agents directories hold, by real path: each entry, and the SKILL.md of each skill.
 * @param {string} claude Claude Code's directory beside the harness's
 */
function claudeEntries(claude) {
  return new Set(['/skills', '/agents'].flatMap((d) => names(claude + d).flatMap((n) => [claude + d + '/' + n, claude + d + '/' + n + '/SKILL.md'])).map(real));
}

/** Whether Claude Code reads this same file, through a link to it or to its directory, whatever the link's name. @param {string} file @param {Set<string>} entries */
function claudeReads(file, entries) {
  const at = real(file);
  const dir = path.dirname(at);
  return [at, dir, ...(path.basename(at) === 'openai.yaml' ? [path.dirname(dir)] : [])].some((p) => entries.has(p));
}

/** One file reached by two of the directories is removed once, and a link to it is named as that. @param {Pick<Plan, 'own' | 'left'>} part */
function onceEach(part) {
  /** @type {Map<string, string>} */
  const seen = new Map();
  part.own = part.own.filter((c) => {
    const at = real(c.file);
    if (seen.has(at)) return false;
    seen.set(at, c.file);
    return true;
  });
  for (const l of part.left) {
    const to = seen.get(real(l.file));
    if (to) l.why = 'a symbolic link to ' + to + ', which mhw removes';
  }
}

/** Whether a JSON or TOML file does not parse; mhw's always do. @param {string} file @param {string} text */
function broken(file, text) {
  try {
    if (file.endsWith('.json')) loads(text);
    else if (file.endsWith('.toml')) tomlLoads(text);
    return false;
  } catch {
    return true;
  }
}

/** Whether a Kiro agent's prompt starts with mhw's managed-by line, wherever the file holds it. @param {string} file @param {string} text */
function kiroMarked(file, text) {
  if (!file.endsWith('.json')) return false;
  try {
    const { prompt } = /** @type {Record<string, unknown>} */ (loads(text));
    return typeof prompt === 'string' && /source: method\//.test(prompt.split('\n', 1)[0]) && prompt.split('\n', 1)[0].includes(MARKER_ID);
  } catch {
    return false;
  }
}

/**
 * One of mhw's own files: planned for removal, left, or not there.
 * @param {Pick<Plan, 'own' | 'left' | 'linked' | 'foreign'>} plan @param {string} file @param {boolean} fixed one of mhw's fixed paths, where a file of someone else is worth naming
 * @param {Map<string, Set<string>>} written @param {string[]} stops @param {Set<string>} claude see claudeEntries
 * @param {string} [prefix] see ownName
 */
function planOwn(plan, file, fixed, written, stops, claude, prefix) {
  const st = lstat(file);
  if (!st || st.isDirectory()) return;
  const read = readStrict(file);
  const mine = read !== null && (isManaged(read.text) || kiroMarked(file, read.text));
  if (read !== null && read.text.includes(MARKER_ID) && broken(file, read.text)) plan.left.push({ file, why: 'mhw cannot parse it' });
  else if (!mine) {
    if (fixed) plan.foreign.push({ file, why: read === null ? 'mhw cannot read it' : 'not written by mhw' });
  } else if (claudeReads(file, claude)) plan.linked.push(file);
  else if (linked(file, stops)) plan.left.push({ file, why: 'a symbolic link' });
  else if (briefChanged(read.text) || (written.has(path.resolve(file)) && !written.get(path.resolve(file))?.has(read.sha))) {
    plan.left.push({ file, why: 'changed since mhw wrote it; delete it, or its managed-by line to keep it as yours' });
  } else if (!fixed && !ownName(file, read.text, prefix)) plan.foreign.push({ file, why: 'a copy of a mhw file under a name mhw did not give it; kept as yours' });
  else plan.own.push({ file, text: null, base: read.sha, what: '', unsure: !written.has(path.resolve(file)) && !BRIEF.test(read.text) });
}

/** Whether a line sets key, spelled bare, "basic" or 'literal'. @param {string} line @param {string} key */
const isKeyLine = (line, key) => line.includes('=') && [key, '"' + key + '"', "'" + key + "'"].includes(line.slice(0, line.indexOf('=')).trim());

/** A file's recorded pins: the key, the value mhw set, and the one it replaced. @param {unknown} entry @returns {Array<[string, unknown, string | null]>} */
function pinsOf(entry) {
  const rec = isDict(entry) ? /** @type {Record<string, any>} */ (entry) : {};
  const keys = isDict(rec.keys) ? rec.keys : {};
  const replaced = isDict(rec.replaced) ? rec.replaced : {};
  return Object.entries(keys).map(([key, pin]) => [key, pin, typeof replaced[key] === 'string' ? replaced[key] : null]);
}

/** The servers taken out, naming (never quoting) a key mhw does not write in one: the owner's, now only in the copy. @param {Array<[string, string[]]>} gone */
function removedWords(gone) {
  const his = gone.flatMap(([n, keys]) => keys.filter((k) => !['command', 'args', 'env', 'env_vars'].includes(k)).map((k) => n + '.' + k));
  return 'MCP server(s) removed: ' + gone.map(([n]) => n).join(', ')
    + (his.length ? ' (with ' + his.join(', ') + ', which mhw did not write: look in the copy)' : '');
}

/** @param {Array<[string, string | null]>} undone */
const pinWords = (undone) => undone.map(([k, v]) => k + (v === null ? ' removed' : ' back to ' + JSON.stringify(v)));

/** The document a TOML text holds; Refuse when it does not parse. @param {string} text @returns {any} */
function tomlDoc(text) {
  try {
    return tomlLoads(text);
  } catch {
    throw new Refuse(3, 'not valid TOML');
  }
}

/** The lines of one of mhw's blocks, as [begin, end], or null when there is none. @param {Line[]} lines @param {{ prefix: string, end: string, name: string }} kind */
function blockOf(lines, kind) {
  const at = (/** @type {(raw: string) => boolean} */ is) => lines.flatMap((l, i) => (l.open && is(l.raw) ? [i] : []));
  const begins = at((raw) => raw.startsWith(kind.prefix));
  const ends = at((raw) => raw.trimEnd() === kind.end);
  if (!begins.length && !ends.length) return null;
  if (begins.length !== 1 || ends.length !== 1 || begins[0] > ends[0]) throw new Refuse(3, kind.name + "'s markers are damaged");
  return [begins[0], ends[0]];
}

/**
 * One Codex config.toml: the servers mhw turned off back on, mhw's servers out of its blocks, the pins undone. Whole
 * lines are dropped or replaced and no other byte moves; a comment on such a line stays, and so does anything in a
 * block that mhw's record does not list (Codex itself writes a new table there, above the end marker). The result
 * must parse to the old document with exactly those changes.
 * @param {string} raw @param {{ active: any, managed: string[], pins: unknown }} rec
 * @returns {{ text: string, what: string[], notes: string[] }}
 */
export function codexConfig(raw, rec) {
  const want = tomlDoc(raw);
  const lines = tomlLines(raw);
  /** What each line becomes. */
  const next = lines.map((l) => l.raw);
  /** @type {string[]} */
  const what = [];
  /** @type {string[]} */
  const notes = [];
  const servers = isDict(want.mcp_servers) ? want.mcp_servers : {};

  /** @type {string[]} */
  const on = [];
  lines.forEach((l, i) => {
    if (l.comment < 0 || !l.raw.startsWith(OFF_MARK, l.comment)) return;
    const [top, n] = l.table;
    if (l.kind !== 'key' || top !== 'mcp_servers' || l.table.length !== 2 || !isDict(servers[n]) || servers[n].enabled !== false) {
      throw new Refuse(3, 'a line where mhw turned an MCP server off was changed since');
    }
    if (!has(rec.active, n)) throw new Refuse(3, 'mhw has no record of what it replaced when it turned off the MCP server ' + n);
    const was = get(rec.active, n);
    next[i] = was ? was + eolOf(l.raw) : '';
    if (was) servers[n].enabled = tomlDoc(was).enabled;
    else delete servers[n].enabled;
    on.push(n);
  });
  if (on.length) what.push('MCP server(s) turned back on: ' + on.toSorted(byCode).join(', '));

  /** @type {Set<string>} */
  const gone = new Set();
  /** @type {Set<string>} */
  const kept = new Set();
  for (const kind of [POLICY_BLOCK, LOCAL_BLOCK]) {
    const block = blockOf(lines, kind);
    if (block === null) continue;
    const [begin, end] = block;
    const ours = (/** @type {Line} */ l) => l.table[0] === 'mcp_servers' && l.table.length > 1 && rec.managed.includes(l.table[1]);
    let stays = false; // whether the next line that is not blank, below this one and in the block, stays
    let table = -1; // the first header in the block: above it, a line belongs to a table outside
    for (let i = begin + 1; i < end && table < 0; i++) if (lines[i].kind === 'table') table = i;
    for (let i = end - 1; i > begin; i--) {
      const l = lines[i];
      const cut = l.kind !== 'comment' && table >= 0 && i >= table && ours(l);
      if (l.kind === 'blank') {
        if (cut && !stays) next[i] = '';
        continue;
      }
      stays = !cut;
      if (cut) {
        gone.add(l.table[1]);
        next[i] = l.comment >= 0 && l.raw.startsWith(OFF_MARK, l.comment) ? '' : commentOnly(l);
      } else if (l.kind === 'table') kept.add(l.table.slice(0, 2).join('.'));
    }
    next[begin] = '';
    next[end] = '';
    if (begin > 0 && lines[begin - 1].kind === 'blank') next[begin - 1] = ''; // the one mhw put above its block
  }
  if (gone.size) {
    what.push(removedWords([...gone].sort(byCode).map((n) => [n, Object.keys(servers[n])])));
    for (const n of gone) delete servers[n];
    if (!Object.keys(servers).length) delete want.mcp_servers;
  }
  if (kept.size) notes.push([...kept].sort(byCode).join(', ') + ' stood inside mhw\'s block and is not on mhw\'s record; kept as yours');

  /** @type {Array<[string, string | null]>} */
  const undone = [];
  for (const [key, pin, back] of pinsOf(rec.pins)) {
    if (!Object.hasOwn(want, key) || want[key] === back) continue;
    if (want[key] !== pin) {
      notes.push(key + ' holds a value of yours, not mhw\'s; kept');
      continue;
    }
    const i = lines.findIndex((l) => l.kind === 'key' && !l.table.length && isKeyLine(l.raw, key));
    if (i < 0) throw new Refuse(3, 'mhw cannot find the line that sets ' + key);
    if (back === null) {
      next[i] = commentOnly(lines[i]);
      delete want[key];
    } else {
      const { raw: line, comment } = lines[i];
      const from = line.indexOf('=') + 1;
      const value = line.slice(from, comment < 0 ? undefined : comment);
      next[i] = line.slice(0, from) + (value.slice(0, value.length - value.trimStart().length) || ' ') + JSON.stringify(back) + value.slice(value.trimEnd().length)
        + (comment < 0 ? '' : line.slice(comment));
      want[key] = back;
    }
    undone.push([key, back]);
  }
  what.push(...pinWords(undone));
  const text = next.join('');
  let same = text === raw;
  try {
    same ||= pyEq(tomlLoads(text), want);
  } catch {
    // reported below: the edit, not the file, is what does not parse
  }
  if (!same) throw new Refuse(3, 'taking mhw\'s entries out would change another value');
  return { text, what, notes };
}

/**
 * Kiro's cli.json: the model pin undone in place. A key that holds another value now is the owner's.
 * @param {string} raw @param {unknown} pins
 * @returns {{ text: string, what: string[], his: string[] }}
 */
function kiroCli(raw, pins) {
  const doc = raw.trim() ? loads(raw, { ordered: true }) : new Map();
  if (!(doc instanceof Map)) throw new JsonEditError('not a JSON object');
  /** @type {Array<[string, string | null]>} */
  const undone = [];
  /** @type {string[]} */
  const his = [];
  let text = raw;
  for (const [key, pin, back] of pinsOf(pins)) {
    const now = doc.get(key) ?? null;
    if (now === pin) {
      if (back === null) doc.delete(key);
      else doc.set(key, back);
      text = editMember(text, [key], back === null ? undefined : JSON.stringify(back));
      undone.push([key, back]);
    } else if (now !== null && now !== back) his.push(key);
  }
  if (undone.length && !pyEq(loads(text, { ordered: true }), doc)) throw new JsonEditError('the edit would change another value');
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
  const next = /** @type {Map<string, any>} */ (loads(raw, { ordered: true }));
  const back = keysOf(active).filter((n) => isD(get(servers, n)) && get(get(servers, n), 'disabled') === true).sort(byCode);
  for (const n of back) {
    const [was] = get(active, n);
    const s = get(get(next, 'mcpServers'), n);
    if (get(active, n).length) s.set('disabled', was);
    else s.delete('disabled');
  }
  const gone = managed.filter((n) => has(servers, n));
  const want = jsonPlan(next, dict(), managed, false);
  let text = raw;
  for (const n of back.filter((x) => !gone.includes(x))) {
    const was = get(active, n);
    text = editMember(text, ['mcpServers', n, 'disabled'], was.length ? dumps(was[0]) : undefined);
  }
  for (const n of gone) text = editMember(text, ['mcpServers', n]);
  if (!pyEq(loads(text, { ordered: true }), want)) throw new JsonEditError('the edit would change another value');
  return { text, what: [...(back.length ? ['MCP server(s) turned back on: ' + back.join(', ')] : []), ...(gone.length ? [removedWords(gone.map((n) => [n, keysOf(get(servers, n))]))] : [])] };
}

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
    else /** @type {[number, number]} */ (out.at(-1))[1] = i + 1;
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
  if (drop.size && out.length !== doc.rules.length) throw new YamlRefuse('its rules are not laid out as one item per rule');
  const cut = new Set();
  for (const i of drop) for (let k = out[i][0]; k < out[i][1]; k++) cut.add(k);
  if ([...cut].some((k) => lines[k].trimStart().startsWith('#'))) throw new YamlRefuse('a comment sits inside a rule mhw wrote');
  const kept = lines.map((l, k) => (k === at && drop.size && !rules.length ? l.replace('rules:', 'rules: []') : l))
    .filter((l, k) => !cut.has(k) && !(l.startsWith('# ') && (l.includes(MARKER_ID) || KIRO_HEADER.has(l.trimEnd()))));
  const text = kept.join('');
  const want = { rules, policies: doc.policies };
  if (!same(parseYaml(text.replaceAll('\r\n', '\n')), want)) throw new YamlRefuse('the edit would change another rule');
  const n = [...drop].reduce((s, i) => s + (doc.rules[/** @type {number} */ (i)].match?.length || 0), 0);
  return {
    text, what: drop.size ? [n + ' deny pattern(s) removed'] : ['mhw\'s header removed'], his: found.filter((i) => i === null).length,
    empty: !rules.length && !doc.policies?.length && !kept.some((l) => l.startsWith('#')),
  };
}

/** Why a shared file was not edited, in a few words that never quote its content. @param {unknown} e */
function whyNot(e) {
  if (e instanceof Refuse || e instanceof YamlRefuse || e instanceof JsonEditError) {
    return /not valid TOML|does not parse/.test(e.message) ? 'mhw cannot parse it' : e.message;
  }
  return 'mhw cannot parse it';
}

/** Whether mhw's record of the servers it turned off has the shape it wrote. @param {any} active */
function activeRecord(active) {
  const codex = isD(active) ? get(active, 'codex', dict()) : null;
  const kiro = isD(active) ? get(active, 'kiro', dict()) : null;
  return isD(codex) && keysOf(codex).every((n) => get(codex, n) === null || typeof get(codex, n) === 'string')
    && isD(kiro) && keysOf(kiro).every((n) => Array.isArray(get(kiro, n)) && get(kiro, n).length <= 1);
}

/** @param {unknown} v @returns {string[]} */
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/**
 * What an earlier release rendered into a project's own Codex and Kiro directories, planned by the rules of the user's
 * files. A project the method step refuses is not touched.
 * @param {Plan} plan @param {string} project @param {Env} env @param {Map<string, Set<string>>} written
 */
function planProject(plan, project, env, written) {
  const abs = path.resolve(project);
  const ctx = { env, platform: process.platform, cwd: process.cwd(), home: null };
  if (!lstat(abs + '/.') || projectRefusal(abs, ctx)) return;
  const root = process.platform === 'win32' ? abs.replaceAll('\\', '/') : abs;
  const [codex, agents, kiro] = RETIRED_DIRS.map((d) => root + '/' + d);
  const files = [
    ...names(codex + '/agents').filter((n) => n.endsWith('.toml')).map((n) => codex + '/agents/' + n),
    ...names(agents + '/skills').map((n) => agents + '/skills/' + n + '/SKILL.md'),
    ...names(kiro + '/agents').filter((n) => n.endsWith('.json')).map((n) => kiro + '/agents/' + n),
    ...names(kiro + '/skills').map((n) => kiro + '/skills/' + n + '/SKILL.md'),
  ];
  const mine = files.filter((f) => (readStrict(f)?.text || '').includes('source: ' + PROJECT_PREFIX) && !lstat(f)?.isSymbolicLink());
  if (projectRefusal(abs, ctx, { dirs: [codex, agents, kiro], user: retiredRoots(ctx), files: mine })) return;
  plan.project.stops = [codex, agents, kiro];
  // The project may be named by another path than at the earlier install: its records are found by real path.
  /** @type {Map<string, Set<string>>} */
  const known = new Map(written);
  for (const f of files) {
    if (!lstat(f) || known.has(path.resolve(f))) continue;
    const same = [...written].filter(([p]) => path.basename(p) === path.basename(f) && real(p) === real(f)).flatMap(([, d]) => [...d]);
    if (same.length) known.set(path.resolve(f), new Set(same));
  }
  const to = { own: plan.project.own, left: plan.project.left, linked: plan.linked, foreign: plan.foreign };
  const claude = claudeEntries(root + '/.claude');
  for (const f of files) planOwn(to, f, false, known, plan.project.stops, claude, PROJECT_PREFIX);
  onceEach(to);
  plan.project.own = to.own;
}

/**
 * What a run would do, read-only.
 * @param {Env} env @param {string} [project] a project directory whose own files are planned too @returns {Plan}
 */
export function planRetire(env, project = '') {
  const w = where(env);
  /** @type {Plan} */
  const plan = { own: [], shared: [], records: [], left: [], notes: [], linked: [], foreign: [], stops: [], project: { own: [], left: [], stops: [] } };
  const written = writtenDigests(env);
  const rfile = w.p.dataDir + '/model-defaults.json';
  const record = readRecord(rfile);
  const set = /** @type {Record<string, any>} */ (record.record);
  // Every config.toml mhw may have written: the one Codex reads now, the default one, and each its record names. A
  // CODEX_HOME set at an earlier install and not now is reached that way.
  /** @type {Map<string, string>} the file by its resolved path, spelled as this run spells it */
  const configs = new Map();
  for (const d of [w.codex, w.home + '/.codex']) if (!configs.has(path.resolve(d + '/config.toml'))) configs.set(path.resolve(d + '/config.toml'), d + '/config.toml');
  const roots = [w.home, w.codex].map((d) => path.resolve(d) + path.sep);
  let codexDone = true;
  let known = false; // whether a config.toml mhw wrote to was found, or is named by its record
  for (const f of Object.keys(set).filter((k) => isDict(set[k]) && set[k].harness === 'codex' && !configs.has(path.resolve(k)))) {
    if (roots.some((r) => path.resolve(f).startsWith(r))) configs.set(path.resolve(f), process.platform === 'win32' ? f.replaceAll('\\', '/') : f);
    else {
      codexDone = false;
      known = true;
      plan.left.push({ file: f, why: 'an earlier release installed for Codex there, outside your home; run install with CODEX_HOME=' + path.dirname(f) });
    }
  }
  const codexHomes = [...configs.values()].map((f) => path.dirname(f));
  const stops = [...codexHomes, w.agents, w.kiro];
  plan.stops = stops;
  const { fixed, method } = ownFiles(w, codexHomes);
  const claude = claudeEntries(w.home + '/.claude');
  for (const f of fixed) planOwn(plan, f, true, written, stops, claude);
  for (const f of method) planOwn(plan, f, false, written, stops, claude);
  onceEach(plan);
  if (project) planProject(plan, project, env, written);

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
  const kiroServers = w.kiro + '/settings/mcp.json';
  const holdsAny = [...configs.values(), kiroServers, w.kiro + '/settings/cli.json'].some((f) => lstat(f));
  try {
    manifest = loadManifestDoc(mctx);
    if (!activeRecord(get(manifest, 'active', dict()))) throw new Refuse(3, 'unexpected shape');
  } catch {
    manifestOk = false;
    if (holdsAny) plan.left.push({ file: mfile, why: 'mhw cannot read its record of MCP servers, so the servers it wrote for Codex and Kiro stay' });
  }
  const active = (/** @type {string} */ s) => get(get(manifest, 'active', dict()), s, dict());
  const managed = (/** @type {string} */ s) => [...new Set([...strings(get(get(manifest, 'surfaces', dict()), s, [])), ...strings(get(get(manifest, 'policy', dict()), s, []))])];

  if (record.state === 'foreign' && holdsAny) plan.left.push({ file: rfile, why: 'mhw cannot read its record of model defaults, so the values it set for Codex and Kiro stay' });
  /** @type {Set<string>} */
  const undoneFiles = new Set();
  // The record of the servers mhw turned off does not say which config.toml it describes.
  const switched = [...configs.values()].filter((f) => readStrict(f)?.text.includes(OFF_MARK));
  for (const [at, f] of configs) {
    // One file per path, however its record spells it (a Windows node mixes separators).
    const key = Object.keys(set).find((k) => path.resolve(k) === at) || f;
    known ||= Object.hasOwn(set, key);
    const cleaned = shared(f, (raw) => {
      if (raw.includes(MARKER_ID)) {
        known = true;
        if (!manifestOk) throw new Refuse(3, 'mhw cannot read its record of the MCP servers it wrote');
        if (switched.length > 1 && switched.includes(f)) throw new Refuse(3, 'more than one config.toml holds servers mhw turned off, and its record does not say which it describes');
      } else if (!Object.hasOwn(set, key)) return { text: raw, what: [] };
      return codexConfig(raw, { active: active('codex'), managed: managed('codex'), pins: set[key] });
    });
    if (cleaned) undoneFiles.add(key);
    else codexDone = false;
  }
  if (manifestOk && !known && (managed('codex').length || truthy(active('codex')))) {
    codexDone = false;
    plan.left.push({ file: mfile, why: 'it records MCP servers for a Codex directory mhw cannot find; run install with CODEX_HOME set to it, or delete this record' });
  }
  for (const f of Object.keys(set).filter((k) => isDict(set[k]) && set[k].harness === 'kiro-cli')) {
    if (!path.resolve(f).startsWith(roots[0])) {
      plan.left.push({ file: f, why: 'recorded, but outside your home' });
      continue;
    }
    if (shared(f, (raw) => {
      const r = kiroCli(raw, set[f]);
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

  const owned = readOwned(env);
  const kfile = ownedPath(env);
  if (owned === null && lstat(kfile)) plan.left.push({ file: kfile, why: 'mhw cannot read its record of Kiro deny rules, so they stay' });
  if (owned !== null) {
    const done = shared(permissionsPath(env), (raw) => {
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
    const gone = new Set([...(codexDone ? ['codex'] : []), ...(kiroDone ? ['kiro'] : [])]);
    const next = dict(MANIFEST_KEYS.map((k) => [k, dict([...get(manifest, k, dict())].filter(([s]) => !gone.has(s)))]));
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
  const stops = [...plan.project.stops, ...plan.stops];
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
        withKiroLock(c.file, env, act);
        if (c.text === null) prune(c.file, stops); // the lock was still in the directory
      } else act();
      done.push(c);
    } catch (e) {
      const known = e instanceof Refuse || e instanceof YamlRefuse;
      failed.push({ file: c.file, why: known ? e.message : 'could not be changed (' + (/** @type {NodeJS.ErrnoException} */ (e).code || 'error') + ')' });
    }
  };
  [...plan.shared, ...plan.own].forEach(one);
  // The records say what is mhw's: they stay while a file they describe could not be cleaned.
  if (!failed.length) plan.records.forEach(one);
  plan.project.own.forEach(one);
  // A harness directory that is empty now held only mhw's files. One the owner named in CODEX_HOME stays.
  for (const d of [w.home + '/.codex', w.agents, w.kiro, ...plan.project.stops]) {
    if (!done.some((c) => c.file.startsWith(d + '/'))) continue;
    try {
      fs.rmdirSync(d);
    } catch {
      // not empty: it is the owner's
    }
  }
  return { done, failed, dir };
}

/** The backups earlier installs kept beside the shared files: they hold the owner's files as they were, so they stay. @param {Env} env @param {string[]} stops */
function oldBackups(env, stops) {
  const w = where(env);
  return [...stops.filter((d) => d !== w.agents && d !== w.kiro).flatMap((d) => [d, d + '/rules']), w.kiro + '/settings', w.kiro + '/hooks', w.kiro + '/agents']
    .flatMap((d) => names(d).filter((n) => /\.pmhwc-[a-z-]*backup$/.test(n)).map((n) => d + '/' + n));
}

/** @param {Left[]} left */
const leftWords = (left) => left.map((l) => l.file + ' (' + l.why + ')').join(', ');

/**
 * @param {string} mode @param {Env} env @param {(line: string) => void} say @param {string} [project]
 * @returns {number} 0 nothing to do or done, 1 install would clean something (check), 3 a file could not be changed
 */
export function retireHarnesses(mode, env, say, project = '') {
  const plan = planRetire(env, project);
  const theirs = plan.project;
  const files = plan.own.length + plan.shared.length + (plan.own.length + plan.shared.length ? 0 : plan.records.length);
  const cmd = (env.MHW_CMD || './mhw') + ' install';
  if (mode === 'check') {
    const kept = theirs.left.length ? theirs.left.length + ' file(s) left for you: ' + leftWords(theirs.left) : '';
    if (theirs.own.length) {
      say('STALE   ' + PROJECT_LEFT + theirs.own.length + ' file(s) an earlier release rendered in ' + project + '; ' + cmd + ' --project=' + project
        + ' clears them' + (kept ? '; ' + kept : ''));
    } else if (kept) say('NOTE    ' + PROJECT_LEFT + kept);
    const left = plan.left.length ? plan.left.length + ' file(s) left for you: ' + leftWords(plan.left) : '';
    if (files) {
      say('STALE   ' + USER_LEFT + files + ' file(s) still hold what an earlier release installed; ' + cmd + ' clears them'
        + (left ? '; ' + left : ''));
      return 1;
    }
    if (left) say('NOTE    ' + USER_LEFT + left + '; ' + cmd + ' clears each one once that is resolved');
    return theirs.own.length ? 1 : 0;
  }
  if (mode === 'dry-run') {
    for (const c of [...plan.shared, ...plan.own, ...plan.records, ...theirs.own]) {
      say((c.text === null ? 'WOULD REMOVE ' : 'WOULD CHANGE ') + c.file + (c.what ? ' (' + c.what + ')' : '') + ' (Codex and Kiro are no longer supported)');
    }
    for (const l of [...plan.left, ...theirs.left]) say(LEFT + l.file + ': ' + l.why);
    return 0;
  }
  const { done, failed, dir } = applyPlan(plan, env);
  const own = done.filter((c) => plan.own.includes(c));
  const edits = done.filter((c) => plan.shared.includes(c));
  for (const c of own) say('REMOVED ' + c.file);
  for (const c of edits) say(RETIRED + c.file + ': ' + c.what + (c.text === null ? '; nothing else was in it, so the file is gone' : '; the rest is as it was'));
  const unsure = own.filter((c) => c.unsure);
  if (own.length) say(RETIRED + own.length + ' file(s) mhw had installed for Codex and Kiro removed (briefs, deny and allow rules, hooks, skills, agents)');
  if (unsure.length) {
    say(RETIRED + 'no record says what mhw wrote in ' + unsure.length + ' of them, so an edit of yours there cannot be told; look in the copy: '
      + unsure.map((c) => c.file).join(', '));
  }
  for (const c of done.filter((x) => theirs.own.includes(x))) {
    say(RETIRED + c.file + ': removed from the project' + (c.unsure ? '; no record says what mhw wrote there, so an edit of yours cannot be told: look in the copy' : ''));
  }
  const backups = done.length ? oldBackups(env, plan.stops) : [];
  if (backups.length) say(LEFT + backups.length + ' backup file(s) earlier installs kept, with your files as they were: ' + backups.join(', '));
  if (done.length) {
    say(RETIRED + 'a copy of each, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
    say(RETIRED + UNPROTECTED);
  }
  for (const l of [...plan.left, ...theirs.left, ...failed, ...plan.notes, ...(done.length ? plan.foreign : [])]) say(LEFT + l.file + ': ' + l.why);
  if (plan.linked.length) say('NOTE    ' + LINKED + plan.linked.join(', '));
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
  const [first = '', second = '--project=', ...rest] = process.argv.slice(2);
  const mode = first.startsWith('--mode=') && second.startsWith('--project=') && !rest.length ? first.slice('--mode='.length) : '';
  if (MODES.includes(mode)) process.exitCode = retireHarnesses(mode, process.env, (l) => fs.writeSync(1, l + '\n'), second.slice('--project='.length));
  else {
    fs.writeSync(2, 'usage: retired-harnesses.js --mode=install|uninstall|check|dry-run [--project=DIR]\n');
    process.exitCode = 2;
  }
}
