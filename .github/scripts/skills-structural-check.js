// skills-structural-check (#553, slice (b) of #531): the CI half of the owner's ruling D1 on #531
// (https://github.com/tedeuxx/mhw/issues/531#issuecomment-7050884946): CI keeps a structural, deterministic
// eval of the method's skills that blocks; the model-graded eval runs locally before the release candidate
// (slice (c)). It calls no model and opens no network connection: it reads method/ and docs/adr/ from the
// checkout and renders the method in memory, writing nothing.
//
// What it proves, in three arms, over the rendered sources (method/skills/*/SKILL.md, method/commands/*.md and
// method/agents/*.md):
//   1. front-matter: every source loads through the renderer's own parser (src/render/method.js load()): the
//      front matter parses, carries only its kind's fields, names itself after its file, declares a
//      description, an agent declares its tools, and every skill an agent preloads exists.
//   2. references: every relative Markdown link outside a code span or fence, inline (a title after the target
//      is allowed) or a reference definition, names a file that exists inside the repository root, resolved
//      from the source file in this checkout (a target that resolves outside the root is refused); and every
//      backticked `/name` names a method skill or command (an agent's name is not one). A target or name that
//      does not resolve must be declared in .github/skills-structural-allowance.json with its reason; an
//      entry that no longer matches an unresolved reference is stale, a duplicate entry is refused, and both
//      are red.
//   3. renders: the render, built in memory for a throwaway home, carries every source into each of its
//      carriers (skills 3, commands 4, agents 3), each with the provenance stamp naming its source, the
//      source's name and description, and the source body: unchanged for a skill and an agent, and for a
//      command with its harness token substituted per carrier and, in Codex and Kiro, after the owner-typed
//      preface; an agent's preload list intact. And every column-0 merge-authority projection block in a
//      source equals the projection of the contract in the merge-authority skill.
//
// What it does NOT prove, and its name claims no more: that a skill triggers when it should, that it helps,
// or that an agent follows it (that is the model-graded eval, run locally and informative, D1). A link
// resolves by existence in this checkout, not by meaning and not from an installed carrier: a link that
// lands on the wrong file passes, and a relative link resolves nowhere once installed. A link target that
// itself contains a parenthesis or a space is not read. A declared /name is exempt in every source, not only
// in the one that motivated it. Which sources must carry a projection block is test/check's subject, not
// this check's. Repository paths named in backticks are not checked, because the method is project-agnostic
// and names a consumer's paths. Only the bare backticked `/name` form is read. method/README.md and
// method/scripts/ are not rendered sources.
//
// Usage: node .github/scripts/skills-structural-check.js [--root=DIR] [--allowance=FILE]. Exit 0 clean,
// 1 findings, 2 usage or an unreadable allowance. node: modules and this repository's own src/ only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, loadDocuments, targets, homes, SourceError, SCRIPTS_TOKEN, HARNESS_TOKEN } from '../../src/render/method.js';
import { parseContract, projection, projectionBlock, PROJECTION_BEGIN } from '../../src/lib/merge-authority.js';
import { parseToml } from '../../src/lib/toml.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ALLOWANCE = path.join('.github', 'skills-structural-allowance.json');
export const NAME = 'skills-structural-check';
// The one-line statement of scope every run prints, so a green is never read as more than it is.
export const SCOPE = 'proves structure only (front matter loads, references resolve, renders carry the source); '
  + 'it does not prove that a skill triggers, helps or is followed';
const STAMP = 'release: skills-structural-check; commit: none';
const CARRIERS = { skills: 3, commands: 4, agents: 3 };

/** @typedef {{ file: string, target: string, reason: string }} LinkEntry */
/** @typedef {{ name: string, reason: string }} NameEntry */
/** @typedef {{ links: LinkEntry[], names: NameEntry[] }} Allowance */
/** @typedef {{ kind: 'skills' | 'commands' | 'agents', name: string, rel: string, file: string }} Source */

/** Text with universal newlines. @param {string} file */
const readText = (file) => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
/** @param {string} p */
const posix = (p) => p.split(path.sep).join('/');
/** @param {string} s */
const lstripNl = (s) => s.replace(/^\n+/, '');

/**
 * The rendered sources under root/method, sorted.
 * @param {string} root @returns {Source[]}
 */
export function sources(root) {
  const method = path.join(root, 'method');
  /** @type {Source[]} */
  const out = [];
  /** @param {string} dir */
  const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);
  for (const d of list(path.join(method, 'skills'))) {
    const file = path.join(method, 'skills', d, 'SKILL.md');
    if (fs.existsSync(file)) out.push({ kind: 'skills', name: d, rel: 'method/skills/' + d + '/SKILL.md', file });
  }
  for (const kind of /** @type {const} */ (['commands', 'agents'])) {
    for (const f of list(path.join(method, kind))) {
      if (f.endsWith('.md')) out.push({ kind, name: f.slice(0, -3), rel: 'method/' + kind + '/' + f, file: path.join(method, kind, f) });
    }
  }
  return out;
}

