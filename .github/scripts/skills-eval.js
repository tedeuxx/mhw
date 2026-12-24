// skills-eval (#758, ADR-0062; PRD decision 59, layer 4): `claude plugin eval` over the method of this pull request and
// over the version in force, with the same cases, and red when a case got worse. It calls a model, so the workflow
// .github/workflows/skills-eval.yml starts it only when the owner's token exists and never for a fork.
//
//   prepare --base=<sha> --work=<dir>   install Claude Code at the version in .github/changelog-review.json, and stage the
//                                       head and the base as two throwaway plugins. It needs no token and must get none.
//   run --work=<dir>                    run the cases on both, compare, print. It needs CLAUDE_CODE_OAUTH_TOKEN.
//
// A plugin here is method/skills, method/agents and test/evals: no hook, no MCP server, no script that Claude Code would
// start. The agent under test gets the Skill tool alone, so it cannot read a file, run a command or reach a host.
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
import { KINDS, ROOT, realTools, validatorEnv } from './native-validation.js';

export const TOKEN = 'CLAUDE_CODE_OAUTH_TOKEN';
export const CASES = path.join('test', 'evals');
export const RUNS = 3;
/** Per version, at list price. A bound against a runaway, not an estimate: what one run costs is not known. */
export const MAX_USD = 10;

/** @typedef {{ version: string, bin: string, cases: string[], same: boolean }} Plan */
/** @typedef {{ error?: string | null, aborted?: unknown, skippedPaidGraders?: boolean }} Run */
/** @typedef {{ partial?: boolean, partialReason?: string, costUsd?: number, cases?: { name: string, aggregates?: { score?: number }, arms?: { with?: Run[] } }[] }} Doc */

/** @param {string} root */
export const caseNames = (root) => fs.readdirSync(path.join(root, CASES), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

/** Every file under dir with its bytes, as one string. @param {string} dir */
const content = (dir) => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()
  .filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => f + '\0' + fs.readFileSync(path.join(dir, f), 'utf8')).join('\0');

/**
 * One version of the method, with the cases of the head, as a plugin.
 * @param {string} method the directory that holds skills and agents @param {string} root the head @param {string} dir
 */
