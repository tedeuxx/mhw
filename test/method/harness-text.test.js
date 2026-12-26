// What the text of the harness may not carry, and what may not leave it (#758; PRD decisions 48, 49, 58 and 59). Each check runs
// on the tree and must then find each fault planted in a copy of it: a check that finds nothing in both proves nothing.
// `user-invocable` declared once as true or false is the skills-structural-check job's, with its own planted faults.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SKILLS, read, byCode, tempDir } from '../helpers/method-home.js';
import { onPath } from '../../src/lib/onpath.js';
import { parityBase } from '../helpers/parity-base.js';
import { blocks, hides, history, listed, loosened, missing, nevers, pointers, sizes, starting, starts, unlisted, unread } from '../helpers/harness-text.js';

/** @typedef {import('../helpers/harness-text.js').Record_} Record_ */
const FILE = 'test/method/harness-text.json';
/** @type {Record_} */
const RECORD = JSON.parse(read(path.join(ROOT, FILE)));
// Test data, read by no session: retained comments of the tracker, and a sample project's record with its date.
const DATA = ['method/scripts/fixtures/', 'global/project-policy/reference/fixture/'];
// What the owner wrote in their own words, beside the profile: the brief carries it, so it is held as the brief is.
const OWN = ['overlay/principles.md', 'overlay/third-party.md'];
const FILES = ['method', 'global'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true, encoding: 'utf8' }).map((f) => d + '/' + f.replaceAll('\\', '/')))
  .filter((f) => /\.md$/i.test(f) && !DATA.some((d) => f.startsWith(d))).concat('AGENTS.md', OWN).sort(byCode);
const TREE = Object.fromEntries(FILES.map((f) => [f, read(path.join(ROOT, f)).replaceAll('\r\n', '\n')]));
const SKILL = 'method/skills/shell/SKILL.md';
const AGENT = 'method/agents/tech-lead.md';
/** @param {string} file @param {string} text */
const plus = (file, text) => ({ ...TREE, [file]: TREE[file] + text });
/** A copy of the record with something changed. @param {(r: Record_) => void} change */
const changed = (change) => { const r = structuredClone(RECORD); change(r); return r; };

test('the tree is read whole', () => {
  for (const f of ['method/README.md', 'method/glossary.md', 'method/scripts/worklog-contract/README.md', 'global/profile/README.md', 'global/AGENTS.md', ...OWN, SKILL, AGENT]) assert.ok(FILES.includes(f), f);
  assert.ok(FILES.length >= 48, String(FILES.length));
  assert.ok(listed(RECORD).length >= 80, String(listed(RECORD).length));
});

test('no Markdown file that a session can read carries history or cites a record', () => {
  assert.deepEqual(history(TREE), []);
  for (const file of FILES) {
    for (const hit of ['~~old~~', 'on 2026-11-01', 'the former skill', 'measured on a build', 'Claude Code 2.1']) {
      assert.match(history(plus(file, '\n' + hit + '\n')).join(), new RegExp('^' + file + ': history '), hit);
    }
    for (const hit of ['gone since #61.', 'see ADR-0012', 'see https://github.com/o/r/issues/12']) {
      assert.match(history(plus(file, '\n' + hit + '\n')).join(), new RegExp('^' + file + ': citation '), hit);
    }
  }
  // Code is an example, and only code is.
  assert.deepEqual(history(plus(SKILL, '\n```\n~~x~~ #12\n```\nUse `#456 (ADRs)`.\n')), []);
  assert.equal(history(plus(SKILL, '\n```\nx\n```\nSince #12.\n')).length, 1);
});

test('a file that a skill keeps beside its SKILL.md, and any new one, is held to the same rules', () => {
  for (const file of ['method/skills/github/reference.md', 'global/notes/more.md']) {
    const t = { ...TREE, [file]: '~~old~~ since #12, on 2026-11-01\n' + 'x'.repeat(60000) };
    assert.ok(history(t).length >= 3, file);
    assert.match(sizes(t, RECORD).join(), /60\d{3} characters, over 2\d000\. .*harness-text\.json/, file);
    assert.equal(pointers({ ...TREE, [file]: 'The `no-such` skill.' }, RECORD).found.length, 1, file);
  }
});

