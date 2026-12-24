// skills-eval (#758, ADR-0062; PRD decision 59, layer 4): `claude plugin eval` over the method of this pull request and
// over the version in force, with the same cases, and red when a case got worse. It calls a model, so the workflow
// .github/workflows/skills-eval.yml starts it only when the environment that holds the owner's token exists, and never for a fork.
//
//   prepare --head=<sha> --base=<sha> --work=<dir>   install Claude Code at the version in .github/changelog-review.json, and
//                                       stage the two versions as throwaway plugins. It needs no token and must get none.
//   run --work=<dir>                    run the cases on both, compare, print. It needs CLAUDE_CODE_OAUTH_TOKEN.
//
// Everything that runs is the default branch's: this script, the renderer it imports, the workflow and the cases. A pull
// request gives text only. `--trust-plugin` makes Claude Code run what a plugin carries, and a skill's front matter can
// carry a hook, so stagePlugin admits no more than it knows: regular Markdown files read from git's objects, never checked
// out; front matter parsed by the renderer and written again from the parsed fields, so any other key stops it; and no
// shell line in a body. The agent under test gets the Skill tool alone: no file, no command, no host.
//
// Worse means that a case lost more than one of its RUNS runs' worth of score. One run is within what the same text gives
// twice; the limit is a choice, not a measurement. When both versions carry the same method there is nothing to compare:
// the head still runs, and its scores only inform.
//
// The log is public. It gets case names, scores, counts, the cost and the version, never a prompt, an answer, a judge's
// words or what Claude Code printed; the reports stay in <dir>, and nothing uploads them.
//
// Exit 0 no case is worse; 1 a case is worse; 3 nothing was judged: a run missing, cut short or ended on an error, which
// scores zero and would read as a worse skill. node: modules and the scripts beside it only; Linux and macOS.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';
import { readRecord, RECORD } from './changelog-review.js';
import { ROOT, realTools, validatorEnv } from './native-validation.js';
import { claudeAgent, load, skillMd } from '../../src/render/method.js';

export const TOKEN = 'CLAUDE_CODE_OAUTH_TOKEN';
export const CASES = path.join('test', 'evals');
export const RUNS = 3;
/** Per version, at list price. A bound against a runaway, not an estimate: what one run costs is not known. */
export const MAX_USD = 10;

/** @typedef {{ version: string, bin: string, cases: string[], same: boolean }} Plan */
/** @typedef {{ error?: string | null, aborted?: unknown, skippedPaidGraders?: boolean }} Run */
/** @typedef {{ partial?: boolean, partialReason?: string, costUsd?: number, cases?: { name: string, aggregates?: { score?: number }, arms?: { with?: Run[] } }[] }} Doc */

/** Code-unit order, so no locale changes it. @param {string} a @param {string} b */
const byCode = (a, b) => (a < b ? -1 : Number(a > b));

