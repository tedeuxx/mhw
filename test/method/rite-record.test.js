// The rite record (#598, CLI native baseline PRD section 5): `phw rite-cadence` left the CLI. Each rite's skill
// writes a dated line into the `## Rites ran` section of its iteration's milestone description, and session
// check 3 of workflow sends to `github-milestones`, whose block reads those lines across the repository's milestones (owner, 2026-11-23:
// «Seção no milestone»). This suite runs the skills' own blocks, read out of SKILL.md, under sh and jq with
// a stub gh on PATH that serves synthetic milestones (no network, no real gh). Every value is synthetic.
//
// Mutation calibration (#598, one time, on the worktree: each mutation applied to the SOURCE, the suite run
// red, the source restored, the suite run green again; nothing re-runs them):
//   1. read block: `-f state=all` -> `-f state=open` (the closed milestone's line is lost)
//   2. read block: `max_by(.date)` -> `min_by(.date)`
//   3. read block: the page-type guard `any(.[:-1][]; type != "array")` dropped (a non-array page with gh
//      exiting 0 is read)
//   4. read block: `gsub("\r"; "")` dropped (a CRLF description's lines stop matching)
//   5. read block: the section end `.[:(... index(true)) // length]` dropped (a line under a later heading counts)
//   6. read block: `jq -rs` -> `jq -r` (the second page is not merged)
//   7. sprint-review write block: `select(. != "" and (startswith(...) | not))` -> `select(. != "")` (a rerun
//      keeps the old line beside the new one)
//   8. sprint-review write block: the date check dropped (a bad date is written)
//   9. sprint-planning write block: `--arg rite sprint-planning` -> `--arg rite sprint-review`
//  10. src/cli.js: a `rite-cadence` entry put back in MOVED (mapped to the profile command)
//  11. sprint-review write block: the milestone-read guard dropped (a 502 body becomes an empty description)
//  12. read block: the `gh-ok` sentinel check dropped (a failure after two good pages reads as complete)
//  13. sprint-review write block: `| unfooter` dropped (#716: the footer stays between the heading and the
//      new line, and the identity test fails too)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { NEED, ROOT, block, readRepo, runWithStubGh } from '../helpers/skill-block.js';

// The rites the method ships, each with its write block. funnel-review left for project level with the content
// lane (#577): the read block still recognises its line (a project that carries the lane writes it), so the
// read side counts READ_RITES.
const RITES = ['sprint-review', 'sprint-retrospective', 'sprint-planning'];
const READ_RITES = ['sprint-review', 'funnel-review', 'sprint-retrospective', 'sprint-planning'];
/** @param {string} skill */
const skillText = (skill) => readRepo(path.join('method', 'skills', skill, 'SKILL.md'));
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

const HOME = 'github-milestones';
const READ = () => block(skillText(HOME), '# rite-cadence: read');
const DECLINED = () => block(skillText(HOME), '# rite-declined: read');
/** The one write block, filled for a rite. @param {string} rite */
const WRITE = (rite) => block(skillText(HOME), '# rite-record: write').split('<rite> ').join(rite + ' ');

