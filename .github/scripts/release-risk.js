#!/usr/bin/env node
// The release candidate's risk rule, computed (Issue #699; the harness-engineer lens advisory on PR #707,
// https://github.com/tedeuxx/phw/pull/707#issuecomment-7871528998). The `github` method skill states the rule as
// a `release-risk-rule` block: high-risk labels, high-risk paths per class, and `load-closure-of`, the roots
// whose import closure is high risk too. This script applies that block to a release candidate so the
// closure is computed by a named script, never by hand, and it FAILS SAFE: whatever it cannot read or
// compute makes the candidate high risk, which only means that the `release-candidate` hold applies: the merge
// waits for the owner's cited go, or for the gate's own decision in a repository that `gate-decides` names.
//
//   node .github/scripts/release-risk.js --label=<name> [--label=<name> ...] [--base=REF] [--head=REF]
//
//   --label   each label of the release candidate's pull request, as the forge reads them (github, *The
//             reads and posts of the merge rules*). No --label at all is an unread label set: high.
//   --base    the trunk ref (default origin/main); --head the integration ref (default origin/rc/next).
//
// Everything is read from git, never from the working tree: the rule block from the BASE (so a candidate
// cannot loosen the rule it is judged by), the changed paths from the merge base to the head with renames
// off, and every file of the closure at the HEAD. The closure follows each relative specifier of an
// `import … from`, `export … from`, a side-effect `import '…'` and a literal `import('…')` (a JSDoc type
// import counts too: over-inclusion is the safe direction). It cannot compute, so the candidate is high:
// a root that names nothing at the head, a directory root with no .js file, a file it cannot read, a
// relative specifier that resolves to no file at the head, and a dynamic `import(` whose argument is not
// a string literal. The rule file is `method/skills/github/SKILL.md`; its former path is read only when
// the base holds no file at the current one. A base that holds both, or neither, is high, and a rule file
// whose block does not parse is high too: neither ever falls back to the other path. Bare specifiers (`node:…`, packages) are outside the closure.
//
// Output: line 1 is `release-risk: low` or `release-risk: high`; the lines after it are the reasons (each
// matched label and path, or what could not be computed). Exit 0 when low, 1 when high, 2 on a usage error
// (line 1 still says high). node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTool } from '../../src/lib/gh.js';
import { runAbsolute } from '../../src/lib/run.js';

export const RULE_FILE = 'method/skills/github/SKILL.md';
// The skill's former path. A trunk from before the rename carries the rule only here.
export const FORMER_RULE_FILE = 'method/skills/scm/SKILL.md';
const BLOCK = /^```release-risk-rule\n([\s\S]*?)\n```$/gm;
const REF = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/** A reason the candidate is high, or a failure to compute it. */
export class Unsafe extends Error {}

/**
 * git in dir, run by the absolute path resolved once from PATH (src/lib/gh.js, as review-status.js does),
 * never by a bare name the spawn would look up; with no shell. The exit status, stdout and the error.
 * A git missing from PATH throws Unsafe, so the candidate is high.
 * @param {string} dir @param {string[]} args
 */
function gitRun(dir, args) {
  const exe = resolveTool('git', process.env, process.platform);
  if (!exe) throw new Unsafe('git was not found on PATH');
  return runAbsolute(exe, ['-C', dir, ...args], { env: process.env, maxBuffer: 64 * 1024 * 1024 });
}

/** git in dir, stdout as text; a failure throws Unsafe. @param {string} dir @param {string[]} args */
function git(dir, args) {
  const r = gitRun(dir, args);
  if (r.code !== 0) throw new Unsafe('git ' + args.join(' ') + ' failed: ' + String(r.stderr || r.error || '').trim().split('\n')[0]);
  return r.stdout;
}

/**
 * The rule block of a SKILL.md text: exactly one, well formed.
 * @param {string} text @returns {{ labels: string[], paths: Record<string, string[]>, closure: string[] }}
 */
export function parseRule(text) {
  const blocks = [...text.replaceAll('\r\n', '\n').matchAll(BLOCK)];
  if (blocks.length !== 1) throw new Unsafe('the rule file carries ' + blocks.length + ' release-risk-rule blocks, not one');
  /** @type {any} */
  let rule;
  try {
    rule = JSON.parse(blocks[0][1]);
  } catch {
    throw new Unsafe('the release-risk-rule block is not JSON');
  }
  const strings = (/** @type {unknown} */ v) => Array.isArray(v) && v.every((s) => typeof s === 'string' && s.length > 0);
  const paths = rule?.['high-risk-paths'];
  if (rule?.rule !== 'release-risk' || !strings(rule['high-risk-labels']) || !strings(rule['load-closure-of'])
    || !rule['load-closure-of'].length || typeof paths !== 'object' || paths === null || Array.isArray(paths)
    || !Object.values(paths).every(strings)) {
    throw new Unsafe('the release-risk-rule block is not in the form the github skill states');
  }
  return { labels: rule['high-risk-labels'], paths, closure: rule['load-closure-of'] };
}

/**
 * The one rule file among the paths a base holds: the current path, or the former one when it is the only one.
 * @param {string[]} held
 */
export function ruleFile(held) {
  const found = [RULE_FILE, FORMER_RULE_FILE].filter((f) => held.includes(f));
  if (found.length !== 1) throw new Unsafe(found.length ? 'the base holds the rule at both ' + found.join(' and ') : 'the base holds no ' + RULE_FILE);
  return found[0];
}

/** An entry matches a path: ending in / it matches the paths under it, otherwise that one path. @param {string} e @param {string} p */
export const matches = (e, p) => (e.endsWith('/') ? p.startsWith(e) : p === e);

/**
 * The relative specifiers a module text names; Unsafe when a dynamic import's argument is not a literal.
 * @param {string} text @param {string} file
 */