export function stagePlugin(method, root, dir) {
  fs.mkdirSync(path.join(dir, '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'method', version: '0.0.0', description: 'The working method, staged for its evals.' }) + '\n');
  for (const kind of KINDS) {
    const from = path.join(method, kind);
    if (!fs.existsSync(from)) throw new Error('this version holds no method/' + kind);
    fs.cpSync(from, path.join(dir, kind), { recursive: true });
  }
  fs.cpSync(path.join(root, CASES), path.join(dir, 'evals'), { recursive: true });
}

/** @param {string} plugin @param {string} out */
export const evalArgs = (plugin, out) => ['plugin', 'eval', plugin, '--trust-plugin', '--no-publish', '--ablation', 'none', '--runs', String(RUNS),
  '--threshold', '0', '--max-cost-usd', String(MAX_USD), '--output-dir', out, '--report', path.join(out, 'report.html'), '--json', path.join(out, 'result.json')];

/** Why a result cannot be judged, or ''. @param {Doc | null} doc @param {string[]} cases */
function unjudged(doc, cases) {
  if (!doc) return 'no result was written';
  if (doc.partial) return 'it stopped part-way (' + (/^[a-z_]{1,30}$/.test(doc.partialReason ?? '') ? doc.partialReason : 'no reason given') + ')';
  const names = (doc.cases ?? []).map((c) => c.name).sort();
  if (names.join() !== cases.join()) return names.length + ' of ' + cases.length + ' cases loaded, or under other names';
  for (const c of doc.cases ?? []) {
    const runs = c.arms?.with ?? [];
    if (runs.length !== RUNS || typeof c.aggregates?.score !== 'number') return c.name + ' has ' + runs.length + ' of ' + RUNS + ' runs, or no score';
    const bad = runs.filter((r) => r.error || r.aborted || r.skippedPaidGraders).length;
    if (bad) return c.name + ' has ' + bad + ' runs that ended on an error or without its graders';
  }
  return '';
}

/**
 * @param {Plan} plan @param {Doc | null} head @param {Doc | null} base null when both versions carry the same method
 * @returns {{ code: number, lines: string[] }}
 */
export function judge(plan, head, base) {
  const lines = ['Claude Code ' + plan.version + ', ' + plan.cases.length + ' cases, ' + RUNS + ' runs each'];
  for (const [who, doc] of /** @type {[string, Doc | null][]} */ (plan.same ? [['head', head]] : [['head', head], ['base', base]])) {
    const why = unjudged(doc, plan.cases);
    if (why) return { code: 3, lines: [...lines, '::error::skills-eval: NOT JUDGED, ' + who + ': ' + why + '. Nothing here says that a skill is worse'] };
  }
  /** @param {Doc | null} doc @param {string} name */
  const score = (doc, name) => /** @type {number} */ (doc?.cases?.find((c) => c.name === name)?.aggregates?.score);
  let worse = 0;
  for (const name of plan.cases) {
    const now = score(head, name);
    if (plan.same) {
      lines.push('info  ' + name + ': ' + now.toFixed(2));
      continue;
    }
    const was = score(base, name);
    const lost = was - now > 1 / RUNS + 1e-9;
    if (lost) worse++;
    lines.push((lost ? 'WORSE ' : now < was ? 'lower ' : was === 0 && now === 0 ? 'dead  ' : 'ok    ') + name + ': ' + was.toFixed(2) + ' -> ' + now.toFixed(2)
      + (!lost && now < was ? ' (within one run)' : was === 0 && now === 0 ? ' (it proves nothing: it fails on both)' : ''));
  }
  const cost = (head?.costUsd ?? 0) + (base?.costUsd ?? 0);
  lines.push('cost  USD ' + cost.toFixed(2) + ' at list price, both versions');
  lines.push(plan.same ? 'skills-eval: the method is the one in force, so nothing was compared; the scores only inform'
    : worse ? '::error::skills-eval: ' + worse + ' of ' + plan.cases.length + ' cases are worse than the version in force'
      : 'skills-eval: PASS, no case is worse than the version in force');
  return { code: worse ? 1 : 0, lines };
}

/**
 * @param {{ root: string, work: string, base: string, install: () => { version: string, bin: string } }} input
 * @returns {Plan}
 */
export function prepare({ root, work, base, install }) {
  if (process.env[TOKEN]) throw new Error('prepare must not hold ' + TOKEN);
  if (!/^[0-9a-f]{40}$/.test(base)) throw new Error('--base must be a full commit');
  const git = onPath('git', process.env);
  const tar = onPath('tar', process.env);
  if (!git || !tar) throw new Error('git and tar are needed');
  const old = path.join(work, 'base-source');
  const tarball = path.join(work, 'base.tar');
  fs.mkdirSync(old, { recursive: true });
  for (const [exe, args] of /** @type {const} */ ([
    [git, ['-C', root, 'archive', '--format=tar', '-o', tarball, base, 'method/skills', 'method/agents']], [tar, ['-xf', tarball, '-C', old]]])) {
    const p = spawnSync(exe, args, { encoding: 'utf8' });
    if (p.status !== 0) throw new Error('the method of the base could not be read: ' + (p.stderr || String(p.error)).trim().split('\n')[0]);
  }
  stagePlugin(path.join(root, 'method'), root, path.join(work, 'head'));
  stagePlugin(path.join(old, 'method'), root, path.join(work, 'base'));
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
  const options = Object.fromEntries(rest.map((a) => /^--(base|work)=(.+)$/.exec(a)?.slice(1) ?? [a, '']));
  /** @param {string} line */
  const log = (line) => void process.stdout.write(line + '\n');
  if (!options.work || !path.isAbsolute(options.work) || !['prepare', 'run'].includes(command)) {
    log('usage: skills-eval.js prepare --base=<sha> --work=<absolute dir> | run --work=<absolute dir>');
    return 2;
  }
  try {
    if (command === 'run') return run(options.work, log);
    const install = () => realTools(options.work).install(readRecord(fs.readFileSync(RECORD, 'utf8')));
    const plan = prepare({ root: ROOT, work: options.work, base: options.base ?? '', install });
    log('prepared: Claude Code ' + plan.version + ', ' + plan.cases.length + ' cases, the method ' + (plan.same ? 'equals' : 'differs from') + ' the version in force');
    return 0;
  } catch (e) {
    log('::error::skills-eval: NOT JUDGED: ' + /** @type {Error} */ (e).message);
    return 3;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