function fresh() {
  const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-598-')));
  cleanups.push(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}

// The stub gh: it logs its arguments, fails on request, serves one milestone for `milestones/<n>`, and for
// the list serves every milestone only when asked for state=all (the open ones otherwise), as the real
// endpoint does. The list file holds an array of pages, and each call gets the one it names.
const STUB = `#!/bin/sh
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "$GH_EXIT" ]; then printf '%s' "$GH_FAIL_TEXT"; exit "$GH_EXIT"; fi
a="$*"; p=\${a##* page=}
if [ "$p" = "$GH_FAIL_PAGE" ]; then exit 1; fi
case "$2" in
  */milestones/[0-9]*) cat "$GH_ONE" ;;
  */milestones) case " $* " in *" state=all "*) f=$GH_ALL ;; *) f=$GH_OPEN ;; esac; jq --argjson p "$p" '.[$p - 1] // []' "$f" ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
`;

/**
 * Run a skill block under sh with the stub gh first on PATH.
 * @param {string} script @param {{ all?: unknown[][], open?: unknown[][], one?: unknown, exit?: string, failText?: string, failPage?: string }} world
 */
function run(script, world) {
  const dir = fresh();
  const pages = (/** @type {unknown[][] | undefined} */ p) => JSON.stringify(p || [[]]);
  fs.writeFileSync(path.join(dir, 'all.json'), pages(world.all));
  fs.writeFileSync(path.join(dir, 'open.json'), pages(world.open));
  fs.writeFileSync(path.join(dir, 'one.json'), JSON.stringify(world.one ?? {}) + '\n');
  const env = { GH_ALL: path.join(dir, 'all.json'), GH_OPEN: path.join(dir, 'open.json'), GH_ONE: path.join(dir, 'one.json'), GH_FAIL_PAGE: world.failPage || '' };
  return runWithStubGh(dir, STUB, script, { env, exit: world.exit, failText: world.failText });
}

/** Fill the placeholders a session fills. @param {string} script @param {Record<string, string>} [values] */
function fill(script, values = {}) {
  let out = script.split('<owner>/<repo>').join('acme/site');
  for (const [k, v] of Object.entries(values)) out = out.split(k).join(v);
  assert.ok(!/(?<!\?)<(owner|repo|number|date|report-link)>/.test(out), 'a placeholder is left unfilled: ' + out);
  return out;
}

/** @param {string} rite @param {string} date @param {string} link */
const row = (rite, date, link) => `- ${rite} ${date} ${link}`;

test('the read block: last ran across open and closed milestones and pages, never ran otherwise', { skip: NEED }, () => {
  const closed = {
    title: 'sprint-01', state: 'closed',
    // CRLF, as a description edited in the browser can carry.
    description: ['Ordered body.', '', '## Rites ran', row('sprint-review', '2026-11-01', 'https://github.com/acme/site/blob/a1/r.md'),
      row('sprint-planning', '2026-10-20', 'https://github.com/acme/site/blob/a0/p.md')].join('\r\n'),
  };
  const open = {
    title: 'sprint-02', state: 'open',
    description: ['Body.', '## Rites ran', row('sprint-review', '2026-12-01', 'https://github.com/acme/site/blob/b1/r.md'),
      '- sprint-retrospective 2026-13 https://x', // malformed: not counted
      '## Notes', row('funnel-review', '2026-12-09', 'https://github.com/acme/site/blob/z/f.md')].join('\n'), // under another heading
  };
  const none = { title: 'sprint-03', state: 'open', description: null };
  // The closed milestone sits on the second page.
  const r = run(fill(READ()), { all: [[open, none, ...Array.from({ length: 98 }, () => none)], [closed]], open: [[open, none]] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, [
    'sprint-review: last ran 2026-12-01 (sprint-02, https://github.com/acme/site/blob/b1/r.md)',
    'funnel-review: never ran (no milestone carries its line)',
    'sprint-retrospective: never ran (no milestone carries its line)',
    'sprint-planning: last ran 2026-10-20 (sprint-01, https://github.com/acme/site/blob/a0/p.md)',
    '',
  ].join('\n'));
  // Endpoint first, as the gh api rule set pre-authorises it, and every page of every state.
  assert.match(r.log, /^api repos\/acme\/site\/milestones -X GET -f state=all -f per_page=100 -f page=1\n.* -f page=2\n$/);
});

test('the read block: no milestone at all is never ran for every rite', { skip: NEED }, () => {
  const r = run(fill(READ()), { all: [[]], open: [[]] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, READ_RITES.map((x) => x + ': never ran (no milestone carries its line)\n').join(''));
});

test('the read block: a failed read exits non-zero and never reads as never ran', { skip: NEED }, () => {
  for (const failText of ['{"message":"Not Found","status":"404"}', '']) {
    const r = run(fill(READ()), { exit: '1', failText });
    assert.notEqual(r.status, 0, 'failure text: ' + failText);
    assert.equal(r.stdout, '', 'failure text: ' + failText);
    assert.match(r.stderr, /rite record: the milestone read failed/);
  }
});

test('the read block: a failure after a good first page exits non-zero and never reads as never ran', { skip: NEED }, () => {
  // gh printed pages 1 and 2, then failed on page 3 with nothing more on stdout: without the sentinel the
  // two good pages would read as a complete answer.
  const page = (/** @type {string} */ t) => JSON.stringify([{ title: t, description: '## Rites ran\n' + row('sprint-review', '2026-12-01', 'https://e.x/r') }]) + '\n';
  const r = run(fill(READ()), { exit: '1', failText: page('s1') + page('s2') });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /rite record: the milestone read failed/);
});

test('the read block: a page that is not an array is a failed read, even when gh exits 0', { skip: NEED }, () => {
  const r = run(fill(READ()), { all: /** @type {any} */ ([{ message: 'Moved Permanently' }]) });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /rite record: the milestone read failed/);
});

test('every write block: a failed milestone read exits non-zero and prints nothing', { skip: NEED }, () => {
  for (const rite of RITES) {
    for (const failText of ['{"message":"Server Error","status":"502"}', '']) {
      const w = run(fill(WRITE(rite), { '<number>': '7', '<date>': '2026-12-05', '<report-link>': 'https://e.x/r' }), { exit: '1', failText });
      assert.notEqual(w.status, 0, rite + ' ' + failText);
      assert.equal(w.stdout, '', rite + ' ' + failText);
      assert.match(w.stderr, /rite record: the milestone read failed/, rite);
    }
  }
});

test('one skill holds the write block, and a rite skill that has a copy has the same one', () => {
  for (const rite of RITES) {
    assert.match(WRITE(rite), new RegExp('^gh api repos/<owner>/<repo>/milestones/<number> \\| jq -rs --arg rite ' + rite + ' ', 'm'), rite);
    if (skillText(rite).includes('# rite-record: ' + rite)) {
      assert.equal(block(skillText(rite), '# rite-record: ' + rite), WRITE(rite).replace('# rite-record: write', '# rite-record: ' + rite), rite);
    } else assert.ok(skillText(rite).includes('`github-milestones`, *Rites ran*'), rite);
  }
});

for (const rite of RITES) {
  test(`the ${rite} write block: its line lands in the section and the read block reads it back`, { skip: NEED }, () => {
    const link = `https://github.com/acme/site/blob/c0ffee/docs/${rite}.md`;
    const values = { '<number>': '7', '<date>': '2026-12-05', '<report-link>': link };
    // No section yet, CRLF body: the section is appended after one blank line, the body kept.
    const one = { number: 7, title: 'sprint-04', description: 'Ordered body.\r\n\r\n1. #10\r\n' };
    const w = run(fill(WRITE(rite), values), { one });
    assert.equal(w.status, 0, w.stderr);
    assert.equal(w.stdout, ['Ordered body.', '', '1. #10', '', '## Rites ran', row(rite, '2026-12-05', link), ''].join('\n'));
    assert.match(w.log, /^api repos\/acme\/site\/milestones\/7$/m);
    // The new description, read back by session check 3.
    const back = run(fill(READ()), { all: [[{ title: 'sprint-04', description: w.stdout }]] });
    assert.equal(back.status, 0, back.stderr);
    assert.ok(back.stdout.includes(`${rite}: last ran 2026-12-05 (sprint-04, ${link})\n`), back.stdout);
    assert.equal(back.stdout.split('\n').filter((l) => l.includes('never ran')).length, READ_RITES.length - 1, back.stdout);
  });
}

test('the write block: a rerun replaces the rite\'s own line and keeps the others and later sections', { skip: NEED }, () => {
  const description = ['Body.', '## Rites ran', row('sprint-review', '2026-11-01', 'https://e.x/old'), '',
    row('funnel-review', '2026-11-02', 'https://e.x/f'), '', '## Later', 'kept'].join('\n');
  const w = run(fill(WRITE('sprint-review'), { '<number>': '3', '<date>': '2026-12-05', '<report-link>': 'https://e.x/new' }),
    { one: { number: 3, title: 's', description } });
  assert.equal(w.status, 0, w.stderr);
  assert.equal(w.stdout, ['Body.', '## Rites ran', row('funnel-review', '2026-11-02', 'https://e.x/f'),
    row('sprint-review', '2026-12-05', 'https://e.x/new'), '', '## Later', 'kept', ''].join('\n'));
});

test('the write block: an empty description holds only the section', { skip: NEED }, () => {
  for (const description of [null, '', '\n\n']) {
    const w = run(fill(WRITE('sprint-retrospective'), { '<number>': '1', '<date>': '2026-12-05', '<report-link>': 'https://e.x/f' }),
      { one: { number: 1, title: 's', description } });
    assert.equal(w.status, 0, w.stderr);
    assert.equal(w.stdout, '## Rites ran\n' + row('sprint-retrospective', '2026-12-05', 'https://e.x/f') + '\n', String(description));
  }
});

// The footer a Claude Code cloud session's gh appends to every body it writes (phw#716): two blank lines,
// `---`, then the generated-by line. The wrapper puts one back at the end of each write.
const FOOTER = ['', '', '---', '_Generated by [Claude Code](https://claude.ai/code)_'];

for (const rite of RITES) {
  test(`the ${rite} write block drops the gh footer, so the rite line follows the heading (phw#716)`, { skip: NEED }, () => {
    const values = { '<number>': '3', '<date>': '2026-12-19', '<report-link>': 'https://e.x/r' };
    // No section yet: the footer ends the ranked body.
    let w = run(fill(WRITE(rite), values), { one: { number: 3, title: 's', description: ['Ranked body:', '1. #10', ...FOOTER].join('\n') } });
    assert.equal(w.status, 0, w.stderr);
    assert.equal(w.stdout, ['Ranked body:', '1. #10', '', '## Rites ran', row(rite, '2026-12-19', 'https://e.x/r'), ''].join('\n'));
    // The measured shape: the footer after the planning line, inside the section, plus a stale one moved in
    // by an earlier compose. Both go; the rite line sits in the section with no footer line before it.
    const description = ['Ranked body:', '', '## Rites ran', '- sprint-planning 2026-12-18 https://e.x/p', '', '---',
      '_Generated by [Claude Code](https://claude.ai/code)_', '- sprint-review 2026-12-18 https://e.x/old', ...FOOTER].join('\r\n');
    w = run(fill(WRITE(rite), values), { one: { number: 3, title: 's', description } });
    assert.equal(w.status, 0, w.stderr);
    const lines = w.stdout.split('\n');
    assert.ok(!lines.includes('---') && !w.stdout.includes('_Generated by'), w.stdout);
    const h = lines.indexOf('## Rites ran');
    assert.ok(h > 0 && lines.slice(h + 1).includes(row(rite, '2026-12-19', 'https://e.x/r')), w.stdout);
    // Repeated rites: the wrapper's footer comes back at the end of each write, and the next compose drops
    // it, so at most that one footer ever stands.
    let current = description;
    for (const r of RITES) {
      const next = run(fill(WRITE(r), values), { one: { number: 3, title: 's', description: current } });
      assert.equal(next.status, 0, next.stderr);
      current = next.stdout.replace(/\n$/, '') + FOOTER.join('\n');
    }
    assert.equal(current.split('_Generated by').length - 1, 1, current);
    assert.ok(current.endsWith(FOOTER.join('\n')), current);
    const back = run(fill(READ()), { all: [[{ title: 's', description: current }]] });
    assert.equal(back.status, 0, back.stderr);
    for (const r of RITES) assert.ok(back.stdout.includes(`${r}: last ran 2026-12-19 (s, https://e.x/r)`), back.stdout);
  });
}

test('the write block keeps a lone `---` and a generated-by line that is not part of the pair', { skip: NEED }, () => {
  const description = ['Body.', '---', 'Between.', '_Generated by [Claude Code](https://claude.ai/code)_ quoted'].join('\n');
  const w = run(fill(WRITE('sprint-review'), { '<number>': '3', '<date>': '2026-12-19', '<report-link>': 'https://e.x/r' }),
    { one: { number: 3, title: 's', description } });
  assert.equal(w.status, 0, w.stderr);
  assert.equal(w.stdout, [description, '', '## Rites ran', row('sprint-review', '2026-12-19', 'https://e.x/r'), ''].join('\n'));
});

test('the write block: a bad date or link exits non-zero and prints nothing', { skip: NEED }, () => {
  for (const [date, link] of [['2026-12-5', 'https://e.x/f'], ['05/12/2026', 'https://e.x/f'], ['2026-12-05', 'http://e.x/f'], ['2026-12-05', 'https://e.x/a b']]) {
    const w = run(fill(WRITE('sprint-retrospective'), { '<number>': '1', '<date>': date, '<report-link>': `'${link}'` }),
      { one: { number: 1, title: 's', description: 'Body.' } });
    assert.notEqual(w.status, 0, date + ' ' + link);
    assert.equal(w.stdout, '', date + ' ' + link);
  }
});

test('phw rite-cadence is an unknown command', () => {
  const phw = (/** @type {string[]} */ args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), ...args], { encoding: 'utf8' });
  // Answered exactly as an unknown word, bare and with arguments, on each platform's own routing.
  for (const rest of [[], ['--repo', '.', 'docs/funnel-review', 'FUNNEL-REVIEW-RAN']]) {
    const got = phw(['rite-cadence', ...rest]);
    const unknown = phw(['nope', ...rest]);
    assert.equal(got.status, 2, rest.join(' '));
    assert.equal(unknown.status, 2);
    assert.equal(got.stdout, '');
    assert.equal(got.stderr, unknown.stderr.split('nope').join('rite-cadence'), rest.join(' '));
    assert.ok(!/\(.*\brite-cadence\b.*\)/.test(got.stderr), 'the subcommand list names rite-cadence');
  }
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'commands', 'rite-cadence.js')), 'src/commands/rite-cadence.js still exists');
});

