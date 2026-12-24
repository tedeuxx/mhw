// Render the working method (method/) into Claude Code's user-level directories.
//
//   node src/render/method.js --mode=install|check|dry-run|uninstall [--stamp="release: R; commit: C"]
//                             [--source=DIR] [--home=DIR] [--opt-in] [--project=DIR]
//
// --project=DIR also renders DIR/.mhw/method/{agents,skills} into DIR's own .claude, first: see
// "The project target" below (#576).
//
// Off by default (#61, until the plugin cutover #63 and #64): without --opt-in, and with no rendered file
// of the method present, it writes nothing and prints one METHOD line saying so. With --opt-in, or once a
// rendered file is present, it renders and checks every target.
//
// mhw install-user runs this as its own rendering step and passes the provenance stamp it derived (ADR-0029), so the
// stamp is derived once. ./mhw install, check, status and uninstall reach it through that command.
//
// What is written:
//     Agents       ~/.claude/agents/<n>.md (tools, disallowedTools, model, effort, skills)
//     Skills       ~/.claude/skills/<n>/SKILL.md. Each source declares user-invocable: true (the user types
//                  /<n>) or false (/<n> does nothing; the model still loads it). A source that omits it stops
//                  the render, because Claude Code reads the omission as true. A file in method/commands/
//                  or .mhw/method/commands/ stops it too: a command is a skill that declares true.
//     Commands     none: a ~/.claude/commands/<n>.md or <project>/.claude/commands/<n>.md an earlier version
//                  rendered is reported STALE by check and removed by install, as for any file no longer rendered
//     Fields       each source kind accepts only the front-matter fields it uses; any other field stops the
//                  render, so a retired field (deprecated-aliases, removed at #524) cannot be ignored silently.
//                  An agent's shell-allowlist is validated and not rendered: the agent follows it as an instruction
//     Documents    a Markdown document one directory down (method/scripts/<dir>/<name>.md, such as a store
//                  contract) is installed in ${XDG_DATA_HOME:-~/.local/share}/personal-multi-harness-
//                  workstation-configuration/method/scripts/ (with --home, always under that home's
//                  .local/share) only when a rendered body names it as {{method-scripts}}/<dir>/<name>.md,
//                  so a rite carries the contract its driver reads (#181). In a rendered body,
//                  {{method-scripts}} becomes that directory; a {{method-scripts}}/<name> naming no such
//                  document stops the render.
//     Scripts      method/scripts/<name>.mjs is installed in the same directory, not executable, only when a rendered
//                  body names it as {{method-scripts}}/<name>.mjs. It is copied alone, so it imports node: modules
//                  only. No other file at that level is read: a *.py, *.sh or *.js named there stops the render, and
//                  a script an earlier version installed carries the managed-by line with "source: method/", so
//                  check reports it STALE and install removes it, as for any file no longer rendered.
//
// Every rendered file carries the managed-by line with the stamp, "source: method/...", as a comment. A file
// without that line is never overwritten or removed. Output lines use install.sh's
// words: OK, WROTE, RESTAMPED, STAMP, DRIFT, MISSING, STALE, REFUSE, REMOVED.
// Exit codes: 0 ok; 1 a target differs (--check); 2 usage or invalid source; 3 an unmanaged file is in the way.
//
// Python semantics are reproduced where they change bytes or order: a file is read as strict UTF-8 (a
// byte-order mark kept) with \r\n and a lone \r read as \n, and written with \r\n on Windows, as Python's
// text mode does; str(Path) spellings (no "." part, ".." kept); pathlib's glob (dot names matched, a
// symbolic link to a directory followed) and its sort (part by part, by code point); Python's whitespace
// set in strip() and \s; json.dumps(ensure_ascii=False). node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARKER_ID } from '../lib/marker.js';
import { loads, dumps, pyStrip, pyRepr, pyLen, isPyWs, isDict, cmpStr } from '../lib/py.js';
import { pyPath } from './model-defaults.js';
import { journaled, digest, writtenDigests } from '../lib/journal.js';
import { privateCopy } from '../lib/private-copy.js';
import { RETIRED_DIRS } from '../lib/retired.js';

const SOURCE_TAG = 'source: method/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SOURCE = path.join(HERE, '..', '..', 'method');
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOOL_RE = /^[A-Za-z][A-Za-z0-9_*-]*$/;
// The Claude Code tools an agent may be granted, beside an MCP server's. Any other name stops the render.
export const TOOLS = new Set(['Read', 'Grep', 'Glob', 'Write', 'Edit', 'Bash', 'WebFetch', 'WebSearch', 'Skill']);
// The model and effort an agent may name. A model is an alias, so each family's new version arrives on its own; an ID would pin it.
export const MODELS = ['opus', 'sonnet'];
export const EFFORTS = ['medium', 'high'];
// A shell-allowlist entry: plain lower-case words, so it is a literal prefix (#437).
const SHELL_PREFIX_RE = /^[a-z][a-z0-9-]*( [a-z][a-z0-9-]*)+$/;
const DESCRIPTION_MAX = 1024; // Agent Skills standard limit
export const SCRIPTS_TOKEN = '{{method-scripts}}';
const TOKEN_REF_RE = /\{\{method-scripts\}\}\/([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*)/g;
const SEGMENT_HEAD = /^\w$/;
const SEGMENT_REST = /^[\w-]*$/;
const FILE_REST = /^[\w.-]*$/;
const MODES = new Set(['install', 'check', 'dry-run', 'uninstall']);

export class SourceError extends Error {}

/**
 * @typedef {string | string[]} Field
 * @typedef {Map<string, Field>} Fields
 * @typedef {{ description: string, purpose: Field, typed: boolean, hint: Field, body: string, where: string }} Skill typed: user-invocable
 * @typedef {{ description: string, purpose: Field, tools: string[], excluded: string[], shell: string[], model: string, effort: string, skills: string[], body: string, where: string }} Agent
 * @typedef {{ claude: string, scripts: string }} Homes
 * @typedef {{ env: Record<string, string | undefined>, platform: string, cwd: string, home: string | null }} Ctx
 * @typedef {[string, string] | [string, string, string]} Target path, text, and the source tag
 *   a project target carries (#576); a user-level target omits it
 */

// --------------------------------------------------------------------------------------------------
// Python text and path semantics.

/** Python's %r of a str. @param {string} s */
const repr = (s) => pyRepr(s);

/**
 * Path.read_text(encoding="utf-8"): strict UTF-8, the byte-order mark kept, universal newlines.
 * @param {string} file
 */
export function readText(file) {
  const raw = fs.readFileSync(file);
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw).replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

/**
 * Path.write_text(text, encoding="utf-8"): \n becomes \r\n on Windows.
 * @param {string} file @param {string} text @param {string} platform
 */
function writeText(file, text, platform) {
  fs.writeFileSync(file, platform === 'win32' ? text.replaceAll('\n', '\r\n') : text);
}

/** @param {string} platform */
const sepOf = (platform) => (platform === 'win32' ? '\\' : '/');

/**
 * str(Path(a) / b / ...), for b free of separators.
 * @param {string} platform @param {string} base @param {...string} parts
 */
function join(platform, base, ...parts) {
  const sep = sepOf(platform);
  let out = base;
  for (const p of parts) out = out.endsWith(sep) ? out + p : out + sep + p;
  return out;
}

/** @param {string} p @param {string} platform */
function isAbs(p, platform) {
  if (platform === 'win32') return /^(?:[A-Za-z]:\\|\\\\)/.test(p);
  return p.startsWith('/');
}

/**
 * str(Path(p).absolute()): no "." part, ".." kept, relative paths joined to the working directory.
 * @param {string} p @param {Ctx} ctx
 */
function pyAbsolute(p, ctx) {
  const n = pyPath(p, ctx.platform);
  if (isAbs(n, ctx.platform)) return n;
  const cwd = pyPath(ctx.cwd, ctx.platform);
  return n === '.' ? cwd : join(ctx.platform, cwd, n);
}

/** The lexical parent of a str(Path). @param {string} p @param {string} platform */
function parentOf(p, platform) {
  const sep = sepOf(platform);
  const i = p.lastIndexOf(sep);
  if (i < 0) return '.';
  const head = p.slice(0, i);
  if (platform === 'win32') return /^[A-Za-z]:$/.test(head) || head === '' ? head + sep : head;
  if (head === '' || head === '/') return p.startsWith('//') && !p.startsWith('///') ? '//' : '/';
  return head;
}

/** Path equality key: case-insensitive on Windows. @param {string} p @param {string} platform */
const key = (p, platform) => (platform === 'win32' ? p.toLowerCase() : p);

/** `stop in Path(p).parents`. @param {string} stop @param {string} p @param {string} platform */
function isUnder(stop, p, platform) {
  const sep = sepOf(platform);
  const s = key(stop, platform);
  const q = key(p, platform);
  if (s === q) return false;
  return s.endsWith(sep) ? q.startsWith(s) : q.startsWith(s + sep);
}

/** Python's `Path.parents` order of two paths under one base: part by part, by code point. */
function comparePaths(/** @type {string[]} */ a, /** @type {string[]} */ b, /** @type {string} */ platform) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = platform === 'win32' ? a[i].toLowerCase() : a[i];
    const y = platform === 'win32' ? b[i].toLowerCase() : b[i];
    const d = cmpStr(x, y);
    if (d) return d;
  }
  return a.length - b.length;
}