/** @param {string} root */
export const caseNames = (root) => fs.readdirSync(path.join(root, CASES), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(byCode);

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
 * The method of one commit, as text: path below method/ -> content. It throws on anything that is not a regular Markdown file.
 * @param {string} git @param {string} repo @param {string} sha @returns {Record<string, string>}
 */
export function methodOf(git, repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('a version must be a full commit');
  /** @param {string[]} args */
  const ask = (args) => {
    const p = spawnSync(git, ['-C', repo, ...args], { maxBuffer: 64 * 1024 * 1024 });
    if (p.status !== 0) throw new Error('the method of ' + sha + ' could not be read');
    return p.stdout;
  };
  /** @type {Record<string, string>} */
  const files = {};
  for (const line of ask(['ls-tree', '-r', '-z', '--full-tree', sha, TREE + 'skills', TREE + 'agents']).toString('utf8').split('\0').filter(Boolean)) {
    const m = /^(\d+) (\w+) ([0-9a-f]+)\tmethod\/([\s\S]+)$/.exec(line);
    if (!m || m[1] !== '100644' || m[2] !== 'blob' || !ADMITTED.test(m[4])) throw new Error('refused, not a plain Markdown file of a skill or an agent: ' + JSON.stringify(m?.[4] ?? 'an entry of the tree'));
    files[m[4]] = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(ask(['cat-file', 'blob', m[3]]));
  }
  return files;
}

/** Refuse a rendered file whose front matter holds a line the renderer does not write. @param {string} file @param {string} text */
function onlyKnownKeys(file, text) {
  const lines = text.split(/[\n\r\u0085\u2028\u2029]/);
  const end = lines.indexOf('---', 1);
  const odd = lines.slice(1, end).find((l) => !HEAD_LINES.some((re) => re.test(l)));
  if (lines[0] !== '---' || end < 1 || odd !== undefined) throw new Error('refused, front matter that is not the known fields: ' + file);
}

/**
 * One version of the method, with the default branch's cases, as a plugin.
 * @param {Record<string, string>} files what methodOf returned @param {string} root the default branch @param {string} dir
 */
export function stagePlugin(files, root, dir) {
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
}

/** @param {string} plugin @param {string} out */
export const evalArgs = (plugin, out) => ['plugin', 'eval', plugin, '--trust-plugin', '--no-publish', '--ablation', 'none', '--runs', String(RUNS),
  '--threshold', '0', '--max-cost-usd', String(MAX_USD), '--output-dir', out, '--report', path.join(out, 'report.html'), '--json', path.join(out, 'result.json')];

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
    const bad = runs.filter((r) => r.error || r.aborted || r.skippedPaidGraders).length;
    if (bad) return c.name + ' has ' + bad + ' runs that ended on an error or without its graders';
  }
  return '';
}

/** One case on both versions: is it worse, and its line. @param {string} name @param {number} was @param {number} now */
function compared(name, was, now) {
  const worse = was - now > 1 / RUNS + 1e-9;
  /** @param {string} word @param {string} [note] */
  const as = (word, note = '') => ({ worse, line: word.padEnd(6) + name + ': ' + was.toFixed(2) + ' -> ' + now.toFixed(2) + note });
  if (worse) return as('WORSE');
  if (now < was) return as('lower', ' (within one run)');
  return was === 0 && now === 0 ? as('dead', ' (it proves nothing: it fails on both)') : as('ok');
}

/** @param {Plan} plan @param {number} worse */
function verdict(plan, worse) {
  if (plan.same) return 'skills-eval: the method is the one in force, so nothing was compared; the scores only inform';
  return worse ? '::error::skills-eval: ' + worse + ' of ' + plan.cases.length + ' cases are worse than the version in force'
    : 'skills-eval: PASS, no case is worse than the version in force';
}

/**
 * @param {Plan} plan @param {Doc | null} head @param {Doc | null} base null when both versions carry the same method
 * @returns {{ code: number, lines: string[] }}
 */
export function judge(plan, head, base) {
  const lines = ['Claude Code ' + plan.version + ', ' + plan.cases.length + ' cases, ' + RUNS + ' runs each'];
  /** @type {[string, Doc | null][]} */
  const read = plan.same ? [['head', head]] : [['head', head], ['base', base]];
  for (const [who, doc] of read) {
    const why = unjudged(doc, plan.cases);
    if (why) return { code: 3, lines: [...lines, '::error::skills-eval: NOT JUDGED, ' + who + ': ' + why + '. Nothing here says that a skill is worse'] };
  }
  /** @param {Doc | null} doc @param {string} name */
  const score = (doc, name) => /** @type {number} */ (doc?.cases?.find((c) => c.name === name)?.aggregates?.score);
  const cases = plan.cases.map((name) => {
    const now = score(head, name);
    return plan.same ? { worse: false, line: 'info  ' + name + ': ' + now.toFixed(2) } : compared(name, score(base, name), now);
  });
  const worse = cases.filter((c) => c.worse).length;
  const cost = (head?.costUsd ?? 0) + (base?.costUsd ?? 0);
  lines.push(...cases.map((c) => c.line), 'cost  USD ' + cost.toFixed(2) + ' at list price, both versions', verdict(plan, worse));
  return { code: worse ? 1 : 0, lines };
}