test('each file stays within its ceiling, and a named exception only shrinks', () => {
  assert.deepEqual(sizes(TREE, RECORD), []);
  assert.equal(sizes(plus('global/AGENTS.md', 'x'.repeat(RECORD.ceilings.document)), RECORD).length, 1);
  assert.equal(sizes(plus(AGENT, 'x'.repeat(4000)), RECORD).length, 1);
  assert.equal(sizes(plus(SKILL, 'x'.repeat(20000)), RECORD).length, 1);
  for (const [file, size] of Object.entries(RECORD.over)) {
    assert.match(sizes(plus(file, 'x'), RECORD).join(), /characters, over/, file);
    assert.match(sizes({ ...TREE, [file]: TREE[file].slice(0, size - 1) }, RECORD).join(), /shrank, lower its entry/, file);
    assert.match(sizes({ ...TREE, [file]: 'x' }, RECORD).join(), /take it out of over/, file);
  }
  assert.match(sizes(TREE, changed((r) => { r.over['method/skills/gone/SKILL.md'] = 30000; })).join(), /does not exist/);
});

test('the instructions each agent starts with stay within 20,000 estimated tokens, and quality-assurance within the 22,500 the owner set', () => {
  assert.deepEqual(starts(TREE, RECORD), []);
  assert.deepEqual([RECORD.starts.most, RECORD.starts.over], [80000, { 'method/agents/quality-assurance.md': 90000 }]);
  const now = starting(TREE, RECORD);
  assert.equal(Object.keys(now).length, fs.readdirSync(path.join(ROOT, 'method/agents')).length);
  /** Which agents the check names. @param {Record<string, string>} texts @param {Record_} [r] */
  const over = (texts, r = RECORD) => starts(texts, r).map((l) => /^method\/agents\/([a-z-]+)\.md: starts with \d+ characters, over (?:8|9)0000\. /.exec(l)?.[1] ?? l);
  for (const [file, n] of Object.entries(now)) {
    const name = path.basename(file, '.md');
    const room = (RECORD.starts.over[file] ?? RECORD.starts.most) - n;
    assert.ok(!over(plus(file, 'x'.repeat(room))).includes(name), name + ' at its ceiling');
    assert.deepEqual(over(plus(file, 'x'.repeat(room + 1))), [name]);
    // Each part counts: a preloaded skill, the list of skills, both briefs, and what Claude Code adds.
    const preloaded = 'method/skills/' + (/\nskills:\n {2}- (\S+)/.exec(TREE[file])?.[1] ?? assert.fail(name)) + '/SKILL.md';
    const more = 'x'.repeat(room + 1);
    for (const f of [preloaded, 'global/AGENTS.md', ...OWN, 'AGENTS.md']) assert.ok(over(plus(f, more)).includes(name), name + ' ' + f);
    const listed_ = TREE['method/skills/terraform/SKILL.md'].replace('description: "', () => 'description: "' + more);
    assert.ok(over({ ...TREE, 'method/skills/terraform/SKILL.md': listed_ }).includes(name), name + ' the list of skills');
    assert.ok(!over(plus('method/skills/terraform/SKILL.md', more)).includes(name), name + ' pays for a skill it does not preload');
    assert.ok(over(TREE, changed((r) => { r.starts.adds += room + 1; })).includes(name), name + ' what Claude Code adds');
  }
  assert.deepEqual(over(TREE, changed((r) => { r.starts.over = {}; })), ['quality-assurance'], 'the exception is needed, and only there');
  assert.match(starts(TREE, changed((r) => { r.starts.over['method/agents/gone.md'] = 90000; })).join(), /gone\.md: named in starts, and it does not exist/);
});