/** @param {string} p */
const lexists = (p) => {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
};
/** @param {string} p */
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};
/** @param {string} p */
const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};
/** @param {string} p */
const isLink = (p) => {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
};
/** @param {string} p @returns {string[]} */
const entries = (p) => {
  try {
    return fs.readdirSync(p);
  } catch {
    return [];
  }
};

/**
 * sorted(Path(base).glob(pattern)) for the patterns this renderer uses: "*" (every name, dot names
 * included), "*.ext", and literal parts. A wildcard part that is not the last one keeps directories
 * (a symbolic link to one is followed); the trailing literal parts are matched as lexists does, so a
 * broken link is yielded. Matching is case-sensitive on POSIX, as pathlib's is.
 * @param {string} base @param {string} pattern @param {string} platform
 * @returns {string[]}
 */
function glob(base, pattern, platform) {
  const segs = pattern.split('/');
  /** @param {string} name @param {string} seg */
  const match = (name, seg) => {
    if (seg === '*') return true;
    const ext = seg.slice(1);
    return platform === 'win32' ? name.toLowerCase().endsWith(ext.toLowerCase()) : name.endsWith(ext);
  };
  /** @type {string[][]} */
  let found = [[]];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const last = i === segs.length - 1;
    /** @type {string[][]} */
    const next = [];
    for (const parts of found) {
      const dir = join(platform, base, ...parts);
      if (!seg.startsWith('*')) {
        // a literal tail: lexists for the last part, a directory before it
        const p = join(platform, dir, seg);
        if (last ? lexists(p) : isDir(p)) next.push([...parts, seg]);
        continue;
      }
      for (const name of entries(dir)) {
        if (!match(name, seg)) continue;
        if (!last && !isDir(join(platform, dir, name))) continue;
        next.push([...parts, name]);
      }
    }
    found = next;
  }
  return found.toSorted((a, b) => comparePaths(a, b, platform)).map((parts) => join(platform, base, ...parts));
}

/** The name of the last part of a str(Path). @param {string} p @param {string} platform */
const basename = (p, platform) => p.slice(p.lastIndexOf(sepOf(platform)) + 1);

/** Path.stem of a name ending in ".md". @param {string} name */
const stemOfMd = (name) => (name.length > 3 ? name.slice(0, -3) : name);

/** Python's \s, negated: one code point that is not whitespace. @param {string} ch */
const notWs = (ch) => !isPyWs(ch);

/** json.dumps(value, ensure_ascii=False) on one line, Python's default separators. @param {unknown} v */
const q = (v) => dumps(v, { sortKeys: false, separators: [', ', ': '] });

// --------------------------------------------------------------------------------------------------
// Source parsing: a restricted front matter (key: scalar, or key: followed by "  - item" lines).

/** `\s+-\s+(\S+)` fullmatch; the item or null. @param {string} line */
function listItem(line) {
  const cps = Array.from(line);
  let i = 0;
  while (i < cps.length && isPyWs(cps[i])) i++;
  if (i === 0 || cps[i] !== '-') return null;
  let j = i + 1;
  while (j < cps.length && isPyWs(cps[j])) j++;
  if (j === i + 1 || j >= cps.length) return null;
  const rest = cps.slice(j);
  return rest.every(notWs) ? rest.join('') : null;
}

/**
 * @param {string} text
 * @param {string} where
 * @returns {{ fields: Fields, body: string }}
 */
export function splitFrontMatter(text, where) {
  const lines = text.split('\n');
  if (lines[0] !== '---') throw new SourceError(where + ': no front matter');
  const end = lines.indexOf('---', 1);
  if (end < 0) throw new SourceError(where + ': unterminated front matter');
  /** @type {Fields} */
  const fields = new Map();
  /** @type {string | null} */
  let current = null;
  for (const line of lines.slice(1, end)) {
    if (!pyStrip(line)) continue;
    const m = /^([a-z][a-z-]*):([^\n]*)$/.exec(line);
    if (m) {
      current = m[1];
      if (fields.has(current)) throw new SourceError(where + ': duplicate key ' + current);
      const value = pyStrip(m[2]);
      if (value === '[]' || value === '') {
        fields.set(current, []);
      } else if (value.startsWith('"')) {
        try {
          fields.set(current, /** @type {string} */ (loads(value)));
        } catch {
          throw new SourceError(where + ': invalid quoted value for ' + current);
        }
      } else {
        fields.set(current, value);
      }
      continue;
    }
    const item = listItem(line);
    const list = current === null ? undefined : fields.get(current);
    if (item !== null && Array.isArray(list)) {
      list.push(item);
      continue;
    }
    throw new SourceError(where + ': unsupported front matter line: ' + line);
  }
  return { fields, body: lines.slice(end + 1).join('\n') };
}

/** @param {Fields} fields @param {string} k @param {string} where */
function need(fields, k, where) {
  const value = fields.get(k);
  if (typeof value !== 'string' || !pyStrip(value)) throw new SourceError(where + ': missing ' + k);
  if (value.includes('\n')) throw new SourceError(where + ': ' + k + ' must be one line');
  return value;
}

// The front-matter fields each source kind may carry. Any other field stops the render: a field nothing
// reads would otherwise be ignored without a word (#524 removed deprecated-aliases). A skill's `example`
// is not rendered into any carrier: the first-run tour reads it (src/render/welcome.js, #432). It and
// `argument-hint` belong to a skill the user types; on any other skill nothing would read them.
/** @type {Record<string, Set<string>>} */
export const FIELDS = {
  skills: new Set(['name', 'description', 'user-invocable', 'purpose', 'argument-hint', 'example']),
  agents: new Set(['name', 'description', 'purpose', 'tools', 'disallowed-tools', 'shell-allowlist', 'model', 'effort', 'skills']),
};

/** @param {Fields} fields @param {string} kind @param {string} where */
function knownFields(fields, kind, where) {
  const unknown = [...fields.keys()].filter((f) => !FIELDS[kind].has(f)).sort(cmpStr);
  if (unknown.length) throw new SourceError(where + ': unknown front matter field ' + unknown.join(', '));
}

/**
 * An optional field that takes one of a few words; '' when it is absent, which leaves the session's own.
 * @param {Fields} fields @param {string} name @param {string[]} allowed @param {string} where @param {string} [note]
 */
function oneOf(fields, name, allowed, where, note = '') {
  const value = fields.get(name);
  if (value === undefined) return '';
  if (Array.isArray(value) || !allowed.includes(value)) throw new SourceError(where + ': ' + name + ' must be ' + allowed.join(' or ') + note);
  return value;
}

/**
 * Whether the user types this skill's name. The field is never defaulted: Claude Code reads an omitted one as true.
 * @param {Fields} fields @param {string} where
 */
