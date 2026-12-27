// plugin-install (ADR-0079): what a person does to get the phw plugin, done on this pull request before it merges.
//
// The commit under test becomes the default branch of a throwaway repository, and Claude Code's latest version, in a throwaway
// HOME whose git sends github.com/tedeuxx/phw there, runs the documented route: it installs phw from the marketplace
// `tedeuxx/phw`. Then the plugin must be on, load with no error and hold exactly the files that are committed.
//
// The way back is run too. A release that breaks the hooks is published and taken in, and Claude Code must report it: that is
// also the control, because an install answers "ok" over a plugin that does not load (measured on 2.1.355). Then the revert is
// published as one more commit and taken in, and the installed files must be the first ones again.
//
// What a green does not say: that github.com serves the repository, that claude.ai reads the marketplace, that an update
// reaches a session by itself (each one is asked for here), or that a skill helps.
//
// Usage: node .github/scripts/plugin-install.js. Exit 0 installed and back, 1 this plugin does not install, 3 the cause is
// outside the pull request. No secret, and no model is called. node: modules and the scripts beside it only; Linux and macOS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';
import { ROOT, realTools, validatorEnv } from './native-validation.js';

const SOURCE = 'tedeuxx/phw';
const ID = 'phw@phw';
const PLUGIN = path.join('plugins', 'phw');
const HOOKS = path.join(PLUGIN, 'hooks', 'hooks.json');

/** @typedef {{ ok: boolean, output: string }} Answer */
/** @typedef {{ id: string, enabled?: boolean, version?: string, installPath?: string, errors?: string[] }} Entry */
/**
 * @typedef {object} Route
 * @property {(args: string[]) => Answer} claude one call of Claude Code
 * @property {string} checkout the published files, for the validator
 * @property {() => string} release publish a release whose hooks do not load, and give its commit
 * @property {() => string} revert publish the revert of the last release, and give its commit
 * @property {string} commit the first commit published
 * @property {(dir: string) => Record<string, string>} files every file below dir, with its bytes
 * @property {(line: string) => void} log
 */

/** The installed plugin, or null. @param {Route} r @returns {Entry | null} */
function installed(r) {
  const a = r.claude(['plugin', 'list', '--json']);
  if (!a.ok) return null;
  return /** @type {Entry[]} */ (JSON.parse(a.output)).find((p) => p.id === ID) ?? null;
}

/** Why the installed plugin is not the published one, or ''. @param {Route} r @param {Record<string, string>} want @param {string} commit */
function wrong(r, want, commit) {
  const p = installed(r);
  if (!p) return 'it is not in the list of installed plugins';
  if (p.errors?.length) return 'it does not load: ' + p.errors.join('; ');
  if (!p.enabled) return 'it is installed and turned off';
  // With no `version` in plugin.json, the commit is the version. A fixed one would keep people on an old copy.
  if (!p.version || !commit.startsWith(p.version)) return 'its version is ' + p.version + ', not the commit ' + commit;
  const have = r.files(p.installPath ?? '');
  const differ = [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((f) => want[f] !== have[f]);
  return differ.length ? 'these files are not the committed ones: ' + differ.slice(0, 5).join(', ') : '';
}

/** Take in what the marketplace now has. @param {Route} r @returns {Answer} */
function update(r) {
  const seen = r.claude(['plugin', 'marketplace', 'update', 'phw']);
  return seen.ok ? r.claude(['plugin', 'update', ID]) : seen;
}

/** @param {Route} r @returns {number} the exit code */
export function check(r) {
  /** @param {number} code @param {string} message */
  const stop = (code, message) => {
    r.log('::error::plugin-install: ' + message);
    return code;
  };
  // Not --strict: the one warning is the missing `version`, which is on purpose (see wrong).
  for (const dir of ['.', PLUGIN]) {
    const a = r.claude(['plugin', 'validate', path.join(r.checkout, dir)]);
    if (!a.ok) return stop(1, 'Claude Code refuses ' + dir + '\n' + a.output);
  }
  const want = r.files(path.join(r.checkout, PLUGIN));
  const first = r.claude(['plugin', 'install', 'phw', '--marketplace', SOURCE]);
  if (!first.ok) return stop(1, 'the install failed\n' + first.output);
  const fault = wrong(r, want, r.commit);
  if (fault) return stop(1, fault);
  r.log('ok    installed from the marketplace ' + SOURCE + ', on, with the ' + Object.keys(want).length + ' committed files');

  const bad = r.release();
  const taken = update(r);
  const broken = installed(r);
  if (!taken.ok || !broken?.version || !bad.startsWith(broken.version)) return stop(3, 'a new release did not reach the installed plugin\n' + taken.output);
  if (!broken.errors?.length) return stop(3, 'Claude Code no longer reports hooks that do not load, so a green here would mean less than it says');
  r.log('ok    a release that breaks the hooks is reported');

  const back = r.revert();
  const again = update(r);
  if (!again.ok) return stop(3, 'the revert did not reach the installed plugin\n' + again.output);
  const left = wrong(r, want, back);
  if (left) return stop(3, 'after the revert: ' + left);
  r.log('ok    its revert, published as one more release, brings the first files back');
  r.log('plugin-install: PASS. It says nothing about github.com, claude.ai or an update that arrives by itself');
  return 0;
}

/** Every file below dir, the paths with /. @param {string} dir @returns {Record<string, string>} */
export const filesOf = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => [f.replaceAll('\\', '/'), fs.readFileSync(path.join(dir, f), 'latin1')]));

