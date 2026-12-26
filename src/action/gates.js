// The engine of the delivery gates Action (ADR-0046): actions/delivery-gates/action.yml runs this file with the
// node it sets up, from the Action's own checkout, so a project references
// `uses: tedeuxx/phw/actions/delivery-gates@<ref>` and installs no phw.
//
//     node src/action/gates.js environment --name=ENV --protection=FILE
//     node src/action/gates.js version check|tag <part> [--repo=DIR]   (src/commands/release-bump.js)
//     node src/action/gates.js --action                      the Action's step: the inputs from PHW_INPUT_*
//
// Exit 0 pass, 1 block, 2 usage or cannot decide; the Action's step fails on 1 and on 2. `--action` builds the
// argument list from the Action's inputs (plan() below), runs it in a child process of this file, forwards its
// output, and appends its `key=value` stdout lines to $GITHUB_OUTPUT where the gate prints outputs. A gate that
// was removed (REMOVED_GATES) is refused by name with exit 2, so a caller that still names one never passes.
// node: modules only.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, oneLine, parseArgs, tag, WrongVersion } from '../commands/release-bump.js';
import { runAbsolute } from '../lib/run.js';

const SELF = fileURLToPath(import.meta.url);

/** @type {Record<string, (argv: string[], env: Record<string, string | undefined>) => number>} */
export const COMMANDS = {
  environment: environmentMain,
  version: versionMain,
};

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Why the environment a high-risk deployment waits in does not hold it, or [] when it does: the protection read is
 * for that environment, and it has a required reviewer. The caller reads the protection, because that needs a token.
 * @param {string} name @param {string} protection a file, as the environments API answers it @returns {string[]}
 */
export function gateEnvironment(name, protection) {
  /** @type {unknown} */
  let doc;
  try {
    doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(protection)));
  } catch (e) {
    const code = e instanceof Error && 'code' in e && e.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA' ? String(e.code) : '';
    return [oneLine(protection) + (code ? ' is missing or unreadable (' + code + ')' : ' is malformed (not UTF-8 JSON)')];
  }
  if (!isObject(doc)) return [oneLine(protection) + ' is not a JSON object'];
  if (doc.name !== name) {
    return ['the protection read is for ' + oneLine(JSON.stringify(doc.name) ?? 'no name') + ', not ' + oneLine(name)
      + ' (a missing environment is created unprotected when a job names it)'];
  }
  const rules = Array.isArray(doc.protection_rules) ? doc.protection_rules : [];
  const held = rules.some((r) => isObject(r) && r.type === 'required_reviewers' && Array.isArray(r.reviewers) && r.reviewers.length > 0);
  return held ? [] : [oneLine(name) + " has no required reviewer, so nothing waits for the owner's approval"];
}

/** @param {string[]} argv @returns {number} */
function environmentMain(argv) {
  /** @param {string} why @param {number} code */
  const block = (why, code) => {
    fs.writeSync(2, 'BLOCK  environment: ' + why + '\n');
    return code;
  };
  const [name, protection] = ['--name=', '--protection='].map((k, i) => (argv[i]?.startsWith(k) ? argv[i].slice(k.length) : ''));
  if (!name || !protection || argv.length !== 2) return block('needs the environment\'s name and its protection file', 2);
  // Bytes that are not UTF-8 arrive as U+FFFD, and two different names would then read as the same one.
  if (argv.some((a) => a.includes('\uFFFD'))) return block('an argument is not valid UTF-8', 2);
  const [why] = gateEnvironment(name, protection);
  if (why) return block(why, 1);
  fs.writeSync(1, 'OK  environment: ' + oneLine(name) + ' requires a reviewer\n');
  return 0;
}

/**
 * The version rule on a project's merge commit: `check` before the merge, `tag` after it. `tag` makes the tag in
 * the checkout only: sending it needs a token, which this Action does not hold.
 * @param {string[]} argv @returns {number}
 */
function versionMain(argv) {
  const gate = argv[0] === 'tag' ? 'version-tag' : 'version';
  /** @param {string} message @param {number} code */
  const block = (message, code) => {
    fs.writeSync(2, 'BLOCK  ' + gate + ': ' + oneLine(message) + '\n');
    return code;
  };
  try {
    if (argv[0] !== 'check' && argv[0] !== 'tag') return block('use check or tag', 2);
    const o = parseArgs(argv);
    /** @param {string[]} args */
    const git = (...args) => runAbsolute(o.git, args, { cwd: o.repo, env: process.env });
    const shallow = git('rev-parse', '--is-shallow-repository');
    if (shallow.code !== 0) return block('git cannot read the project: ' + shallow.stderr.trim(), 2);
    if (shallow.stdout.trim() !== 'false') return block('the checkout is shallow; check out with fetch-depth: 0, for the history and every tag', 2);
    if (argv[0] === 'check' && git('rev-parse', '--quiet', '--verify', 'HEAD^2').code !== 0) {
      return block("the checkout is not a merge commit; check out the pull request's merge with its base, not its head", 2);
    }
    const name = argv[0] === 'tag' ? tag(o) : check(o);
    fs.writeSync(1, 'OK  ' + gate + ': ' + name + '\ntag=' + name + '\n');
    return 0;
  } catch (e) {
    return block(e instanceof Error ? e.message : String(e), e instanceof WrongVersion ? 1 : 2);
  }
}