export function userInvocable(fields, where) {
  const value = fields.get('user-invocable');
  if (value === undefined) throw new SourceError(where + ': missing user-invocable (declare true for a skill the user types, false for any other)');
  if (value !== 'true' && value !== 'false') throw new SourceError(where + ': user-invocable must be true or false');
  if (value === 'false') {
    for (const f of ['argument-hint', 'example']) if (fields.has(f)) throw new SourceError(where + ': ' + f + ' needs user-invocable: true');
  }
  return value === 'true';
}

/** A tool list: a list as it is, or a comma-separated string. @param {Field} raw */
const toolList = (raw) => (Array.isArray(raw) ? raw : raw.split(',').map((t) => pyStrip(t)).filter(Boolean));

/** `mcp__([A-Za-z0-9_-]+?)__([A-Za-z0-9_-]+)` fullmatch: [server, tool] or null. @param {string} t */
export function mcpTool(t) {
  if (!t.startsWith('mcp__')) return null;
  const r = t.slice(5);
  if (!/^[A-Za-z0-9_-]+$/.test(r)) return null;
  for (let i = 1; i + 2 < r.length; i++) {
    if (r[i] === '_' && r[i + 1] === '_') return [r.slice(0, i), r.slice(i + 2)];
  }
  return null;
}

/**
 * @param {string} source the directory (a path the file system reads)
 * @param {string} shown the same path as str(Path(arg)), for the message
 * @param {string} platform
 * @param {{ prefix?: string, external?: Map<string, Skill>, project?: boolean }} [opts] a project source (#576):
 *   its own prefix for messages and markers, the user-level skills its agents may also preload, and the
 *   project rules (agents and skills only, at least one of them, no {{method-scripts}})
 * @returns {{ skills: Map<string, Skill>, agents: Map<string, Agent> }}
 */
export function load(source, shown, platform, opts = {}) {
  const prefix = opts.prefix ?? 'method/';
  /** @type {Map<string, Skill>} */
  const external = opts.external ?? new Map();
  if (!isDir(source)) throw new SourceError('source not found: ' + shown);
  /** @type {Map<string, Skill>} */
  const skills = new Map();
  /** @type {Map<string, Agent>} */
  const agents = new Map();
  if (glob(join(platform, source, 'commands'), '*.md', platform).length) {
    throw new SourceError(prefix + 'commands/: a command is a skill, ' + prefix + 'skills/<name>/SKILL.md with user-invocable: true');
  }
  for (const file of glob(join(platform, source, 'skills'), '*/SKILL.md', platform)) {
    const name = basename(parentOf(file, platform), platform);
    const where = prefix + 'skills/' + name + '/SKILL.md';
    const { fields, body } = splitFrontMatter(readText(file), where);
    if (fields.get('name') !== name || !NAME_RE.test(name) || pyLen(name) > 64) {
      throw new SourceError(where + ': name must equal the directory name (lowercase, hyphens, 64 at most)');
    }
    knownFields(fields, 'skills', where);
    skills.set(name, {
      description: need(fields, 'description', where), purpose: fields.get('purpose') ?? '',
      typed: userInvocable(fields, where), hint: fields.get('argument-hint') ?? '', body, where,
    });
  }
  for (const file of glob(join(platform, source, 'agents'), '*.md', platform)) {
    const name = stemOfMd(basename(file, platform));
    const where = prefix + 'agents/' + name + '.md';
    const { fields, body } = splitFrontMatter(readText(file), where);
    if (fields.get('name') !== name || !NAME_RE.test(name)) throw new SourceError(where + ': name must equal the file name');
    knownFields(fields, 'agents', where);
    const raw = fields.get('tools');
    // Absence inherits every tool of the parent in Claude Code, so a missing key is refused.
    if (raw === undefined) throw new SourceError(where + ': tools must be declared (an explicit [] for none)');
    const tools = toolList(raw);
    for (const t of tools) {
      if (!TOOL_RE.test(t)) throw new SourceError(where + ': invalid tool name ' + repr(t));
      if (!TOOLS.has(t) && !t.startsWith('mcp__')) throw new SourceError(where + ': unknown tool ' + t);
    }
    const excluded = toolList(fields.get('disallowed-tools') ?? []);
    for (const t of excluded) {
      // An exclusion narrows a granted MCP server to fewer of its tools: mcp__<server>__<tool>.
      const m = mcpTool(t);
      if (!m || !tools.includes('mcp__' + m[0])) {
        throw new SourceError(where + ': disallowed tool ' + repr(t) + ' must be mcp__<server>__<tool> of a granted server');
      }
    }
    // #437: the only shell command prefixes the agent may run, an instruction its body states.
    // One quoted, comma-separated line, as tools is: a front-matter list item cannot hold a space.
    const shell = toolList(fields.get('shell-allowlist') ?? []);
    if (shell.length && !tools.includes('Bash')) throw new SourceError(where + ': shell-allowlist needs Bash in tools');
    for (const c of shell) if (!SHELL_PREFIX_RE.test(c)) throw new SourceError(where + ': invalid shell-allowlist entry ' + repr(c));
    const preload = fields.get('skills') ?? [];
    if (!Array.isArray(preload)) throw new SourceError(where + ': skills must be a list');
    for (const s of preload) if (!skills.has(s) && !external.has(s)) throw new SourceError(where + ': preloads unknown skill ' + s);
    agents.set(name, {
      description: need(fields, 'description', where), purpose: fields.get('purpose') ?? '',
      tools, excluded, shell, model: oneOf(fields, 'model', MODELS, where, ' (an alias, never a model ID)'),
      effort: oneOf(fields, 'effort', EFFORTS, where), skills: preload, body, where,
    });
  }
  if (opts.project) {
    if (!skills.size && !agents.size) throw new SourceError(prefix + ' must hold agents or skills');
    for (const group of [skills, agents]) {
      for (const item of group.values()) {
        if (item.body.includes(SCRIPTS_TOKEN)) throw new SourceError(item.where + ': ' + SCRIPTS_TOKEN + ' is for the user-level method only');
      }
    }
    return { skills, agents };
  }
  if (!skills.size || !agents.size) throw new SourceError('method/ must hold agents and skills');
  return { skills, agents };
}

/** `[A-Za-z0-9_][A-Za-z0-9_-]*\/[A-Za-z0-9_][A-Za-z0-9_.-]*\.md` fullmatch. @param {string} name */
function documentName(name) {
  const parts = name.split('/');
  if (parts.length !== 2) return false;
  const [dir, file] = parts;
  if (!dir || !SEGMENT_HEAD.test(dir[0]) || !SEGMENT_REST.test(dir.slice(1))) return false;
  if (!file.endsWith('.md') || file.length < 4) return false;
  const stem = file.slice(0, -3);
  return SEGMENT_HEAD.test(stem[0]) && FILE_REST.test(stem.slice(1));
}

/** Whether a name is a script's: <name>.mjs, directly in method/scripts/. @param {string} name */
export const scriptName = (name) => /^\w[\w.-]*\.mjs$/.test(name);

/**
 * name -> text for the Markdown documents one directory down, method/scripts/<dir>/<name>.md, and the scripts,
 * method/scripts/<name>.mjs. Only the ones a rendered body names are installed (targets). One that is a
 * symbolic link, or sits in a directory that is one, is not loaded, so a body naming it stops the render.
 * @param {string} source @param {string} platform
 * @returns {Map<string, string>}
 */
export function loadDocuments(source, platform) {
  /** @type {Map<string, string>} */
  const documents = new Map();
  const base = join(platform, source, 'scripts');
  if (!isDir(base)) return documents;
  for (const file of glob(base, '*/*.md', platform)) {
    const name = file.slice(base.length + 1).replaceAll('\\', '/');
    if (isFile(file) && !isLink(file) && !isLink(parentOf(file, platform)) && documentName(name)) {
      documents.set(name, readText(file));
    }
  }
  for (const file of glob(base, '*.mjs', platform)) {
    const name = basename(file, platform);
    if (isFile(file) && !isLink(file) && !isLink(base) && scriptName(name)) documents.set(name, readText(file));
  }
  return documents;
}