/**
 * The throwaway repository of one commit, its checkout, and the HOME whose git finds it at github.com.
 * @param {string} root the checkout under test: its HEAD is published, so a file that is not committed does not count
 * @param {string} work
 */
export function publish(root, work) {
  const git = onPath('git', process.env);
  if (!git) throw new Error('git is needed');
  /** @param {string} dir @param {string[]} args */
  const run = (dir, args) => {
    const p = spawnSync(git, ['-C', dir, '-c', 'user.name=plugin-install', '-c', 'user.email=plugin-install@localhost', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
    if (p.status !== 0) throw new Error('git ' + args[0] + ' failed: ' + p.stderr.trim());
    return p.stdout.trim();
  };
  const [remote, checkout, home] = ['remote.git', 'checkout', 'home'].map((d) => path.join(work, d));
  for (const d of [remote, home]) fs.mkdirSync(d);
  run(remote, ['init', '-q', '--bare', '-b', 'main']);
  run(remote, ['fetch', '-q', '--depth=1', 'file://' + root, 'HEAD:refs/heads/main']);
  run(work, ['clone', '-q', 'file://' + remote, checkout]);
  fs.writeFileSync(path.join(home, '.gitconfig'), '[url "file://' + remote + '"]\n'
    + ['https://github.com/' + SOURCE + '.git', 'https://github.com/' + SOURCE, 'git@github.com:' + SOURCE + '.git'].map((u) => '\tinsteadOf = ' + u + '\n').join(''));
  const push = () => {
    run(checkout, ['push', '-q', 'origin', 'HEAD:main']);
    return run(checkout, ['rev-parse', 'HEAD']);
  };
  return {
    home, checkout, commit: run(checkout, ['rev-parse', 'HEAD']),
    release() {
      fs.writeFileSync(path.join(checkout, HOOKS), '{"hooks": 3}\n');
      run(checkout, ['commit', '-qam', 'a release whose hooks do not load']);
      return push();
    },
    revert() {
      run(checkout, ['revert', '--no-edit', 'HEAD']);
      return push();
    },
  };
}

export function main() {
  const work = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'phw-plugin-install-'));
  const log = (/** @type {string} */ line) => void process.stdout.write(line + '\n');
  try {
    const route = publish(ROOT, work);
    const { version, bin } = realTools(work).install('latest');
    log('Claude Code ' + version + ' (latest)');
    /** @param {string[]} args */
    const claude = (args) => {
      const p = spawnSync(bin, args, { cwd: route.home, env: validatorEnv(route.home), encoding: 'utf8', timeout: 180000 });
      return { ok: p.status === 0, output: p.status === 0 ? p.stdout : p.stdout + p.stderr + (p.error ?? '') };
    };
    return check({ ...route, claude, files: filesOf, log });
  } catch (e) {
    log('::error::plugin-install: ' + /** @type {Error} */ (e).message);
    return 3;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
