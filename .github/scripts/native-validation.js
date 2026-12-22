// native-validation (#758, ADR-0075; PRD decision 59, layer 2): Claude Code's own `claude plugin validate
// --strict`, on its latest version, over the method's skills, agents and commands.
//
// Steps: install the latest Claude Code from npm into a throwaway directory with no install script run; copy
// method/skills, method/agents and method/commands under .claude in another one; validate the copy; then plant
// defects in the copy and require the validator to refuse each one of CAUGHT, so a release that stopped reading
// one of the three kinds cannot pass as green. The defects of MISSED are planted too, and only reported.
//
// A red run helps find the cause: when the method fails on the latest version, the version recorded in
// .github/changelog-review.json is installed and asked the same question. If that one accepts the method, the
// validator changed; the message says how to tell whether this pull request is also a cause.
//
// What a green means: front matter that parses, and a description present, in each file. It does not mean that
// a field, a tool, a model or a preloaded skill exists (MISSED), nor that a skill triggers or helps.
//
// "latest" is not pinned, by decision 59, so this runs third-party code no one here reviewed. It is kept narrow:
// a job with a read-only token and no secret, npm with --ignore-scripts (the native binary is run from its
// platform package, so the package's postinstall is never needed), npm audit at high, and the binary run with an
// environment of PATH, a throwaway HOME and two switches, never the job's own.
//
// Usage: node .github/scripts/native-validation.js. Exit 0 accepted, 1 the method is refused, 3 the
// install or the audit failed, or the validator changed. node: modules and src/lib/onpath.js only; Linux and macOS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';
import { readRecord, RECORD } from './changelog-review.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACKAGE = '@anthropic-ai/claude-code';
export const KINDS = /** @type {const} */ (['skills', 'agents', 'commands']);

/** @typedef {{ version: string, bin: string }} Installed */
/** @typedef {{ ok: boolean, output: string }} Answer */
/** @typedef {{ install: (spec: string) => Installed, validate: (bin: string, dir: string) => Answer, log: (line: string) => void }} Tools */
/** @typedef {{ kind: typeof KINDS[number], what: string, text: string }} Defect */

const BODY = '\nA planted file of the native-validation check.\n';
/** @param {...string} fields */
const doc = (...fields) => '---\n' + fields.join('\n') + '\n---\n' + BODY;
const NAME = 'name: "mhw-planted"';
const DESCRIPTION = 'description: "Planted by the native-validation check."';

/** A sound file of each kind: the control, which must be accepted. @type {Defect[]} */
export const SOUND = KINDS.map((kind) => ({ kind, what: 'a sound file', text: doc(NAME, DESCRIPTION) }));
/** Refused on 2.1.355, and required to be refused on every later version. @type {Defect[]} */
export const CAUGHT = KINDS.flatMap((kind) => [
  { kind, what: 'broken YAML', text: doc('name: "mhw-planted', DESCRIPTION) },
  { kind, what: 'no description', text: doc(NAME) },
]);
/** Accepted on 2.1.355, although each is a defect. Reported, never required. @type {Defect[]} */
export const MISSED = [
  { kind: 'skills', what: 'an unknown field', text: doc(NAME, DESCRIPTION, 'bogus-field: 1') },
  { kind: 'skills', what: 'an empty description', text: doc(NAME, 'description: ""') },
  { kind: 'skills', what: 'user-invocable that is not a boolean', text: doc(NAME, DESCRIPTION, 'user-invocable: maybe') },
  { kind: 'skills', what: 'a name that differs from its directory', text: doc('name: "another-name"', DESCRIPTION) },
  { kind: 'agents', what: 'an unknown field', text: doc(NAME, DESCRIPTION, 'bogus-field: 1') },
  { kind: 'agents', what: 'a tool that does not exist', text: doc(NAME, DESCRIPTION, 'tools: "NoSuchTool, Bsah"') },
  { kind: 'agents', what: 'tools that is a number', text: doc(NAME, DESCRIPTION, 'tools: 42') },
  { kind: 'agents', what: 'a model that does not exist', text: doc(NAME, DESCRIPTION, 'model: not-a-model') },
  { kind: 'agents', what: 'a preloaded skill that does not exist', text: doc(NAME, DESCRIPTION, 'skills:', '  - no-such-skill') },
  { kind: 'agents', what: 'no front matter at all', text: BODY },
  { kind: 'commands', what: 'an unknown field', text: doc(NAME, DESCRIPTION, 'bogus-field: 1') },
];

/** Copy the method under dir/.claude, as Claude Code reads it. @param {string} root @param {string} dir */
export function stage(root, dir) {
  for (const kind of KINDS) {
    const from = path.join(root, 'method', kind);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(dir, '.claude', kind), { recursive: true });
  }
  if (!fs.existsSync(path.join(dir, '.claude'))) throw new Error('no method source under ' + root);
}

/** Validate the stage with one planted file in it, then take the file out. @param {Tools} t @param {string} bin @param {string} dir @param {Defect} d */
function plant(t, bin, dir, d) {
  const folder = path.join(dir, '.claude', d.kind);
  const made = !fs.existsSync(folder);
  const target = d.kind === 'skills' ? path.join(folder, 'mhw-planted') : path.join(folder, 'mhw-planted.md');
  const file = d.kind === 'skills' ? path.join(target, 'SKILL.md') : target;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, d.text);
  const answer = t.validate(bin, dir);
  fs.rmSync(made ? folder : target, { recursive: true });
  return answer;
}

/** A cause outside the method's files. @param {Tools} t @param {string} message */
function upstream(t, message) {
  t.log('::error::native-validation: UPSTREAM, not the method in this pull request: ' + message);
  return 3;
}