/**
 * Replace {{method-scripts}} with the installed directory; every name it prefixes must be a document in
 * method/scripts/<dir>/ or a script in method/scripts/, which is then recorded in `used` so it is installed.
 * @param {string} text @param {string} where @param {string} directory
 * @param {Map<string, string>} documents @param {Set<string>} used
 */
export function resolveScripts(text, where, directory, documents, used) {
  for (const m of text.matchAll(TOKEN_REF_RE)) {
    const name = m[1];
    if (!documents.has(name)) throw new SourceError(where + ': ' + SCRIPTS_TOKEN + '/' + name + ' names no file in method/scripts/');
    used.add(name);
  }
  return text.replaceAll(SCRIPTS_TOKEN, directory);
}

// --------------------------------------------------------------------------------------------------
// Rendering. Every function returns the file text.

/** @param {string} where @param {string} stamp */
export const marker = (where, stamp) => MARKER_ID + '; source: ' + where + '; ' + stamp + '; do not edit, re-run the installer';

/** The document with the managed-by line first: an HTML comment (invisible when rendered), or a line comment in a script. */
const documentFile = (/** @type {string} */ name, /** @type {string} */ text, /** @type {string} */ stamp) =>
  (scriptName(name) ? '// ' + marker('method/scripts/' + name, stamp) : '<!-- ' + marker('method/scripts/' + name, stamp) + ' -->') + '\n' + text;

/** @param {string} where @param {string} description */
function checkDescription(where, description) {
  const n = pyLen(description);
  if (n > DESCRIPTION_MAX) throw new SourceError(where + ': description is ' + n + ' characters; the limit is ' + DESCRIPTION_MAX);
}

/** @param {string} name @param {Skill} s @param {string} stamp */
export function skillMd(name, s, stamp) {
  checkDescription(s.where, s.description);
  const head = ['---', '# ' + marker(s.where, stamp), 'name: ' + q(name), 'description: ' + q(s.description)];
  if (s.hint.length) head.push('argument-hint: ' + q(s.hint));
  head.push('user-invocable: ' + s.typed);
  if (s.purpose.length) head.push('metadata:', '  purpose: ' + q(s.purpose));
  return [...head, '---'].join('\n') + '\n' + s.body;
}

/** @param {Agent} a @param {string} name @param {string} stamp */
export function claudeAgent(a, name, stamp) {
  const head = ['---', '# ' + marker(a.where, stamp), 'name: ' + name, 'description: ' + q(a.description)];
  head.push('tools: ' + (a.tools.length ? a.tools.join(', ') : '[]'));
  if (a.excluded.length) head.push('disallowedTools: ' + a.excluded.join(', '));
  if (a.model) head.push('model: ' + a.model);
  if (a.effort) head.push('effort: ' + a.effort);
  if (a.skills.length) head.push('skills:', ...a.skills.map((s) => '  - ' + s));
  return [...head, '---'].join('\n') + '\n' + a.body;
}

// --------------------------------------------------------------------------------------------------
// Targets.

/** The user's home directory, as str(Path). @param {Ctx} ctx */
function homeDir(ctx) {
  const { env, platform } = ctx;
  let raw = ctx.home || env.HOME || '';
  if (!raw) {
    // Path.home(): USERPROFILE on Windows; on POSIX HOME (an empty one is "/") or the password database.
    if (platform === 'win32') raw = env.USERPROFILE || (env.HOMEDRIVE || '') + (env.HOMEPATH || '') || os.homedir();
    else raw = env.HOME === undefined ? os.userInfo().homedir : '/';
  }
  return pyAbsolute(raw, ctx);
}

/** @param {Ctx} ctx @returns {Homes} */
export function homes(ctx) {
  const { env, platform } = ctx;
  const home = homeDir(ctx);
  const data = ctx.home ? join(platform, home, '.local', 'share') : pyAbsolute(env.XDG_DATA_HOME || join(platform, home, '.local', 'share'), ctx);
  return { claude: join(platform, home, '.claude'), scripts: join(platform, data, 'personal-multi-harness-workstation-configuration', 'method', 'scripts') };
}

/** The directories earlier releases rendered the method into for the harnesses mhw no longer supports: the user's, or a project's. @param {Ctx} ctx @param {string | null} [project] */
export function retiredRoots(ctx, project = null) {
  const { env, platform } = ctx;
  const base = project ?? homeDir(ctx);
  const [codex, agents, kiro] = RETIRED_DIRS.map((d) => join(platform, base, d));
  return [project === null && env.CODEX_HOME ? pyAbsolute(env.CODEX_HOME, ctx) : codex, agents, kiro];
}

/**
 * Whether a Claude Code skill is a link of the owner's into one of those directories: retired-harnesses.js keeps the
 * file it leads to, so it is not removed here either. mhw makes no links. An agent is a file, so its parent is the
 * whole agents directory, and a link there says nothing about the one agent.
 * @param {string} file @param {string[]} roots @param {string} platform
 */
function linkedInto(file, roots, platform) {
  return inLinkedDir(file, platform) && roots.some((r) => isUnder(real(r), real(file), platform));
}

/**
 * Every file the method renders.
 * @param {ReturnType<typeof load>} src @param {Map<string, string>} documents @param {string} stamp @param {Ctx} ctx
 * @returns {Target[]}
 */
export function targets(src, documents, stamp, ctx) {
  const { platform } = ctx;
  const h = homes(ctx);
  /** @type {Set<string>} */
  const used = new Set();
  for (const group of [src.skills, src.agents]) {
    for (const item of group.values()) item.body = resolveScripts(item.body, item.where, h.scripts, documents, used);
  }
  /** @type {Target[]} */
  const out = [];
  for (const name of [...used].sort(cmpStr)) {
    out.push([join(platform, h.scripts, ...name.split('/')), documentFile(name, /** @type {string} */ (documents.get(name)), stamp)]);
  }
  for (const [name, s] of src.skills) {
    out.push([join(platform, h.claude, 'skills', name, 'SKILL.md'), skillMd(name, s, stamp)]);
  }
  for (const [name, a] of src.agents) out.push([join(platform, h.claude, 'agents', name + '.md'), claudeAgent(a, name, stamp)]);
  return out;
}

/**
 * Every file in the carriers' directories that could be one of ours (for STALE and uninstall). The
 * scripts and commands directories are still read: a script or a command file an earlier version installed
 * there is found and removed.
 * @param {Ctx} ctx
 */
export function candidateFiles(ctx) {
  const { platform } = ctx;
  const h = homes(ctx);
  /** @type {Array<[string, string]>} */
  const patterns = [
    [join(platform, h.claude, 'agents'), '*.md'], [join(platform, h.claude, 'commands'), '*.md'],
    [join(platform, h.claude, 'skills'), '*/SKILL.md'],
    [h.scripts, '*'], [h.scripts, '*/*.md'],
  ];
  /** @type {string[]} */
  const found = [];
  for (const [base, pattern] of patterns) {
    if (!isDir(base)) continue;
    for (const p of glob(base, pattern, platform)) if (isFile(p) && !isLink(p)) found.push(p);
  }
  return found;
}

// --------------------------------------------------------------------------------------------------
// The project target (#576): a consuming project's own agents and skills, from one source in the project,
// <project>/.mhw/method/{agents,skills}, in the same format as method/, rendered into
// <project>/.claude/agents/<n>.md and <project>/.claude/skills/<n>/SKILL.md (listed by Claude Code 2.1.330 in a
// throwaway project). A project file carries "source: .mhw/method/..." in its
// managed-by line, so the user-level STALE and uninstall passes never treat it as theirs, and the reverse.

export const PROJECT_PREFIX = '.mhw/method/';
const PROJECT_TAG = 'source: ' + PROJECT_PREFIX;

/** The project's Claude Code directory. @param {string} project @param {string} platform */
const projectClaude = (project, platform) => join(platform, project, '.claude');