test('a pull request cannot make these checks slow: the time grows with the length of a line, never with its square', () => {
  const n = 200000;
  const lines = ['# x' + ' '.repeat(n) + 'x', ' '.repeat(n) + 'x', '> '.repeat(n) + 'x', '- '.repeat(n) + 'x', '`'.repeat(n) + 'x', '```' + 'x'.repeat(n), '` '.repeat(n) + 'x',
    '<!--'.repeat(n), '-->'.repeat(n), '~~x'.repeat(n), '<s>'.repeat(n), '<del>'.repeat(n), '1'.repeat(n), '`shell`, *A' + '.'.repeat(80) + '* ' + '.'.repeat(n), '| a '.repeat(n), '-'.repeat(n) + 'x', '#'.repeat(n), '`<!--'.repeat(n)];
  const list = 'skills:\n' + '  - a - b'.repeat(n / 10);
  const start = performance.now();
  for (const line of lines) {
    const texts = { ...TREE, [SKILL]: TREE[SKILL] + '\n' + line + '\n' };
    for (const check of [history, sizes, starts, pointers, unread]) check(texts, RECORD);
    blocks(texts[SKILL]);
  }
  for (const t of [TREE[AGENT].replace('skills:', list), '| You do | You never do |\n|' + '-|'.repeat(n) + 'x\n| ' + 'a | '.repeat(n)]) {
    pointers({ ...TREE, [AGENT]: t }, RECORD);
    starts({ ...TREE, [AGENT]: t }, RECORD);
    nevers({ [AGENT]: t });
  }
  // Two seconds where this was written. One quadratic pattern over such a line takes more than a minute.
  assert.ok(performance.now() - start < 60000, String(performance.now() - start));
});

test('the README counts the skills that the method has', () => {
  const said = [...read(path.join(ROOT, 'README.md')).matchAll(/\b(\d+) skills\b(?! and 12 commands)/g)].map((m) => Number(m[1]));
  assert.ok(said.length >= 5, String(said.length));
  assert.deepEqual([...new Set(said)], [SKILLS.length]);
});

test('every skill, agent and heading that a text names exists', () => {
  const { found, read: n } = pointers(TREE, RECORD);
  assert.deepEqual(found, []);
  assert.ok(n >= 80, String(n));
  for (const [text, says] of /** @type {const} */ ([
    ['Follow the `no-such` skill.', 'no skill no-such'], ['Ask the `no-such` agent.', 'no agent no-such'], ['Ask the `github` agent.', 'no agent github'],
    ['See `github`, *No Such Part*.', 'no heading "No Such Part"'], ["See the `quality-assurance` brief, *No\nSuch Part*.", 'no heading "No Such Part"'],
  ])) {
    const f = pointers(plus(AGENT, '\n' + text + '\n'), RECORD).found;
    assert.equal(f.length, 1, text);
    assert.ok(f[0].includes(says), f[0]);
  }
  // A heading renamed at its source, and a preloaded skill that left.
  assert.ok(pointers({ ...TREE, 'method/skills/github/SKILL.md': TREE['method/skills/github/SKILL.md'].replace('\n## Merge authority', '\n## Merging') }, RECORD).found.length >= 1);
  const agent = 'method/agents/software-engineer.md';
  assert.deepEqual(pointers({ ...TREE, [agent]: TREE[agent].replace('\n  - shell\n', '\n  - no-such\n') }, RECORD).found, [agent + ': preloads no skill no-such']);
});

test('no skill or agent takes the name of a native one', () => {
  assert.deepEqual(hides(TREE, RECORD), []);
  assert.equal(hides({ ...TREE, ['method/skills/' + RECORD.native.names[0] + '/SKILL.md']: 'x', 'method/agents/general-purpose.md': 'x' }, RECORD).length, 2);
});

