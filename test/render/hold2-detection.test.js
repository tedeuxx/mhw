// The gate's hold 2, detected by method/scripts/hold-2.mjs: does a pull request owe a harness-engineer marker it
// does not carry? Every case is a throwaway origin and clone, with real git; the forge is a stand-in that answers
// the two `gh api` reads. The last block runs the copy an install writes into a throwaway home, on its own, in a
// project that holds no such file. It tests the script and what the github skill says of it, never whether a gate
// session follows the skill.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as hold from '../../method/scripts/hold-2.mjs';
import * as status from '../../.github/scripts/review-status.js';
import { toolRunner } from '../../src/lib/gh.js';
import { ROOT, SCRIPTS_DIR, flatten, methodHome, read, tempDir } from '../helpers/method-home.js';

const POSIX = process.platform !== 'win32';
const SCRIPT = path.join(ROOT, 'method', 'scripts', 'hold-2.mjs');
const BASE = 'rc/next';
const QA = 'method/agents/quality-assurance.md';
const SKILL = 'method/skills/github/SKILL.md';
const PLUGIN = '.claude-plugin/plugin.json';
const ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };

/** @param {string} cwd @param {string[]} args */
function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
}

/** @typedef {{ author_association: string, body: string }} Comment */
/** @param {string} sha @param {{ state?: string, author?: string, commit?: string }} [o] @returns {Comment} */
const marker = (sha, { state = 'the lens is CLOSED', author = 'OWNER', commit = 'commit: ' + sha } = {}) =>
  ({ author_association: author, body: '<!-- harness-lead-verdict: probe -->\n' + commit + '\n' + state + '\n\nfindings\n' });

/** An origin and a working clone. `files` are the base's; the clone sits on the pull request's branch. */
class Fixture {
  /** @param {string} label @param {string[]} files */
  constructor(label, files) {
    const root = tempDir('hold2-' + label);
    this.origin = path.join(root, 'origin.git');
    /** @type {string} */
    this.dir = path.join(root, 'clone');
    /** @type {Comment[]} */
    this.comments = [];
    this.calls = /** @type {string[][]} */ ([]);
    git(root, 'init', '-q', '--bare', this.origin);
    git(root, 'init', '-q', '-b', BASE, this.dir);
    git(this.dir, 'remote', 'add', 'origin', this.origin);
    this.commit(files, 'seed');
    git(this.dir, 'push', '-q', 'origin', BASE);
    git(this.dir, 'checkout', '-q', '-b', 'slice');
  }

  /** @param {string[]} files @param {string} text */
  commit(files, text) {
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(this.dir, f)), { recursive: true });
      fs.writeFileSync(path.join(this.dir, f), text + '\n');
    }
    git(this.dir, 'add', '-A');
    git(this.dir, 'commit', '-q', '--allow-empty', '-m', text);
    return git(this.dir, 'rev-parse', 'HEAD');
  }

  /** A commit on the base, which the origin then serves; the clone goes back to its branch. @param {string[]} files @param {string} text */
  base(files, text) {
    git(this.dir, 'checkout', '-q', BASE);
    const sha = this.commit(files, text);
    git(this.dir, 'push', '-q', 'origin', BASE);
    git(this.dir, 'checkout', '-q', 'slice');
    return sha;
  }

  /** The pull request's head, as the origin serves it. */
  publish() {
    git(this.dir, 'push', '-q', '-f', 'origin', 'HEAD:refs/pull/1/head');
    return git(this.dir, 'rev-parse', 'HEAD');
  }

  /**
   * hold2 with real git and a stand-in forge. `forge` may replace an answer; `tool` may replace a git call.
   * @param {string} head
   * @param {{ pull?: unknown, comments?: unknown, events?: unknown, tool?: (args: string[]) => hold.ToolResult | null }} [o]
   */
  judge(head, o = {}) {
    const r = hold.hold2(this.exec(head, o), { repo: 'o/r', number: '1', head });
    return { clear: r.clear, text: r.lines.join('\n') };
  }

  /** The verdict's side of the script, with the same stand-ins. @param {string} head @param {Parameters<Fixture['judge']>[1]} [o] */
  verdict(head, o = {}) {
    const r = hold.verdictCarry(this.exec(head, o), { repo: 'o/r', number: '1', head });
    return { carries: r.carries, text: r.lines.join('\n') };
  }

  /** @param {string} head @param {Parameters<Fixture['judge']>[1]} [o] @returns {hold.ToolRunner} */
  exec(head, o = {}) {
    const real = toolRunner(this.dir, ENV, process.platform);
    /** @type {hold.ToolRunner} */
    const exec = (tool, args) => {
      this.calls.push([tool, ...args]);
      if (tool === 'git') return o.tool?.(args) ?? real(tool, args);
      const ok = (/** @type {unknown} */ v) => ({ code: 0, stdout: JSON.stringify(v), stderr: '' });
      const page = /^repos\/o\/r\/issues\/1\/comments\?per_page=100&page=(\d+)$/.exec(args[1]);
      if (args.length === 2 && args[1] === 'repos/o/r/pulls/1') {
        return o.pull === null ? { code: 1, stdout: '', stderr: '' } : ok(o.pull ?? { base: { ref: BASE }, head: { sha: head } });
      }
      if (args.length === 2 && args[1].startsWith('repos/o/r/issues/1/events?')) {
        return o.events === null ? { code: 1, stdout: '', stderr: '' } : ok(o.events ?? [{ event: 'labeled' }]);
      }
      if (args.length === 2 && page) {
        if (o.comments === null) return { code: 1, stdout: '', stderr: '' };
        return ok(o.comments ?? this.comments.slice((Number(page[1]) - 1) * 100, Number(page[1]) * 100));
      }
      return { code: 1, stdout: '', stderr: 'unexpected ' + args.join(' ') };
    };
    return exec;
  }
}

/** @param {{ clear: boolean, text: string }} r @param {RegExp} why */
function applies(r, why) {
  assert.equal(r.clear, false, r.text);
  assert.match(r.text, why);
}
/** @param {{ clear: boolean, text: string }} r @param {RegExp} why */
function clears(r, why) {
  assert.equal(r.clear, true, r.text);
  assert.match(r.text, why);
}