/** The body after the closing front-matter line, read independently of the renderer; null without one. @param {string} text */
export function rawBody(text) {
  const lines = text.split('\n');
  if (lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  return end < 0 ? null : lines.slice(end + 1).join('\n');
}

/**
 * The text with fenced blocks blanked (a run of three or more backticks or tildes, closed by a run of the
 * same character at least as long), line count kept.
 * @param {string} text
 * @returns {string}
 */
export function withoutFences(text) {
  /** @type {string | null} */
  let fence = null;
  return text.split('\n').map((line) => {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence === null) {
      if (m) {
        fence = m[1];
        return '';
      }
      return line;
    }
    if (m && m[1][0] === fence[0] && m[1].length >= fence.length && /^\s*[`~]+\s*$/.test(line)) fence = null;
    return '';
  }).join('\n');
}

/** A line with its inline code spans removed. @param {string} line */
export const withoutCodeSpans = (line) => line.replace(/(`+)(?:(?!\1)[\s\S])+?\1/g, '');

/**
 * The relative link targets of a text outside fences and code spans: [line, target].
 * @param {string} text @returns {Array<[number, string]>}
 */
export function relativeLinks(text) {
  /** @type {Array<[number, string]>} */
  const out = [];
  withoutFences(text).split('\n').forEach((line, i) => {
    const plain = withoutCodeSpans(line);
    // Inline, with an optional "title" or 'title' after the target; and a reference definition, [label]: target.
    const inline = [...plain.matchAll(/\]\(\s*([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)].map((m) => m[1]);
    const definition = /^ {0,3}\[[^\]]+\]:\s+(\S+)/.exec(plain);
    for (const target of definition ? [...inline, definition[1]] : inline) {
      if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target) || target.startsWith('#') || target.startsWith('<')) continue;
      out.push([i + 1, target]);
    }
  });
  return out;
}

/** The backticked `/name` references of a text outside fences: [line, name]. @param {string} text @returns {Array<[number, string]>} */
export function slashNames(text) {
  /** @type {Array<[number, string]>} */
  const out = [];
  withoutFences(text).split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/`\/([a-z][a-z0-9-]*)`/g)) out.push([i + 1, m[1]]);
  });
  return out;
}

/**
 * The allowance file, validated.
 * @param {string} file @returns {Allowance}
 */
export function readAllowance(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ok = data && Array.isArray(data.links) && Array.isArray(data.names)
    && data.links.every((/** @type {any} */ e) => e && typeof e.file === 'string' && typeof e.target === 'string' && typeof e.reason === 'string' && e.reason.trim())
    && data.names.every((/** @type {any} */ e) => e && typeof e.name === 'string' && typeof e.reason === 'string' && e.reason.trim());
  if (!ok) throw new Error('links and names must be lists of entries, each with a non-empty reason');
  return { links: data.links, names: data.names };
}

/** Arm 1. @param {string} root @returns {string[]} */
export function frontMatterFindings(root) {
  try {
    load(path.join(root, 'method'), 'method', process.platform);
    return [];
  } catch (e) {
    if (e instanceof SourceError) return ['front-matter: ' + e.message];
    throw e;
  }
}

/** Arm 2. @param {string} root @param {Allowance} allowance @returns {string[]} */
export function referenceFindings(root, allowance) {
  const all = sources(root);
  const known = new Set(all.filter((s) => s.kind !== 'agents').map((s) => s.name));
  /** @type {string[]} */
  const found = [];
  /** @type {Set<string>} */
  const unresolvedLinks = new Set();
  /** @type {Set<string>} */
  const unresolvedNames = new Set();
  const declaredLinks = new Set(allowance.links.map((e) => e.file + '\n' + e.target));
  const declaredNames = new Set(allowance.names.map((e) => e.name));
  if (declaredLinks.size !== allowance.links.length || declaredNames.size !== allowance.names.length) {
    found.push('references: the allowance declares an entry twice');
  }
  for (const s of all) {
    const text = readText(s.file);
    for (const [line, target] of relativeLinks(text)) {
      let clean = target.split('#')[0];
      try {
        clean = decodeURI(clean);
      } catch {
        // a malformed escape is checked as written
      }
      const abs = path.resolve(path.dirname(s.file), clean);
      const inRoot = path.relative(path.resolve(root), abs);
      if (inRoot === '..' || inRoot.startsWith('..' + path.sep) || path.isAbsolute(inRoot)) {
        // Never exempt: the runner's file system outside the checkout is not the method's to name.
        found.push('references: ' + s.rel + ':' + line + ': the link ' + target + ' resolves outside the repository');
        continue;
      }
      if (clean && fs.existsSync(abs)) continue;
      unresolvedLinks.add(s.rel + '\n' + target);
      if (!declaredLinks.has(s.rel + '\n' + target)) found.push('references: ' + s.rel + ':' + line + ': the link ' + target + ' names no file');
    }
    for (const [line, name] of slashNames(text)) {
      if (known.has(name)) continue;
      unresolvedNames.add(name);
      if (!declaredNames.has(name)) found.push('references: ' + s.rel + ':' + line + ': /' + name + ' names no method skill or command');
    }
  }
  for (const e of allowance.links) {
    if (!unresolvedLinks.has(e.file + '\n' + e.target)) found.push('references: stale allowance entry: ' + e.file + ' -> ' + e.target);
  }
  for (const e of allowance.names) {
    if (!unresolvedNames.has(e.name)) found.push('references: stale allowance entry: /' + e.name);
  }
  return found;
}

