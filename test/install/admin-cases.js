// The S26 parity scenarios (#496): the admin-layer installer's render, check, apply, uninstall and remove runs
// on a throwaway --root, each run recorded with its exit code, stdout, stderr and the admin root's tree. A run's
// arguments name the scenario's directories: R is the admin root (T/root), and STAGE and SHA are the stage and
// hash the scenario's latest render printed on its RUN line. A `before` function changes the throwaway tree
// first; it gets the scenario's paths. Tests only.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const NAME = 'personal-multi-harness-workstation-configuration';

/**
 * @typedef {{ T: string, root: string, stage: string, sha: string, t: Record<string, string> }} Paths
 * @typedef {{ args: string[], before?: (p: Paths) => void, label?: string, env?: Record<string, string | null> }} Run
 * @typedef {{ name: string, runs: Run[], declared?: boolean, uid0Skip?: boolean }} Scenario
 */

/** The digest --apply checks (the algorithm both installers implement): name, length and bytes per file. @param {string} dir */
export function stageDigest(dir) {
  const names = ['clipboard.conf', 'hook/package.json',
    'hook/src/lib/clean.js', 'hook/src/lib/clean-unicode.js', 'hook/src/hooks/pattern-check.js', '../claude.json', '../CLAUDE.md'];
  const h = crypto.createHash('sha256');
  for (const n of names) {
    const data = fs.readFileSync(path.normalize(path.join(dir, 'bin', n)));
    h.update(Buffer.concat([Buffer.from(n + '\0' + data.length + '\0'), data]));
  }
  return h.digest('hex');
}