export function specifiers(text, file) {
  /** @type {string[]} */
  const out = [];
  for (const m of text.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"\n]+)\1/g)) out.push(m[2]);
  for (const m of text.matchAll(/\bimport\s*(['"])([^'"\n]+)\1/g)) out.push(m[2]);
  for (const m of text.matchAll(/\bimport\s*\(\s*([^)\s]?)/g)) {
    const rest = text.slice(/** @type {number} */ (m.index) + m[0].length - m[1].length);
    const lit = /^(['"])([^'"\n]+)\1\s*\)/.exec(rest);
    if (!lit) throw new Unsafe(file + ': a dynamic import whose argument is not a string literal');
    out.push(lit[2]);
  }
  return out.filter((s) => s.startsWith('./') || s.startsWith('../'));
}

/**
 * The import closure of the roots at a ref: every file reached, relative to the repository root.
 * @param {(rel: string) => string | null} readAt the file's text at the ref, or null when it names nothing
 * @param {(dir: string) => string[]} listAt every file under a directory at the ref
 * @param {string[]} roots
 * @returns {Set<string>}
 */
export function closure(readAt, listAt, roots) {
  /** @type {string[]} */
  const stack = [];
  for (const root of roots) {
    if (root.endsWith('/')) {
      const js = listAt(root.slice(0, -1)).filter((f) => f.endsWith('.js'));
      if (!js.length) throw new Unsafe('the closure root ' + root + ' holds no .js file at the head');
      stack.push(...js);
    } else {
      stack.push(root);
    }
  }
  const seen = new Set();
  while (stack.length) {
    const f = /** @type {string} */ (stack.pop());
    if (seen.has(f)) continue;
    const text = readAt(f);
    if (text === null) throw new Unsafe('the closure cannot follow ' + f + ': it names no file at the head');
    seen.add(f);
    for (const s of specifiers(text, f)) stack.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), s)));
  }
  return seen;
}

/**
 * Why one changed path is high: each class whose entry matches it, and the closure when it holds it.
 * @param {Record<string, string[]>} classes @param {Set<string>} loaded @param {string} p
 */
function pathReasons(classes, loaded, p) {
  const out = Object.entries(classes).filter(([, entries]) => entries.some((e) => matches(e, p))).map(([cls]) => cls + ': ' + p);
  if (loaded.has(p)) out.push('import closure: ' + p);
  return out;
}

/**
 * Classify a release candidate. Never throws: anything it cannot compute is high, with the reason.
 * @param {{ ruleText: () => string, labels: string[] | null, paths: () => string[], readAt: (rel: string) => string | null, listAt: (dir: string) => string[] }} rc
 * @returns {{ risk: 'low' | 'high', reasons: string[] }}
 */
export function classify(rc) {
  try {
    const rule = parseRule(rc.ruleText());
    if (!rc.labels?.length) throw new Unsafe('the labels were not given, so they are unread');
    const paths = rc.paths();
    const loaded = closure(rc.readAt, rc.listAt, rule.closure);
    const reasons = [
      ...rc.labels.filter((l) => rule.labels.includes(l)).map((l) => 'label ' + l),
      ...paths.flatMap((p) => pathReasons(rule.paths, loaded, p)),
    ];
    return reasons.length ? { risk: 'high', reasons } : { risk: 'low', reasons: [] };
  } catch (e) {
    return { risk: 'high', reasons: ['cannot compute, so high: ' + (e instanceof Error ? e.message : String(e))] };
  }
}

/** The candidate as git reads it in dir. @param {string} dir @param {string} base @param {string} head @param {string[] | null} labels */
export function fromGit(dir, base, head, labels) {
  return {
    ruleText: () => {
      const held = git(dir, ['ls-tree', '--full-tree', '--name-only', '-z', base, '--', RULE_FILE, FORMER_RULE_FILE]).split('\0');
      return git(dir, ['show', base + ':' + ruleFile(held)]);
    },
    labels,
    paths: () => {
      const mb = git(dir, ['merge-base', base, head]).trim();
      return git(dir, ['diff', '--name-only', '--no-renames', '-z', mb, head]).split('\0').filter(Boolean);
    },
    readAt: (/** @type {string} */ rel) => {
      const r = gitRun(dir, ['cat-file', '-e', head + ':' + rel]);
      if (r.error) throw new Unsafe('git cat-file could not run: ' + r.error.message);
      return r.code === 0 ? git(dir, ['show', head + ':' + rel]) : null;
    },
    listAt: (/** @type {string} */ d) => git(dir, ['ls-tree', '-r', '--name-only', '-z', head, '--', d]).split('\0').filter(Boolean),
  };
}

/** @param {string[]} argv @param {string} cwd @returns {{ code: number, lines: string[] }} */
export function main(argv, cwd) {
  /** @type {string[]} */
  const labels = [];
  let base = 'origin/main';
  let head = 'origin/rc/next';
  for (const a of argv) {
    const m = /^--(label|base|head)=(.+)$/.exec(a);
    if (!m) return { code: 2, lines: ['release-risk: high', 'usage error, so high: ' + a] };
    if (m[1] === 'label') labels.push(m[2]);
    else if (!REF.test(m[2])) return { code: 2, lines: ['release-risk: high', 'usage error, so high: not a ref: ' + m[2]] };
    else if (m[1] === 'base') base = m[2];
    else head = m[2];
  }
  const r = classify(fromGit(cwd, base, head, labels.length ? labels : null));
  return { code: r.risk === 'low' ? 0 : 1, lines: ['release-risk: ' + r.risk, ...r.reasons] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = main(process.argv.slice(2), process.cwd());
  for (const l of r.lines) fs.writeSync(1, l + '\n');
  process.exitCode = r.code;
}
