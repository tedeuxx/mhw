// #700 and #751: what an install does over a home the previous release itself wrote (v11.4.0, from git), where the user
// has files of his own under names mhw now installs by default, an empty WORKSTATION_OVERLAY, or the site-analytics read
// server beside one of his own site's. Each home and administrator root is a throwaway one; the user layer only. POSIX.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, methodHome, spawnMhw, tempDir, read } from '../helpers/method-home.js';
import { previousRelease } from '../helpers/previous-release.js';

const old = process.platform === 'win32' ? null : previousRelease(tempDir('o114-previous'));
const SKIP = old ? false : 'this checkout does not hold the previous release, or it is Windows (no git archive and tar)';
const DATA = '.local/share/personal-multi-harness-workstation-configuration';
const MINE = '---\nname: mine\ndescription: mine\n---\nmy own text\n';
const agent = (/** @type {string} */ n) => '.claude/agents/' + n + '.md';
const skill = (/** @type {string} */ n) => '.claude/skills/' + n + '/SKILL.md';
const NOW = path.join(ROOT, 'bin', 'mhw.js');
const json = (/** @type {string} */ f) => JSON.parse(read(f));
/** @param {string} f @param {string} text */
function put(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

/** A machine 11.4.0 installed as its users did, without --method. @param {string} label @param {(p: (rel: string) => string) => void} [first] what the user had before */
function machine(label, first = () => {}) {
  const home = methodHome(label);
  first(home.p);
  const none = path.join(tempDir(label + '-pre'), 'none.json');
  fs.writeFileSync(none, '{"items": []}\n');
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH || '', HOME: home.root, WORKSTATION_MANAGED_ROOT: tempDir(label + '-admin'), WORKSTATION_OVERLAY: 'none', WORKSTATION_PREREQUISITES: none };
  const at = (/** @type {string} */ bin, /** @type {string[]} */ args, more = {}) => spawnMhw(bin, args, { cwd: home.root, env: { ...env, ...more } });
  const r = at(String(old), ['install', '--yes', '--no-admin']);
  assert.equal(r.code, 0, 'control: 11.4.0 installs\n' + r.out);
  return { p: home.p, admin: env.WORKSTATION_MANAGED_ROOT, old: (/** @type {string[]} */ args, more = {}) => at(String(old), args, more), mhw: (/** @type {string[]} */ args, more = {}) => at(NOW, args, more) };
}

