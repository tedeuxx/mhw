// Shared by the suites that run a method skill's own shell block under sh and jq with a stub gh first on
// PATH (rite-record, sprint-admission): read a repository file with LF line ends, cut a fenced block out of
// it by its first line, and run that block in a throwaway directory. Tests only; no network, no real gh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { which } from './home.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const JQ = which('jq');
export const SH = process.platform === 'win32' ? null : which('sh');
/** The `skip` value for a test that needs sh and jq. */
export const NEED = !JQ || !SH ? 'needs sh and jq on PATH (POSIX)' : false;

/**
 * A repository file, read with LF line ends: the Windows runners check out with core.autocrlf=true, so the
 * files arrive with CRLF there and the block boundaries are LF-delimited.
 * @param {string} rel
 */
export const readRepo = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

/** The body of the fenced block in `text` whose first line is `first`, that line included. @param {string} text @param {string} first */
export function block(text, first) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.trim() === first);
  assert.ok(at > 0 && /^\s*```/.test(lines[at - 1]), 'no block opening with ' + first);
  const indent = /** @type {RegExpMatchArray} */ (lines[at].match(/^\s*/))[0].length;
  const end = lines.findIndex((l, i) => i > at && /^\s*```\s*$/.test(l));
  return lines.slice(at, end).map((l) => l.slice(indent)).join('\n');
}

/**
 * Run `script` under sh in `dir`, with the stub `gh` written to `dir/bin` first on PATH. The stub logs its
 * arguments to GH_LOG and fails with GH_EXIT and GH_FAIL_TEXT when `exit` is set.
 * @param {string} dir @param {string} stub @param {string} script
 * @param {{ env?: Record<string, string>, exit?: string, failText?: string }} [o]
 */
export function runWithStubGh(dir, stub, script, o = {}) {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), stub, { mode: 0o755 });
  const env = {
    PATH: bin + path.delimiter + (process.env.PATH || ''), HOME: dir, GH_LOG: path.join(dir, 'gh.log'),
    ...o.env,
    ...(o.exit ? { GH_EXIT: o.exit, GH_FAIL_TEXT: o.failText || '' } : {}),
  };
  const p = spawnSync(/** @type {string} */ (SH), ['-c', script], { encoding: 'utf8', cwd: dir, env });
  const log = fs.existsSync(env.GH_LOG) ? fs.readFileSync(env.GH_LOG, 'utf8') : '';
  return { status: p.status, stdout: p.stdout, stderr: p.stderr, log };
}
