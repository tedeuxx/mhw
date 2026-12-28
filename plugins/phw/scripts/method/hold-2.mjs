// Hold 2, detected: does this pull request owe a harness-engineer verdict marker it does not carry?
// quality-assurance runs it on every pull request before it merges. The rule, and what each result obliges, are
// in the github skill, under *What each hold covers*.
//
//   node hold-2.mjs [--verdict] --dir=<clone> --repo=<owner/repo> --pr=<number> --head=<full 40-character SHA>
//
//   --dir    a clone of the repository; its `origin` must serve the pull request's refs.
//   --head   the head the verdict is about, as the gate read it. A pull request that moved past it: the hold
//            applies, and the gate reads the new head.
//
// Line 1 is `HOLD 2: CLEAR` (exit 0) or `HOLD 2: APPLIES` (exit 1; 2 on a usage error). The lines after it say
// why. The hold is clear only on the word CLEAR and exit 0 together: every failure, a crash and an empty output
// included, means it applies.
//
// It is clear when one of these is true, and applies otherwise:
//   - the pull request is a release candidate, rc/next into main of the same repository, and rc/next took only merge
//     commits since main: each slice in it was judged on its own way in. With a direct commit on it, a marker is owed;
//   - the newest lens marker names the head;
//   - the diff from the merge base touches no harness path of the repository's class;
//   - the newest lens marker carries forward: it names an earlier commit that is an ancestor of the head, whose
//     merge-bases with the base branch equal the head's, with no harness path touched from it to the head.
//
// A `lens:` line says whether the marker that cleared it is closed. An open one still satisfies the hold, and
// its findings are the lens's word at this head.
//
// A marker also carries when the base did move and only base merges followed it: see `baseOnly` below.
//
// With `--verdict` it answers another question: whether the newest quality-assurance verdict, given at an earlier
// commit, counts at the head. Line 1 is `VERDICT: CARRIES` (exit 0) or `VERDICT: DOES NOT CARRY` (exit 1; 2 on a
// usage error), and the lines after it say why and name the verdict. It carries only an APPROVE-AND-MERGE with no
// `authorization:` line, and only where `baseOnly` allows. A merged pull request is judged against the base as it
// was before the merge. It does not read the checks, whether a copy review is owed, or whether the merge publishes
// where no `**Production:**` line says so: the gate reads those.
//
// It reads the forge with `gh api` GET calls (the pull request and its comments) and writes nothing there. In the
// clone it fetches two remote-tracking refs, origin/<base> and review/<number>, and reads objects; nothing of the
// pull request is checked out or run. Comment text is never printed.
//
// One file with node: modules only, because the method's install copies this file alone into the user's home.
// .github/scripts/review-status.js, the workflow that posts the review statuses, imports the same functions.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{ code: number, stdout: string, stderr: string, error?: Error }} ToolResult
 * @typedef {(tool: string, args: string[]) => ToolResult} ToolRunner
 * @typedef {'method' | 'consumer' | 'unclassified'} RepoClass
 * @typedef {{ isAncestor: (commit: string, head: string) => number, mergeBase: (ref: string) => string,
 *   delta: (commit: string, head: string) => string[], base: string,
 *   baseOnly?: (commit: string, head: string) => string | null }} History
 */

export const GATE_PREFIX = '<!-- gatekeeper-verdict';
export const LENS_PREFIX = '<!-- harness-lead-verdict';
export const LENS_CLOSED = 'the lens is CLOSED';
export const GATE_HEADER = '<!-- gatekeeper-verdict: quality-assurance -->';
export const OWNER_CHECK_LINE = /^owner-check: \S(?:.*\S)?$/;
export const HEAD_LINE = /^head: ([0-9a-f]{40})$/;
// Markup before the word is tolerated: a line that may record an authorization counts as one.
const AUTHORIZATION = /^[\s>`*_-]*authorization[`*_]*:/i;
const CLOSES_LINE = /^closes:(?: \d+)+(?=\r?$)/m;
const PRODUCTION = '**Production:**';
const BASE_CHANGED = new Set(['base_ref_changed', 'automatic_base_change_succeeded']);
const IAC = /(?:^|\/)iac(?:\/|$)/;
export const TRUSTED_AUTHORS = Object.freeze(['OWNER', 'MEMBER', 'COLLABORATOR']);
// A consuming repository's harness paths, at any depth, compared by path component. This list names what it
// covers, so a harness file under a new name is outside it until it is added.
export const HARNESS_DIRS = Object.freeze(new Set(['.claude', '.codex', '.github']));
export const HARNESS_FILES = Object.freeze(new Set(['AGENTS.md', 'CLAUDE.md']));
// A method repository's harness paths are every path except these, so a new path is inside the class.
export const METHOD_EXCLUDED = String.raw`^(docs/|powers/)|^(README\.md|VERSION|\.bumpversion\.toml|LICENSE)$`;
const METHOD_EXCLUSION = new RegExp(METHOD_EXCLUDED);
// A repository is a method repository when either path is at its root, at the base or at the head.
export const METHOD_MARKERS = Object.freeze(['method/agents/quality-assurance.md', '.claude-plugin/plugin.json']);
/** @type {readonly RepoClass[]} */
export const REPO_CLASSES = Object.freeze(['method', 'consumer', 'unclassified']);

