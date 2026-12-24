// The agent that builds is `software-engineer` (#735) and its brief holds its mandate only (#757). Drift checks over
// STRINGS for the brief: they assert that the rules are written, never that a session follows them. The install tests run
// the renderer and mhw itself over throwaway homes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SOURCE, MARKER, methodHome, tempDir, read, flatten, spawnMhw, fieldsOf } from '../helpers/method-home.js';
import { previousRelease } from '../helpers/previous-release.js';
import { RENAMED_AGENTS } from '../../src/render/method.js';

const NAME = 'software-engineer';
const NEW = '.claude/agents/' + NAME + '.md';
const OLD = '.claude/agents/developer.md';
const BRIEF = read(path.join(SOURCE, 'agents', NAME + '.md'));
const FRONT = BRIEF.split('\n---\n')[0];
const skill = (/** @type {string} */ name) => read(path.join(SOURCE, 'skills', name, 'SKILL.md'));
const part = (/** @type {string} */ body, /** @type {string} */ heading) => body.split('\n## ').filter((p) => p.startsWith(heading + '\n'))[0] ?? '';
/** Text in force: struck spans are closed within their paragraph. @param {string} body */
const live = (body) => flatten(body.split('\n\n').map((p) => flatten(p).replace(/~~.*?~~/g, '')).join(' '));

test('the brief stays under its ceiling and states only the rule in force', () => {
  // About four characters a token: 1,000 tokens.
  assert.ok(BRIEF.length < 4000, String(BRIEF.length));
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /[Ss]truck/, /\bdecision \d/, /[Ff]ormer/]) assert.doesNotMatch(BRIEF, re);
});

test('it starts with 20,000 tokens or less', () => {
  // What a dispatched agent starts with: its brief, the skills it preloads, the list of every skill, and what Claude Code
  // adds, which was about 9,300 characters when it was measured. Four characters a token.
  const body = (/** @type {string} */ t) => t.slice(t.indexOf('\n---\n') + 5).length;
  const preloads = [...FRONT.matchAll(/^ {2}- (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(preloads, ['shell']);
  const dir = path.join(SOURCE, 'skills');
  const listing = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'SKILL.md')))
    .reduce((n, d) => n + d.length + 4 + String(fieldsOf(path.join(dir, d, 'SKILL.md')).get('description')).length, 0);
  const total = body(BRIEF) + preloads.reduce((n, s) => n + body(skill(s)), 0) + listing + 9300;
  assert.ok(total <= 80000, String(total));
});

test('the brief states what it builds, and each limit', () => {
  const m = /\| You do \| You never do \|\n\|---\|---\|\n\| (.*?) \| (.*?) \|\n/.exec(BRIEF);
  assert.ok(m, 'the mandate table');
  for (const act of ['build the slice end to end (application, infrastructure, pipeline, E2E journeys)', 'with its tests as you go',
    'its rework on the same pull request when a criterion is unmet', 'split a `ready` story into tasks and file them']) assert.ok(m[1].includes(act), act);
  for (const act of ['review or merge', 'give a verdict', 'apply or destroy infrastructure', 'build a `content` Issue',
    'make or record an architecture decision', 'open any other Issue']) assert.ok(m[2].includes(act), act);
  const brief = flatten(BRIEF);
  for (const words of ['within the decisions already recorded. Read those before the code.**',
    "An architecture decision is `tech-lead`'s; one about the harness is `harness-engineer`'s, who reviews what you build there;",
    '- **The Issue does not carry `ready`.** Check it with `gh api repos/<owner>/<repo>/issues/<n> -X GET --jq \'.labels[].name\'`; never judge it by reading.',
    '- **The description is not closed**: no acceptance is stated, the leads disagree, or you would have to invent a requirement. Never fill the gap yourself.',
    '- The full forty-character head your work is on, and that no background process you started is still running. Stop them first.',
    '- Each requirement of the Issue, met or unmet, with its evidence; and what you cut, assumed or could not check.',
    'You never put a question to the owner yourself.']) assert.ok(brief.includes(words), words);
  assert.match(FRONT, /^tools: "Read, Grep, Glob, Write, Edit, Bash, Skill"$/m);
});