/** The gates the Action's `gate` input accepts, in the order a delivery runs them. */
export const GATES = ['environment', 'version', 'version-tag'];

const POLICY_GONE = 'it applied project-policy.json, which phw no longer has. Remove this step: the risk rule is in the github skill, '
  + "and your project's own CI carries its tests and its recovery";
/** The gates that were removed, each with what a caller does instead. @type {Record<string, string>} */
export const REMOVED_GATES = {
  contract: POLICY_GONE, container: POLICY_GONE, 'installed-stg': POLICY_GONE, classify: POLICY_GONE, 'recovery-plan': POLICY_GONE,
  'prod-validation': POLICY_GONE,
  'docs-baseline': 'it read docs/documentation-baseline.json, which phw no longer has. Remove this step: the documentation a change owes is a '
    + 'criterion of the definition-of-done skill, which the review checks',
};

/** The gates whose stdout carries `key=value` lines for $GITHUB_OUTPUT. */
export const OUTPUT_GATES = new Set(['version', 'version-tag']);

export const USAGE = 'usage: node src/action/gates.js environment --name=ENV --protection=FILE | version check|tag <part> [--repo=DIR] | --action';

/**
 * One command, by its word.
 * @param {string[]} argv @param {Record<string, string | undefined>} env @returns {number}
 */
export function dispatch(argv, env) {
  if (argv.length && Object.hasOwn(COMMANDS, argv[0])) return COMMANDS[argv[0]](argv.slice(1), env);
  fs.writeSync(2, USAGE + '\n');
  return 2;
}

/**
 * The Action's inputs, read from PHW_INPUT_<NAME> (upper case, `-` as `_`); an absent one is ''.
 * @param {Record<string, string | undefined>} env @returns {(name: string) => string}
 */
export function inputs(env) {
  return (name) => env['PHW_INPUT_' + name.toUpperCase().replaceAll('-', '_')] ?? '';
}

/**
 * The argument list a gate runs, or an error. A flag a gate requires is always passed, empty when its input is
 * empty, so the gate itself refuses it in its own words.
 * @param {(name: string) => string} input
 * @returns {{ run: string[] } | { error: string }}
 */
export function plan(input) {
  const gate = input('gate');
  if (Object.hasOwn(REMOVED_GATES, gate)) return { error: 'the ' + gate + ' gate was removed: ' + REMOVED_GATES[gate] };
  switch (gate) {
    case 'environment':
      return { run: ['environment', '--name=' + input('name'), '--protection=' + input('protection')] };
    case 'version':
    case 'version-tag':
      return { run: ['version', gate === 'version' ? 'check' : 'tag', input('part'), '--repo=' + (input('project-dir') || '.')] };
    default:
      return { error: 'unknown gate ' + JSON.stringify(gate) + ' (' + GATES.join(', ') + ')' };
  }
}

/**
 * The `key=value` lines of a gate's stdout, for $GITHUB_OUTPUT.
 * @param {string} stdout @returns {string[]}
 */
export function outputLines(stdout) {
  return stdout.split('\n').filter((l) => /^[a-z_]+=[^\n]*$/.test(l));
}

/**
 * The Action's step.
 * @param {Record<string, string | undefined>} env
 * @param {{ out: (s: string) => void, err: (s: string) => void, cwd: string }} io
 * @returns {number}
 */
export function runAction(env, io) {
  const input = inputs(env);
  const p = plan(input);
  if ('error' in p) {
    io.err('BLOCK  delivery gates action: ' + p.error + '\n');
    return 2;
  }
  return runOne(p.run, env, io, OUTPUT_GATES.has(input('gate')) ? env.GITHUB_OUTPUT : undefined);
}

/**
 * One gate run in a child process of this file: its output forwarded, its `key=value` lines appended
 * to `outputs` when it passes. Its exit code; 2 when it ended on a signal.
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ out: (s: string) => void, err: (s: string) => void, cwd: string }} io
 * @param {string | undefined} outputs @returns {number}
 */
export function runOne(argv, env, io, outputs) {
  const r = spawnSync(process.execPath, [SELF, ...argv], { cwd: io.cwd, env, encoding: 'utf8' });
  const stdout = r.stdout || '';
  if (stdout) io.out(stdout);
  if (r.stderr) io.err(r.stderr);
  if (r.status !== 0) return r.status === null ? 2 : r.status;
  if (outputs) writeOutputs(outputs, stdout);
  return 0;
}

/**
 * Append a passing gate's `key=value` lines, and nothing else it printed, to the output file.
 * @param {string} outputs @param {string} stdout
 */
export function writeOutputs(outputs, stdout) {
  const lines = outputLines(stdout);
  if (lines.length) fs.appendFileSync(outputs, lines.join('\n') + '\n');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(SELF)) {
  const argv = process.argv.slice(2);
  process.exitCode = argv[0] === '--action'
    ? runAction(process.env, { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s), cwd: process.cwd() })
    : dispatch(argv, process.env);
}