describe('which kind of repository, and which paths', () => {
  /** @type {Array<[string, string[], string, string, string | null]>} label, base files, changed path, class, the owed path */
  const table = [
    ['method-owes', [QA, 'src/x.js'], 'src/x.js', 'method', 'src/x.js'],
    ['method-docs', [QA], 'docs/note.md', 'method', null],
    ['plugin-owes', [PLUGIN], 'agents/x.md', 'method', 'agents/x.md'],
    ['consumer-app', ['AGENTS.md', '.claude/settings.json', 'agents/x.md'], 'apps/fed/src/page.ts', 'consumer', null],
    ['consumer-owes', ['README.md'], 'apps/café/.claude/settings.json', 'consumer', 'apps/café/.claude/settings.json'],
    ['consumer-brief', ['README.md'], 'docs/CLAUDE.md', 'consumer', 'docs/CLAUDE.md'],
    // Only the root counts: a tracked fixture or a vendored copy does not make a method repository.
    ['nested', ['apps/fed/__fixtures__/a/' + PLUGIN, 'vendor/x/' + QA], 'src/x.js', 'consumer', null],
  ];
  for (const [label, files, changed, cls, owed] of table) {
    test(label + ': ' + changed + ' in a ' + cls + ' repository ' + (owed ? 'owes a marker' : 'owes none'), () => {
      const f = new Fixture(label, files);
      f.commit([changed], 'slice');
      const r = f.judge(f.publish());
      assert.match(r.text, new RegExp('^repository class: ' + cls + '$', 'm'));
      if (owed) {
        applies(r, /no lens marker is on the pull request/);
        assert.ok(r.text.includes('  ' + JSON.stringify(owed)), r.text);
      } else clears(r, /touches no harness path/);
    });
  }

  test('a diff that deletes the root path is still judged as a method repository, and one that adds it too', () => {
    const gone = new Fixture('gone', [QA, 'src/x.js']);
    fs.rmSync(path.join(gone.dir, 'method'), { recursive: true });
    gone.commit(['src/x.js'], 'slice');
    applies(gone.judge(gone.publish()), /^repository class: method$/m);
    const added = new Fixture('added', ['src/x.js']);
    added.commit([PLUGIN], 'slice');
    applies(added.judge(added.publish()), /^repository class: method$/m);
  });

  test('a repository it cannot classify owes the union of both classes, and nothing carries', () => {
    const f = new Fixture('unclassified', ['README.md']);
    const at = f.commit(['src/x.js'], 'one');
    f.commit(['docs/note.md'], 'two');
    const head = f.publish();
    const tool = (/** @type {string[]} */ args) => (args[0] === 'ls-tree' ? { code: 128, stdout: '', stderr: '' } : null);
    applies(f.judge(head, { tool }), /^repository class: unclassified$/m);
    f.comments = [marker(at)];
    applies(f.judge(head, { tool }), /unclassified, so nothing carries/);
    f.comments = [marker(head)];
    clears(f.judge(head, { tool }), /names this head/);
    // Calibration: in the class it really has, the same diff owes nothing.
    f.comments = [];
    clears(f.judge(head), /touches no harness path/);
  });

  test('renames are off: a harness file moved into an excluded directory still owes', () => {
    const f = new Fixture('rename', [QA, 'src/long-enough-to-be-a-rename.js']);
    fs.mkdirSync(path.join(f.dir, 'docs'));
    git(f.dir, 'mv', 'src/long-enough-to-be-a-rename.js', 'docs/moved.js');
    f.commit([], 'move');
    applies(f.judge(f.publish()), /"src\/long-enough-to-be-a-rename\.js"/);
  });

  test('a tag or a branch named like the base does not stand in for it', () => {
    for (const kind of ['tag', 'branch']) {
      const f = new Fixture('shadow-' + kind, [QA]);
      f.commit(['src/x.js'], 'slice');
      const head = f.publish();
      git(f.dir, kind, 'origin/' + BASE, head);
      applies(f.judge(head), /no lens marker is on the pull request/);
      // And from a marker: with the shadow as the base, a moved base would read as unmoved.
      f.comments = [marker(head)];
      f.base(['src/y.js'], 'the base moves');
      git(f.dir, 'merge', '-q', '--no-edit', BASE);
      git(f.dir, 'checkout', '-q', head, '--', '.');
      git(f.dir, 'rm', '-q', 'src/y.js');
      git(f.dir, 'commit', '-q', '-m', 'drop what the base brought');
      applies(f.judge(f.publish()), /\(b\) the merge-base/);
    }
  });

  test('a moved submodule counts, even when the clone or .gitmodules ignores submodules', () => {
    for (const where of ['.gitmodules', 'config']) {
      const f = new Fixture('submodule-' + where, [QA]);
      const pointer = (/** @type {string} */ sha) => {
        git(f.dir, 'update-index', '--add', '--cacheinfo', '160000,' + sha + ',vendor/m');
        git(f.dir, 'commit', '-q', '-m', 'pointer ' + sha.slice(0, 4));
        return git(f.dir, 'rev-parse', 'HEAD');
      };
      git(f.dir, 'checkout', '-q', BASE);
      fs.writeFileSync(path.join(f.dir, '.gitmodules'), '[submodule "m"]\n\tpath = vendor/m\n\turl = ./m\n'
        + (where === 'config' ? '' : '\tignore = all\n'));
      git(f.dir, 'add', '.gitmodules');
      pointer('1'.repeat(40));
      git(f.dir, 'push', '-q', 'origin', BASE);
      git(f.dir, 'checkout', '-q', '-B', 'slice');
      if (where === 'config') git(f.dir, 'config', 'diff.ignoreSubmodules', 'all');
      const first = pointer('2'.repeat(40));
      const r = f.judge(f.publish());
      applies(r, /no lens marker is on the pull request/);
      assert.match(r.text, /"vendor\/m"/);
      f.comments = [marker(first)];
      pointer('3'.repeat(40));
      applies(f.judge(f.publish()), /\(c\) the delta since its commit touches a harness path: vendor\/m/);
    }
  });

  test("a slice owes nothing for the base's own harness paths, before or after the branch was cut", () => {
    const f = new Fixture('base', [QA]);
    f.commit(['docs/note.md'], 'slice');
    f.base(['src/unreleased.js'], 'base moves');
    clears(f.judge(f.publish()), /touches no harness path/);
    // Calibration: the slice's own src/ change does.
    f.commit(['src/slice.js'], 'slice 2');
    const r = f.judge(f.publish());
    applies(r, /harness paths in the diff \(1\):\n {2}"src\/slice\.js"/);
  });
});

describe('the marker', () => {
  const cut = () => {
    const f = new Fixture('marker', [QA]);
    const old = f.commit(['src/a.js'], 'one');
    f.commit(['src/a.js'], 'two');
    return { f, old, head: f.publish() };
  };

  test('a marker at the head clears; an open one clears too, and says so', () => {
    const { f, head } = cut();
    f.comments = [marker(head)];
    clears(f.judge(head), /^lens: CLOSED$/m);
    f.comments = [marker(head, { state: 'two findings are open' })];
    clears(f.judge(head), /^lens: NOT CLOSED/m);
    f.comments = [marker(head, { commit: 'commit: `' + head + '`' })];
    clears(f.judge(head), /names this head/);
  });

  test('the newest marker decides, across pages, and only a trusted, unquoted one counts', () => {
    const { f, old, head } = cut();
    f.comments = [marker(old), marker(head)];
    clears(f.judge(head), /names this head/);
    f.comments = [marker(head), marker(old)];
    applies(f.judge(head), /names another commit/);
    const chat = Array.from({ length: 100 }, () => ({ author_association: 'OWNER', body: 'talk' }));
    f.comments = [marker(head), ...chat, marker(old)];
    applies(f.judge(head), /names another commit/);
    f.comments = [marker(old), ...chat, marker(head)];
    clears(f.judge(head), /names this head/);
    for (const other of [marker(head, { author: 'NONE' }), marker(head, { author: 'CONTRIBUTOR' }),
      { author_association: 'OWNER', body: '```\n' + marker(head).body + '```\n' },
      { author_association: 'OWNER', body: '> ' + marker(head).body },
      { author_association: 'OWNER', body: '<!-- gatekeeper-verdict: quality-assurance -->\n' + marker(head).body }]) {
      f.comments = [other];
      applies(f.judge(head), /no lens marker is on the pull request/);
    }
  });

  test('a marker with an abbreviated or missing commit clears nothing', () => {
    const { f, head } = cut();
    for (const commit of ['commit: ' + head.slice(0, 12), 'reviewed ' + head, 'commit:\n' + head, 'commit: ' + head + '0']) {
      f.comments = [marker(head, { commit })];
      applies(f.judge(head), /names no full 40-character commit/);
    }
  });
});