/**
 * @param {{ root: string, repo?: string, work: string, head: string, base: string, install: () => { version: string, bin: string } }} input
 *   root holds the cases and repo the commits: the same checkout, except in the suite
 * @returns {Plan}
 */
export function prepare({ root, repo = root, work, head, base, install }) {
  if (process.env[TOKEN]) throw new Error('prepare must not hold ' + TOKEN);
  const git = onPath('git', process.env);
  if (!git) throw new Error('git is needed');
  fs.mkdirSync(work, { recursive: true });
  for (const [name, sha] of /** @type {const} */ ([['head', head], ['base', base]])) {
    try {
      stagePlugin(methodOf(git, repo, sha), root, path.join(work, name));
    } catch (e) {
      throw new Error(name + ': ' + /** @type {Error} */ (e).message, { cause: e });
    }
  }
  const plan = { ...install(), cases: caseNames(root), same: content(path.join(work, 'head')) === content(path.join(work, 'base')) };
  fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(plan) + '\n');
  return plan;
}

/** Run the prepared versions and print the comparison. @param {string} work @param {(line: string) => void} log */
export function run(work, log) {
  const token = process.env[TOKEN];
  if (!token) throw new Error(TOKEN + ' is not set, so nothing ran');
  /** @type {Plan} */
  const plan = JSON.parse(fs.readFileSync(path.join(work, 'plan.json'), 'utf8'));
  /** @param {string} version @returns {Doc | null} */
  const one = (version) => {
    const out = path.join(work, 'out-' + version);
    const home = path.join(work, 'home-' + version);
    fs.mkdirSync(out);
    fs.mkdirSync(home);
    // What it prints can hold a prompt or an answer, so it is dropped: only the exit code is said.
    const p = spawnSync(plan.bin, evalArgs(path.join(work, version), out), { cwd: home, env: { ...validatorEnv(home), [TOKEN]: token }, stdio: 'ignore', timeout: 40 * 60000 });
    if (p.status !== 0) log('claude plugin eval, ' + version + ': exit ' + (p.status ?? p.signal));
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8'));
      return p.status === 0 ? doc : { ...doc, partial: true, partialReason: doc.partialReason ?? 'exit_not_zero' };
    } catch {
      return null;
    }
  };
  const head = one('head');
  const { code, lines } = judge(plan, head, plan.same ? null : one('base'));
  lines.forEach(log);
  return code;
}

/** @param {string[]} argv */
export function main(argv) {
  const [command, ...rest] = argv;
  const options = Object.fromEntries(rest.map((a) => /^--(head|base|work)=(.+)$/.exec(a)?.slice(1) ?? [a, '']));
  /** @param {string} line */
  const log = (line) => void process.stdout.write(line + '\n');
  if (!options.work || !path.isAbsolute(options.work) || !['prepare', 'run'].includes(command)) {
    log('usage: skills-eval.js prepare --head=<sha> --base=<sha> --work=<absolute dir> | run --work=<absolute dir>');
    return 2;
  }
  try {
    if (command === 'run') return run(options.work, log);
    const install = () => realTools(options.work).install(readRecord(fs.readFileSync(RECORD, 'utf8')));
    const plan = prepare({ root: ROOT, work: options.work, head: options.head ?? '', base: options.base ?? '', install });
    log('prepared: Claude Code ' + plan.version + ', ' + plan.cases.length + ' cases, the method ' + (plan.same ? 'equals' : 'differs from') + ' the version in force');
    return 0;
  } catch (e) {
    log('::error::skills-eval: NOT JUDGED: ' + /** @type {Error} */ (e).message);
    return 3;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