/** The value of a `key: <JSON string>` line of a rendered front matter, or null. @param {string} text @param {string} key */
function frontValue(text, key) {
  const end = text.indexOf('\n---\n', 4);
  const head = end < 0 ? text : text.slice(0, end);
  const line = head.split('\n').find((l) => l.startsWith(key + ': '));
  if (!line) return null;
  try {
    return JSON.parse(line.slice(key.length + 2));
  } catch {
    return line.slice(key.length + 2);
  }
}

/**
 * Arm 3.
 * @param {string} root
 * @param {typeof targets} [render] the renderer's target builder (a test passes a corrupted one to calibrate)
 * @returns {string[]}
 */
export function renderFindings(root, render = targets) {
  const method = path.join(root, 'method');
  const platform = process.platform;
  const ctx = { env: {}, platform, cwd: root, home: path.join(path.resolve(root), '.skills-structural-check-home'), skip: [] };
  /** @type {string[]} */
  const found = [];
  let src;
  try {
    src = load(method, 'method', platform);
  } catch (e) {
    if (e instanceof SourceError) return ['renders: not rendered, the source does not load (see front-matter)'];
    throw e;
  }
  const scripts = homes(ctx).scripts;
  /** @type {Map<string, Array<[string, string]>>} */
  const bySource = new Map();
  try {
    for (const [file, text] of render(src, loadDocuments(method, platform), STAMP, ctx)) {
      const m = /source: (method\/[^;]+);/.exec(text);
      if (!m) {
        found.push('renders: ' + posix(path.relative(ctx.home, file)) + ' carries no provenance stamp naming its source');
        continue;
      }
      const list = bySource.get(m[1]) ?? [];
      list.push([posix(path.relative(ctx.home, file)), text]);
      bySource.set(m[1], list);
    }
  } catch (e) {
    if (e instanceof SourceError) return ['renders: the render stops: ' + e.message];
    throw e;
  }
  for (const s of sources(root)) {
    const raw = readText(s.file);
    const body = rawBody(raw);
    if (body === null) continue;
    const expected = body.replaceAll(SCRIPTS_TOKEN, scripts);
    const rendered = bySource.get(s.rel) ?? [];
    if (rendered.length !== CARRIERS[s.kind]) {
      found.push('renders: ' + s.rel + ' has ' + rendered.length + ' rendered files; expected ' + CARRIERS[s.kind]);
    }
    const description = s.kind === 'skills' ? src.skills.get(s.name)?.description
      : s.kind === 'commands' ? src.commands.get(s.name)?.description : src.agents.get(s.name)?.description;
    for (const [rel, text] of rendered) {
      const bad = (/** @type {string} */ what) => found.push('renders: ' + rel + ' (from ' + s.rel + '): ' + what);
      if (rel.endsWith('.json')) {
        const doc = JSON.parse(text);
        const agent = /** @type {NonNullable<ReturnType<typeof src.agents.get>>} */ (src.agents.get(s.name));
        if (doc.name !== s.name) bad('the name differs');
        if (doc.description !== description) bad('the description differs');
        const prompt = String(doc.prompt);
        const at = prompt.indexOf('-->\n\n');
        if (at < 0 || prompt.slice(at + 5) !== lstripNl(expected)) bad('the prompt is not the source body');
        const resources = Array.isArray(doc.resources) ? doc.resources : [];
        if (resources.length !== agent.skills.length || !agent.skills.every((k, i) => String(resources[i]).endsWith('/' + k + '/SKILL.md'))) {
          bad('the preloaded skills differ');
        }
      } else if (rel.endsWith('.toml')) {
        const doc = /** @type {Record<string, unknown>} */ (parseToml(text, rel));
        if (doc.description !== description) bad('the description differs');
        if (!String(doc.developer_instructions).endsWith('\n---\n' + expected)) bad('the instructions do not end with the source body');
      } else if (rel.endsWith('openai.yaml')) {
        if (!/^ {2}allow_implicit_invocation: false$/m.test(text)) bad('implicit invocation is not off');
      } else {
        const out = rawBody(text);
        if (out === null) {
          bad('no front matter');
          continue;
        }
        const desc = /** @type {string} */ (frontValue(text, 'description'));
        if (s.kind === 'commands') {
          const harness = rel.startsWith('.claude/') ? 'claude-code' : rel.startsWith('.agents/') ? 'codex' : 'kiro';
          const own = expected.replaceAll(HARNESS_TOKEN, harness);
          if (harness === 'claude-code' ? out !== own : !out.endsWith(lstripNl(own))) bad('the body is not the source body');
          if (harness === 'claude-code' ? desc !== description : !String(desc).endsWith(String(description))) bad('the description differs');
        } else if (s.kind === 'skills') {
          if (out !== expected) bad('the body is not the source body');
          if (frontValue(text, 'name') !== s.name) bad('the name differs');
          if (desc !== description) bad('the description differs');
        } else {
          const agent = /** @type {NonNullable<ReturnType<typeof src.agents.get>>} */ (src.agents.get(s.name));
          if (out !== expected) bad('the body is not the source body');
          if (desc !== description) bad('the description differs');
          const head = text.slice(0, text.length - out.length);
          const listed = [...head.matchAll(/^ {2}- (\S+)$/gm)].map((x) => x[1]);
          if (listed.join(',') !== agent.skills.join(',')) bad('the preloaded skills differ');
        }
      }
    }
  }
  // The committed operational copies of the merge-authority contract (#195) are a render too.
  const contractFile = path.join(method, 'skills', 'merge-authority', 'SKILL.md');
  if (!fs.existsSync(contractFile)) {
    found.push('renders: method/skills/merge-authority/SKILL.md is missing, so no projection block can be checked');
    return found;
  }
  let expectedBlock;
  try {
    expectedBlock = projection(parseContract(readText(contractFile), 'method/skills/merge-authority/SKILL.md'));
  } catch (e) {
    return [...found, 'renders: the merge-authority contract does not parse: ' + /** @type {Error} */ (e).message];
  }
  let blocks = 0;
  for (const s of sources(root)) {
    const text = readText(s.file);
    // Every block that starts at column 0; the contract skill names the marker in prose, inside a code span.
    const lines = text.split('\n');
    let offset = 0;
    for (const line of lines) {
      if (line.startsWith(PROJECTION_BEGIN)) {
        blocks++;
        if (projectionBlock(text.slice(offset)) !== expectedBlock) {
          found.push('renders: ' + s.rel + ': the merge-authority projection block differs from the contract');
        }
      }
      offset += line.length + 1;
    }
  }
  // Zero blocks would make this half check nothing; which sources must carry one is test/check's subject.
  if (!blocks) found.push('renders: no source carries a merge-authority projection block');
  return found;
}