describe('an install over 11.4.0', { skip: SKIP }, () => {
  test('the user\'s own agents and skill stay, the rest is installed, each is named before and after, and the exit is 0', () => {
    const own = [agent('software-engineer'), agent('quality-assurance'), skill('github')];
    const m = machine('own', (p) => own.forEach((f) => put(p(f), MINE)));
    const plan = m.mhw(['install', '--no-admin']);
    const named = (/** @type {string} */ out, /** @type {string} */ f) => out.split('  - ' + m.p(f) + ': your own ').length - 1;
    for (const f of own) assert.equal(named(plan.out, f), 1, 'the plan names ' + f + '\n' + plan.out);
    const agents = fs.readdirSync(path.join(ROOT, 'method', 'agents')).length;
    const skills = fs.readdirSync(path.join(ROOT, 'method', 'skills')).length;
    assert.ok(plan.out.includes(': ' + (agents - 2) + ' agents and ' + (skills - 1) + ' skills for Claude Code'), plan.out);
    const r = m.mhw(['install', '--yes', '--no-admin']);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('Installation successful!') && !r.out.includes('REFUSE'), r.out);
    for (const f of own) {
      assert.equal(read(m.p(f)), MINE, f);
      assert.equal(named(r.out.slice(r.out.indexOf('Installation successful!')), f), 1, 'the end names ' + f + '\n' + r.out);
    }
    assert.equal(fs.readdirSync(m.p('.claude/agents')).length, agents);
    assert.equal(fs.readdirSync(m.p('.claude/skills')).length, skills);
    const JUDGE = 'This one decides who judges a merge: ';
    for (const out of [plan.out, r.out]) {
      assert.ok(out.split('\n').filter((l) => l.includes(JUDGE)).every((l) => l.includes(m.p(agent('quality-assurance')))) && out.includes(JUDGE), out);
    }
    const c = m.mhw(['check']);
    assert.equal(c.code, 0, c.out);
    for (const f of own) assert.ok(c.out.includes('KEPT    ' + m.p(f) + ': your own '), c.out);
    assert.ok(c.out.includes(JUDGE), c.out);
    const again = m.mhw(['install', '--yes', '--no-admin']);
    assert.equal(again.code, 0);
    assert.match(again.out, /already/);
    for (const f of own) assert.equal(named(again.out, f), 1, 'nothing to change, and still named\n' + again.out);
    assert.equal(m.mhw(['uninstall', '--yes']).code, 0);
    for (const f of own) assert.equal(read(m.p(f)), MINE, 'uninstall leaves ' + f);
  });

  test('the user\'s own skill behind a link, whatever it leads to, is his too', () => {
    const m = machine('own-link', (p) => {
      put(p(skill('my-git')), MINE);
      fs.symlinkSync('my-git', p('.claude/skills/github'));
    });
    const r = m.mhw(['install', '--yes', '--no-admin']);
    assert.equal(r.code, 0, r.out);
    assert.equal(read(m.p(skill('my-git'))), MINE);
    assert.ok(r.out.includes('  - ' + m.p(skill('github')) + ': your own skill stays'), r.out);
  });

  test('an empty WORKSTATION_OVERLAY means no profile, as it did in 11.4.0, in every command', () => {
    const m = machine('empty');
    const empty = { WORKSTATION_OVERLAY: '' };
    // A copy: test/helpers/isolate.js refuses a variable that names a place in the account's home, where a runner keeps the checkout.
    const profile = path.join(tempDir('empty-profile'), 'overlay');
    fs.cpSync(path.join(ROOT, 'overlay'), profile, { recursive: true });
    /** What of the profile in overlay/ the home has: its brief, its model pins, its rules for its owner's repositories. */
    const has = () => {
      const settings = read(m.p('.claude/settings.json'));
      return [read(m.p('.claude/CLAUDE.md')).includes('## Owner overlay'), 'model' in JSON.parse(settings) || 'effortLevel' in JSON.parse(settings),
        [...read(path.join(ROOT, 'overlay', 'gh-api.conf')).matchAll(/^allow-repo (\S+)$/gm)].some(([, repo]) => settings.includes(repo))];
    };
    assert.equal(m.old(['install', '--yes', '--no-admin'], empty).code, 0, 'control: 11.4.0 took it');
    assert.deepEqual(has(), [false, false, false], 'control: 11.4.0 applied none');
    const r = m.mhw(['install', '--yes', '--no-admin'], empty);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(has(), [false, false, false]);
    assert.ok(r.out.includes('  - Profile: none.'), r.out);
    assert.deepEqual([m.mhw(['check'], empty).code, m.mhw(['check'], { WORKSTATION_OVERLAY: 'none' }).code, m.mhw(['check'], { WORKSTATION_OVERLAY: profile }).code], [0, 0, 1]);
    // The installer alone reads it the same way.
    const direct = m.mhw(['install-user', '--check', '--managed-root=' + m.admin], empty);
    assert.ok(!/^(DRIFT|MISSING) /m.test(direct.out), direct.out);
    assert.equal(m.mhw(['status', '--summary'], empty).code, 0);
    // The three are really the profile's: with it named, the same home has them all, and the plan says which profile.
    const own = m.mhw(['install', '--yes', '--no-admin'], { WORKSTATION_OVERLAY: profile });
    assert.deepEqual(has(), [true, true, true], own.out);
    assert.ok(own.out.includes('  - Profile: ' + profile + ' ('), own.out);
    assert.equal(m.mhw(['uninstall', '--yes'], empty).code, 0);
  });

  describe('the site-analytics read server', () => {
    /** @type {ReturnType<typeof machine>} */
    let m;
    const site = { command: 'node', args: [''] };
    const project = { mcpServers: { 'project-ga': { command: 'node', args: [path.dirname(path.dirname(String(old))) + '/src/mcp/analytics-read.js'] } } };
    before(() => {
      const server = path.join(path.dirname(path.dirname(String(old))), 'src', 'mcp', 'analytics-read.js');
      m = machine('ga', (p) => {
        put(p('site/package.json'), '{"name": "my-site"}\n');
        put(p('site/src/mcp/analytics-read.js'), '// the site\'s own\n');
        site.args = [p('site/src/mcp/analytics-read.js')];
        const def = (/** @type {string} */ f) => ({ description: 'x', command: process.execPath, args: [f], surfaces: ['claude-code'] });
        put(p(DATA + '/local-overlay/mcp-servers.json'), JSON.stringify({ version: 1, servers: { 'google-analytics': def(server), 'site-rendered': def(site.args[0]) } }));
      });
      const wrote = m.old(['mcp', 'render']);
      const doc = json(m.p('.claude.json'));
      assert.deepEqual(Object.keys(doc.mcpServers).filter((n) => n !== 'chrome-devtools').sort(), ['google-analytics', 'site-rendered'], 'control: 11.4.0 wrote both\n' + wrote.out);
      doc.mcpServers['site-ga'] = site;
      doc.projects = { '/work/x': project };
      fs.writeFileSync(m.p('.claude.json'), JSON.stringify(doc, null, 2) + '\n');
    });

    // The server mhw rendered from the definition leaves with the local render (#759), named and with a copy; the definition itself stays.
    test('mhw\'s goes; the site\'s own and a project\'s entry stay and are named', () => {
      const r = m.mhw(['install', '--yes', '--no-admin']);
      assert.equal(r.code, 0, r.out);
      const doc = json(m.p('.claude.json'));
      assert.deepEqual(Object.keys(doc.mcpServers).filter((n) => n !== 'chrome-devtools'), ['site-ga']);
      assert.match(r.out, /^ *CHANGED .*\.claude\.json: removed site-rendered, rendered by an earlier release .*; previous file kept as /m);
      assert.deepEqual(doc.mcpServers['site-ga'], site);
      assert.deepEqual(doc.projects, { '/work/x': project });
      assert.deepEqual(Object.keys(json(m.p(DATA + '/local-overlay/mcp-servers.json')).servers), ['site-rendered']);
      const c = m.mhw(['check']);
      assert.equal(c.code, 0, c.out);
      for (const out of [r.out, c.out]) {
        for (const said of ['the server site-ga starts a file named analytics-read.js that mhw cannot show to be its own, so it stays', 'the server site-rendered starts',
          'the server project-ga of the project /work/x starts a file named analytics-read.js; mhw does not touch a project\'s entry']) assert.ok(out.includes(said), said + '\n' + out);
        assert.doesNotMatch(out, /claude\.json(?:: | \()the server site-rendered/, 'nothing says a server stays that the next step takes out');
        assert.ok(!out.includes(site.args[0]), 'no value of an entry is printed');
      }
    });
  });
});
