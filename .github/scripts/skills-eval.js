// skills-eval (#758, ADR-0062; PRD decision 59, layer 4): `claude plugin eval` over the method and the brief of this pull request and
// over the version in force, with the same cases, and red when a case got worse. It calls a model, so the workflow
// .github/workflows/skills-eval.yml starts the evaluation (compare, install, run) only when the environment that holds the owner's
// token exists, and never for a fork. `locate` runs before that, after every `tests` run of a pull request.
//
//   locate                              read the workflow_run event and say which pull request to evaluate, or why none. No token.
//   compare --head=<sha> --base=<sha> --work=<dir>   stage the pull request's method and brief and those of its merge base
//                                       with <base> as throwaway plugins, and say whether a model is needed at all: not when the
//                                       two are equal, nor when this pull request already has the result of the same two. No token.
//   install --work=<dir>                install Claude Code at the version in .github/changelog-review.json. No token either.
//   run --work=<dir>                    run the cases on both, compare, print. It needs CLAUDE_CODE_OAUTH_TOKEN.
//
// Everything that runs is the default branch's: this script, the renderer it imports, the workflow and the cases. A pull
// request gives text only. `--trust-plugin` makes Claude Code run what a plugin carries, and a skill's front matter can
// carry a hook, so stagePlugin admits no more than it knows: regular Markdown files read from git's objects, never checked
// out; front matter parsed by the renderer and written again from the parsed fields, so any other key stops it; and no
// shell line in a body. The agent under test gets the Skill tool alone: no file, no command, no host.
//
// The brief (global/AGENTS.md) is no file of a plugin, so each version's own goes into its cases whose name starts with
// `brief-`, as their `append_system_prompt`. It is read from git's objects as one regular file, and written as one string,
// so that no line of it becomes a field of a case. The other cases get none. No `brief-` prompt may quote the rule it tests.
//
// Worse means that a case lost more than DROP of its score over RUNS runs. Both are fixed before a run is seen, and a result
// is final for its pair of texts (the key that compare prints): running again until it passes would be a way round it. Only a
// pair that was not judged runs again. Why these numbers: ADR-0062, the amendment of 2026-12-26.
//
// The log is public. It gets case names, grader names, scores, counts, the cost and the version, never a prompt, an answer,
// a judge's words or what Claude Code printed; the reports stay in <dir>, and nothing uploads them. The cost is each version's total
// and, under it, each case of the plan with the runs that its figure covers, also when nothing was judged; a run's cost
// includes its judge's, and a case says how many of its runs went without theirs. A figure that the result does not give is
// said to be missing, never shown as 0. When the pull request's version cannot be judged, the version in force is not run,
// and the log says so.
//
// In a comparison that is judged, a case with a grader that did not pass in every run, on either version, gets a line with the
// runs that each of its graders passed on both. It only explains: the verdict is the case's weighted score. A grader that threw, a judge call that failed
// among them, judged nothing, though Claude Code gives its run no error and counts it as not passed (seen on 2.1.355).
//
// Exit 0 no case is worse, or nothing to compare; 1 a case is worse; 3 nothing was judged: a run missing, cut short or ended on an error, which
// scores zero and would read as a worse skill. When the token did not work, the allowance ran out or the ceiling was reached, the
// outcome is that word (auth, limit, ceiling), so that the status says what to do; the text of an error is never printed.
// node: modules and this repository's own scripts only; Linux and macOS.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import { onPath } from '../../src/lib/onpath.js';
import { run as ask } from '../../method/scripts/hold-2.mjs';
import { readRecord, RECORD } from './changelog-review.js';
import { ROOT, realTools, validatorEnv } from './native-validation.js';
import { claudeAgent, load, skillMd } from '../../src/render/method.js';
import { BASES, RELEASE, resolveRun } from './review-status.js';

