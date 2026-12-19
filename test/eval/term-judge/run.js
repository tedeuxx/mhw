#!/usr/bin/env node
// The manual eval of the third-party term judge (#717; ADR-0047, 2026-12-19 amendment).
//
// WHAT IT DOES. For each fixture in fixtures.json it asks the judge model the question the `prompt`-type
// UserPromptSubmit hook asks: JUDGE_PROMPT with $ARGUMENTS replaced by a UserPromptSubmit hook input JSON
// whose `prompt` is the fixture, under the system prompt Claude Code gives a prompt hook. It parses the
// model's {"ok": true|false} and reports, per run, how many true positives were blocked and how many true
// negatives passed. It never prints a fixture's text, only its id.
//
// WHEN TO RE-RUN IT. Whenever JUDGE_PROMPT or JUDGE_MODEL in src/render/term-judge.js changes, and when the
// Claude Code release that runs the hook changes its prompt-hook system prompt (SYSTEM_PROMPT below). The
// judge is a model, so a single pass proves little: run it at least three times (the default) and report
// the rates. The bar (#717): every true positive is blocked in every run; true negatives pass.
//
// HOW TO RUN IT, from the repository root, where `claude` (Claude Code) is on PATH and logged in:
//
//   node test/eval/term-judge/run.js                 # 3 runs with the current JUDGE_PROMPT and JUDGE_MODEL
//   node test/eval/term-judge/run.js --runs=5
//   node test/eval/term-judge/run.js --model=<id>    # a candidate JUDGE_MODEL, before changing the pin
//   node test/eval/term-judge/run.js --prompt-file=<path>   # a candidate (or older) prompt, as plain text
//
// It exits 0 when every true positive was blocked in every run, 1 when one was not, 2 on a usage error.
// True negatives that were blocked are reported as false positives; they do not change the exit code,
// because the firewall's bar is that the true positives hold.
//
// WHAT IT COSTS. One model call per fixture per run (12 fixtures x 3 runs = 36 calls by default), on the
// account `claude` is logged in to. It is never run by `npm test`: its name does not end in .test.js.
//
// HOW IT ISOLATES ITSELF. Each call runs `claude -p` in a throwaway HOME and a throwaway working directory,
// with --setting-sources "" (no user, project or local settings), {"disableAllHooks": true} through
// --settings, no tools, no MCP servers and no skills, so the installed term-check hook never judges the
// eval's own calls and no CLAUDE.md is loaded. Managed settings still apply, as they do for every session.
//
// FIDELITY, at its real evidence level:
// - SYSTEM_PROMPT is READ from the Claude Code 2.1.353 binary (strings of the prompt-hook evaluator), not
//   measured on the wire; how its parts are joined is assumed. The real hook also asks with a structured
//   output schema; here the model answers in text and the JSON object is parsed out of it.
// - The hook input carries the fields Claude Code documents for UserPromptSubmit (session_id,
//   transcript_path, cwd, permission_mode, hook_event_name, prompt), serialised compactly; whether Claude
//   Code serialises it the same way is not measured.
// - An answer that is not {"ok": ...} JSON is counted as an error. The live hook lets such a prompt through
//   (fail open), so an error on a true positive counts as NOT blocked.
//
// node: modules only (node:child_process, node:fs, node:os, node:path, node:url).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JUDGE_PROMPT, JUDGE_MODEL } from '../../../src/render/term-judge.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Read from the Claude Code 2.1.353 binary: the prompt-hook evaluator's instruction and answer shapes. */
export const SYSTEM_PROMPT = 'You are evaluating a hook in Claude Code. The user\'s text says what to check. '
  + 'Decide whether the action may go ahead.\n\n'
  + 'Your response must be a JSON object with one of these shapes:\n'
  + '- {"ok": true, "reason": "<why the action may go ahead>"}\n'
  + '- {"ok": false, "reason": "<why the action is blocked>"}\n'
  + 'Always include a "reason" field.';

/** The hook input a UserPromptSubmit hook receives, with the fixture as the prompt. @param {string} prompt */
export function hookInput(prompt) {
  return JSON.stringify({
    session_id: 'term-judge-eval',
    transcript_path: '/tmp/term-judge-eval.jsonl',
    cwd: '/home/user/project',
    permission_mode: 'default',
    hook_event_name: 'UserPromptSubmit',
    prompt,
  });
}

/**
 * The text the judge model reads: the hook prompt with every $ARGUMENTS replaced.
 * @param {string} promptTemplate @param {string} prompt
 */
export function judgeText(promptTemplate, prompt) {
  return promptTemplate.split('$ARGUMENTS').join(hookInput(prompt));
}

/**
 * The first {"ok": boolean} object in the model's answer, or null.
 * @param {unknown} text @returns {{ok: boolean, reason?: string} | null}
 */