test('no method text runs phw rite-cadence outside a struck passage', () => {
  /** @param {string} dir @returns {string[]} */
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
  });
  for (const file of walk(path.join(ROOT, 'method'))) {
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/~~[\s\S]*?~~/g, '');
    // An invocation, not a note that names the command (the strike notes say it left the CLI).
    assert.ok(!/phw rite-cadence --repo/.test(text), path.relative(ROOT, file));
  }
});

// The record of a review and a retrospective (#881): the milestone holds the result and each finding not filed,
// above the rite's line, which links to the milestone's page.
const PAGE = 'https://github.com/acme/site/milestone/7';
const RESULT = 'Result of sprint-retrospective 2026-12-05: 4 asked, 2 findings, filed #12, 1 not filed';
const NOT_FILED = 'Not filed, sprint-retrospective 2026-12-05: a slower build (no artifact shows it)';

test('a rite line that links to a milestone page, with a result and a Not filed line above it, is found and kept', { skip: NEED }, () => {
  const values = { '<number>': '7', '<date>': '2026-12-05', '<report-link>': PAGE };
  const composed = run(fill(WRITE('sprint-retrospective'), values), { one: { number: 7, title: 'sprint-04', description: 'Ranked body:\n1. #10' } });
  assert.equal(composed.status, 0, composed.stderr);
  const description = composed.stdout.replace('## Rites ran', `${RESULT}\n${NOT_FILED}\n\n## Rites ran`);
  const back = run(fill(READ()), { all: [[{ title: 'sprint-04', description }]] });
  assert.ok(back.stdout.includes(`sprint-retrospective: last ran 2026-12-05 (sprint-04, ${PAGE})\n`), back.stdout + back.stderr);
  // The next rite composes over them: every line stays.
  const next = run(fill(WRITE('sprint-planning'), { ...values, '<report-link>': 'https://e.x/p' }), { one: { number: 7, title: 'sprint-04', description } });
  assert.equal(next.status, 0, next.stderr);
  assert.equal(next.stdout, description.replace(/\n$/, '') + '\n' + row('sprint-planning', '2026-12-05', 'https://e.x/p') + '\n');
});