export const TOKEN = 'CLAUDE_CODE_OAUTH_TOKEN';
export const CASES = path.join('test', 'evals');
export const RUNS = 6;
export const DROP = 1 / 3;
/** Per version, at list price. A bound against a runaway, not an estimate: nine cases cost about USD 12.40 on 2026-12-29, and there are 16. */
export const MAX_USD = 30;
/** Pinned, so that a model rollout is not read as a change of the text. */
export const MODEL = 'claude-opus-5-6';
export const JUDGE = 'claude-haiku-5-5';
/** The common brief, and how a case that tests it is named. */
export const BRIEF = 'global/AGENTS.md';
export const BRIEF_CASES = 'brief-';
/** The commit status that carries the result, and the key of its pair at the end of the description. */
export const STATUS = 'evals/method';

/** @typedef {{ version: string, cases: string[], checks?: Record<string, string[]>, same: boolean, pair: string, bin?: string }} Plan */
/** @typedef {{ context: string, state: string, description?: string | null, target_url?: string | null, creator?: { login?: string } | null }} Status */
/** @typedef {{ name?: string, passed?: boolean, explanation?: string }} Grade */
/** @typedef {{ error?: string | null, aborted?: unknown, skippedPaidGraders?: boolean, costUsd?: number, graders?: Grade[] }} Run */
/** @typedef {{ partial?: boolean, partialReason?: string, costUsd?: number, cases?: { name: string, aggregates?: { score?: number }, arms?: { with?: Run[] } }[] }} Doc */

/** Code-unit order, so no locale changes it. @param {string} a @param {string} b */
const byCode = (a, b) => (a < b ? -1 : Number(a > b));