describe('carry-forward', () => {
  test('carries over a delta with no harness path, and lists what changed', () => {
    const f = new Fixture('carry', [QA]);
    const at = f.commit(['src/a.js'], 'one');
    f.commit(['docs/note.md'], 'two');
    const head = f.publish();
    f.comments = [marker(at)];
    const r = f.judge(head);
    clears(r, /carries forward/);
    assert.match(r.text, /paths changed since the marker \(1\):\n {2}"docs\/note\.md"/);
    assert.match(r.text, new RegExp('^newest marker: ' + at + '$', 'm'));
    f.comments = [marker(at, { state: 'open' })];
    clears(f.judge(head), /^lens: NOT CLOSED/m);
  });

  test('(a) refuses a commit outside the head\'s history, and one it cannot read', () => {
    const f = new Fixture('carry-a', [QA]);
    const orphan = f.commit(['src/a.js'], 'one');
    git(f.dir, 'commit', '-q', '--amend', '-m', 'rewritten');
    const head = f.publish();
    f.comments = [marker(orphan)];
    applies(f.judge(head), /\(a\) its commit is not an ancestor/);
    f.comments = [marker('c'.repeat(40))];
    applies(f.judge(head), /\(a\) its commit cannot be read/);
  });

  test('(b) refuses when the base moved, although the delta is empty', () => {
    // The pull request merges a base that changed src/b.js and drops that change while resolving.
    const f = new Fixture('carry-b', [QA, 'src/b.js']);
    const at = f.commit(['src/a.js'], 'one');
    f.base(['src/b.js'], 'base moves');
    git(f.dir, 'merge', '-q', '--no-ff', '-s', 'ours', '-m', 'merge', BASE);
    const head = f.publish();
    assert.equal(git(f.dir, 'diff', '--name-only', at, head), '');
    f.comments = [marker(at)];
    applies(f.judge(head), /\(b\) the merge-base with rc\/next moved/);
  });

  test('(c) refuses when a harness path changed since', () => {
    const f = new Fixture('carry-c', [QA]);
    const at = f.commit(['src/a.js'], 'one');
    f.commit(['src/b.js'], 'two');
    const head = f.publish();
    f.comments = [marker(at)];
    applies(f.judge(head), /\(c\) the delta since its commit touches a harness path: src\/b\.js/);
  });
});

/** A gate verdict at sha. @param {string} sha @param {{ literal?: string, rest?: string, owner?: string }} [o] @returns {Comment} */
const gate = (sha, { literal = 'APPROVE-AND-MERGE', rest = 'closes: 7 8', owner = 'owner-check: none' } = {}) =>
  ({ author_association: 'OWNER', body: [hold.GATE_HEADER, literal, 'head: ' + sha, owner, '', rest, ''].join('\n') });