test('the declined read: each Not filed line of every milestone, open and closed, over every page', { skip: NEED }, () => {
  const first = Array.from({ length: 100 }, (_, i) => ({ title: 'empty-' + i, description: null }));
  first[0] = /** @type {any} */ ({ title: 'sprint-02', description: `Body.\r\n${RESULT}\r\n${NOT_FILED}\r\n\r\n## Rites ran` });
  const later = 'Not filed, sprint-review 2026-11-02: a bar with no link (taste)';
  const r = run(fill(DECLINED()), { all: [first, [{ title: 'sprint-01', description: later }]], open: [[]] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `sprint-02: ${NOT_FILED}\nsprint-01: ${later}\n`);
  assert.equal(run(fill(DECLINED()), { all: [[{ title: 's', description: RESULT }]] }).stdout, 'no declined finding in any milestone\n');
});

test('the declined read: a failed read, on any page, is an error and never "none declined"', { skip: NEED }, () => {
  const full = JSON.stringify(Array.from({ length: 100 }, () => ({ title: 's', description: NOT_FILED })));
  for (const world of [{ exit: '1', failText: '{"message":"Server Error"}' }, { all: /** @type {any} */ ([JSON.parse(full), { message: 'Bad Gateway' }]) }]) {
    const r = run(fill(DECLINED()), world);
    assert.notEqual(r.status, 0, r.stdout);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /declined findings: the milestone read failed/);
  }
  // Two full pages, then a failed third one: only the sentinel tells them from the whole answer.
  const good = JSON.parse(full);
  const cut = run(fill(DECLINED()), { all: [good, good], failPage: '3' });
  assert.match(cut.log, / -f page=3\n/);
  assert.notEqual(cut.status, 0, cut.stdout);
  assert.equal(cut.stdout, '');
});