test('it names when to load each other skill, and stops without one it needs', () => {
  const loads = part(BRIEF, 'What you load');
  const flat = flatten(loads);
  for (const line of ['Work in a git worktree of your own, one for each Issue.', '**Before you build, load `definition-of-done`: the criteria you build against.** Load each other skill before the step that needs it:',
    '- `github`, before you branch, commit or open the pull request, and `versioning`, before you label it or set a version;',
    "- `quality-gate`, *For both* and *The author's pass*, before you open or update the pull request. *The gate's review* is not yours;",
    '- `github-actions` or `terraform`, before you touch a workflow or infrastructure, and `permission-rules`, before a permission entry;',
    '- `engineering-standards`, for a design choice that no recorded decision settles;',
    '- `escalation`, before you raise something, and `workflow`, *Review does not open work*, before you file a task;',
    "- the project's own skills for the part you touch.",
    '**If you cannot load one that you need, stop at that step and return that.** Never rebuild a rule from memory.']) assert.ok(flat.includes(line), line);
  for (const [, name] of loads.matchAll(/`([a-z-]+)`/g)) assert.ok(fs.existsSync(path.join(SOURCE, 'skills', name, 'SKILL.md')), name);
  // Every section the brief sends the agent to is there.
  for (const h of ['For both', "The author's pass", "The gate's review"]) assert.ok(part(skill('quality-gate'), h), h);
  for (const h of ['Review does not open work']) assert.ok(part(skill('workflow'), h), h);
});

/** Each rule that left the brief: the skill and the section that hold it, and its words there. @type {[string, string, string][]} */
const MOVED = [
  ['workflow', 'Review does not open work', '**A dispatched agent files no Issue.** **The one exception: `software-engineer` splits a story into tasks**'],
  ['workflow', 'Review does not open work', 'the story carries `ready`: check it with `gh api repos/<owner>/<repo>/issues/<n> -X GET --jq \'.labels[].name\'`. With no `ready`, or no story, there is no task;'],
  ['workflow', 'Review does not open work', "the task's body names the story"],
  ['workflow', 'Review does not open work', 'the task divides the story and never extends it. Work outside what the story promised is a finding in the report.'],
  ['workflow', 'Review does not open work', 'It opens nothing else: no adjacent debt, no defect seen in passing, no follow-up.'],
  ['workflow', 'Review does not open work', "`quality-assurance` checks a task against its story, on the task's own pull request."],
  ['quality-gate', "The author's pass", '**Run the check that can see the defect, not the quickest one.**'],
  ['quality-gate', "The author's pass", 'A new assertion that adds no red asserts nothing.'],
  ['quality-gate', "The author's pass", 'the automated E2E journey'],
  ['quality-gate', 'For both', '**Mark every requirement of the Issue met or unmet, one by one.**'],
  ['definition-of-done', 'The criteria', '**functionally cover 100% of the repository\'s implemented features**'],
  ['definition-of-done', 'The criteria', 'an API or contract suite only where an API exists'],
  ['definition-of-done', 'The criteria', 'with coverage **≥85%**'],
  ['definition-of-done', 'The criteria', 'one thin vertical slice, end to end, with no unrelated change.'],
  ['terraform', 'The pipeline-only floor — both loop models', 'A human or an agent NEVER applies or destroys from a laptop.**'],
  ['terraform', 'Remote state — the state backend', '**The workspace name is load-bearing.**'],
  ['github-actions', 'Rules that hold on any CI system', 'The role itself is infrastructure work'],
  ['github-actions', 'Rules that hold on any CI system', '(a full commit SHA, not a moving tag)'],
];
test('each rule that left the brief is in the skill that owns it', () => {
  for (const [name, heading, words] of MOVED) {
    assert.ok(live(part(skill(name), heading)).includes(words), name + ', ' + heading + ': ' + words);
    assert.ok(!live(BRIEF).includes(words), 'still in the brief: ' + words);
  }
  assert.ok(!skill('workflow').includes('agents/' + NAME), 'the task rule points at no agent file');
});