const LENS_HEADER = /^<!-- harness-lead-verdict: (?:(?!-->)[^\n])* -->$/;
const COMMIT_LINE = /^commit: ([0-9a-f]{40})$/;
// The marker's commit as the gate reads it: markup around a full SHA is tolerated, an abbreviated SHA is not.
const MARKER_COMMIT = /(?:^|\n)commit:[^0-9a-f\n]*([0-9a-f]{40})(?![0-9a-f])/;
export const SHA = /^[0-9a-f]{40}$/;
export const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const BASE = /^\w[\w./-]*$/;
const PAGE = 100;

/** A refusal with a reason the caller reports. `state` is the commit status it maps to: pending or failure. */
export class Refusal extends Error {
  /** @param {string} message @param {'pending' | 'failure'} [state] */
  constructor(message, state = 'failure') {
    super(message);
    this.state = state;
  }
}

/** @param {unknown} v @returns {v is Record<string, any>} */
export const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The body of a comment, or '' when it has none. @param {unknown} c */
export const bodyOf = (c) => (isDict(c) && typeof c.body === 'string' ? c.body : '');

/** @param {unknown} c */
export const trusted = (c) => isDict(c) && TRUSTED_AUTHORS.includes(c.authorAssociation);

/**
 * The first lines of a comment, whole, with only a CRLF's trailing CR removed.
 * @param {unknown} comment @param {number} [size]
 */
export function header(comment, size = 3) {
  const lines = bodyOf(comment).split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  while (lines.length < size) lines.push('');
  return lines.slice(0, size);
}

/**
 * The newest lens marker: the last trusted comment that does not open with the gate's envelope and has a line
 * opening with the lens envelope at column 0 outside a fenced code block. The gate's own verdicts quote the lens
 * envelope, and a fenced marker is a quotation. Selection is broad so that a newer marker with a preamble still
 * withdraws an older closed one.
 * @param {unknown[]} comments
 */