/**
 * Every file the project target renders, each tagged with the project source tag.
 * @param {ReturnType<typeof load>} src the project source @param {Map<string, Skill>} userSkills
 * @param {string} stamp @param {string} project @param {string} platform
 * @returns {Target[]}
 */
export function projectTargets(src, userSkills, stamp, project, platform) {
  const claude = projectClaude(project, platform);
  /** @type {Target[]} */
  const out = [];
  for (const [name, s] of src.skills) {
    out.push([join(platform, claude, 'skills', name, 'SKILL.md'), skillMd(name, s, stamp), PROJECT_TAG]);
  }
  for (const [name, a] of src.agents) {
    for (const s of a.skills) if (!src.skills.has(s) && !userSkills.has(s)) throw new SourceError(a.where + ': preloads unknown skill ' + s);
    out.push([join(platform, claude, 'agents', name + '.md'), claudeAgent(a, name, stamp), PROJECT_TAG]);
  }
  return out;
}

/** Every file in the project's .claude that could be one of the project target's. @param {string} project @param {string} platform */
export function projectCandidates(project, platform) {
  const claude = projectClaude(project, platform);
  /** @type {Array<[string, string]>} */
  const patterns = [
    [join(platform, claude, 'agents'), '*.md'], [join(platform, claude, 'commands'), '*.md'],
    [join(platform, claude, 'skills'), '*/SKILL.md'],
  ];
  /** @type {string[]} */
  const found = [];
  for (const [base, pattern] of patterns) {
    if (!isDir(base)) continue;
    for (const p of glob(base, pattern, platform)) if (isFile(p) && !isLink(p) && ours(p, PROJECT_TAG)) found.push(p);
  }
  return found;
}

// --------------------------------------------------------------------------------------------------
// Managed detection and stamp comparison.

/** The first managed-by line of a file, or null. @param {string} file */
export function markerLine(file) {
  try {
    return readText(file).split('\n').slice(0, 5).find((line) => line.includes(MARKER_ID)) ?? null;
  } catch {
    return null;
  }
}

/** @param {string} file @param {string} [tag] the source tag of the target's kind */
export function ours(file, tag = SOURCE_TAG) {
  const line = markerLine(file);
  return line !== null && line.includes(tag);
}