describe('a review given before the base moved (Issue #818)', () => {
  /**
   * A slice reviewed at `at`, then the base moves on a file of its own and is merged in: `head`.
   * @param {string} label @param {{ seed?: string[], slice?: string[], brief?: string, older?: number }} [o]
   */
  const moved = (label, { seed = [], slice = ['src/a.js'], brief = '', older = 0 } = {}) => {
    const f = new Fixture(label, [QA, ...seed]);
    for (let i = 0; i < older; i++) f.base(['src/old' + i + '.js'], 'older ' + i);
    if (older) git(f.dir, 'reset', '-q', '--hard', BASE);
    if (brief) {
      git(f.dir, 'checkout', '-q', BASE);
      fs.writeFileSync(path.join(f.dir, 'AGENTS.md'), brief + '\n');
      f.commit([], 'the brief');
      git(f.dir, 'push', '-q', 'origin', BASE);
      git(f.dir, 'checkout', '-q', 'slice');
      git(f.dir, 'reset', '-q', '--hard', BASE);
    }
    const at = f.commit(slice, 'reviewed');
    f.base(['src/other.js'], 'the base moves');
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the base', BASE);
    const head = f.publish();
    f.comments = [marker(at), gate(at)];
    return { f, at, head };
  };
  /** Neither the lens nor the verdict carries, and the verdict says why. @param {Fixture} f @param {string} head @param {RegExp} why */
  const stays = (f, head, why) => {
    const v = f.verdict(head);
    assert.equal(v.carries, false, v.text);
    assert.match(v.text, why);
    applies(f.judge(head), why);
  };

  test('both carry when only the base moved, once and twice over', () => {
    const { f, at, head } = moved('base-only');
    const v = f.verdict(head);
    assert.equal(v.carries, true, v.text);
    assert.match(v.text, /^why: only the base moved since the verdict$/m);
    assert.match(v.text, new RegExp('^its head: ' + at + '$', 'm'));
    assert.match(v.text, /^closes: 7 8$/m);
    clears(f.judge(head), /carries forward/);
    f.base(['src/third.js'], 'the base moves again');
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the base', BASE);
    const again = f.publish();
    assert.equal(f.verdict(again).carries, true, f.verdict(again).text);
    clears(f.judge(again), /carries forward/);
  });

  test('a commit of the author\'s own refuses, even one that a revert undoes', () => {
    const { f } = moved('own-commits');
    f.commit(['src/b.js'], 'added');
    git(f.dir, 'revert', '--no-edit', 'HEAD');
    stays(f, f.publish(), /a commit made since it is not a merge/);
  });

  test('a merge of anything but the base refuses, even one that changes nothing', () => {
    const { f } = moved('side');
    git(f.dir, 'checkout', '-q', '-b', 'side');
    f.commit(['src/b.js'], 'added');
    git(f.dir, 'revert', '--no-edit', 'HEAD');
    git(f.dir, 'checkout', '-q', 'slice');
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the side', 'side');
    stays(f, f.publish(), /brought in something that is not on the base branch/);
  });

  test('a reviewed commit that is not on the head\'s own line refuses, even with the same content', () => {
    const { f, head } = moved('off-line');
    // The reviewed commit is the base merge itself; it is then made again, with another message.
    f.comments = [marker(head), gate(head)];
    git(f.dir, 'commit', '-q', '--amend', '-m', 'the same merge again');
    const again = f.publish();
    const v = f.verdict(again);
    assert.equal(v.carries, false, v.text);
    assert.match(v.text, /not an ancestor on the head's own line/);
    // The lens stops one step earlier, at its own limb.
    applies(f.judge(again), /\(a\) its commit is not an ancestor/);
  });

  test('a merge that changes the diff refuses: the merge\'s own edit, and the base under a changed file', () => {
    const { f } = moved('evil');
    f.base(['src/more.js'], 'the base moves again');
    git(f.dir, 'merge', '-q', '--no-ff', '--no-commit', BASE);
    f.commit(['src/smuggled.js'], 'merge with an edit of its own');
    stays(f, f.publish(), /the diff from the merge base is not the same/);

    const both = new Fixture('same-file', [QA]);
    const seed = (/** @type {string[]} */ lines) => fs.writeFileSync(path.join(both.dir, 'src.txt'), lines.join('\n') + '\n');
    const text = ['one', '2', '3', '4', '5', '6', '7', 'eight'];
    git(both.dir, 'checkout', '-q', BASE);
    seed(text);
    both.commit([], 'a file');
    git(both.dir, 'push', '-q', 'origin', BASE);
    git(both.dir, 'checkout', '-q', 'slice');
    git(both.dir, 'reset', '-q', '--hard', BASE);
    seed(['ONE', ...text.slice(1)]);
    const at = both.commit([], 'reviewed');
    git(both.dir, 'checkout', '-q', BASE);
    seed([...text.slice(0, -1), 'EIGHT']);
    both.commit([], 'the base changes the same file');
    git(both.dir, 'push', '-q', 'origin', BASE);
    git(both.dir, 'checkout', '-q', 'slice');
    git(both.dir, 'merge', '-q', '--no-ff', '-m', 'merge', BASE);
    both.comments = [marker(at), gate(at)];
    stays(both, both.publish(), /the diff from the merge base is not the same/);
  });

  test('an edit that one merge brings in and a later merge takes out again refuses', () => {
    const { f } = moved('in-and-out');
    f.base(['src/more.js'], 'the base moves again');
    git(f.dir, 'merge', '-q', '--no-ff', '--no-commit', BASE);
    f.commit(['src/smuggled.js'], 'merge with an edit of its own');
    f.base(['src/last.js'], 'the base moves once more');
    git(f.dir, 'merge', '-q', '--no-ff', '--no-commit', BASE);
    fs.rmSync(path.join(f.dir, 'src/smuggled.js'));
    f.commit([], 'merge that drops the edit');
    stays(f, f.publish(), /the diff from the merge base is not the same/);
  });

  test('a pull request whose base branch was ever changed carries nothing, nor one whose events cannot be read', () => {
    const { f, head } = moved('retargeted');
    for (const event of ['base_ref_changed', 'automatic_base_change_succeeded']) {
      const o = { events: [{ event: 'labeled' }, { event }] };
      assert.match(f.verdict(head, o).text, /base branch was changed/);
      applies(f.judge(head, o), /base branch was changed/);
    }
    for (const events of [null, {}, ['x']]) {
      assert.match(f.verdict(head, { events }).text, /cannot tell/);
      applies(f.judge(head, { events }), /cannot tell/);
    }
  });

  test('a pull request with no diff of its own carries nothing', () => {
    const f = new Fixture('empty', [QA]);
    git(f.dir, 'commit', '-q', '--allow-empty', '-m', 'reviewed');
    const at = git(f.dir, 'rev-parse', 'HEAD');
    f.base(['src/other.js'], 'the base moves');
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the base', BASE);
    const head = f.publish();
    f.comments = [gate(at)];
    assert.match(f.verdict(head).text, /the diff from the merge base is empty/);
  });

  test('several merge bases refuse, although the first of them would agree', () => {
    const f = new Fixture('criss-cross', [QA]);
    git(f.dir, 'checkout', '-q', '-b', 'left', BASE);
    const left = f.commit([], 'left');
    git(f.dir, 'checkout', '-q', '-b', 'right', BASE);
    const right = f.commit([], 'right');
    // The base and the slice each merge the two, in opposite order.
    git(f.dir, 'checkout', '-q', BASE);
    git(f.dir, 'reset', '-q', '--hard', left);
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'base merges right', right);
    git(f.dir, 'push', '-q', 'origin', BASE);
    git(f.dir, 'checkout', '-q', 'slice');
    git(f.dir, 'reset', '-q', '--hard', right);
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'slice merges left', left);
    const at = f.commit(['src/a.js'], 'reviewed');
    assert.equal(git(f.dir, 'merge-base', '--all', BASE, at).split('\n').length, 2);
    f.base(['src/other.js'], 'the base moves');
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the base', BASE);
    f.comments = [marker(at), gate(at)];
    stays(f, f.publish(), /not exactly one merge base/);
  });

  test('a diff in iac/ carries nothing', () => {
    for (const file of ['iac/main.tf', 'apps/x/iac/main.tf']) {
      const { f, head } = moved('iac', { slice: [file] });
      stays(f, head, /the diff touches iac\//);
    }
  });

  test('a branch whose brief says that a merge into it publishes carries nothing', () => {
    const published = moved('production', { brief: '**Production:** a merge into `' + BASE + '` publishes.' });
    stays(published.f, published.head, /a merge into rc\/next publishes/);
    // Calibration: the line about another branch is not this one's.
    const other = moved('production-main', { brief: '**Production:** a merge into `main` publishes.' });
    assert.equal(other.f.verdict(other.head).carries, true, other.f.verdict(other.head).text);
  });

  test('a release candidate carries nothing, neither the verdict nor the lens', () => {
    const { f, at, head } = moved('release');
    git(f.dir, 'push', '-q', 'origin', BASE + ':main');
    const pull = { base: { ref: 'main', repo: { id: 7 } }, head: { ref: BASE, sha: head, repo: { id: 7 } } };
    const v = f.verdict(head, { pull });
    assert.equal(v.carries, false, v.text);
    assert.match(v.text, /a release candidate carries nothing/);
    // A direct commit is what makes a candidate owe a marker at all.
    applies(f.judge(head, { pull }), /a release candidate carries nothing/);
    // Calibration: the same commits as a slice carry.
    assert.equal(hold.baseOnly(f.exec(head), { base: BASE, commit: at, head, events: hold.eventsOf('o/r', '1') }), null);
  });

  test('only a well-formed APPROVE-AND-MERGE with no authorization line carries, and the newest verdict decides', () => {
    const { f, at, head } = moved('verdicts');
    /** @type {Array<[Comment[], RegExp]>} */
    const table = [
      [[gate(at, { literal: 'APPROVE-PENDING-HUMAN' })], /only APPROVE-AND-MERGE carries/],
      [[gate(at), gate(at, { literal: 'REQUEST-CHANGES' })], /only APPROVE-AND-MERGE carries/],
      [[gate(at, { rest: 'authorization: https://github.com/o/r/pull/1#issuecomment-1' })], /it has an authorization: line/],
      [[gate(at, { rest: '- **authorization:** https://example.invalid/1' })], /it has an authorization: line/],
      [[gate(at, { owner: 'no such line' })], /not in the strict header format/],
      [[], /no quality-assurance verdict/],
      [[gate(head)], /names this head itself/],
    ];
    for (const [comments, why] of table) {
      f.comments = comments;
      const v = f.verdict(head);
      assert.equal(v.carries, false, v.text);
      assert.match(v.text, why);
    }
  });

  test('a shallow clone says that it cannot answer', () => {
    const { f, at, head } = moved('shallow', { older: 8 });
    const shallow = path.join(path.dirname(f.origin), 'shallow');
    git(path.dirname(f.origin), 'clone', '-q', '--depth=5', '--no-single-branch', 'file://' + f.origin, shallow);
    f.dir = shallow;
    git(shallow, 'fetch', '-q', 'origin', 'refs/pull/1/head');
    // Every commit the rule reads is there, so only the question of depth can refuse.
    assert.equal(git(shallow, 'merge-base', '--all', 'origin/' + BASE, at).split('\n').length, 1);
    const v = f.verdict(head);
    assert.equal(v.carries, false, v.text);
    assert.match(v.text, /cannot answer: the clone is shallow/);
  });

  test('a read that fails refuses', () => {
    const { f, head } = moved('unreadable');
    const failed = { code: 128, stdout: '', stderr: '' };
    for (const fails of [['merge-base', '--all'], ['rev-list'], ['diff', '--raw'], ['ls-tree'], ['rev-parse', '--is-shallow-repository']]) {
      const v = f.verdict(head, { tool: (args) => (fails.every((w, i) => args[i] === w) ? failed : null) });
      assert.equal(v.carries, false, fails.join(' ') + '\n' + v.text);
      assert.match(v.text, /cannot tell/);
    }
    f.comments = [gate('c'.repeat(40))];
    assert.match(f.verdict(head).text, /cannot tell/);
  });

  test('a merged pull request is judged against the base as it was before the merge', () => {
    const land = (/** @type {Fixture} */ f) => {
      git(f.dir, 'checkout', '-q', BASE);
      git(f.dir, 'merge', '-q', '--no-ff', '-m', 'land', 'slice');
      git(f.dir, 'push', '-q', 'origin', BASE);
      return git(f.dir, 'rev-parse', 'HEAD');
    };
    const merged = (/** @type {string} */ head, /** @type {string} */ commit) =>
      ({ pull: { base: { ref: BASE }, head: { sha: head }, merged: true, merge_commit_sha: commit } });
    const fine = moved('landed');
    const landed = land(fine.f);
    assert.equal(fine.f.verdict(fine.head, merged(fine.head, landed)).carries, true);
    // After the merge the branch holds the head, so against it every diff is empty and equal.
    const bad = moved('landed-bad');
    bad.f.base(['src/more.js'], 'the base moves again');
    git(bad.f.dir, 'merge', '-q', '--no-ff', '--no-commit', BASE);
    bad.f.commit(['src/smuggled.js'], 'merge with an edit of its own');
    const head = bad.f.publish();
    const over = land(bad.f);
    assert.match(bad.f.verdict(head, merged(head, over)).text, /the diff from the merge base is not the same/);
    assert.match(bad.f.verdict(head, merged(head, git(bad.f.dir, 'rev-parse', over + '~1'))).text, /cannot tell/);
  });

  test('the script prints it, in its own mode, from the installed file\'s arguments', { skip: !POSIX && 'the stand-in gh is a shell script' }, () => {
    const { f, at, head } = moved('command');
    const bin = tempDir('hold2-bin');
    const answers = tempDir('hold2-answers');
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$2" in */pulls/1) cat "' + answers + '/pull";; */events*) echo "[]";; *) cat "' + answers + '/comments";; esac\n', { mode: 0o755 });
    fs.writeFileSync(path.join(answers, 'pull'), JSON.stringify({ base: { ref: BASE }, head: { sha: head } }));
    fs.writeFileSync(path.join(answers, 'comments'), JSON.stringify([{ ...gate(at), html_url: 'https://github.com/o/r/pull/1#issuecomment-2' }]));
    const run = (/** @type {string[]} */ extra) => spawnSync(process.execPath, [SCRIPT, '--verdict', '--dir=' + f.dir, '--repo=o/r', '--pr=1', ...extra],
      { env: { ...ENV, PATH: bin + path.delimiter + process.env.PATH }, encoding: 'utf8' });
    const yes = run(['--head=' + head]);
    assert.deepEqual([yes.status, yes.stdout.split('\n')[0]], [0, 'VERDICT: CARRIES'], yes.stdout + yes.stderr);
    assert.match(yes.stdout, /^newest verdict: https:\/\/github\.com\/o\/r\/pull\/1#issuecomment-2$/m);
    // A replace ref in the clone would show git another commit under the same name.
    f.base(['src/more.js'], 'the base moves again');
    git(f.dir, 'merge', '-q', '--no-ff', '--no-commit', BASE);
    const evil = f.commit(['src/smuggled.js'], 'merge with an edit of its own');
    git(f.dir, 'reset', '-q', '--hard', head);
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge the base', BASE);
    const clean = git(f.dir, 'rev-parse', 'HEAD');
    git(f.dir, 'reset', '-q', '--hard', evil);
    f.publish();
    git(f.dir, 'replace', evil, clean);
    fs.writeFileSync(path.join(answers, 'pull'), JSON.stringify({ base: { ref: BASE }, head: { sha: evil } }));
    const replaced = run(['--head=' + evil]);
    assert.deepEqual([replaced.status, replaced.stdout.split('\n')[0]], [1, 'VERDICT: DOES NOT CARRY'], replaced.stdout);
    assert.match(replaced.stdout, /the diff from the merge base is not the same/);
    fs.writeFileSync(path.join(answers, 'pull'), JSON.stringify({ base: { ref: BASE }, head: { sha: head } }));
    const no = run(['--head=' + at]);
    assert.deepEqual([no.status, no.stdout.split('\n')[0]], [1, 'VERDICT: DOES NOT CARRY'], no.stdout);
    const usage = run([]);
    assert.deepEqual([usage.status, usage.stdout.split('\n')[0]], [2, 'VERDICT: DOES NOT CARRY'], usage.stdout);
  });
});

describe('when it cannot tell, the hold applies', () => {
  const owesNothing = () => {
    const f = new Fixture('blind', [QA]);
    f.commit(['docs/note.md'], 'slice');
    return { f, head: f.publish() };
  };

  /** rc/next with one slice merged into it, over a main that has neither. @param {string} label @param {string[]} files the slice's */
  const candidate = (label, files) => {
    const f = new Fixture(label, [QA]);
    git(f.dir, 'push', '-q', 'origin', BASE + ':main');
    f.commit(files, 'slice');
    git(f.dir, 'checkout', '-q', BASE);
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge', 'slice');
    const head = f.publish();
    const pull = (/** @type {Record<string, unknown>} */ base = {}, /** @type {Record<string, unknown>} */ at = {}) =>
      ({ base: { ref: 'main', repo: { id: 7 }, ...base }, head: { ref: BASE, sha: head, repo: { id: 7 }, ...at } });
    return { f, head, pull };
  };

  test('a release candidate owes no marker, and nothing that only looks like one passes for it', () => {
    const { f, head, pull } = candidate('candidate', ['src/x.js']);
    clears(f.judge(head, { pull: pull() }), /a release candidate, rc\/next into main, owes no marker/);
    applies(f.judge(head, { pull: pull({}, { sha: 'd'.repeat(40) }) }), /no longer at this head/);
    const log = (/** @type {string[]} */ args) => (args[0] === 'log' ? { code: 128, stdout: '', stderr: '' } : null);
    applies(f.judge(head, { pull: pull(), tool: log }), /cannot tell: "git log failed"/);
    for (const [what, like] of /** @type {Array<[string, Record<string, unknown>]>} */ ([
      ['a slice into main', pull({}, { ref: 'claude/x' })],
      ['a branch of that name in a fork', pull({}, { repo: { id: 8 } })],
      ['a fork that was deleted', pull({}, { repo: null })],
      ['no repository on either side', pull({ repo: undefined }, { repo: undefined })],
    ])) {
      assert.equal(hold.releaseCandidate(like), false, what);
      applies(f.judge(head, { pull: like }), /no lens marker is on the pull request/);
    }
    assert.equal(hold.releaseCandidate(pull({ ref: 'develop' })), false);
  });

  test('a commit made on rc/next itself brings the marker back', () => {
    const { f, pull } = candidate('candidate-direct', ['docs/x.md']);
    const direct = f.commit(['src/y.js'], 'direct');
    git(f.dir, 'checkout', '-q', '-b', 'second');
    f.commit(['docs/z.md'], 'second');
    git(f.dir, 'checkout', '-q', BASE);
    git(f.dir, 'merge', '-q', '--no-ff', '-m', 'merge', 'second');
    const head = f.publish();
    const r = f.judge(head, { pull: pull({}, { sha: head }) });
    applies(r, /no lens marker is on the pull request/);
    assert.ok(r.text.includes('by no merge: 1, the newest ' + direct), r.text);
    clears(f.judge(head, { pull: pull({}, { sha: head }), comments: [marker(head)] }), /names this head/);
    // The head moved between the forge's answer and the fetch.
    f.commit(['src/w.js'], 'moved');
    f.publish();
    applies(f.judge(head, { pull: pull({}, { sha: head }) }), /the head moved while it was read/);
  });

  test('each read that fails, on a pull request that owes nothing', () => {
    const { f, head } = owesNothing();
    clears(f.judge(head), /touches no harness path/);
    applies(f.judge(head, { pull: null }), /cannot tell/);
    applies(f.judge(head, { pull: { head: { sha: head } } }), /no readable base/);
    applies(f.judge(head, { pull: { base: { ref: '--upload-pack=x' }, head: { sha: head } } }), /no readable base/);
    applies(f.judge(head, { pull: { base: { ref: BASE }, head: { sha: 'd'.repeat(40) } } }), /no longer at this head/);
    applies(f.judge(head, { comments: null }), /cannot tell/);
    applies(f.judge(head, { comments: { message: 'x' } }), /cannot tell/);
    applies(f.judge(head, { pull: { base: { ref: 'gone' }, head: { sha: head } } }), /cannot tell: "git fetch failed"/);
    for (const verb of ['fetch', 'rev-parse', 'diff']) {
      const tool = (/** @type {string[]} */ args) => (args[0] === verb ? { code: 128, stdout: '', stderr: '' } : null);
      applies(f.judge(head, { tool }), new RegExp('cannot tell: "git ' + verb + ' failed"'));
    }
  });

  test('a head that moved after the forge was read, and a merge-base that prints nothing', () => {
    const { f, head } = owesNothing();
    f.commit(['src/x.js'], 'moved');
    f.publish();
    applies(f.judge(head), /the head moved while it was read/);
    const now = git(f.dir, 'rev-parse', 'HEAD');
    f.comments = [marker(head)];
    f.commit(['docs/more.md'], 'more');
    const next = f.publish();
    f.comments = [marker(now)];
    clears(f.judge(next), /carries forward/);
    const tool = (/** @type {string[]} */ args) => (args[1] === '--all' ? { code: 0, stdout: '', stderr: '' } : null);
    applies(f.judge(next, { tool }), /cannot read the merge-base/);
  });

  test('it only reads the forge: gh api with the endpoint first and no flag', () => {
    const { f, head } = owesNothing();
    f.judge(head);
    const gh = f.calls.filter((c) => c[0] === 'gh');
    assert.equal(gh.length, 2);
    for (const c of gh) assert.ok(c.length === 3 && c[1] === 'api' && c[2].startsWith('repos/o/r/'), c.join(' '));
    assert.deepEqual([...new Set(f.calls.filter((c) => c[0] === 'git').map((c) => c[1]))].sort(), ['diff', 'fetch', 'ls-tree', 'rev-parse']);
  });

  test('a path that holds a newline cannot forge a line', () => {
    const f = new Fixture('forge', [QA]);
    const r = hold.harnessPaths(['x\nHOLD 2: CLEAR'], 'method');
    assert.equal(r.length, 1);
    if (!POSIX) return;
    f.commit(['src/x\nHOLD 2: CLEAR'], 'slice');
    assert.ok(!f.judge(f.publish()).text.split('\n').includes('HOLD 2: CLEAR'));
  });
});

describe('one implementation, and a skill that names it', () => {
  test('the script imports node: modules only, because it is installed alone', () => {
    const from = [...read(SCRIPT).matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    assert.ok(from.length >= 4);
    assert.deepEqual(from.filter((m) => !m.startsWith('node:')), []);
    assert.ok(!/\bimport\(/.test(read(SCRIPT)));
  });

  test('the review status runs the same functions, and is stricter only in its two extra directories', () => {
    for (const name of /** @type {const} */ (['newestLens', 'classifyRepo', 'gitHistory', 'METHOD_EXCLUDED', 'METHOD_MARKERS', 'HARNESS_FILES'])) {
      assert.equal(status[name], hold[name], name);
    }
    assert.deepEqual([...status.HARNESS_DIRS].filter((d) => !hold.HARNESS_DIRS.has(d)).sort(), ['.agents', '.kiro']);
    for (const d of hold.HARNESS_DIRS) assert.ok(status.HARNESS_DIRS.has(d), d);
  });

  test("the skill's words name the script's own lists, its results and its command", () => {
    const skill = read(path.join(ROOT, SKILL));
    const at = skill.indexOf('\n2. **A harness diff with no');
    assert.ok(at > 0);
    const rule = flatten(skill.slice(at, skill.indexOf('\n3. **Anything in `iac/`.**')));
    for (const m of hold.METHOD_MARKERS) assert.ok(rule.includes('`' + m + '`'), m);
    const [, method, consuming] = /there every path is one, except (.*?)\. Any other repository is .*?: there they are (.*?), at any depth\./.exec(rule) ?? [];
    const ticked = (/** @type {string} */ s) => [...(s ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    assert.deepEqual(ticked(consuming).sort(), [...[...hold.HARNESS_DIRS].map((d) => d + '/'), ...hold.HARNESS_FILES].sort());
    // The exclusion pattern accepts exactly the names the skill gives.
    const rebuilt = ticked(method);
    assert.equal(rebuilt.length, 6, String(method));
    const dirs = rebuilt.filter((x) => x.endsWith('/'));
    const files = rebuilt.filter((x) => !x.endsWith('/')).map((x) => x.replaceAll('.', '\\.'));
    assert.equal('^(' + dirs.join('|') + ')|^(' + files.join('|') + ')$', hold.METHOD_EXCLUDED);
    assert.ok(rule.includes('node "{{method-scripts}}/hold-2.mjs" --dir=<repo> --repo=<owner/repo> --pr=<n> --head=<headRefOid>'));
    for (const s of ['`HOLD 2: CLEAR`, exit 0', '`HOLD 2: APPLIES`', '`lens: NOT CLOSED`', '**Anything else**']) assert.ok(rule.includes(s), s);
    assert.doesNotMatch(rule, /ADR-\d|#\d|~~/, 'no citation and no history');
  });
});

describe('the installed copy', { skip: !POSIX && 'the stand-in gh is a shell script' }, () => {
  test('runs alone from a home, in a project that holds no such file, and prints the answer on line 1', () => {
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    const script = path.join(home.p(SCRIPTS_DIR), 'hold-2.mjs');
    assert.ok(read(home.p('.claude/skills/github/SKILL.md')).includes('node "' + script + '" --dir='), 'the skill names the installed file');

    const f = new Fixture('installed', ['README.md', 'sub/x']);
    f.commit(['.github/workflows/x.yml'], 'slice');
    const head = f.publish();
    const bin = tempDir('hold2-bin');
    const answers = tempDir('hold2-answers');
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$2" in */pulls/1) cat "' + answers + '/pull";; */events*) echo "[]";; *) cat "' + answers + '/comments";; esac\n', { mode: 0o755 });
    fs.writeFileSync(path.join(answers, 'pull'), JSON.stringify({ base: { ref: BASE }, head: { sha: head } }));
    const env = { ...ENV, PATH: bin + path.delimiter + process.env.PATH };
    const run = (/** @type {string[]} */ args, e = env) => {
      const r = spawnSync(process.execPath, [script, ...args], { cwd: answers, env: e, encoding: 'utf8' });
      return { code: r.status, first: r.stdout.split('\n')[0], out: r.stdout + r.stderr };
    };
    const args = (/** @type {string} */ dir) => ['--dir=' + dir, '--repo=o/r', '--pr=1', '--head=' + head];
    /** @param {Comment[]} list */
    const comments = (list) => fs.writeFileSync(path.join(answers, 'comments'), JSON.stringify(list));

    comments([]);
    assert.deepEqual([run(args(f.dir)).code, run(args(f.dir)).first], [1, 'HOLD 2: APPLIES'], run(args(f.dir)).out);
    comments([marker(head)]);
    assert.deepEqual([run(args(f.dir)).code, run(args(f.dir)).first], [0, 'HOLD 2: CLEAR'], run(args(f.dir)).out);

    // Unusable input, no clone and no gh each say that the hold applies.
    for (const bad of [[], args(f.dir).slice(1), [...args(f.dir), '--pr=2'], [...args(f.dir).slice(0, 3), '--head=' + head.slice(0, 12)],
      ['--dir=' + f.dir, '--repo=o/r', '--pr=1;x', '--head=' + head]]) {
      const r = run(bad);
      assert.deepEqual([r.code, r.first], [2, 'HOLD 2: APPLIES'], r.out);
    }
    assert.deepEqual([run(args(answers)).code, run(args(answers)).first], [1, 'HOLD 2: APPLIES']);
    const blind = run(args(f.dir), { ...ENV, PATH: '' });
    assert.deepEqual([blind.code, blind.first], [1, 'HOLD 2: APPLIES'], blind.out);
  });

  test('a subdirectory of a method repository is still judged from its root', () => {
    const f = new Fixture('sub', [QA, 'src/x.js']);
    f.commit(['src/x.js'], 'slice');
    const head = f.publish();
    const bin = tempDir('hold2-bin');
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$2" in */pulls/1) echo \'' + JSON.stringify({ base: { ref: BASE }, head: { sha: head } }) + '\';; *) echo "[]";; esac\n', { mode: 0o755 });
    const r = spawnSync(process.execPath, [SCRIPT, '--dir=' + path.join(f.dir, 'src'), '--repo=o/r', '--pr=1', '--head=' + head],
      { env: { ...ENV, PATH: bin + path.delimiter + process.env.PATH }, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^repository class: method$/m);
  });

  test("the clone's configuration makes it run no program that a fetch does not need", () => {
    const f = new Fixture('programs', ['README.md']);
    f.commit(['.github/workflows/x.yml'], 'slice');
    const bin = tempDir('hold2-programs');
    const fired = path.join(bin, 'fired');
    /** @param {string} name @param {string} [then] */
    const program = (name, then = '') => {
      const file = path.join(bin, name);
      fs.writeFileSync(file, '#!/bin/sh\necho ' + name + ' >> "' + fired + '"\n' + then + '\n', { mode: 0o755 });
      return file;
    };
    const seen = () => {
      const out = fs.existsSync(fired) ? [...new Set(read(fired).trim().split('\n'))].sort() : [];
      fs.rmSync(fired, { force: true });
      return out;
    };
    let head = '';
    const publish = () => {
      f.base(['docs/' + Math.random()], 'base');
      f.commit(['docs/' + Math.random()], 'more');
      head = f.publish();
      seen();
    };
    fs.writeFileSync(path.join(f.dir, '.git/objects/info/alternates'), path.join(f.origin, 'objects') + '\n');
    const hooks = path.join(bin, 'hooks');
    fs.mkdirSync(hooks);
    fs.copyFileSync(program('hook'), path.join(hooks, 'reference-transaction'));
    /** @type {Record<string, string>} */
    const config = { 'remote.origin.uploadpack': program('uploadpack', 'exec git-upload-pack "$@"'), 'core.fsmonitor': program('fsmonitor'),
      'core.alternateRefsCommand': program('alternates'), 'core.hooksPath': hooks };
    program('gh', 'case "$2" in */pulls/1) printf \'{"base":{"ref":"' + BASE + '"},"head":{"sha":"%s"}}\' "$HEAD_NOW";; *) echo "[]";; esac');
    const judge = () => {
      const r = spawnSync(process.execPath, [SCRIPT, '--dir=' + f.dir, '--repo=o/r', '--pr=1', '--head=' + head],
        { encoding: 'utf8', env: { ...ENV, HEAD_NOW: head, PATH: bin + path.delimiter + process.env.PATH } });
      return r.stdout;
    };
    publish();
    for (const [k, v] of Object.entries(config)) git(f.dir, 'config', k, v);
    seen();
    // The control: a plain fetch runs each of them.
    git(f.dir, 'fetch', '-q', 'origin', '+refs/heads/' + BASE + ':refs/remotes/origin/' + BASE,
      '+refs/pull/1/head:refs/remotes/review/1');
    assert.deepEqual(seen(), ['alternates', 'fsmonitor', 'hook', 'uploadpack']);
    for (const k of Object.keys(config)) git(f.dir, 'config', '--unset', k);
    publish();
    for (const [k, v] of Object.entries(config)) git(f.dir, 'config', k, v);
    seen();
    assert.match(judge(), /harness paths changed and no lens marker is on the pull request/, 'it fetched and judged');
    assert.deepEqual(seen(), ['gh']);

    // An ext:: address is a program too: the fetch is refused, so the hold applies.
    git(f.dir, 'config', 'remote.origin.url', 'ext::' + program('ext', 'exit 1'));
    git(f.dir, 'config', 'protocol.ext.allow', 'always');
    seen();
    assert.match(judge(), /^HOLD 2: APPLIES\nwhy: cannot tell: "git fetch failed"/);
    assert.deepEqual(seen(), ['gh']);
  });

  /** A folder of harmless programs, each of which only writes its own name down. */
  const planted = () => {
    const bin = tempDir('hold2-planted');
    const fired = path.join(bin, 'fired');
    return { bin,
      /** @param {string} name @param {string} [then] */
      program: (name, then = '') => {
        const file = path.join(bin, name);
        fs.writeFileSync(file, '#!/bin/sh\necho ' + name + ' >> "' + fired + '"\n' + then + '\n', { mode: 0o755 });
        return file;
      },
      seen: () => {
        const out = fs.existsSync(fired) ? [...new Set(read(fired).trim().split('\n'))].sort() : [];
        fs.rmSync(fired, { force: true });
        return out.filter((n) => n !== 'gh');
      } };
  };
  const GH = 'case "$2" in */pulls/1) printf \'{"base":{"ref":"' + BASE + '"},"head":{"sha":"%s"}}\' "$HEAD_NOW";; *) echo "[]";; esac';
  /** @param {string} dir @param {string} head @param {string} bin @param {Record<string, string>} [env] */
  const judged = (dir, head, bin, env = {}) => spawnSync(process.execPath, [SCRIPT, '--dir=' + dir, '--repo=o/r', '--pr=1', '--head=' + head],
    { encoding: 'utf8', env: { ...ENV, HEAD_NOW: head, PATH: bin + path.delimiter + process.env.PATH, ...env } }).stdout;

  test("a partial clone's missing objects are not fetched, so its upload-pack program does not run", () => {
    /** @type {Array<[string, RegExp]>} */
    const cases = [['blob:none', /harness paths changed and no lens marker is on the pull request/], ['tree:0', /^HOLD 2: APPLIES\nwhy: cannot tell: /]];
    for (const [filter, says] of cases) {
      const f = new Fixture('partial', ['README.md', 'src/a.js']);
      git(f.origin, 'config', 'uploadpack.allowFilter', 'true');
      f.base(['src/b.js'], 'base');
      f.commit(['.github/workflows/x.yml'], 'slice');
      const head = f.publish();
      const { bin, program, seen } = planted();
      program('gh', GH);
      const upload = program('uploadpack', 'exec git-upload-pack "$@"');
      const clone = () => {
        const dir = path.join(tempDir('hold2-partial'), 'clone');
        git(f.origin, 'clone', '-q', '--no-checkout', '--filter=' + filter, '--branch=' + BASE, 'file://' + f.origin, dir);
        git(dir, 'config', 'remote.origin.uploadpack', upload);
        return dir;
      };
      // The control: a plain diff of a missing object runs it.
      const control = clone();
      git(control, 'diff', '--no-renames', 'HEAD~1', 'HEAD');
      assert.deepEqual(seen(), ['uploadpack'], filter + ': the control');
      const dir = clone();
      assert.match(judged(dir, head, bin), says, filter);
      // A second run starts from the refs the first one wrote.
      judged(dir, head, bin);
      assert.deepEqual(seen(), [], filter);
    }
  });

  test("the fetch takes no transport program from the clone's configuration, and keeps the user's", () => {
    const f = new Fixture('transport', ['README.md']);
    f.commit(['.github/workflows/x.yml'], 'slice');
    const head = f.publish();
    const { bin, program, seen } = planted();
    program('gh', GH);
    const serve = 'exec git-upload-pack "' + f.origin + '"';
    program('ssh', serve);
    const own = program('own-ssh', serve);
    const clones = program('clone-ssh', serve);
    const global = path.join(tempDir('hold2-global'), 'config');
    fs.writeFileSync(global, '[core]\n\tsshCommand = ' + own + '\n');
    const env = { GIT_SSH_COMMAND: '', GIT_SSH: '' };
    const fetches = /harness paths changed and no lens marker is on the pull request/;
    const plain = () => {
      spawnSync('git', ['fetch', '-q', 'origin', BASE], { cwd: f.dir, env: { ...ENV, PATH: bin + path.delimiter + process.env.PATH }, encoding: 'utf8' });
      return seen();
    };
    git(f.dir, 'config', 'remote.origin.url', 'ssh://git@host.invalid/o/r');
    git(f.dir, 'config', 'core.sshCommand', clones);
    assert.deepEqual(plain(), ['clone-ssh'], 'the control');
    /** @type {Array<[Record<string, string>, string]>} */
    const users = [[{}, 'ssh'], [{ GIT_CONFIG_GLOBAL: global }, 'own-ssh'], [{ GIT_SSH: own }, 'own-ssh'],
      [{ GIT_SSH_COMMAND: own, GIT_CONFIG_GLOBAL: '/dev/null' }, 'own-ssh']];
    for (const [more, name] of users) {
      assert.match(judged(f.dir, head, bin, { ...env, ...more }), fetches, name);
      assert.deepEqual(seen(), [name], JSON.stringify(Object.keys(more)));
    }
    // The user's own narrower list of protocols still holds.
    assert.match(judged(f.dir, head, bin, { ...env, GIT_ALLOW_PROTOCOL: 'https:git' }), /cannot tell: "git fetch failed"/);
    assert.deepEqual(seen(), []);

    // A git:// proxy, and a helper that an alias of the clone answers for, by the address and by the setting.
    /** @type {Array<[string, Record<string, string>]>} */
    const others = [['gitproxy', { 'remote.origin.url': 'git://host.invalid/r', 'core.gitProxy': program('gitproxy', 'exit 1') }],
      ['alias', { 'remote.origin.url': 'ssh::x', 'alias.remote-ssh': '!' + program('alias', 'exit 1') }],
      ['alias', { 'remote.origin.url': f.origin, 'remote.origin.vcs': 'file', 'alias.remote-file': '!' + program('alias', 'exit 1') }]];
    for (const [name, config] of others) {
      for (const [k, v] of Object.entries(config)) git(f.dir, 'config', k, v);
      assert.deepEqual(plain(), [name], 'the control: ' + name);
      assert.match(judged(f.dir, head, bin, env), /^HOLD 2: APPLIES\nwhy: cannot tell: "git fetch failed"/, name);
      assert.deepEqual(seen(), [], name);
    }
  });

  test("the fetch asks the user's credential helpers and askpass program, never the clone's", () => {
    const f = new Fixture('credential', ['README.md']);
    const { program, seen } = planted();
    const config = path.join(tempDir('hold2-credential'), 'config');
    const answers = 'echo x';
    /** `git credential fill` asks exactly what an https fetch asks. @param {Record<string, string | undefined>} env */
    const fill = (env) => {
      spawnSync('git', ['credential', 'fill'], { cwd: f.dir, encoding: 'utf8', input: 'protocol=https\nhost=host.invalid\n\n',
        env: { ...env, GIT_TERMINAL_PROMPT: '0' } });
      return seen();
    };
    /** @param {Record<string, string | undefined>} env @param {string} [scope] the name git gives the user's file */
    const made = (env, scope = 'global') => {
      const out = hold.fetchEnv((words) => {
        const r = spawnSync('git', words, { cwd: f.dir, env, encoding: 'utf8' });
        const stdout = words.includes('--show-scope') ? r.stdout.replaceAll(/(^|\0)global\0/g, (_, start) => start + scope + '\0') : r.stdout;
        return { code: r.status ?? 2, stdout, stderr: r.stderr };
      }, env);
      assert.ok(out);
      return out;
    };
    git(f.dir, 'config', 'credential.helper', '!' + program('clone-helper'));
    git(f.dir, 'config', 'credential.https://host.invalid.helper', '!' + program('clone-url-helper'));
    git(f.dir, 'config', 'core.askPass', program('clone-askpass', answers));
    // A file the clone's configuration includes, and its worktree configuration, are the clone's too.
    const included = path.join(tempDir('hold2-included'), 'config');
    fs.writeFileSync(included, '[credential]\n\thelper = "!' + program('included-helper') + '"\n');
    git(f.dir, 'config', 'include.path', included);
    git(f.dir, 'config', 'extensions.worktreeConfig', 'true');
    git(f.dir, 'config', '--worktree', 'credential.helper', '!' + program('worktree-helper'));
    /** @type {Record<string, string | undefined>} */
    const own = { ...ENV, GIT_CONFIG_GLOBAL: config };
    delete own.GIT_ASKPASS;
    delete own.SSH_ASKPASS;
    fs.writeFileSync(config, '');
    assert.deepEqual(fill(own), ['clone-askpass', 'clone-helper', 'clone-url-helper', 'included-helper', 'worktree-helper'], 'the control');
    assert.deepEqual(fill(made(own)), []);
    fs.writeFileSync(config, '[credential]\n\thelper = "!' + program('own-helper') + '"\n[credential "https://host.invalid"]\n\thelper = "!'
      + program('own-url-helper') + '"\n[core]\n\taskPass = ' + program('own-askpass', answers) + '\n');
    // A vendor's build may report the user's side under another scope name.
    for (const scope of ['global', 'unknown']) assert.deepEqual(fill(made(own, scope)), ['own-askpass', 'own-helper', 'own-url-helper'], scope);
    // Entries the environment already carries stay, and its askpass program wins.
    const session = { ...own, GIT_ASKPASS: program('session-askpass', answers), GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 't',
      GIT_CONFIG_KEY_1: 'credential.helper', GIT_CONFIG_VALUE_1: '!' + program('session-helper') };
    assert.equal(made(session).GIT_CONFIG_KEY_0, 'user.name');
    assert.deepEqual(fill(made(session)), ['own-helper', 'own-url-helper', 'session-askpass', 'session-helper']);
  });
});