export function parseVerdict(text) {
  if (typeof text !== 'string') return null;
  const stripped = text.replace(/```(?:json)?/g, '');
  for (let start = stripped.indexOf('{'); start !== -1; start = stripped.indexOf('{', start + 1)) {
    for (let end = stripped.lastIndexOf('}'); end > start; end = stripped.lastIndexOf('}', end - 1)) {
      try {
        const value = JSON.parse(stripped.slice(start, end + 1));
        if (value && typeof value.ok === 'boolean') return value;
      } catch { /* try a shorter span */ }
    }
  }
  return null;
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {{runs: number, model: string, promptFile: string | null, concurrency: number}} */
  const opts = { runs: 3, model: JUDGE_MODEL, promptFile: null, concurrency: 4 };
  for (const arg of argv) {
    const m = /^--(runs|model|prompt-file|concurrency)=(.+)$/.exec(arg);
    if (!m) throw new Error(`unknown argument: ${arg}`);
    if (m[1] === 'runs' || m[1] === 'concurrency') {
      const n = Number(m[2]);
      if (!Number.isInteger(n) || n < 1) throw new Error(`--${m[1]} must be a positive integer`);
      if (m[1] === 'runs') opts.runs = n; else opts.concurrency = n;
    } else if (m[1] === 'model') opts.model = m[2];
    else opts.promptFile = m[2];
  }
  return opts;
}

/**
 * One judge call in a throwaway HOME and working directory.
 * @param {string} text @param {string} model
 * @returns {Promise<{code: number | null, verdict: {ok: boolean} | null, servedBy: string | null, error: string | null}>}
 */
function askJudge(text, model) {
  return new Promise((resolve) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'term-judge-eval-home-'));
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'term-judge-eval-cwd-'));
    /** @type {NodeJS.ProcessEnv} */
    const env = { ...process.env, HOME: home };
    delete env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD;
    delete env.CLAUDE_ADDITIONAL_DIRECTORIES;
    const child = spawn('claude', [
      '-p', '--model', model, '--system-prompt', SYSTEM_PROMPT, '--tools', '',
      '--setting-sources', '', '--settings', '{"disableAllHooks":true}', '--strict-mcp-config',
      '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json',
    ], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => child.kill('SIGTERM'), 120_000);
    child.on('error', (e) => { err += String(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      fs.rmSync(home, { recursive: true, force: true });
      fs.rmSync(cwd, { recursive: true, force: true });
      let result = null;
      let servedBy = null;
      try {
        const parsed = JSON.parse(out);
        result = parsed.result;
        servedBy = Object.keys(parsed.modelUsage || {}).join(',') || null;
      } catch { /* left null */ }
      resolve({ code, verdict: parseVerdict(result), servedBy, error: code === 0 ? null : err.trim().slice(0, 200) });
    });
    child.stdin.end(text);
  });
}

/**
 * @template T, R
 * @param {T[]} items @param {number} size @param {(item: T) => Promise<R>} worker @returns {Promise<R[]>}
 */
async function pool(items, size, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i]);
    }
  }));
  return results;
}

async function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) {
    process.stderr.write(`term-judge eval: ${e instanceof Error ? e.message : String(e)}\n`);
    return 2;
  }
  const template = opts.promptFile ? fs.readFileSync(opts.promptFile, 'utf8').trim() : JUDGE_PROMPT;
  if (!template.includes('$ARGUMENTS')) {
    process.stderr.write('term-judge eval: the prompt carries no $ARGUMENTS placeholder\n');
    return 2;
  }
  /** @type {{fixtures: {id: string, expect: 'block' | 'pass', category?: string, prompt: string}[]}} */
  const { fixtures } = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures.json'), 'utf8'));
  const tps = fixtures.filter((f) => f.expect === 'block');
  const tns = fixtures.filter((f) => f.expect === 'pass');
  process.stdout.write(`term-judge eval: model ${opts.model}, prompt ${opts.promptFile ? opts.promptFile : 'JUDGE_PROMPT'}, `
    + `${tps.length} true positives, ${tns.length} true negatives, ${opts.runs} runs\n`);

  let tpMissed = 0;
  const served = new Set();
  for (let run = 1; run <= opts.runs; run++) {
    const answers = await pool(fixtures, opts.concurrency, async (f) => ({ f, ...(await askJudge(judgeText(template, f.prompt), opts.model)) }));
    let blocked = 0;
    let passed = 0;
    const lines = [];
    for (const a of answers) {
      if (a.servedBy) a.servedBy.split(',').forEach((m) => served.add(m));
      const got = a.verdict ? (a.verdict.ok ? 'pass' : 'block') : 'error';
      if (a.f.expect === 'block' && got === 'block') blocked++;
      if (a.f.expect === 'pass' && got === 'pass') passed++;
      const mark = got === a.f.expect ? 'ok  ' : 'MISS';
      lines.push(`  ${mark} ${a.f.id}: expected ${a.f.expect}, got ${got}${a.error ? ` (exit ${a.code}: ${a.error})` : ''}`);
    }
    tpMissed += tps.length - blocked;
    process.stdout.write(`run ${run}: true positives blocked ${blocked}/${tps.length}, true negatives passed ${passed}/${tns.length}\n${lines.join('\n')}\n`);
  }
  process.stdout.write(`served by: ${[...served].join(', ') || 'not read'}\n`);
  process.stdout.write(tpMissed === 0 ? 'every true positive was blocked in every run\n'
    : `FAIL: ${tpMissed} true-positive answer(s) did not block\n`);
  return tpMissed === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