/**
 * The latest version refused the method: ask the recorded one, and say what the two answers show.
 * @param {Tools} t @param {string} latest its version @param {string} reviewed @param {string} dir
 */
function explain(t, latest, reviewed, dir) {
  /** @type {Installed} */
  let old;
  try {
    old = t.install(reviewed);
  } catch (e) {
    t.log('::error::native-validation: Claude Code ' + latest + ' refuses the method. Whether its validator changed is not known: '
      + reviewed + ' could not be installed to compare (' + /** @type {Error} */ (e).message + ')');
    return 1;
  }
  if (latest !== old.version && t.validate(old.bin, dir).ok) {
    t.log('::error::native-validation: Claude Code ' + latest + ' refuses what ' + old.version + ' accepts, so its validator changed. '
      + 'If this pull request added or changed the file named above, fix it here. If not, the cause is UPSTREAM: read the changelog, '
      + 'then change the method, or this check, in a pull request of its own');
    return 3;
  }
  t.log('::error::native-validation: the method is refused by Claude Code ' + latest + (latest === old.version ? '' : ' and by ' + old.version)
    + '; fix the file named above');
  return 1;
}

/** Plant every defect, and require the refusals a green rests on. @param {Tools} t @param {Installed} latest @param {string} dir */
function calibrate(t, latest, dir) {
  for (const d of SOUND) {
    const a = plant(t, latest.bin, dir, d);
    if (!a.ok) {
      t.log(a.output);
      return upstream(t, 'Claude Code ' + latest.version + ' refuses a sound planted file under ' + d.kind);
    }
  }
  for (const d of CAUGHT) {
    const a = plant(t, latest.bin, dir, d);
    // The refusal must name the planted file: any other error would prove nothing about it.
    if (a.ok || !a.output.includes('mhw-planted')) {
      return upstream(t, 'Claude Code ' + latest.version + ' no longer refuses ' + d.what + ' under ' + d.kind
        + ', so a green here would mean less than it says');
    }
    t.log('ok    refuses, under ' + d.kind + ': ' + d.what);
  }
  for (const d of MISSED) {
    t.log((plant(t, latest.bin, dir, d).ok ? 'gap   does NOT refuse, under ' : 'new   now refuses, under ') + d.kind + ': ' + d.what);
  }
  t.log('native-validation: PASS. It proves what the ok lines say and nothing about the gap lines');
  return 0;
}

/**
 * @param {{ root: string, dir: string, reviewed: string, tools: Tools }} input `dir` is an empty directory
 * @returns {number} the exit code
 */
export function check({ root, dir, reviewed, tools: t }) {
  stage(root, dir);
  /** @type {Installed} */
  let latest;
  try {
    latest = t.install('latest');
  } catch (e) {
    return upstream(t, 'the latest Claude Code could not be installed: ' + /** @type {Error} */ (e).message);
  }
  t.log('Claude Code ' + latest.version + ' (latest), claude plugin validate --strict');
  const real = t.validate(latest.bin, dir);
  if (!real.ok) {
    t.log(real.output);
    return explain(t, latest.version, reviewed, dir);
  }
  t.log('ok    the method is accepted');
  return calibrate(t, latest, dir);
}

/**
 * The npm call that installs one version and runs no install script. @param {string} dir @param {string} spec
 */
export const installArgs = (dir, spec) => ['install', '--prefix', dir, '--ignore-scripts', '--no-fund', '--no-audit', '--save-exact', PACKAGE + '@' + spec];

/** What the validator is run with: nothing of the job's own environment but PATH. @param {string} home */
export const validatorEnv = (home) => ({
  PATH: process.env.PATH ?? '', HOME: home, DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
});

/** The tools of a real run, writing only under `work`. @param {string} work @returns {Tools} */
export function realTools(work) {
  /** @param {string[]} args */
  const npm = (args) => {
    const exe = onPath('npm', process.env);
    if (!exe) throw new Error('npm is not on PATH');
    const p = spawnSync(exe, args, { encoding: 'utf8', timeout: 180000 });
    if (p.status !== 0) throw new Error('npm ' + args[0] + ' failed: ' + (p.stderr + p.stdout || String(p.error)).trim().split('\n').slice(0, 3).join(' '));
  };
  return {
    install(spec) {
      const dir = path.join(work, 'claude-' + spec);
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'package.json'), '{"private":true}\n');
      npm(installArgs(dir, spec));
      if (spec === 'latest') npm(['audit', '--prefix', dir, '--audit-level=high']);
      const modules = path.join(dir, 'node_modules');
      const bin = path.join(modules, PACKAGE + '-' + process.platform + '-' + process.arch, 'claude');
      if (!fs.existsSync(bin)) throw new Error('its npm package no longer carries the native binary for ' + process.platform + '-' + process.arch);
      const { version } = JSON.parse(fs.readFileSync(path.join(modules, PACKAGE, 'package.json'), 'utf8'));
      return { version, bin };
    },
    validate(bin, dir) {
      const home = fs.mkdtempSync(path.join(work, 'home-'));
      const p = spawnSync(bin, ['plugin', 'validate', '--strict', dir], { cwd: dir, env: validatorEnv(home), encoding: 'utf8', timeout: 60000 });
      return { ok: p.status === 0, output: (p.stdout ?? '') + (p.stderr ?? '') + (p.error ? String(p.error) : '') };
    },
    log: (line) => void process.stdout.write(line.replace(/\n?$/, '\n')),
  };
}

export function main() {
  const work = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'mhw-native-validation-'));
  try {
    const dir = path.join(work, 'stage');
    fs.mkdirSync(dir);
    return check({ root: ROOT, dir, reviewed: readRecord(fs.readFileSync(RECORD, 'utf8')), tools: realTools(work) });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