/** @param {string[]} argv */
export function main(argv) {
  let root = ROOT;
  /** @type {string | null} */
  let allowanceFile = null;
  for (const a of argv) {
    if (a.startsWith('--root=')) root = path.resolve(a.slice(7));
    else if (a.startsWith('--allowance=')) allowanceFile = path.resolve(a.slice(12));
    else {
      process.stderr.write(NAME + ': usage: node .github/scripts/skills-structural-check.js [--root=DIR] [--allowance=FILE]\n');
      return 2;
    }
  }
  /** @type {Allowance} */
  let allowance;
  try {
    allowance = readAllowance(allowanceFile ?? path.join(root, ALLOWANCE));
  } catch (e) {
    process.stderr.write(NAME + ': the allowance cannot be read: ' + /** @type {Error} */ (e).message + '\n');
    return 2;
  }
  if (!sources(root).length) {
    process.stderr.write(NAME + ': no method source under ' + root + '\n');
    return 2;
  }
  const arms = /** @type {Array<[string, string[]]>} */ ([
    ['front-matter', frontMatterFindings(root)],
    ['references', referenceFindings(root, allowance)],
    ['renders', renderFindings(root)],
  ]);
  const all = sources(root);
  /** @param {string} k */
  const n = (k) => all.filter((s) => s.kind === k).length;
  process.stdout.write('read  ' + n('skills') + ' skills, ' + n('commands') + ' commands, ' + n('agents') + ' agents\n');
  let failures = 0;
  for (const [arm, found] of arms) {
    for (const f of found) process.stdout.write('FAIL  ' + f + '\n');
    if (!found.length) process.stdout.write('ok    ' + arm + '\n');
    failures += found.length;
  }
  process.stdout.write(NAME + ': ' + (failures ? failures + ' finding(s)' : 'PASS') + '; ' + SCOPE + '\n');
  return failures ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