// The old name: as an agent's name in code marks or quotes, as its file, or, in the method, as any word at all.
// Decision records, requirements, retrospectives, golden inputs and recorded fixtures keep the name they were written with.
const LIVE = ['method', 'src', 'global', 'overlay', '.github', 'actions', 'workspace', 'AGENTS.md', 'README.md', 'test', 'docs/runbooks',
  'docs/prerequisites.md', 'docs/project-policy-contract.md', 'docs/reference-cicd.md'];
const HISTORY = [/^test\/golden\//, /\/fixtures\//, /^test\/render\/software-engineer\.test\.js$/, /^test\/install\/retired-harnesses\.test\.js$/,
  /^src\/vendor\//];
const PROFILE = /`\/?developer`|["']developer["']|\bdeveloper\\?\.(?:md|toml|json)\b/;
/** @param {string} file @param {string} text */
const stale = (file, text) => text.split('\n').filter((l) => PROFILE.test(l.replace("new Map([['developer', '" + NAME + "']])", ''))
  || (file.startsWith('method/') && /\bdevelopers?\b/i.test(l)));

test('no live text names the old agent, and the rule finds each form', () => {
  assert.ok(!fs.existsSync(path.join(SOURCE, 'agents', 'developer.md')));
  assert.equal(fieldsOf(path.join(SOURCE, 'agents', NAME + '.md')).get('name'), NAME);
  assert.deepEqual([...RENAMED_AGENTS], [['developer', NAME]]);
  const r = spawnSync('git', ['-C', ROOT, 'grep', '-I', '-l', '-i', 'developer', '--', ...LIVE], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const files = r.stdout.split('\n').filter((f) => f && !HISTORY.some((h) => h.test(f)));
  assert.ok(files.includes('README.md') && files.includes('src/render/method.js'), 'the search ran');
  assert.deepEqual(files.flatMap((f) => stale(f, read(path.join(ROOT, f))).map((l) => f + ': ' + l.trim().slice(0, 160))), []);
  for (const l of ['goes back to `developer` on', "['developer', 'x']", 'agents/developer.md', 'Ask `/developer`.']) assert.equal(stale('README.md', l).length, 1, l);
  assert.equal(stale('method/skills/x/SKILL.md', 'goes back to developer on').length, 1);
  assert.deepEqual(stale('README.md', 'applied first to one developer.'), []);
});

const old = process.platform === 'win32' ? null : previousRelease(tempDir('previous'));
const SKIP = old ? false : 'this checkout does not hold the previous release, or it is Windows (no git archive and tar)';

/** A home the previous release's own CLI installed the method into. @param {string} label */
function upgraded(label) {
  const home = methodHome(label);
  const env = { PATH: process.env.PATH || '', HOME: home.root, WORKSTATION_MANAGED_ROOT: tempDir(label + '-admin') };
  /** @param {string} bin @param {string[]} args */
  const mhw = (bin, args) => spawnMhw(bin, args, { cwd: home.root, env });
  const first = mhw(String(old), ['install', '--yes', '--no-admin', '--method']);
  assert.ok(read(home.p(OLD)).includes(MARKER), 'the previous release installed it\n' + first.out.slice(-2000));
  const now = (/** @type {string[]} */ ...args) => mhw(path.join(ROOT, 'bin', 'mhw.js'), args);
  return { home, mhw: now, install: () => now('install', '--yes', '--no-admin', '--method', '--verbose') };
}

describe('an install over the previous release', { skip: SKIP }, () => {
  test('check names the old file, install removes it with no backup, and a second run changes nothing', () => {
    const { home, mhw, install } = upgraded('se-clean');
    const c = mhw('check');
    assert.ok(c.out.includes('STALE   ' + home.p(OLD)), c.out);
    const r = install();
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('REMOVED ' + home.p(OLD)), r.out);
    assert.deepEqual(fs.readdirSync(home.p('.claude/agents')).filter((f) => f.startsWith('developer')), []);
    assert.match(read(home.p(NEW)), new RegExp('^name: "?' + NAME + '"?$', 'm'));
    assert.ok(!install().out.includes('REMOVED ' + home.p('.claude/agents')));
  });

  test('a hand edit of the old copy is kept beside it, where Claude Code loads no agent', () => {
    const { home, install } = upgraded('se-edited');
    const edited = read(home.p(OLD)) + '\nmy own note\n';
    fs.writeFileSync(home.p(OLD), edited);
    const r = install();
    const bak = home.p(OLD + '.pmhwc-backup');
    assert.ok(!fs.existsSync(home.p(OLD)) && fs.existsSync(home.p(NEW)));
    assert.equal(read(bak), edited);
    assert.equal(fs.statSync(bak).mode & 0o777, 0o600);
    assert.ok(r.out.includes('LEFT    ' + bak) && r.out.includes('the agent is now ' + NAME + ', so move what is yours to an agent of your own'), r.out);
  });

  test("an agent of the user's own is never touched: one under the old name, and one under the new", () => {
    const mine = '---\nname: x\ndescription: mine\n---\nmine\n';
    const a = upgraded('se-own-old');
    fs.writeFileSync(a.home.p(OLD), mine);
    assert.equal(a.install().code, 0);
    assert.equal(read(a.home.p(OLD)), mine);
    assert.ok(read(a.home.p(NEW)).includes(MARKER));

    const { home, mhw, install } = upgraded('se-own-new');
    const before = read(home.p(OLD));
    fs.writeFileSync(home.p(NEW), mine);
    for (let n = 0; n < 2; n++) {
      const r = install();
      assert.equal(r.code, 1, 'the refusal is loud');
      assert.equal(read(home.p(NEW)), mine);
      assert.equal(read(home.p(OLD)), before, "mhw's own copy stays while the new name is taken");
      for (const words of ['REFUSE  ' + home.p(NEW) + ': exists and is NOT managed', "your own agent blocks the new name of mhw's agent developer, so mhw's copy stays in " + home.p(OLD),
        'a dispatch of ' + NAME + " gets your agent, not mhw's", 'Rename or move your file, then run install again',
        'HELD    ' + home.p(OLD) + ': the agent is now ' + NAME]) assert.ok(r.out.includes(words), words + '\n' + r.out);
    }
    const c = mhw('check');
    assert.ok(c.out.includes('HELD    ' + home.p(OLD)) && !c.out.includes('STALE   ' + home.p(OLD)), c.out);
    fs.renameSync(home.p(NEW), home.p('.claude/agents/mine.md'));
    const done = install();
    assert.equal(done.code, 0, done.out);
    assert.ok(done.out.includes('REMOVED ' + home.p(OLD)) && !fs.existsSync(home.p(OLD)), done.out);
    assert.ok(read(home.p(NEW)).includes(MARKER));
  });

  test('uninstall removes the old file too', () => {
    const { home, mhw } = upgraded('se-uninstall');
    const u = mhw('uninstall', '--yes', '--verbose');
    assert.ok(u.out.includes('REMOVED ' + home.p(OLD)) && !fs.existsSync(home.p(OLD)), u.out);
  });
});

test('a command of the old name is not the renamed agent: it goes with no backup', () => {
  const home = methodHome('se-command');
  assert.equal(home.run(['--mode=install']).code, 0);
  const f = home.p('.claude/commands/developer.md');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.copyFileSync(home.p(NEW), f);
  assert.equal(home.run(['--mode=install']).code, 0);
  assert.ok(!fs.existsSync(f) && !fs.existsSync(f + '.pmhwc-backup'));
});