export function newestLens(comments) {
  const found = comments.filter((c) => {
    if (!trusted(c)) return false;
    const body = bodyOf(c);
    if (body.startsWith(GATE_PREFIX)) return false;
    let fenced = false;
    for (const raw of body.split('\n')) {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      if (/^ {0,3}(```|~~~)/.test(line)) fenced = !fenced;
      else if (!fenced && line.startsWith(LENS_PREFIX)) return true;
    }
    return false;
  });
  return found.at(-1) ?? null;
}

/**
 * A marker in the strict three-line header, or null when it is not in it.
 * @param {unknown} marker @returns {{ commit: string, closed: boolean } | null}
 */
export function strictLens(marker) {
  const [envelope, commitLine, state] = header(marker);
  const named = COMMIT_LINE.exec(commitLine);
  return LENS_HEADER.test(envelope) && named ? { commit: named[1], closed: state === LENS_CLOSED } : null;
}

/** The full SHA a marker's first complete `commit:` line names, or null. @param {unknown} marker */
export const markerCommit = (marker) => MARKER_COMMIT.exec(bodyOf(marker))?.[1] ?? null;

/** A path in the consuming-repository class. @param {string} p @param {ReadonlySet<string>} dirs */
function consumerHarness(p, dirs) {
  // A path git quoted cannot be read by component, so it counts as a harness path. The diffs run with -z,
  // which quotes nothing, so this is defence in depth.
  if (p.startsWith('"')) return true;
  const parts = p.split('/');
  return parts.slice(0, -1).some((x) => dirs.has(x)) || HARNESS_FILES.has(parts.at(-1) ?? '');
}

/** A path in the method-repository class; a quoted path matches no exclusion, so it stays in. @param {string} p */
const methodHarness = (p) => !METHOD_EXCLUSION.test(p);

/**
 * The paths that are harness paths in a repository of this class. An unknown class is unclassified: the
 * union of both, because neither covers the other (docs/CLAUDE.md is in the consuming class only).
 * @param {string[]} paths @param {string} [repoClass] @param {ReadonlySet<string>} [dirs] the consuming class's directories
 */
export function harnessPaths(paths, repoClass = 'unclassified', dirs = HARNESS_DIRS) {
  return paths.filter((p) => {
    if (p === '') return false;
    if (repoClass === 'method') return methodHarness(p);
    if (repoClass === 'consumer') return consumerHarness(p, dirs);
    return methodHarness(p) || consumerHarness(p, dirs);
  });
}

/**
 * The repository's class: `git ls-tree` of the two root paths at the base and at the head, after the fetch.
 * ls-tree exits 0 with no output for an absent path and 128 for a ref it cannot read, so the two differ. Both refs
 * are read, so a diff that adds or deletes one of the paths is judged as a method repository.
 * @param {ToolRunner} exec @param {string} base @param {string} head @returns {RepoClass}
 */
export function classifyRepo(exec, base, head) {
  let found = false;
  for (const ref of [baseRef(base), head]) {
    const r = exec('git', ['ls-tree', '--name-only', ref, '--', ...METHOD_MARKERS]);
    if (r.error || r.code) return 'unclassified';
    if (r.stdout.trim() !== '') found = true;
  }
  return found ? 'method' : 'consumer';
}

/**
 * The newest trusted comment whose FIRST line opens with the gate envelope; a quoted one never counts.
 * @param {unknown[]} comments
 */
export function newestGate(comments) {
  return comments.findLast((c) => trusted(c) && header(c, 1)[0].startsWith(GATE_PREFIX)) ?? null;
}

/**
 * Whether a gate verdict given at an earlier commit counts at head; null when it does, else the reason.
 * @param {unknown} verdict @param {string} head @param {History} history
 */
export function carriedVerdict(verdict, head, history) {
  const [envelope, literal, headLine, ownerCheck] = header(verdict, 4);
  const named = HEAD_LINE.exec(headLine);
  if (envelope !== GATE_HEADER || !named || !OWNER_CHECK_LINE.test(ownerCheck)) return 'it is not in the strict header format';
  if (literal !== 'APPROVE-AND-MERGE') return 'only APPROVE-AND-MERGE carries';
  if (bodyOf(verdict).split(/[\r\n\u2028\u2029]/).some((l) => AUTHORIZATION.test(l))) return 'it has an authorization: line, which covers one head';
  return history.baseOnly ? history.baseOnly(named[1], head) : 'the history is not read';
}

/** Whether the brief on the base says that a merge into it publishes. @param {ToolRunner} exec @param {string} base @param {string} at */
function publishes(exec, base, at) {
  if (run(exec, 'git', ['ls-tree', '--name-only', at, '--', 'AGENTS.md']).trim() === '') return false;
  const brief = run(exec, 'git', ['show', at + ':AGENTS.md']).split('\n');
  return brief.some((l) => l.includes(PRODUCTION) && l.includes('`' + base + '`'));
}

/**
 * The commits from the reviewed one to the head, newest first, when every later one only merges the base; else why not.
 * @param {ToolRunner} exec @param {string} commit @param {string} head @param {string} at @returns {string[] | string}
 */
function baseMerges(exec, commit, head, at) {
  const line = run(exec, 'git', ['rev-list', '--first-parent', '--parents', commit + '..' + head]).split('\n').filter(Boolean)
    .map((l) => l.trim().split(' '));
  if (line.at(-1)?.[1] !== commit) return "its commit is not an ancestor on the head's own line";
  if (line.some((l) => l.length < 3)) return 'a commit made since it is not a merge';
  const merged = line.flatMap((l) => l.slice(2));
  if (merged.some((p) => exec('git', ['merge-base', '--is-ancestor', p, at]).code !== 0)) {
    return 'a merge made since it brought in something that is not on the base branch';
  }
  return [...line.map((l) => l[0]), commit];
}

/** Where the forge lists what happened to a pull request. @param {string} repo @param {string} number */
export const eventsOf = (repo, number) => 'repos/' + repo + '/issues/' + number + '/events';

/** Whether the pull request ever pointed at another base branch. @param {ToolRunner} exec @param {string} events its list on the forge */
function baseChanged(exec, events) {
  if (!events) throw new Error('its events cannot be read');
  return readPages(exec, events).some((e) => BASE_CHANGED.has(String(e.event)));
}

/** The raw diff of one commit from its only merge base with the base, or null. @param {ToolRunner} exec @param {string} at @param {string} ref */
function ownDiff(exec, at, ref) {
  const from = run(exec, 'git', ['merge-base', '--all', at, ref]).split('\n').filter(Boolean);
  return from.length === 1
    ? run(exec, 'git', ['diff', '--raw', '-z', '--no-renames', '--abbrev=40', '--ignore-submodules=none', from[0], ref]) : null;
}

/**
 * Whether the head differs from commit only by merges of the base branch, and the pull request's own diff is the same at
 * every commit between them; null when so, else the reason. Anything it cannot read refuses, and so does a shallow clone,
 * which cannot show the whole history. `at` is the base as the pull request is compared with it; `events` is the forge's list of
 * what happened to the pull request, where a change of its base branch refuses, whenever it was made.
 * @param {ToolRunner} exec
 * @param {{ base: string, commit: string, head: string, release?: boolean, at?: string, events?: string }} o
 * @returns {string | null}
 */
export function baseOnly(exec, { base, commit, head, release = false, at = baseRef(base), events = '' }) {
  try {
    if (release) return 'a release candidate carries nothing';
    if (run(exec, 'git', ['rev-parse', '--is-shallow-repository']).trim() !== 'false') return 'cannot answer: the clone is shallow';
    if (publishes(exec, base, at)) return 'a merge into ' + base + ' publishes';
    const commits = baseMerges(exec, commit, head, at);
    if (typeof commits === 'string') return commits;
    const diffs = commits.map((ref) => ownDiff(exec, at, ref));
    if (diffs.includes(null)) return 'there is not exactly one merge base with the base branch';
    // At every commit, not only the two ends: a merge can bring an edit in and a later one take it out again.
    if (new Set(diffs).size !== 1) return 'the diff from the merge base is not the same';
    // With -z a raw diff is a list of pairs: the modes and objects, then the path.
    const parts = nulNames(diffs[0] ?? '');
    if (!parts.length) return 'the diff from the merge base is empty';
    if (parts.some((path, i) => i % 2 === 1 && IAC.test(path))) return 'the diff touches iac/';
    return baseChanged(exec, events) ? "the pull request's base branch was changed" : null;
  } catch (e) {
    return 'cannot tell: ' + (e instanceof Error ? e.message : 'failed');
  }
}

/**
 * Whether a marker at commit carries forward to head; null when it does, else the reason.
 * @param {string} commit @param {string} head @param {History} history @param {string} [repoClass]
 * @param {ReadonlySet<string>} [dirs] the consuming class's directories
 */
export function carryForward(commit, head, history, repoClass = 'unclassified', dirs = HARNESS_DIRS) {
  // Neither class covers the other, so no filter is safe on an unclassified delta.
  if (repoClass !== 'method' && repoClass !== 'consumer') return '(c) the repository is unclassified, so nothing carries';
  const ancestor = history.isAncestor(commit, head);
  if (ancestor === 1) return '(a) its commit is not an ancestor of the head';
  if (ancestor !== 0) return '(a) its commit cannot be read in this checkout';
  // The delta cannot replace this: a merge from the base whose change is reverted, or dropped while resolving a
  // conflict, leaves an empty delta over a change to the base that no lens read.
  // The one way past it is that nothing but base merges followed, and the pull request's own diff is as it was.
  if (history.mergeBase(commit) !== history.mergeBase(head)) {
    const why = history.baseOnly ? history.baseOnly(commit, head) : 'the history is not read';
    return why === null ? null : '(b) the merge-base with ' + history.base + ' moved since its commit: ' + why;
  }
  const touched = harnessPaths(history.delta(commit, head), repoClass, dirs);
  if (touched.length) return '(c) the delta since its commit touches a harness path: ' + touched[0];
  return null;
}

// Written in full: git resolves a tag or a local branch named origin/<base> before the remote-tracking ref.
const baseRef = (/** @type {string} */ base) => 'refs/remotes/origin/' + base;
// A changed submodule pointer counts even when .gitmodules or the clone's configuration says to ignore it.
const DIFF = ['diff', '--no-renames', '--ignore-submodules=none', '--name-only', '-z'];

/** The paths of a NUL-terminated `--name-only -z` list. @param {string} out */
export const nulNames = (out) => out.split('\0').filter((p) => p !== '');

/** The stdout of a tool that must succeed. @param {ToolRunner} exec @param {string} tool @param {string[]} args */
export function run(exec, tool, args) {
  const r = exec(tool, args);
  if (r.error || r.code) throw new Error(tool + ' ' + args[0] + ' failed');
  return r.stdout;
}

/**
 * @param {ToolRunner} exec @param {string} base @param {{ release?: boolean, at?: string, events?: string }} [o] as baseOnly takes them
 * @returns {History}
 */
export function gitHistory(exec, base, o = {}) {
  return {
    base,
    baseOnly: (commit, head) => baseOnly(exec, { ...o, base, commit, head }),
    isAncestor: (commit, to) => {
      const r = exec('git', ['merge-base', '--is-ancestor', commit, to]);
      return r.error ? 2 : r.code;
    },
    mergeBase: (ref) => {
      // A criss-cross history has several best ancestors and git prints them in no promised order, so the
      // set is sorted before two of them are compared.
      const set = run(exec, 'git', ['merge-base', '--all', baseRef(base), ref]).split('\n').map((s) => s.trim()).filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
      if (!set.length) throw new Refusal('cannot read the merge-base with ' + base);
      return set.join(' ');
    },
    delta: (commit, to) => nulNames(run(exec, 'git', [...DIFF, commit, to])),
  };
}

/**
 * Bring the base and the pull request's head into the clone, as objects, and check the head is the expected one.
 * @param {ToolRunner} exec @param {string} base @param {string} number @param {string} head
 * @returns {boolean} false when the pull request's head is another commit
 */
export function fetchHead(exec, base, number, head) {
  run(exec, 'git', ['fetch', '--upload-pack=git-upload-pack', '--no-recurse-submodules', '--no-auto-gc', '--no-tags', '--quiet',
    'origin', '+refs/heads/' + base + ':refs/remotes/origin/' + base,
    '+refs/pull/' + number + '/head:refs/remotes/review/' + number]);
  return run(exec, 'git', ['rev-parse', 'refs/remotes/review/' + number]).trim() === head;
}

/**
 * The paths the pull request changes. Three dots read from the merge base, so a base that moved leaks no other
 * slice's paths in; renames are off, so a file moved out of a harness path still shows its old path.
 * @param {ToolRunner} exec @param {string} base @param {string} head
 */
export const changedPaths = (exec, base, head) =>
  nulNames(run(exec, 'git', [...DIFF, baseRef(base) + '...' + head]));

// ---- the command -------------------------------------------------------------------------------------

/** Every page of one of the forge's lists. @param {ToolRunner} exec @param {string} at @returns {Record<string, unknown>[]} */
function readPages(exec, at) {
  /** @type {Record<string, unknown>[]} */
  const out = [];
  for (let page = 1; ; page++) {
    const got = JSON.parse(run(exec, 'gh', ['api', at + '?per_page=' + PAGE + '&page=' + page]));
    if (!Array.isArray(got) || !got.every(isDict)) throw new Error('the read of ' + at + ' is not a list of objects');
    out.push(...got);
    if (got.length < PAGE) return out;
  }
}

/** The pull request's comments, oldest first. @param {ToolRunner} exec @param {string} at the pull request's issue endpoint */
const readComments = (exec, at) => readPages(exec, at + '/comments')
  .map((c) => ({ authorAssociation: c.author_association, body: c.body, url: c.html_url }));

/** Paths, one per line, quoted, so that a path holding a newline cannot forge a line. @param {string} label @param {string[]} paths */
function listed(label, paths) {
  const out = [label + ' (' + paths.length + '):', ...paths.slice(0, 40).map((p) => '  ' + JSON.stringify(p))];
  if (paths.length > 40) out.push('  ... and ' + (paths.length - 40) + ' more');
  return out;
}

/**
 * The base a pull request is compared with: the base branch while it is open, and the merge commit's first parent once
 * it is merged, because by then the branch holds the head itself. It throws when a merged one cannot be read.
 * @param {ToolRunner} exec @param {Record<string, any>} pull @param {string} base @param {string} head
 */
function comparedWith(exec, pull, base, head) {
  if (pull.merged !== true) return baseRef(base);
  const commit = pull.merge_commit_sha;
  if (typeof commit === 'string' && SHA.test(commit)) {
    const parents = run(exec, 'git', ['rev-list', '--parents', '-n', '1', commit]).trim().split(' ').slice(1);
    if (parents.length === 2 && parents[1] === head) return parents[0];
  }
  throw new Error('the merge of this pull request cannot be read');
}

/**
 * The part that needs the clone: the marker, when there is one, does not name the head.
 * @param {ToolRunner} exec @param {Record<string, any>} pull as the forge answers it
 * @param {{ repo: string, base: string, number: string, head: string }} at @param {unknown} marker
 * @param {string | null} commit the marker's @param {string} lens the line that reports the marker's state
 * @param {string[]} lines what is reported either way; the repository's class is added
 * @returns {{ clear: boolean, why: string, more?: string[] }}
 */
function fromTheClone(exec, pull, { repo, base, number, head }, marker, commit, lens, lines) {
  if (!fetchHead(exec, base, number, head)) return { clear: false, why: 'cannot tell: the head moved while it was read' };
  const repoClass = classifyRepo(exec, base, head);
  lines.push('repository class: ' + repoClass);
  const owed = harnessPaths(changedPaths(exec, base, head), repoClass);
  if (!owed.length) return { clear: true, why: 'the diff touches no harness path, so no marker is owed' };
  const more = listed('harness paths in the diff', owed);
  if (marker === null) return { clear: false, why: 'harness paths changed and no lens marker is on the pull request', more };
  if (commit === null) return { clear: false, why: 'the newest lens marker names no full 40-character commit', more };
  const history = gitHistory(exec, base, { release: releaseCandidate(pull), at: comparedWith(exec, pull, base, head), events: eventsOf(repo, number) });
  const reason = carryForward(commit, head, history, repoClass);
  if (reason !== null) {
    return { clear: false, why: 'the newest lens marker names another commit and does not carry forward: ' + JSON.stringify(reason), more };
  }
  return { clear: true, why: 'the newest lens marker carries forward to this head',
    more: [lens, ...listed('paths changed since the marker', history.delta(commit, head))] };
}

/**
 * Whether a pull request is a release candidate: rc/next into main, both in one repository. A branch of that name in
 * a fork is not, and neither is one whose repository cannot be read.
 * @param {Record<string, any>} pull as the forge answers it
 */
export function releaseCandidate(pull) {
  const [base, head] = [pull.base, pull.head];
  if (!isDict(base) || !isDict(head) || base.ref !== 'main' || head.ref !== 'rc/next') return false;
  const id = isDict(base.repo) ? base.repo.id : null;
  return Number.isInteger(id) && isDict(head.repo) && head.repo.id === id;
}

/**
 * The commits made on the head's own line since the base, newest first: those no merge brought in, so no slice's
 * review read them.
 * @param {ToolRunner} exec @param {string} base @param {string} head
 */
const directCommits = (exec, base, head) =>
  run(exec, 'git', ['log', '--first-parent', '--no-merges', '--format=%H', baseRef(base) + '..' + head]).split('\n').filter(Boolean);

/**
 * Hold 2 for one pull request.
 * @param {ToolRunner} exec running in the clone's root @param {{ repo: string, number: string, head: string }} pr
 * @returns {{ clear: boolean, lines: string[] }}
 */
export function hold2(exec, { repo, number, head }) {
  const lines = ['pull request: ' + repo + '#' + number, 'head: ' + head];
  const applies = (/** @type {string} */ why, /** @type {string[]} */ more = []) => ({ clear: false, lines: ['why: ' + why, ...lines, ...more] });
  const clear = (/** @type {string} */ why, /** @type {string[]} */ more = []) => ({ clear: true, lines: ['why: ' + why, ...lines, ...more] });
  try {
    const pull = JSON.parse(run(exec, 'gh', ['api', 'repos/' + repo + '/pulls/' + number]));
    const base = isDict(pull) && isDict(pull.base) ? pull.base.ref : null;
    if (typeof base !== 'string' || !BASE.test(base) || base.includes('..')) return applies('cannot tell: the pull request has no readable base');
    lines.push('base: ' + base);
    if (!isDict(pull.head) || pull.head.sha !== head) return applies('cannot tell: the pull request is no longer at this head');
    if (releaseCandidate(pull)) {
      if (!fetchHead(exec, base, number, head)) return applies('cannot tell: the head moved while it was read');
      const direct = directCommits(exec, base, head);
      if (!direct.length) return clear('a release candidate, rc/next into main, owes no marker: its slices were judged on their way into rc/next');
      lines.push('commits made on rc/next itself, by no merge: ' + direct.length + ', the newest ' + direct[0]);
    }

    const marker = newestLens(readComments(exec, 'repos/' + repo + '/issues/' + number));
    const commit = marker === null ? null : markerCommit(marker);
    lines.push('newest marker: ' + (marker === null ? 'none' : commit ?? 'names no full 40-character commit'));
    const lens = 'lens: ' + (strictLens(marker)?.closed ? 'CLOSED' : 'NOT CLOSED in the strict header; read its findings');
    if (commit === head) return clear('the newest lens marker names this head', [lens]);

    const r = fromTheClone(exec, pull, { repo, base, number, head }, marker, commit, lens, lines);
    return r.clear ? clear(r.why, r.more) : applies(r.why, r.more);
  } catch (e) {
    return applies('cannot tell: ' + JSON.stringify(e instanceof Error ? e.message : 'failed'));
  }
}

/**
 * Whether the newest gate verdict, given at an earlier commit, counts at this head.
 * @param {ToolRunner} exec running in the clone's root @param {{ repo: string, number: string, head: string }} pr
 * @returns {{ carries: boolean, lines: string[] }}
 */
export function verdictCarry(exec, { repo, number, head }) {
  const lines = ['pull request: ' + repo + '#' + number, 'head: ' + head];
  const no = (/** @type {string} */ why) => ({ carries: false, lines: ['why: ' + why, ...lines] });
  try {
    const pull = JSON.parse(run(exec, 'gh', ['api', 'repos/' + repo + '/pulls/' + number]));
    const base = isDict(pull) && isDict(pull.base) ? pull.base.ref : null;
    if (typeof base !== 'string' || !BASE.test(base) || base.includes('..')) return no('cannot tell: the pull request has no readable base');
    lines.push('base: ' + base);
    if (!isDict(pull.head) || pull.head.sha !== head) return no('cannot tell: the pull request is no longer at this head');
    const verdict = newestGate(readComments(exec, 'repos/' + repo + '/issues/' + number));
    if (verdict === null) return no('no quality-assurance verdict is on the pull request');
    const named = HEAD_LINE.exec(header(verdict)[2])?.[1];
    const url = isDict(verdict) && typeof verdict.url === 'string' && /^https:\/\/\S+$/.test(verdict.url) ? verdict.url : 'unknown';
    lines.push('newest verdict: ' + url, 'its head: ' + (named ?? 'not readable'));
    if (named === head) return no('the newest verdict names this head itself; read it as it is');
    if (!fetchHead(exec, base, number, head)) return no('cannot tell: the head moved while it was read');
    const at = comparedWith(exec, pull, base, head);
    const why = carriedVerdict(verdict, head, gitHistory(exec, base, { release: releaseCandidate(pull), at, events: eventsOf(repo, number) }));
    if (why !== null) return no(why);
    const closes = CLOSES_LINE.exec(bodyOf(verdict))?.[0];
    return { carries: true, lines: ['why: only the base moved since the verdict', ...lines, closes ?? 'it declares no closes: line'] };
  } catch (e) {
    return no('cannot tell: ' + JSON.stringify(e instanceof Error ? e.message : 'failed'));
  }
}

/** Whether a path is a file this user can run. @param {string} file @param {boolean} win */
function runnable(file, win) {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (!win) fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The first `name` on PATH as an absolute path, or null. A relative PATH entry is skipped. @param {string} name */
function onPath(name) {
  const win = process.platform === 'win32';
  const dirs = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).filter((d) => d && path.isAbsolute(d));
  const files = dirs.flatMap((dir) => (win ? ['.exe', '.com'] : ['']).map((ext) => path.join(dir, name + ext)));
  return files.find((file) => runnable(file, win)) ?? null;
}

// The clone's configuration may name programs for git to run, and this command may run without a prompt, so none of
// those programs runs. These are off in every call: hooks, the file monitor and the reader of alternate refs.
// fetchHead fixes the upload-pack program, and fetchEnv covers the transports.
const NO_PROGRAMS = ['core.hooksPath=/dev/null', 'core.fsmonitor=false', 'core.alternateRefsCommand=true'];
const PROTOCOLS = ['https', 'ssh', 'file'];
// The clone's own configuration, as `git config --show-scope` names it, with the files it includes. Every other scope is
// the user's: a vendor's build may give its bundled file another name, such as `unknown`.
const CLONE_SCOPES = new Set(['local', 'worktree']);

/** One word for a POSIX shell. @param {string} word */
const quoted = (word) => "'" + word.replaceAll("'", String.raw`'\''`) + "'";

/**
 * The environment of the fetch: the ssh command, the askpass program and the credential helpers come from the
 * user's environment and configuration, never the clone's, and only https, ssh and local remotes are served, so no
 * git:// proxy and no other remote helper runs.
 * @param {(words: string[]) => ToolResult} git @param {Record<string, string | undefined>} env
 * @returns {Record<string, string | undefined> | null} null when origin cannot be read or names a remote helper
 */
export function fetchEnv(git, env) {
  const list = git(['config', '--show-scope', '--list', '-z']);
  const url = git(['ls-remote', '--get-url', 'origin']);
  if (list.error || list.code || url.error || url.code) return null;
  /** @type {Array<[string, string]>} */
  const user = [];
  const fields = list.stdout.split('\0');
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [key] = fields[i + 1].split('\n', 1);
    // Git runs `git remote-<name>` for a helper, and an alias of the clone may be that command.
    if (key === 'remote.origin.vcs') return null;
    if (!CLONE_SCOPES.has(fields[i])) user.push([key, fields[i + 1].slice(key.length + 1)]);
  }
  if (/^[A-Za-z0-9+.-]*::/.test(url.stdout)) return null;
  const last = (/** @type {string} */ key) => user.findLast(([k]) => k === key)?.[1];
  const allowed = env.GIT_ALLOW_PROTOCOL?.split(':');
  /** @type {Record<string, string | undefined>} */
  const out = { ...env,
    GIT_ALLOW_PROTOCOL: PROTOCOLS.filter((p) => !allowed || allowed.includes(p)).join(':'),
    GIT_SSH_COMMAND: env.GIT_SSH_COMMAND || last('core.sshcommand') || (env.GIT_SSH ? quoted(env.GIT_SSH) : 'ssh'),
    GIT_ASKPASS: env.GIT_ASKPASS ?? last('core.askpass')?.replace(/^~(?=\/)/, () => os.homedir()) ?? env.SSH_ASKPASS ?? '' };
  // An empty helper clears the ones before it, the clone's included; the user's are then added again, in their order.
  // They go in the environment because a helper's text may hold a secret, and an argument list is public.
  let n = Number(env.GIT_CONFIG_COUNT) || 0;
  for (const [key, value] of [['credential.helper', ''], ...user.filter(([k]) => /^credential\.(?:.*\.)?helper$/s.test(k))]) {
    out['GIT_CONFIG_KEY_' + n] = key;
    out['GIT_CONFIG_VALUE_' + n] = value;
    n += 1;
  }
  return { ...out, GIT_CONFIG_COUNT: String(n) };
}

/** gh and git, run in dir by absolute path with no shell. @param {string} dir @returns {ToolRunner} */
function tools(dir) {
  return (tool, words) => {
    const exe = onPath(tool);
    if (!exe) return { code: 2, stdout: '', stderr: '', error: new Error(tool + ' was not found on PATH') };
    const spawn = (/** @type {string[]} */ args, /** @type {Record<string, string | undefined>} */ env) => {
      const r = spawnSync(exe, args, { cwd: dir, env, encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
      return { code: r.status ?? 2, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error };
    };
    if (tool !== 'git') return spawn(words, process.env);
    const base = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
    const git = (/** @type {string[]} */ args, /** @type {Record<string, string | undefined>} */ env) =>
      spawn([...NO_PROGRAMS.flatMap((c) => ['-c', c]), ...args], env);
    // In a partial clone a read fetches the objects it misses, and that fetch runs the clone's own upload-pack
    // program. It is off; for a git that does not know the variable, no protocol has this name either.
    const read = (/** @type {string[]} */ args) => git(args, { ...base, GIT_ALLOW_PROTOCOL: randomUUID() });
    if (words[0] !== 'fetch') return read(words);
    const env = fetchEnv(read, base);
    return env ? git(words, env) : { code: 2, stdout: '', stderr: '', error: new Error('origin cannot be used') };
  };
}

/** @param {string[]} argv @returns {{ code: number, lines: string[] }} */
export function main(argv) {
  const verdict = argv.includes('--verdict');
  const [yes, no] = verdict ? ['VERDICT: CARRIES', 'VERDICT: DOES NOT CARRY'] : ['HOLD 2: CLEAR', 'HOLD 2: APPLIES'];
  const usage = (/** @type {string} */ why) => ({ code: 2, lines: [no, 'why: usage: ' + why
    + '; node hold-2.mjs [--verdict] --dir=<clone> --repo=<owner/repo> --pr=<number> --head=<full SHA>'] });
  /** @type {Record<string, string>} */
  const o = {};
  for (const a of argv.filter((x) => x !== '--verdict')) {
    const m = /^--(dir|repo|pr|head)=(.+)$/s.exec(a);
    if (!m || m[1] in o) return usage('unknown, empty or repeated argument');
    o[m[1]] = m[2];
  }
  if (!o.dir) return usage('--dir is required');
  if (!REPO.test(o.repo ?? '')) return usage('--repo is not owner/repo');
  if (!/^[1-9]\d*$/.test(o.pr ?? '')) return usage('--pr is not a number');
  if (!SHA.test(o.head ?? '')) return usage('--head is not a full 40-character SHA');
  // Git reads a path argument from the current directory, so in a subdirectory the class test would see
  // neither root path and choose the narrower class. Everything runs from the root.
  const top = tools(path.resolve(o.dir))('git', ['rev-parse', '--show-toplevel']);
  const root = top.stdout.replace(/\r?\n$/, '');
  if (top.error || top.code || !root) return { code: 1, lines: [no, 'why: cannot tell: --dir is not a git clone'] };
  const pr = { repo: o.repo, number: o.pr, head: o.head };
  const answer = (/** @type {boolean} */ ok, /** @type {string[]} */ lines) => ({ code: ok ? 0 : 1, lines: [ok ? yes : no, ...lines] });
  if (verdict) {
    const carry = verdictCarry(tools(root), pr);
    return answer(carry.carries, carry.lines);
  }
  const hold = hold2(tools(root), pr);
  return answer(hold.clear, hold.lines);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const r = main(process.argv.slice(2));
  fs.writeSync(1, r.lines.join('\n') + '\n');
  process.exitCode = r.code;
}