/** @param {string} text */
const unstamp = (text) => text.split('\n')
  .map((line) => (line.includes(MARKER_ID) ? line.replace(/; (?:version|release|commit): [^;"\\]*/g, '') : line))
  .join('\n');

/** @param {string | null} line */
function stampOf(line) {
  const m = /; (release: [^;"\\]*; commit: [^;"\\]*);/.exec(line || '');
  return m ? m[1] : 'none';
}

/** `source: (\S+);` searched: the first source a rendered text names. @param {string} text */
function sourceOf(text) {
  let at = text.indexOf('source: ');
  while (at >= 0) {
    const cps = Array.from(text.slice(at + 8));
    let n = 0;
    while (n < cps.length && notWs(cps[n])) n++;
    const run = cps.slice(0, n).join('');
    const semi = run.lastIndexOf(';');
    if (semi > 0) return run.slice(0, semi);
    at = text.indexOf('source: ', at + 1);
  }
  return '';
}

// --------------------------------------------------------------------------------------------------
// Modes.

/** The link that leads nowhere among the directories above file, or null. Nothing can be written below one. @param {string} file */
function deadLinkOver(file) {
  let d = path.dirname(file);
  while (!fs.existsSync(d) && path.dirname(d) !== d) {
    if (isLink(d)) return d;
    d = path.dirname(d);
  }
  return null;
}

/** Is file a skill whose own directory is a link? @param {string} file @param {string} platform */
const inLinkedDir = (file, platform) => basename(file, platform) === 'SKILL.md' && isLink(parentOf(file, platform));

/**
 * Where a skill's linked directory leads when it is not written through. another: it is another skill's directory, so
 * writing there would replace that skill; otherwise it is only inside the skills directory.
 * @typedef {{ to: string, another: boolean }} Shared
 */

/**
 * The skills to render whose directory is a link to a directory under the same skills directory, or to one another
 * rendered or former skill is linked to as well. A link that leads anywhere else is the user's own place for this
 * skill, and is written through.
 * @param {Target[]} wanted @param {string[]} candidates @param {string} platform @returns {Map<string, Shared>}
 */
function linkedToAnother(wanted, candidates, platform) {
  const files = wanted.map(([f]) => f);
  const all = [...files, ...candidates.filter((f) => RENAMED_SKILLS.has(renderedName(f, platform)))];
  /** @type {Map<string, Shared>} */
  const out = new Map();
  for (const file of files) {
    if (!inLinkedDir(file, platform)) continue;
    const dir = parentOf(file, platform);
    const to = real(dir);
    const skills = real(parentOf(dir, platform));
    const shared = all.some((f) => key(f, platform) !== key(file, platform) && real(parentOf(f, platform)) === to);
    if (shared || within(skills, to)) out.set(file, { to, another: shared || (path.dirname(to) === skills && fs.existsSync(path.join(to, 'SKILL.md'))) });
  }
  return out;
}

/**
 * What keeps a target from being written, or null: a link above it that leads nowhere, its directory being a link
 * linkedToAnother names, or a file this step did not write (any link included).
 * @typedef {{ kind: 'dead', link: string } | ({ kind: 'shared' } & Shared) | { kind: 'other' }} Obstacle
 * @param {string} file @param {string | undefined} tag @param {Map<string, Shared>} shared @returns {Obstacle | null}
 */
function obstacleTo(file, tag, shared) {
  const link = deadLinkOver(file);
  if (link !== null) return { kind: 'dead', link };
  const at = shared.get(file);
  if (at !== undefined) return { kind: 'shared', ...at };
  return isLink(file) || (fs.existsSync(file) && !ours(file, tag)) ? { kind: 'other' } : null;
}

/**
 * What a refused target is told: what is in the way, and what to do.
 * @param {string} file @param {Obstacle} o @param {string | null} held the former copy of a renamed skill or agent, which stays while its new name is taken
 * @param {string} platform
 */
function refusalOf(file, o, held, platform) {
  const dir = parentOf(file, platform);
  const isAgent = basename(file, platform) !== 'SKILL.md';
  const say = {
    dead: () => ({ what: DEAD, act: 'remove or repair the link', blocker: 'that link', until: 'finds no skill' }),
    shared: (/** @type {Shared} */ { to, another }) => ({ what: ' is a link to ' + to + (another ? ', which is another skill\'s directory, so writing there would replace that skill; '
      : ', which is inside the skills directory, so mhw does not write there; '),
      act: 'remove the link only (what it leads to stays)' + (another ? '' : '; to keep a store of your own, move it outside the skills directory and link there'), blocker: 'that link', until: 'gets what the link leads to' }),
    other: () => ({ what: 'exists and is NOT managed by this project\'s method step; ', act: 'rename or move your ' + (isAgent ? 'file' : 'directory'),
      blocker: isAgent ? 'your own agent' : 'your own skill in ' + dir, until: 'gets your ' + (isAgent ? 'agent' : 'skill') + ', not mhw\'s' }),
  };
  const t = o.kind === 'shared' ? say.shared(o) : say[o.kind]();
  const what = (o.kind === 'other' ? '' : dir) + t.what;
  const until = (isAgent ? 'a dispatch of ' : 'an agent that loads ') + renderedName(file, platform) + ' ' + t.until;
  if (held === null) return what + (o.kind === 'other' ? 'move it aside or merge it by hand' : 'until that is fixed ' + until + '; ' + t.act + ', then run install again');
  return what + t.blocker + ' blocks the new name of mhw\'s ' + (isAgent ? 'agent ' : 'skill ') + renderedName(held, platform) + ', so mhw\'s copy stays in ' + held
    + '. Until then ' + until + '. ' + t.act[0].toUpperCase() + t.act.slice(1)
    + ', then run install again: it finishes the rename';
}
const DEAD = ' is a link that leads nowhere, so nothing can be written there; ';

/** How the text on disk compares with the wanted one. @param {string} file @param {string} text @returns {'missing' | 'same' | 'stamp' | 'drift'} */
function stateOf(file, text) {
  if (!fs.existsSync(file)) return 'missing';
  const current = readText(file);
  if (current === text) return 'same';
  return unstamp(current) === unstamp(text) ? 'stamp' : 'drift';
}

/** The check line of a target that differs. @param {string} file @param {'missing' | 'stamp' | 'drift'} state @param {string} stamp */
function differs(file, state, stamp) {
  if (state === 'missing') return 'MISSING ' + file;
  const carried = stampOf(markerLine(file));
  if (state === 'stamp') return 'STAMP   ' + file + ': content matches, but it carries (' + carried + ') and the source is (' + stamp + ')';
  return 'DRIFT   ' + file + ' (' + carried + ')';
}

/** Write a target through a temporary file, in the journal. @param {string} file @param {string} text @param {boolean} restamp @param {string} platform */
function writeTarget(file, text, restamp, platform) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.new.' + process.pid;
  journaled(restamp ? 'restamp' : 'write', file, () => {
    writeText(tmp, text, platform);
    fs.renameSync(tmp, file);
  });
}

/**
 * One run. shared: linkedToAnother's answer for the targets being written. dead: the links above whole directories
 * already refused, each said once and not once per file.
 * @typedef {{ mode: string, stamp: string, say: (s: string) => void, warn: (s: string) => void, platform: string,
 *   shared: Map<string, Shared>, dead: Set<string> }} Run
 */

/** Say why a target is refused. @param {Run} r @param {string} file @param {Obstacle} o @param {string | null} held */
function refuse({ warn, platform, dead }, file, o, held) {
  if (o.kind !== 'dead' || (basename(file, platform) === 'SKILL.md' && o.link === path.dirname(file))) {
    warn('REFUSE  ' + file + ': ' + refusalOf(file, o, held, platform));
  } else if (!dead.has(o.link)) {
    dead.add(o.link);
    warn('REFUSE  ' + o.link + ':' + DEAD + 'remove or repair the link, then run install again');
  }
}

/**
 * @param {{ status: number }} st @param {Run} r @param {Target} target
 * @param {string | null} [held] the former copy of a renamed skill or agent, which stays while its new name is taken
 */
function processTarget(st, r, [file, text, tag = SOURCE_TAG], held = null) {
  const { mode, stamp, say, platform } = r;
  const obstacle = obstacleTo(file, tag, r.shared);
  if (obstacle !== null) {
    refuse(r, file, obstacle, held);
    st.status = Math.max(st.status, 3);
    return;
  }
  const state = stateOf(file, text);
  if (state === 'same') say('OK      ' + file + ' (' + stamp + ')');
  else if (mode === 'check') {
    say(differs(file, state, stamp));
    st.status = Math.max(st.status, 1);
  } else if (mode === 'dry-run') {
    say('WOULD WRITE ' + file + ' (' + Buffer.byteLength(text, 'utf8') + ' bytes, from ' + sourceOf(text) + ')');
  } else {
    writeTarget(file, text, state === 'stamp', platform);
    say((state === 'stamp' ? 'RESTAMPED' : 'WROTE  ') + ' ' + file + ' (' + stamp + ')');
  }
}

/** Remove empty directories from file's parent up to, not including, stop. @param {string} file @param {string} stop @param {string} platform */
function prune(file, stop, platform) {
  let d = parentOf(file, platform);
  while (key(d, platform) !== key(stop, platform) && isUnder(stop, d, platform)) {
    try {
      fs.rmdirSync(d);
    } catch {
      return;
    }
    d = parentOf(d, platform);
  }
}

/** @param {string} file @param {Ctx} ctx @param {string[] | null} [stops] the carrier roots to prune up to */
function remove(file, ctx, stops = null) {
  journaled('remove', file, () => fs.unlinkSync(file), { env: ctx.env });
  const h = homes(ctx);
  for (const stop of stops ?? [h.claude, h.scripts]) {
    if (isUnder(stop, file, ctx.platform)) {
      prune(file, stop, ctx.platform);
      return;
    }
  }
}

/**
 * The files a removal pass decides on: a skill directory that is a link to another one listed here is only a second
 * name for it, so the pass acts on the directory itself and never through the link.
 * @param {string[]} files @param {string} platform
 */
function withoutAliases(files, platform) {
  const direct = new Set(files.filter((f) => !inLinkedDir(f, platform)).map(real));
  return files.filter((f) => !inLinkedDir(f, platform) || !direct.has(real(f)));
}

/** The skills whose name changed: the former name, then the current one. Install removes the former copy. */
export const RENAMED_SKILLS = new Map([
  ['scm', 'github'], ['ci', 'github-actions'], ['provisioning', 'terraform'], ['onboard', 'repository-onboarding'],
  ['code-review', 'quality-gate'],
]);

/** The agents whose name changed, in the same way. */
export const RENAMED_AGENTS = new Map([['developer', 'software-engineer']]);

/**
 * What a former copy is called now, or null when its name did not change: the kind, the current name and its file.
 * @param {string} file @param {string} platform @returns {{ kind: 'skill' | 'agent', now: string, to: string } | null}
 */
function renameOf(file, platform) {
  const name = renderedName(file, platform);
  const dir = parentOf(file, platform);
  if (basename(file, platform) === 'SKILL.md') {
    const now = RENAMED_SKILLS.get(name);
    return now === undefined ? null : { kind: 'skill', now, to: join(platform, parentOf(dir, platform), now, 'SKILL.md') };
  }
  const now = basename(dir, platform) === 'agents' ? RENAMED_AGENTS.get(name) : undefined;
  return now === undefined ? null : { kind: 'agent', now, to: join(platform, dir, now + '.md') };
}

/**
 * The renamed skills and agents whose new name the user's own file or link holds: the refused target, then mhw's former copy.
 * That copy stays, so a refusal leaves mhw's own installed under its old name; a run after the name is free moves it.
 * @param {Target[]} wanted @param {string[]} candidates @param {Map<string, Shared>} shared @param {string} platform @returns {Map<string, string>}
 */
function blockedRenames(wanted, candidates, shared, platform) {
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const old of candidates) {
    const renamed = renameOf(old, platform);
    if (renamed === null || !ours(old)) continue;
    const t = wanted.find(([f]) => key(f, platform) === key(renamed.to, platform));
    if (t && obstacleTo(t[0], t[2], shared) !== null) out.set(t[0], old);
  }
  return out;
}

/**
 * Where the text of a renamed skill's or agent's former copy is kept when mhw cannot show that it wrote that text: beside
 * it, under a name that should not load. Null for any other file, and when the write journal holds the
 * file's own digest, so nothing of the user's is in it. A copy the journal does not name counts as unknown,
 * never as mhw's.
 * @param {string} file @param {Map<string, Set<string>>} written @param {string} platform
 * @returns {string | null}
 */
function editedCopy(file, written, platform) {
  if (renameOf(file, platform) === null) return null;
  if (written.get(path.resolve(file))?.has(String(digest(file)))) return null;
  /** @param {number} n */
  const nth = (n) => file + '.pmhwc-backup' + (n === 1 ? '' : '.' + n);
  let n = 1;
  while (lexists(nth(n))) n++;
  return nth(n);
}

/**
 * Why a project cannot be a target, or null: its directories would be the user-level ones, or lie outside it.
 * @param {string} project absolute @param {Ctx} ctx
 * @param {{ dirs: string[], user: string[], files: string[] }} [at] the project's directories and files, and the user's
 *   directories: Claude Code's unless named
 * @returns {string | null}
 */
export function projectRefusal(project, ctx, at) {
  const { platform } = ctx;
  // Real paths, not text (lens on PR #602): HOME/sub/.., a symbolic link to HOME, or a carrier that is a
  // link out of the project would otherwise write project files into the user carriers.
  if (within(real(project), real(homeDir(ctx)))) {
    return 'method_render: --project must not be the home directory or contain it: its carriers would be the user-level ones';
  }
  const { dirs, user, files } = at ?? { dirs: [projectClaude(project, platform)], user: [homes(ctx).claude], files: projectCandidates(project, platform) };
  const userRoots = user.map(real);
  if (dirs.map(real).some((r) => userRoots.includes(r))) return 'method_render: --project carriers resolve to the user-level ones';
  const out = escapes(project, [...dirs.flatMap((d) => [d, join(platform, d, 'agents'), join(platform, d, 'skills')]), ...files]);
  return out === null ? null : 'REFUSE  ' + out + ': resolves outside the project ' + project + '; nothing of the project was written';
}

/**
 * @param {string[]} argv
 * @param {{ env?: Record<string, string | undefined>, cwd?: string, platform?: string,
 *   out?: (s: string) => void, err?: (s: string) => void }} [opts]
 * @returns {number} the exit code
 */
export function run(argv, opts = {}) {
  /** @param {string} s */
  const say = (s) => (opts.out || ((x) => process.stdout.write(x)))(s + '\n');
  /** @param {string} s */
  const warn = (s) => (opts.err || ((x) => process.stderr.write(x)))(s + '\n');
  /** @type {Ctx} */
  const ctx = { env: opts.env || process.env, platform: opts.platform || process.platform, cwd: opts.cwd || process.cwd(), home: null };
  const { platform } = ctx;
  /** @type {string | null} */
  let mode = null;
  /** @type {string | null} */
  let stamp = null;
  let sourceArg = null;
  /** @type {string | null} */
  let projectArg = null;
  let optIn = false;
  for (const arg of argv) {
    if (arg.startsWith('--mode=')) mode = arg.slice(7);
    else if (arg.startsWith('--stamp=')) stamp = arg.slice(8);
    else if (arg.startsWith('--source=')) sourceArg = arg.slice(9);
    else if (arg.startsWith('--home=')) ctx.home = arg.slice(7);
    else if (arg.startsWith('--project=')) projectArg = arg.slice(10);
    else if (arg === '--opt-in') optIn = true;
    else {
      warn('method_render: unknown argument ' + arg);
      return 2;
    }
  }
  if (mode === null || !MODES.has(mode)) {
    warn('method_render: --mode must be install, check, dry-run or uninstall');
    return 2;
  }
  /** @type {string | null} */
  let project = null;
  if (projectArg !== null) {
    project = pyAbsolute(projectArg, ctx);
    if (!projectArg || !isDir(project)) {
      warn('method_render: --project must name an existing directory');
      return 2;
    }
    const refused = projectRefusal(project, ctx);
    if (refused) {
      warn(refused);
      return 2;
    }
  }
  const st = { status: 0 };
  if (mode === 'uninstall' && project !== null) {
    for (const file of withoutAliases(projectCandidates(project, platform), platform)) {
      // Gone already when two paths lead to one file.
      if (!lexists(file) || linkedInto(file, retiredRoots(ctx, project), platform)) continue;
      remove(file, ctx, [projectClaude(project, platform)]);
      say('REMOVED ' + file);
    }
  }
  if (mode === 'uninstall') {
    for (const file of withoutAliases(candidateFiles(ctx), platform)) {
      if (ours(file) && !linkedInto(file, retiredRoots(ctx), platform)) {
        remove(file, ctx);
        say('REMOVED ' + file);
      }
    }
    const record = movesFile(ctx);
    if (lexists(record)) {
      fs.unlinkSync(record);
      say('REMOVED ' + record);
    }
    return st.status;
  }
  if (!optIn && !candidateFiles(ctx).some((p) => ours(p))) {
    // Off by default until the plugin cutover (#63, #64): with the plugin enabled, every agent and
    // skill would appear twice, and the plugin's still-running hooks refuse the bare-named
    // agents. Once installed by opt-in, later runs keep the files current; uninstall removes them.
    say('METHOD  not installed (opt-in: ' + (ctx.env.MHW_CMD || './mhw') + ' install --method; '
      + 'off by default until the plugin cutover, #63 #64)');
    return 0;
  }
  if (!stamp || !stampShape(stamp)) {
    warn('method_render: --stamp must be \'release: R; commit: C\' as install.sh derives it');
    return 2;
  }
  const shown = sourceArg === null ? DEFAULT_SOURCE : pyPath(sourceArg, platform);
  const source = sourceArg === null ? DEFAULT_SOURCE : path.resolve(ctx.cwd, sourceArg);
  /** @type {Run} */
  const r = { mode, stamp, say, warn, platform, shared: new Map(), dead: new Set() };
  /** @type {Target[]} */
  let wanted;
  /** @type {Target[]} */
  let projectWanted = [];
  const counts = { agents: 0, skills: 0, typed: 0 };
  const projectCounts = { agents: 0, skills: 0 };
  try {
    const src = load(source, shown, platform);
    Object.assign(counts, { agents: src.agents.size, skills: src.skills.size, typed: [...src.skills.values()].filter((s) => s.typed).length });
    if (project !== null) {
      // Loaded before anything is written, so a bad project source writes nothing at either level.
      const psrc = load(join(platform, project, ...PROJECT_PREFIX.slice(0, -1).split('/')), PROJECT_PREFIX.slice(0, -1), platform,
        { prefix: PROJECT_PREFIX, external: src.skills, project: true });
      Object.assign(projectCounts, { agents: psrc.agents.size, skills: psrc.skills.size });
      projectWanted = projectTargets(psrc, src.skills, stamp, project, platform);
    }
    wanted = targets(src, loadDocuments(source, platform), stamp, ctx);
  } catch (e) {
    if (!(e instanceof SourceError)) throw e;
    warn('REFUSE  the working method: ' + e.message + '; nothing of it was written');
    return 2;
  }
  if (project !== null) {
    const out = escapes(project, projectWanted.map((t) => t[0]));
    if (out !== null) {
      warn('REFUSE  ' + out + ': resolves outside the project ' + project + '; nothing of it was written');
      return 2;
    }
  }
  // The order a moved agent needs (#576): the project copies are in place, and the project's own stale
  // files gone, before any user-level copy is removed. A refused project file holds every user-level removal.
  let holdRemovals = false;
  if (project !== null) {
    const pst = { status: 0 };
    r.shared = linkedToAnother(projectWanted, projectCandidates(project, platform), platform);
    for (const t of projectWanted) processTarget(pst, r, t);
    const pkeep = new Set(projectWanted.map((t) => key(t[0], platform)));
    const pkept = new Set(projectWanted.map((t) => real(t[0])));
    const why = ' (no longer in ' + PROJECT_PREFIX + ')';
    for (const file of withoutAliases(projectCandidates(project, platform), platform)) {
      if (!lexists(file) || pkeep.has(key(file, platform)) || pkept.has(real(file)) || linkedInto(file, retiredRoots(ctx, project), platform)) continue;
      if (mode === 'check') {
        say('STALE   ' + file + ': rendered by an earlier project source; install removes it');
        pst.status = Math.max(pst.status, 1);
      } else if (mode === 'dry-run') {
        say('WOULD REMOVE ' + file + why);
      } else {
        remove(file, ctx, [projectClaude(project, platform)]);
        say('REMOVED ' + file + why);
      }
    }
    holdRemovals = pst.status >= 3;
    st.status = Math.max(st.status, pst.status);
  }
  // The order a moved name needs (#577): its project copy is in place before its user copy goes. A project
  // copy counts when this run renders it, or when a recorded project still carries it as the project target's.
  const rendered = new Set(projectWanted.map((t) => key(t[0], platform)));
  /** @param {string} f */
  const projectCopy = (f) => rendered.has(key(f, platform)) || (lexists(f) && ours(f, PROJECT_TAG));
  const movesBefore = readMoves(ctx);
  const moves = movesBefore.filter((pr) => pr !== project);
  if (project !== null && projectWanted.some((t) => MOVED_TO_PROJECT.has(renderedName(t[0], platform)))) moves.push(project);
  /** @param {string} file */
  const placed = (file) => {
    const m = movedOf(file, ctx);
    return m === null || moves.some((pr) => projectCopy(m.counterpart(pr)));
  };
  r.shared = linkedToAnother(wanted, candidateFiles(ctx), platform);
  const blocked = blockedRenames(wanted, candidateFiles(ctx), r.shared, platform);
  for (const t of wanted) processTarget(st, r, t, blocked.get(t[0]));
  const heldNames = new Set(blocked.values());
  const keep = new Set(wanted.map((t) => key(t[0], platform)));
  // By real path too: a link can lead from a name mhw no longer carries to a file this run keeps.
  const found = candidateFiles(ctx);
  const unplaced = found.filter((f) => ours(f) && !placed(f));
  const kept = new Set([...wanted.map((t) => t[0]), ...heldNames, ...unplaced].map(real));
  const written = writtenDigests(ctx.env);
  // A held copy is named even when its own directory is the link.
  for (const file of new Set([...withoutAliases(found, platform), ...unplaced])) {
    if (keep.has(key(file, platform)) || !ours(file) || linkedInto(file, retiredRoots(ctx), platform)) continue;
    if (holdRemovals && mode !== 'check' && mode !== 'dry-run') {
      say('HELD    ' + file + ': a project file was refused, so this user-level copy stays until the project copy is in place');
      continue;
    }
    if (!placed(file)) {
      const m = /** @type {{ name: string }} */ (movedOf(file, ctx));
      say('HELD    ' + file + ': ' + m.name + ' moved to project level (mhw#' + MOVED_TO_PROJECT.get(m.name) + ') and no recorded '
        + 'project carries its copy yet; this user-level copy stays until ' + (ctx.env.MHW_CMD || './mhw')
        + ' install --project=<dir> renders it there');
      continue;
    }
    const renamed = renameOf(file, platform);
    if (heldNames.has(file)) {
      say('HELD    ' + file + ': the ' + renamed?.kind + ' is now ' + renamed?.now + ', a name something of yours holds, so this copy stays until that name is free');
      continue;
    }
    if (kept.has(real(file))) continue;
    const bak = editedCopy(file, written, platform);
    const copied = bak === null ? '' : '; mhw has no record that it wrote this text, so install will keep a copy in ' + bak;
    if (mode === 'check') {
      say('STALE   ' + file + ': rendered by an earlier method; install removes it' + copied);
      st.status = Math.max(st.status, 1);
    } else if (mode === 'dry-run') {
      say('WOULD REMOVE ' + file + ' (no longer in method/)' + copied);
    } else {
      if (bak !== null) {
        journaled('backup', bak, () => privateCopy(file, bak, { platform, env: ctx.env }), { env: ctx.env });
        say('LEFT    ' + bak + ': the text of ' + file + ', which mhw has no record of writing; the ' + renamed?.kind + ' is now ' + renamed?.now + ', so move what is yours to ' + (renamed?.kind === 'agent' ? 'an agent' : 'a skill') + ' of your own');
      }
      remove(file, ctx);
      say('REMOVED ' + file + ' (no longer in method/)');
    }
  }
  if (mode === 'install') {
    const live = moves.filter((pr) => pr === project || projectCandidates(pr, platform).some((f) => MOVED_TO_PROJECT.has(renderedName(f, platform))));
    if (JSON.stringify(live) !== JSON.stringify(movesBefore)) writeMoves(ctx, live, say);
  }
  const scripts = wanted.filter((t) => scriptName(basename(t[0], platform))).length;
  const carried = scripts === 1 ? ', with 1 script' : ', with ' + scripts + ' scripts';
  say('METHOD  installed: ' + counts.agents + ' agents, ' + counts.skills + ' skills (' + counts.typed + ' typed by the user as /<name>) from method/ into '
    + 'Claude Code; the documents its rites name in ' + homes(ctx).scripts
    + (scripts ? carried : ' (no scripts: the rites run mhw commands)'));
  if (project !== null) {
    say('PROJECT installed: ' + projectCounts.agents + ' agents, ' + projectCounts.skills + ' skills from ' + PROJECT_PREFIX + ' into '
      + project + ' (.claude)');
  }
  return st.status;
}

/** `release: [^;"\\]+; commit: [^;"\\\s]+` fullmatch (\s: Python's whitespace). @param {string} stamp */
function stampShape(stamp) {
  const m = /^release: ([^;"\\]+); commit: ([^;"\\]+)$/.exec(stamp);
  return m !== null && Array.from(m[2]).every(notWs);
}

/** @param {string} p */
const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
/** Is r the directory d or under it, by real path. @param {string} d @param {string} r */
const within = (d, r) => {
  const rel = path.relative(d, r);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

// Moved to project level (#577): an agent or skill that left method/ for one consuming project's own
// .mhw/method/. Its user-level copy is the only copy until that project's copy is rendered, so a run removes
// it only when a project recorded in project-moves.json (or this run's --project) carries the counterpart
// file; otherwise it is HELD. A full uninstall removes it and the record.
export const MOVED_TO_PROJECT = new Map([
  ['content-writer', 577], ['content-reviewer', 577], ['published-voice', 577], ['content-publishing', 577],
  ['positioning-sync', 577], ['funnel-review', 577],
]);

/** The record of projects that carry a moved name, beside the documents directory. @param {Ctx} ctx */
const movesFile = (ctx) => join(ctx.platform, parentOf(homes(ctx).scripts, ctx.platform), 'project-moves.json');

/** The recorded projects; an absent or unreadable record names none. @param {Ctx} ctx @returns {string[]} */
function readMoves(ctx) {
  try {
    const doc = /** @type {unknown} */ (JSON.parse(readText(movesFile(ctx))));
    const list = isDict(doc) ? /** @type {Record<string, unknown>} */ (doc).projects : null;
    return Array.isArray(list) ? list.filter((e) => typeof e === 'string').map(String) : [];
  } catch {
    return [];
  }
}

/** @param {Ctx} ctx @param {string[]} projects @param {(s: string) => void} say */
function writeMoves(ctx, projects, say) {
  const file = movesFile(ctx);
  if (!projects.length) {
    if (lexists(file)) journaled('remove', file, () => fs.unlinkSync(file), { env: ctx.env });
    say('MOVES   ' + file + ': no project carries a moved agent or skill');
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.new.' + process.pid;
  journaled('write', file, () => {
    writeText(tmp, JSON.stringify({ projects }, null, 2) + '\n', ctx.platform);
    fs.renameSync(tmp, file);
  }, { env: ctx.env });
  say('MOVES   ' + file + ': ' + projects.length + ' project(s) carry a moved agent or skill');
}

/**
 * The agent or skill name a rendered file carries: the directory of a SKILL.md, else the file name without
 * its extension.
 * @param {string} file @param {string} platform
 */
function renderedName(file, platform) {
  const base = basename(file, platform);
  return base === 'SKILL.md' ? basename(parentOf(file, platform), platform) : base.replace(/\.md$/, '');
}

/**
 * The moved name a user-level file renders, and its counterpart path inside a project, or null.
 * @param {string} file @param {Ctx} ctx @returns {{ name: string, counterpart: (project: string) => string } | null}
 */
export function movedOf(file, ctx) {
  const { platform } = ctx;
  const sep = sepOf(platform);
  const h = homes(ctx);
  const name = renderedName(file, platform);
  if (!MOVED_TO_PROJECT.has(name)) return null;
  const root = h.claude.endsWith(sep) ? h.claude : h.claude + sep;
  if (!file.startsWith(root)) return null;
  const rel = file.slice(root.length);
  return { name, counterpart: (project) => join(platform, projectClaude(project, platform), rel) };
}

/**
 * The first path whose nearest existing part (itself or an ancestor) resolves outside the project, or null.
 * @param {string} project @param {string[]} paths
 */
function escapes(project, paths) {
  const rp = real(project);
  for (const p of paths) {
    let q = path.resolve(p);
    while (!lexists(q) && path.dirname(q) !== q) q = path.dirname(q);
    if (!within(rp, real(q))) return p;
  }
  return null;
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  process.exitCode = run(process.argv.slice(2));
}