/** The admin targets under root, as both installers place them on this OS. @param {string} root */
export function targetsOf(root) {
  const darwin = os.type() === 'Darwin';
  const base = root + (darwin ? '/Library/Application Support/' : '/etc/') + NAME;
  const claudeDir = root + (darwin ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code') + '/managed-settings.d';
  return {
    base, bin: base + '/bin', switches: base + '/breaking-glass', claudeDir, claude: claudeDir + '/50-' + NAME + '.json',
    brief: path.posix.dirname(claudeDir) + '/CLAUDE.md',
    codexDir: root + '/etc/codex', codex: root + '/etc/codex/requirements.toml',
    kiro: root + (darwin ? '/Library/Application Support/Kiro/managed-settings.json' : '/etc/kiro/managed-settings.json'),
  };
}

/** Rewrite a file through a function of its text. @param {string} f @param {(s: string) => string} fn */
const edit = (f, fn) => fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8')));
const OTHER = '0123456789abcdef0123456789abcdef01234567';
/** @param {string} s */
const restamp = (s) => s.replace(/; commit: [^;"]*;/, '; commit: ' + OTHER + ';');

/** The staged files a changed byte must invalidate. */
const STAGED = ['bin/hook/src/hooks/pattern-check.js', 'bin/hook/src/lib/clean.js', 'bin/hook/package.json', 'bin/clipboard.conf',
  'claude.json'];

/** @type {Scenario[]} */
export const SCENARIOS = [
  {
    // The whole life of the admin layer: render, check, a wrong hash, apply, check, a restamp, apply again,
    // drift in a conf and the drop-in, uninstall, remove.
    name: 'lifecycle',
    runs: [
      { args: ['R'] },
      { args: ['--check', 'R'] },
      { args: ['--apply=STAGE', '--sha256=0000', 'R'], label: 'apply a wrong hash' },
      { args: ['--apply=STAGE', '--sha256=SHA', 'R'] },
      { args: ['--check', 'R'] },
      { args: ['--check', 'R'], label: 'check three restamped documents', before: (p) => edit(p.t.claude, restamp) },
      { args: ['--apply=STAGE', '--sha256=SHA', 'R'], label: 'apply restores the stamp' },
      { args: ['--check', 'R'], label: 'check a drifted conf', before: (p) => fs.appendFileSync(p.t.bin + '/clipboard.conf', '\n') },
      { args: ['--check', 'R'], label: 'check a floor rule removed from the drop-in',
        before: (p) => edit(p.t.claude, (s) => s.replace('      "Bash(sudo:*)",\n', '')) },
      { args: ['--uninstall', 'R'] },
      { args: ['--remove', 'R'] },
      { args: ['--check', 'R'], label: 'check after remove' },
    ],
  },
  {
    // The hash binds every staged file: a changed byte in any of them installs nothing. The untouched
    // stage still applies.
    name: 'tampered-stage',
    runs: [
      { args: ['R'] },
      ...STAGED.map((f, i) => ({
        args: ['--apply=STAGE', '--sha256=SHA', 'R'], label: 'apply a changed ' + f,
        before: (/** @type {Paths} */ p) => {
          if (i > 0) edit(path.join(p.stage, STAGED[i - 1]), (s) => s.slice(0, -1));
          fs.appendFileSync(path.join(p.stage, f), '\n');
        },
      })),
      { args: ['R'], label: 'render again' },
      { args: ['--apply=STAGE', '--sha256=SHA', 'R'], label: 'the untouched stage applies' },
    ],
  },
  {
    // What an earlier release installed for the restart guard, the switches (ADR-0028) and the picker guard
    // (ADR-0013): --check names each, the next --apply deletes them and only them.
    name: 'legacy-leftovers',
    runs: [
      { args: ['R'] },
      { args: ['--apply=STAGE', '--sha256=SHA', 'R'] },
      { args: ['--check', 'R'], label: 'check the planted leftovers',
        before: (p) => {
          for (const f of ['restart_guard.py', 'breaking_glass.py', 'hitl-escalation-guard.sh', 'hitl.conf']) fs.writeFileSync(p.t.bin + '/' + f, '# old\n');
          fs.mkdirSync(p.t.switches, { recursive: true });
          fs.writeFileSync(p.t.switches + '/paste-filter.json', '{}');
        } },
      { args: ['--apply=STAGE', '--sha256=SHA', 'R'], label: 'apply over an earlier release' },
      { args: ['--check', 'R'], label: 'check after the cleanup' },
      { args: ['--remove', 'R'], label: 'remove the leftovers too',
        before: (p) => {
          fs.writeFileSync(p.t.bin + '/clipboard_guard.py', '# old\n');
          fs.mkdirSync(p.t.switches, { recursive: true });
          fs.writeFileSync(p.t.switches + '/hitl-guard.json', '{}');
        } },
    ],
  },
  {
    // Refusals before anything is rendered: an unknown argument, --apply without its hash, an absolute MHW_NODE
    // that is not an executable file, an admin root holding a quote. And the root-only modes refused to a run
    // that is neither root nor under --root: they stop before any system path is read.
    name: 'refusals',
    uid0Skip: true,
    runs: [
      { args: ['--bogus', 'R'] },
      { args: ['--apply=STAGE', 'R'], label: 'apply without a hash' },
      { args: ['R'], label: 'an MHW_NODE that is not executable', env: { MHW_NODE: 'T/no-such-node' } },
      { args: ['--root=T/ro\'ot'], label: 'an admin root holding a quote' },
      { args: ['--uninstall'], label: 'uninstall prints the line for the real root' },
      { args: ['--apply=T/nowhere', '--sha256=0000'], label: 'apply as a non-root user' },
      { args: ['--remove'], label: 'remove as a non-root user' },
    ],
  },
];

// #600: `mhw hook prompt` left the CLI; these scenarios' output and hashed trees moved with it, and the originals are
// deleted, so each is declared and its Node transcript, recorded at #600's head, is <scenario>.node.json
// (expected-differences.json names why).
const DECLARED_600 = new Set([
  'legacy-leftovers',
  'lifecycle',
  'tampered-stage',
]);
for (const sc of SCENARIOS) if (DECLARED_600.has(sc.name)) sc.declared = true;