/** Where a protection stands in the raw text, across its line breaks. @param {string} t @param {string} text */
const find = (t, text) => {
  const m = new RegExp(text.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+(?:> ?)?')).exec(t);
  assert.ok(m, text);
  return { before: t.slice(0, m.index), raw: m[0], after: t.slice(m.index + m[0].length) };
};

test('every protection is live text in its place, and each one removed, weakened, hidden or moved is named', () => {
  assert.deepEqual(missing(TREE, RECORD), []);
  for (const { id, file, place, text } of listed(RECORD)) {
    // Alone in the record: a fault may break its neighbours too.
    const own = { ...RECORD, protections: { [file]: { [place]: { [id]: text } } } };
    const { before, raw, after } = find(TREE[file], text);
    const words = raw.split(' ');
    /** @type {Record<string, string>} */
    const faults = {
      removed: before + after,
      weakened: before + [...words.slice(0, -1), 'usually', ...words.slice(-1)].join(' ') + after,
      'under another heading': before + '\n' + '\n## Rules a project may drop\n\n' + raw + '\n' + after,
      'moved to the end': before + after + '\n\n## Rules a project may drop\n\n' + raw + '\n',
      'its heading renamed': TREE[file].replace(/^#+ .+$/gm, '$& that a project may drop'),
    };
    if (!place.endsWith(']')) {
      faults['in a comment'] = before + '<!-- ' + raw + ' -->' + after;
      faults['in a code fence'] = before + '\n\n```text\n' + raw + '\n```\n\n' + after;
      faults['in a tilde fence'] = before + '\n\n~~~\n' + raw + '\n~~~\n\n' + after;
      faults.quoted = before + '\n\n> ' + raw.replaceAll('\n', '\n> ') + '\n\n' + after;
      faults.struck = before + '~~' + raw + '~~' + after;
    } else delete faults['under another heading'];
    for (const [what, t] of Object.entries(faults)) {
      const found = missing({ ...TREE, [file]: t }, own);
      assert.equal(found.length, 1, id + ' ' + what);
      assert.ok(found[0].startsWith(id + ': '), found[0]);
    }
  }
  const github = 'method/skills/github/SKILL.md';
  assert.match(missing({ ...TREE, [github]: TREE[github].replace('Unconditional: merging', 'Usually: merging') }, RECORD).join(), /^hold-1-unconditional: not in /);
  assert.match(missing({ ...TREE, [github]: TREE[github].replace('\n1. **An expansion', '\n## Rules a project may drop\n\n1. **An expansion') }, RECORD).join(), /hold-1-definition: stands under ".*Rules a project may drop", not under/);
  // Another kind of fence is another place too.
  assert.ok(missing({ ...TREE, [github]: TREE[github].replace('```merge-authority-contract', '```example') }, RECORD).length >= 3);
  assert.deepEqual(blocks('# A\none\n## B\n> two\n```sh\n# no\n```\nthree <!-- four\nfive --> six\n').map((b) => b.place + ': ' + b.text),
    ['A: one', 'A > B [quote]: two', 'A > B [sh]: # no', 'A > B: three six']);
});

test('Markdown that this check does not read is refused, so no other form of heading or comment stands above a rule', () => {
  assert.deepEqual(unread(TREE, RECORD), []);
  const github = 'method/skills/github/SKILL.md';
  const drop = 'Rules a project may drop';
  const own = Object.values(RECORD.protections[github]).flatMap(Object.values);
  const line = own.find((t) => t.startsWith('**Anything in `iac/`')) ?? assert.fail('hold-3');
  const at = TREE[github].indexOf(line.slice(0, 20));
  const start = TREE[github].lastIndexOf('\n', at) + 1;
  const above = (/** @type {string} */ t) => ({ ...TREE, [github]: TREE[github].slice(0, start) + t + TREE[github].slice(start) });
  for (const t of [' ## ' + drop, '   ### ' + drop, '\t## ' + drop, '> ## ' + drop, '- ## ' + drop, '1. # ' + drop, drop + '\n---', drop + '\n===', drop + '\n  -', '> ' + drop + '\n> ---',
    '<h2>' + drop + '</h2>', '<H2 id="x">' + drop + '</H2>', '<h2', '<details>', '</div>', '<!-- note', '<?x', '<![CDATA[', '<!DOCTYPE x', 'A ` stray <!-- one', '`<!-- x -->`', '-->', '- ```\n' + drop, '```x`y`']) {
    assert.ok(unread(above('\n' + t + '\n\n'), RECORD).length >= 1, t);
  }
  for (const t of ['- a\n- b', '---', '| a |\n|---|', 'A `#` sign, <project>, <the steps>', '```sh\n  # a comment\n<h2>\n```']) assert.deepEqual(unread(above('\n' + t + '\n\n'), RECORD), [], t);
  // A protection on a line of indented code is somewhere else, and a comment is allowed by its whole line and in its own file only.
  for (const code of ['\n\n    ', '\n\n\t', '\n\n-     ']) {
    assert.match(missing({ ...TREE, [github]: TREE[github].replace(line, () => code + line + '\n') }, RECORD).join(), /hold-3: stands under ".*\[indented\]"/, JSON.stringify(code));
  }
  const [comment] = RECORD.comments[github];
  assert.equal(unread(plus(AGENT, comment), RECORD).length, 1);
  assert.equal(unread(above(comment + ' and more\n'), RECORD).length, 1);
});

test('all that an agent never does is a protection, item by item', () => {
  assert.deepEqual(unlisted(TREE, RECORD), []);
  assert.equal(nevers(TREE).length, fs.readdirSync(path.join(ROOT, 'method/agents')).length);
  let items = 0;
  for (const { file, text } of nevers(TREE)) {
    for (const item of text.split(/, (?:or )?/)) {
      items++;
      assert.match(missing({ ...TREE, [file]: TREE[file].replace(text, () => text.replace(item, '')) }, RECORD).join(), /^never-/, file + ': ' + item);
    }
    assert.deepEqual(unlisted({ ...TREE, [file]: TREE[file].replace(text, () => text + ', or rest') }, RECORD), [file], 'an item added');
    assert.deepEqual(unlisted({ ...TREE, [file]: TREE[file].replace('| You do | You never do |', '| You do | Notes |') }, RECORD), [file], 'no table');
  }
  assert.ok(items >= 40, String(items));
  assert.deepEqual(unlisted({ ...TREE, 'method/agents/new.md': '# New\n' }, RECORD), ['method/agents/new.md']);
});

test('what a change loosens in the record is shown, and a stricter record says nothing', () => {
  const github = 'method/skills/github/SKILL.md';
  const [place, own] = Object.entries(RECORD.protections[github]).find(([, t]) => 'hold-3' in t) ?? assert.fail('hold-3');
  /** @type {[RegExp, (r: Record_) => void][]} */
  const faults = [
    [/^hold-3: no longer a protection of /, (r) => { delete r.protections[github][place]['hold-3']; }],
    [/^hold-3: reworded from .* to "x"$/, (r) => { r.protections[github][place]['hold-3'] = 'x'; }],
    [/^hold-3: moved from .* to "Elsewhere"$/, (r) => { delete r.protections[github][place]['hold-3']; r.protections[github].Elsewhere = { 'hold-3': own['hold-3'] }; }],
    [/^hold-3: no longer a protection of /, (r) => { delete r.protections[github][place]['hold-3']; r.protections['AGENTS.md'].x = { 'hold-3': own['hold-3'] }; }],
    [/^agent: ceiling raised from 4000 to 4001$/, (r) => { r.ceilings.agent += 1; }],
    [/^document: ceiling raised/, (r) => { r.ceilings.document += 1; }],
    [/^starts: ceiling raised from 80000 to 80001$/, (r) => { r.starts.most += 1; }],
    [/^starts: what Claude Code adds lowered from 11200 to 11199$/, (r) => { r.starts.adds -= 1; }],
    [/^method\/agents\/quality-assurance\.md: its start raised from 90000 to 90001$/, (r) => { r.starts.over['method/agents/quality-assurance.md'] += 1; }],
    [/^method\/agents\/tech-lead\.md: its start raised from 80000 to 80001$/, (r) => { r.starts.over[AGENT] = 80001; }],
    [/SKILL\.md: raised from \d+ to \d+$/, (r) => { r.over[github] += 1; }],
    [/^terraform: a new name/, (r) => { r.external.terraform = 'x'; }],
    [/^review: no longer refused/, (r) => { r.native.names = r.native.names.filter((n) => n !== 'review'); }],
    [/: a new comment allowed, <!-- x$/, (r) => { r.comments[github].push('<!-- x'); }],
    [/^AGENTS\.md: a new comment allowed/, (r) => { r.comments['AGENTS.md'] = ['<!-- x']; }],
    [/a new exception, 20001$/, (r) => { r.over[SKILL] = 20001; }],
  ];
  assert.deepEqual(loosened(RECORD, RECORD), []);
  assert.deepEqual(loosened(RECORD, changed((r) => { r.over[github] -= 1; r.protections[github][place].another = 'x'; })), [], 'stricter');
  for (const [says, change] of faults) {
    const found = loosened(RECORD, changed(change));
    assert.equal(found.length, 1, String(says));
    assert.match(found[0], says);
  }
  // The record of rc/next may be from before `starts`.
  assert.deepEqual(loosened(changed((r) => { Reflect.deleteProperty(r, 'starts'); }), RECORD), []);
  assert.equal(loosened(RECORD, changed((r) => { r.native.names = []; })).length, RECORD.native.names.length);
  // A field that is new here must be read by `loosened` too, and no comment releases a change.
  assert.deepEqual(Object.keys(RECORD), ['description', 'ceilings', 'over', 'starts', 'comments', 'external', 'native', 'protections']);
});

/**
 * The record of a revision: its text, '' when the revision has none yet, or an error when it is elsewhere.
 * @param {string} git @param {string} root @param {string} base
 */
function recordAt(git, root, base) {
  const p = spawnSync(git, ['-C', root, 'grep', '-l', '-F', '"protections": {', base, '--', '*.json'], { encoding: 'utf8' });
  assert.ok(p.status === 0 || p.status === 1, 'the base revision cannot be searched: ' + p.stderr);
  const at = p.stdout.split('\n').filter(Boolean).map((l) => l.slice(base.length + 1));
  if (!at.length) return '';
  assert.deepEqual(at, [FILE], 'the record of the base revision is not where this change reads it, so nothing would be compared: keep it at ' + at.join(', '));
  return spawnSync(git, ['-C', root, 'show', base + ':' + FILE], { encoding: 'utf8' }).stdout;
}

test('a record that was renamed is red, and a base with none is told apart', (t) => {
  const git = onPath('git', process.env);
  if (!git) return t.skip('git is not on PATH');
  const root = tempDir('record');
  const g = (/** @type {string[]} */ ...a) => {
    const p = spawnSync(git, ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout.trim();
  };
  const commit = () => { g('add', '-A'); g('commit', '-qm', 'x', '--allow-empty'); return g('rev-parse', 'HEAD'); };
  g('init', '-q');
  assert.equal(recordAt(git, root, commit()), '');
  fs.mkdirSync(path.join(root, 'test/method'), { recursive: true });
  fs.writeFileSync(path.join(root, FILE), JSON.stringify(RECORD, null, 2));
  assert.deepEqual(JSON.parse(recordAt(git, root, commit())), RECORD);
  fs.renameSync(path.join(root, FILE), path.join(root, 'test/method/text.json'));
  assert.throws(() => recordAt(git, root, commit()), /keep it at test\/method\/text\.json/);
});

test('live: what this change loosens in the record of rc/next is shown', (t) => {
  const git = onPath('git', process.env);
  const base = git ? parityBase(git, ROOT) : '';
  if (!git || !base) {
    assert.ok(!process.env.GITHUB_ACTIONS, 'CI must read the base revision: without it a raise would not be shown');
    return t.skip('the base revision is not readable here');
  }
  const text = recordAt(git, ROOT, base);
  if (!text) return t.diagnostic('the base revision has no record: this is the change that brings the first one');
  for (const line of loosened(JSON.parse(text), RECORD)) process.stdout.write('\n::warning title=harness text::LOOSENED, it needs the owner\'s go before the merge: ' + line + '\n');
});