/** @param {string} root */
export const caseNames = (root) => fs.readdirSync(path.join(root, CASES), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(byCode);

/** The graders of one case, by file name. @param {string} root @param {string} name */
export const graderNames = (root, name) => fs.readdirSync(path.join(root, CASES, name, 'graders')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort(byCode);

/** What the graders of a run that threw said: Claude Code's words, to match and never to print. @param {Run} r */
const thrown = (r) => (r.graders ?? []).map((g) => String(g.explanation ?? '')).filter((e) => e.startsWith('grader threw: '));

/** Every file under dir with its bytes, as one string. @param {string} dir */
const content = (dir) => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort(byCode)
  .filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => f + '\0' + fs.readFileSync(path.join(dir, f), 'utf8')).join('\0');

const TREE = 'method/';
/** What a pull request may give, below method/. Case matters: skill.md would replace SKILL.md on some disks. */
const ADMITTED = /^(?:skills\/[a-z0-9][a-z0-9-]*\/(?:SKILL|(?!skill\.md$)[a-z0-9][a-z0-9-]*)|agents\/[a-z0-9][a-z0-9-]*)\.md$/;
/** Claude Code runs these when a skill loads: !`command`, and a code fence opened with ```!. */
const SHELL_LINE = /(?:^|[^`!])!`|^[ \t>]*(?:`{3,}|~{3,})[ \t]*!/m;
/** The front matter that the renderer writes, line by line: nothing else may stand between its two marks. */
const HEAD_LINES = [/^# managed-by: /, /^(?:name|description|argument-hint|user-invocable|tools|disallowedTools|model|effort): /, /^(?:metadata|skills):$/,
  /^ {2}purpose: ".*"$/, /^ {2}- [a-z0-9-]+$/];

/**
 * What one git command says about one commit, as bytes.
 * @param {string} git @param {string} repo @param {string} sha @param {string} what for the error @param {string[]} args
 */
function read(git, repo, sha, what, args) {
  const p = spawnSync(git, ['-C', repo, ...args], { maxBuffer: 64 * 1024 * 1024 });
  if (p.status !== 0) throw new Error('the ' + what + ' of ' + sha + ' could not be read');
  return p.stdout;
}

/** @param {Buffer} bytes */
const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

/**
 * The method of one commit, as text: path below method/ -> content. It throws on anything that is not a regular Markdown file.
 * @param {string} git @param {string} repo @param {string} sha @returns {Record<string, string>}
 */
export function methodOf(git, repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('a version must be a full commit');
  /** @param {string[]} args */
  const ask = (args) => read(git, repo, sha, 'method', args);
  /** @type {Record<string, string>} */
  const files = {};
  for (const line of ask(['ls-tree', '-r', '-z', '--full-tree', sha, TREE + 'skills', TREE + 'agents']).toString('utf8').split('\0').filter(Boolean)) {
    const m = /^(\d+) (\w+) ([0-9a-f]+)\tmethod\/([\s\S]+)$/.exec(line);
    if (!m || m[1] !== '100644' || m[2] !== 'blob' || !ADMITTED.test(m[4])) throw new Error('refused, not a plain Markdown file of a skill or an agent: ' + JSON.stringify(m?.[4] ?? 'an entry of the tree'));
    files[m[4]] = utf8(ask(['cat-file', 'blob', m[3]]));
  }
  return files;
}

/**
 * The brief of one commit. It throws when it is missing, empty, or anything but one regular file with mode 100644.
 * @param {string} git @param {string} repo @param {string} sha
 */
export function briefOf(git, repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('a version must be a full commit');
  const entry = read(git, repo, sha, 'brief', ['ls-tree', '-z', '--full-tree', sha, BRIEF]).toString('utf8');
  const m = /^100644 blob ([0-9a-f]+)\tglobal\/AGENTS\.md\0$/.exec(entry);
  const text = m ? utf8(read(git, repo, sha, 'brief', ['cat-file', 'blob', m[1]])) : '';
  if (!text.trim()) throw new Error('refused, the brief is missing, empty or not a plain file: ' + BRIEF);
  return text;
}

/** Refuse a rendered file whose front matter holds a line the renderer does not write. @param {string} file @param {string} text */
function onlyKnownKeys(file, text) {
  const lines = text.split(/[\n\r\u0085\u2028\u2029]/);
  const end = lines.indexOf('---', 1);
  const odd = lines.slice(1, end).find((l) => !HEAD_LINES.some((re) => re.test(l)));
  if (lines[0] !== '---' || end < 1 || odd !== undefined) throw new Error('refused, front matter that is not the known fields: ' + file);
}

/**
 * A case's prompt with the brief appended to the system prompt of its runs. JSON is YAML, so the brief is one value on one
 * line; the characters that JSON leaves bare and YAML may read as a line break or refuse are escaped too. So is each hyphen
 * before another: Claude Code 2.1.355 ends the front matter at the first `---`, inside a string too.
 * @param {string} prompt the case's prompt.md @param {string} brief
 */
export function withBrief(prompt, brief) {
  const open = /^---\r?\n/.exec(prompt);
  if (!open) throw new Error('a case of the brief has no front matter');
  const value = JSON.stringify(brief).replace(/[\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')).replace(/-(?=-)/g, '\\u002d');
  return open[0] + 'append_system_prompt: ' + value + '\n' + prompt.slice(open[0].length);
}

/**
 * One version of the method and of the brief, with the default branch's cases, as a plugin.
 * @param {Record<string, string>} files what methodOf returned @param {string} root the default branch @param {string} dir
 * @param {string} brief what briefOf returned, for the cases of the brief alone
 */
export function stagePlugin(files, root, dir, brief) {
  const source = dir + '-source';
  for (const [file, text] of Object.entries(files)) {
    if (SHELL_LINE.test(text)) throw new Error('refused, a shell line that runs when the text loads: ' + file);
    fs.mkdirSync(path.dirname(path.join(source, file)), { recursive: true });
    fs.writeFileSync(path.join(source, file), text);
  }
  const { skills, agents } = load(source, 'method', process.platform);
  /** @param {string} file @param {string} text */
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('.claude-plugin/plugin.json', JSON.stringify({ name: 'method', version: '0.0.0', description: 'The working method, staged for its evals.' }) + '\n');
  for (const [name, s] of skills) put('skills/' + name + '/SKILL.md', skillMd(name, s, 'staged'));
  for (const [name, a] of agents) put('agents/' + name + '.md', claudeAgent(a, name, 'staged'));
  for (const kind of ['skills', 'agents']) {
    for (const f of fs.readdirSync(path.join(dir, kind), { recursive: true, encoding: 'utf8' }).filter((n) => n.endsWith('.md'))) onlyKnownKeys(kind + '/' + f, fs.readFileSync(path.join(dir, kind, f), 'utf8'));
  }
  // What a skill keeps beside its SKILL.md is text for the reader, with no front matter of its own.
  for (const [file, text] of Object.entries(files)) if (/^skills\/.*\/(?!SKILL)/.test(file)) put(file, text);
  fs.cpSync(path.join(root, CASES), path.join(dir, 'evals'), { recursive: true });
  for (const name of caseNames(root).filter((n) => n.startsWith(BRIEF_CASES))) {
    const prompt = path.join(dir, 'evals', name, 'prompt.md');
    fs.writeFileSync(prompt, withBrief(fs.readFileSync(prompt, 'utf8'), brief));
  }
}

/** @param {string} plugin @param {string} out */
export const evalArgs = (plugin, out) => ['plugin', 'eval', plugin, '--trust-plugin', '--no-publish', '--ablation', 'none', '--runs', String(RUNS),
  '--model', MODEL, '--judge-model', JUDGE,
  '--threshold', '0', '--max-cost-usd', String(MAX_USD), '--output-dir', out, '--report', path.join(out, 'report.html'), '--json', path.join(out, 'result.json')];

/**
 * Why Claude Code judged nothing, when the status can say what to do about it, or ''. An error's text is matched, never printed.
 * @param {Doc | null} doc @returns {'auth' | 'limit' | 'ceiling' | ''}
 */
export function blocker(doc) {
  if (doc?.partialReason === 'auth_failed') return 'auth';
  const spent = (doc?.cases ?? []).some((c) => (c.arms?.with ?? []).some((r) => [String(r.error ?? ''), ...thrown(r)].some((e) => /hit your [^\n]{0,30}limit/i.test(e))));
  if (spent) return 'limit';
  return doc?.partialReason === 'cost_ceiling' ? 'ceiling' : '';
}

/** Why a result cannot be judged, or ''. @param {Doc | null} doc @param {string[]} cases */
function unjudged(doc, cases) {
  if (!doc) return 'no result was written';
  const reason = doc.partialReason ?? '';
  if (doc.partial) return 'it stopped part-way (' + (/^[a-z_]{1,30}$/.test(reason) ? reason : 'no reason given') + ')';
  const names = (doc.cases ?? []).map((c) => c.name).sort(byCode);
  if (names.join() !== cases.join()) return names.length + ' of ' + cases.length + ' cases loaded, or under other names';
  for (const c of doc.cases ?? []) {
    const runs = c.arms?.with ?? [];
    if (runs.length !== RUNS || typeof c.aggregates?.score !== 'number') return c.name + ' has ' + runs.length + ' of ' + RUNS + ' runs, or no score';
    const bad = runs.filter((r) => r.error || r.aborted || r.skippedPaidGraders || thrown(r).length).length;
    if (bad) return c.name + ' has ' + bad + ' runs that ended on an error or without its graders';
  }
  return '';
}

/** An amount of a result, or '' when it is missing or not one. @param {unknown} v */
const usd = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? 'USD ' + v.toFixed(2) : '');
/** @param {number} n */
const count = (n) => n + (n === 1 ? ' run' : ' runs');

/** What one case of the plan cost, and over how many runs. @param {Run[]} runs */
function spent(runs) {
  const priced = runs.filter((r) => usd(r?.costUsd));
  if (!priced.length) return runs.length ? 'cost not reported for its ' + count(runs.length) : 'no run in the result';
  const failed = priced.filter((r) => r.error).length;
  const judgeless = priced.filter((r) => r.skippedPaidGraders).length;
  const notes = [failed && failed + ' ended on an error', judgeless && judgeless + ' without ' + (judgeless === 1 ? 'its' : 'their') + ' judge'].filter(Boolean);
  const unpriced = runs.length - priced.length;
  const more = unpriced === 1 ? ' more run' : ' more runs';
  return usd(priced.reduce((sum, r) => sum + /** @type {number} */ (r.costUsd), 0)) + ' for ' + count(priced.length)
    + (notes.length ? ' (' + notes.join(', ') + ')' : '')
    + (unpriced ? ', ' + unpriced + more + ' with no cost reported' : '');
}

/**
 * One version's cost lines. The names are the plan's, and a result gives numbers only, so none of its text reaches the log.
 * @param {string} who @param {Doc | null} doc @param {string[]} cases
 */
function costs(who, doc, cases) {
  if (!doc) return ['cost  ' + who + ': not reported, no result was written'];
  const total = usd(doc.costUsd);
  return ['cost  ' + who + ': ' + (total ? total + ' at list price' : 'total not reported'),
    ...cases.map((name) => 'cost  ' + who + '  ' + name + ': ' + spent(doc.cases?.find((c) => c.name === name)?.arms?.with ?? []))];
}

/** One case on both versions: is it worse, and its line. @param {string} name @param {number} was @param {number} now */
function compared(name, was, now) {
  const worse = was - now > DROP + 1e-9;
  /** @param {string} word @param {string} [note] */
  const as = (word, note = '') => ({ worse, line: word.padEnd(6) + name + ': ' + was.toFixed(2) + ' -> ' + now.toFixed(2) + note });
  if (worse) return as('WORSE');
  if (now < was) return as('lower', ' (within the limit)');
  return was === 0 && now === 0 ? as('dead', ' (it proves nothing: it fails on both)') : as('ok');
}

/**
 * The runs that each grader of one case passed, on the version in force and on the pull request's, or no line when all passed all.
 * The names are the plan's, and a result gives only whether one passed, so none of its text reaches the log.
 * @param {Plan} plan @param {string} name @param {Doc | null | undefined} base @param {Doc | null} head
 */
function checks(plan, name, base, head) {
  /** @param {Doc | null | undefined} doc @param {string} grader */
  const passed = (doc, grader) => {
    const grades = (doc?.cases?.find((c) => c.name === name)?.arms?.with ?? []).map((r) => r.graders?.find((g) => g.name === grader));
    return grades.every((g) => typeof g?.passed === 'boolean') ? grades.filter((g) => g?.passed).length : 'not reported';
  };
  const counts = (plan.checks?.[name] ?? []).map((grader) => ({ grader, was: passed(base, grader), now: passed(head, grader) }));
  if (counts.every((c) => c.was === RUNS && c.now === RUNS)) return [];
  return ['check ' + name + ': ' + counts.map((c) => c.grader + ' ' + c.was + ' -> ' + c.now).join(', ') + ' (runs passed of ' + RUNS + ')'];
}

/**
 * @param {Plan} plan @param {Doc | null} head
 * @param {Doc | null} [base] null when it wrote no result; left out when it was not run, which only an unjudged head allows
 * @returns {{ code: number, lines: string[], outcome: string }} outcome is what the workflow reads, '' for any other reason
 */
export function judge(plan, head, base) {
  const lines = ['Claude Code ' + plan.version + ', ' + plan.cases.length + ' cases, ' + RUNS + ' runs each'];
  lines.push(...costs('head', head, plan.cases),
    ...(base === undefined ? ['cost  base: the version in force was not run, because the pull request\'s version could not be judged'] : costs('base', base, plan.cases)));
  for (const [who, doc] of /** @type {const} */ ([['head', head], ['base', base]])) {
    const why = unjudged(doc ?? null, plan.cases);
    if (why) return { code: 3, outcome: blocker(doc ?? null), lines: [...lines, '::error::skills-eval: NOT JUDGED, ' + who + ': ' + why + '. Nothing here says that a skill, an agent or the brief is worse'] };
  }
  /** @param {Doc | null} doc @param {string} name */
  const score = (doc, name) => /** @type {number} */ (doc?.cases?.find((c) => c.name === name)?.aggregates?.score);
  const cases = plan.cases.map((name) => compared(name, score(base ?? null, name), score(head, name)));
  const worse = cases.filter((c) => c.worse).length;
  const [now, was] = [head?.costUsd, base?.costUsd];
  const both = usd(now) && usd(was) ? usd(/** @type {number} */ (now) + /** @type {number} */ (was)) + ' at list price' : 'total not reported';
  lines.push(...cases.map((c) => c.line), ...plan.cases.flatMap((name) => checks(plan, name, base, head)), 'cost  ' + both + ', both versions',
    worse ? '::error::skills-eval: ' + worse + ' of ' + plan.cases.length + ' cases are worse than the version in force. The result is final for these two texts: change the text'
      : 'skills-eval: PASS, no case is worse than the version in force');
  return { code: worse ? 1 : 0, lines, outcome: worse ? 'failure' : 'success' };
}

/** The commit that the pull request grew from: what its base gained since is not the pull request's change. @param {string} git @param {string} repo @param {string} base @param {string} head */
function mergeBase(git, repo, base, head) {
  for (const sha of [base, head]) if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('a version must be a full commit');
  const p = spawnSync(git, ['-C', repo, 'merge-base', base, head], { encoding: 'utf8' });
  if (p.status !== 0) throw new Error('the merge base of the pull request could not be read');
  return p.stdout.trim();
}

/** Whether two commits hold the same skills, agents and brief, as git compares them. @param {string} git @param {string} repo @param {string} a @param {string} b */
function sameTexts(git, repo, a, b) {
  const p = spawnSync(git, ['-C', repo, 'diff', '--quiet', '--no-ext-diff', a, b, '--', TREE + 'skills', TREE + 'agents', BRIEF]);
  if (p.status !== 0 && p.status !== 1) throw new Error('the two versions could not be compared');
  return p.status === 0;
}

/**
 * Stage both versions and name their pair: the two texts, the cases and everything that the result depends on.
 * @param {{ root: string, repo?: string, work: string, head: string, base: string, version: string }} input
 *   root holds the cases and repo the commits: the same checkout, except in the suite
 * @returns {Plan} with no pair, and nothing staged, when no skill, no agent and not the brief changed
 */
export function compare({ root, repo = root, work, head, base, version }) {
  const git = onPath('git', process.env);
  if (!git) throw new Error('git is needed');
  const from = mergeBase(git, repo, base, head);
  fs.mkdirSync(work, { recursive: true });
  // Before staging: what main does not admit yet, already merged into the base, is no fault of a pull request that leaves it alone.
  if (sameTexts(git, repo, from, head)) return { version, cases: [], same: true, pair: '' };
  for (const [name, sha] of /** @type {const} */ ([['head', head], ['base', from]])) {
    try {
      stagePlugin(methodOf(git, repo, sha), root, path.join(work, name), briefOf(git, repo, sha));
    } catch (e) {
      throw new Error(name + ': ' + /** @type {Error} */ (e).message, { cause: e });
    }
  }
  const [now, was] = ['head', 'base'].map((v) => content(path.join(work, v)));
  const pair = createHash('sha256').update(JSON.stringify([version, MODEL, JUDGE, RUNS, DROP, was, now])).digest('hex').slice(0, 16);
  const cases = caseNames(root);
  const plan = { version, cases, checks: Object.fromEntries(cases.map((name) => [name, graderNames(root, name)])), same: now === was, pair };
  fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(plan) + '\n');
  return plan;
}

/**
 * The result that a pair already has, from the statuses of the pull request's commits. Only this repository's workflows count,
 * and a status that says nothing was judged (error) is no result. A failure wins over a success, so no order of runs hides it.
 * @param {string} pair @param {Status[]} statuses @returns {{ state: string, url: string } | null}
 */
export function known(pair, statuses) {
  const mine = statuses.filter((s) => s.context === STATUS && s.creator?.login === 'github-actions[bot]' && (s.description ?? '').endsWith(' [' + pair + ']'));
  const found = mine.find((s) => s.state === 'failure') ?? mine.find((s) => s.state === 'success');
  return found ? { state: found.state, url: found.target_url ?? '' } : null;
}

/** Every status on the pull request's own commits, the newest 100. @param {string} repo @param {string} base @param {string} head @param {string} repository @returns {Status[]} */
function statusesOf(repo, base, head, repository) {
  /** @param {string} tool @param {string[]} args */
  const ask = (tool, args) => {
    const p = spawnSync(onPath(tool, process.env) ?? tool, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (p.status !== 0) throw new Error('the results already posted could not be read');
    return p.stdout;
  };
  return ask('git', ['-C', repo, 'rev-list', '--first-parent', '-n', '100', head, '^' + base]).split('\n').filter(Boolean)
    .flatMap((sha) => JSON.parse(ask('gh', ['api', 'repos/' + repository + '/commits/' + sha + '/statuses?per_page=100'])));
}

/**
 * What the workflow reads. outcome of compare: same, success or failure, or empty when the cases must run; of run: success,
 * failure, auth, limit, ceiling or empty; of locate: what that function says.
 * @param {Record<string, string>} values */
function output(values) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(values).map(([k, v]) => k + '=' + v + '\n').join(''));
}

/**
 * Run the prepared versions and print the comparison.
 * @param {string} work @param {(line: string) => void} log @returns {{ code: number, outcome: string }}
 */
export function run(work, log) {
  const token = process.env[TOKEN];
  if (!token) throw new Error(TOKEN + ' is not set, so nothing ran');
  /** @type {Plan} */
  const plan = JSON.parse(fs.readFileSync(path.join(work, 'plan.json'), 'utf8'));
  const bin = plan.bin;
  if (!bin) throw new Error('Claude Code is not installed, so nothing ran');
  /** @param {string} version @returns {Doc | null} */
  const one = (version) => {
    const out = path.join(work, 'out-' + version);
    const home = path.join(work, 'home-' + version);
    fs.mkdirSync(out);
    fs.mkdirSync(home);
    // What it prints can hold a prompt or an answer, so it is dropped: only the exit code is said.
    const p = spawnSync(bin, evalArgs(path.join(work, version), out), { cwd: home, env: { ...validatorEnv(home), [TOKEN]: token }, stdio: 'ignore', timeout: 40 * 60000 });
    if (p.status !== 0) log('claude plugin eval, ' + version + ': exit ' + (p.status ?? p.signal));
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8'));
      return p.status === 0 ? doc : { ...doc, partial: true, partialReason: doc.partialReason ?? 'exit_not_zero' };
    } catch {
      return null;
    }
  };
  const head = one('head');
  // Nothing can be judged without the head's result, so the version in force would only spend again.
  const { code, lines, outcome } = judge(plan, head, unjudged(head, plan.cases) ? undefined : one('base'));
  lines.forEach(log);
  return { code, outcome };
}

/**
 * What the `tests` run that woke the workflow leaves to do, judged on the pull request as it is now. outcome: '' evaluate it;
 * pending, its tests did not pass; fork, it comes from another repository; none, post nothing, for another run judges it or nobody.
 * @param {import('../../src/lib/gh.js').ToolRunner} exec @param {string} repository @param {Record<string, any>} wr
 * @returns {{ number: string, head: string, base: string, outcome: '' | 'pending' | 'fork' | 'none' }}
 */
export function locate(exec, repository, wr) {
  const none = /** @type {const} */ ({ number: '', head: '', base: '', outcome: 'none' });
  const sha = String(wr.head_sha);
  if (!/^[0-9a-f]{40}$/.test(sha)) return none;
  const { numbers } = resolveRun(exec, repository, wr);
  // A run from another repository says nothing about ours, even when a fork's head is one of our commits.
  if (wr.head_repository?.full_name !== repository) return numbers.length ? none : { ...none, head: sha, outcome: 'fork' };
  // A head that moved has its own `tests` run, so this one says nothing about it.
  const here = numbers.map((n) => JSON.parse(ask(exec, 'gh', ['api', 'repos/' + repository + '/pulls/' + n])))
    .filter((p) => p.state === 'open' && p.head.repo?.full_name === repository && p.head.sha === sha && BASES.includes(p.base.ref));
  // Into main the merge base is the older one, so more of the change is compared.
  const pr = here.find((p) => p.base.ref === RELEASE) ?? here[0];
  if (pr) return { number: String(pr.number), head: sha, base: pr.base.sha, outcome: wr.conclusion === 'success' ? '' : 'pending' };
  return none;
}

/** compare, and what it means for the workflow. @param {Record<string, string>} options @param {string} version @param {(line: string) => void} log */
function first({ work, head = '', base = '' }, version, log) {
  const plan = compare({ root: ROOT, work, head, base, version });
  if (plan.same) {
    output({ pair: '', outcome: 'same' });
    log('skills-eval: this pull request changes no skill, agent or brief, so there is nothing to compare and no model was called');
    return 0;
  }
  const before = known(plan.pair, statusesOf(ROOT, base, head, process.env.REPOSITORY ?? ''));
  output({ pair: plan.pair, outcome: before?.state ?? '' });
  if (!before) {
    log('skills-eval: a skill, agent or brief changed; pair ' + plan.pair + ', ' + plan.cases.length + ' cases, ' + RUNS + ' runs each on both versions');
    return 0;
  }
  const failed = before.state === 'failure';
  log((failed ? '::error::' : '') + 'skills-eval: these two texts were judged already (' + before.state + '), and that result is final: ' + before.url);
  return failed ? 1 : 0;
}

/** @param {string[]} argv */
export function main(argv) {
  const [command, ...rest] = argv;
  const options = Object.fromEntries(rest.map((a) => /^--(head|base|work)=(.+)$/.exec(a)?.slice(1) ?? [a, '']));
  /** @param {string} line */
  const log = (line) => void process.stdout.write(line + '\n');
  const known = command === 'locate' || (['compare', 'install', 'run'].includes(command) && options.work && path.isAbsolute(options.work));
  if (!known) {
    log('usage: skills-eval.js locate | compare --head=<sha> --base=<sha> --work=<absolute dir> | install --work=<absolute dir> | run --work=<absolute dir>');
    return 2;
  }
  try {
    if (command === 'run') {
      if (!process.env[TOKEN]) output({ outcome: 'auth' });
      const { code, outcome } = run(options.work, log);
      if (outcome) output({ outcome });
      return code;
    }
    if (process.env[TOKEN]) throw new Error(command + ' must not hold ' + TOKEN);
    if (command === 'locate') {
      const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH ?? '', 'utf8'));
      const found = locate(toolRunner(ROOT, process.env, process.platform), process.env.REPOSITORY ?? '', event.workflow_run);
      output(found);
      log('skills-eval: ' + ({ '': 'pull request #' + found.number + ' is to evaluate', pending: 'pull request #' + found.number + ' waits for its tests',
        fork: 'a pull request from a fork is not evaluated', none: 'no open pull request of this repository has this head, so nothing is posted' })[found.outcome]);
      return 0;
    }
    const version = readRecord(fs.readFileSync(RECORD, 'utf8'));
    if (command === 'install') {
      const file = path.join(options.work, 'plan.json');
      const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
      fs.writeFileSync(file, JSON.stringify({ ...plan, ...realTools(options.work).install(version) }) + '\n');
      return 0;
    }
    return first(options, version, log);
  } catch (e) {
    log('::error::skills-eval: NOT JUDGED: ' + /** @type {Error} */ (e).message);
    return 3;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
