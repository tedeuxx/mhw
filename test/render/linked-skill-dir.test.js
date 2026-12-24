// A skill directory can be a link the user made. Install never writes through one into another skill's directory, and
// no pass removes, through any link, a file that stays. Links that lead anywhere else keep working as before
// (test/install/retired-harnesses.test.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { methodHome, read, tempDir } from '../helpers/method-home.js';
import { RENAMED_SKILLS } from '../../src/render/method.js';

/** A former skill name, whose current one is github. */
const OLD = [...RENAMED_SKILLS].find(([, now]) => now === 'github')?.[0] ?? '';

const DIR = '.claude/skills/';
const at = (/** @type {string} */ name) => DIR + name + '/SKILL.md';
const count = (/** @type {string} */ text, /** @type {string} */ part) => text.split(part).length - 1;

/** A home with the method installed. @param {string} label */
function installed(label) {
  const home = methodHome(label);
  assert.equal(home.run(['--mode=install']).code, 0);
  const install = () => home.run(['--mode=install']);
  const link = (/** @type {string} */ from, /** @type {string} */ to) => fs.symlinkSync(to, home.p(from));
  const move = (/** @type {string} */ from, /** @type {string} */ to) => fs.renameSync(home.p(from), home.p(to));
  const has = (/** @type {string} */ name) => fs.existsSync(home.p(at(name)));
  return { home, install, link, move, has };
}

describe('linked skill directories', { skip: process.platform === 'win32' && 'POSIX links' }, () => {
  test('a new name that is a link to the old one is refused in every mode, nothing is lost, and removing the link finishes the rename', () => {
    const { home, install, link, move, has } = installed('alias-old');
    move(DIR + 'github', DIR + OLD);
    link(DIR + 'github', OLD);
    const was = read(home.p(at(OLD)));
    for (const mode of ['check', 'dry-run', 'install', 'install']) {
      const r = home.run(['--mode=' + mode]);
      assert.equal(r.code, 3, mode + r.out);
      for (const part of ['REFUSE  ' + home.p(at('github')) + ': ' + home.p(DIR + 'github') + ' is a link to ', "another skill's directory",
        'Remove the link only (what it leads to stays), then run install again', 'HELD    ' + home.p(at(OLD))]) assert.ok(r.out.includes(part), mode + r.out);
      assert.equal(read(home.p(at(OLD))), was, mode);
      assert.deepEqual(fs.readdirSync(home.p(DIR + OLD)), ['SKILL.md'], 'no backup piles up');
    }
    fs.unlinkSync(home.p(DIR + 'github'));
    assert.equal(install().code, 0);
    assert.ok(has('github') && !has(OLD));
  });

  test('a skill linked to another skill mhw ships is refused, and the other one is still updated', () => {
    const { home, install, link } = installed('alias-current');
    fs.rmSync(home.p(DIR + 'shell'), { recursive: true });
    link(DIR + 'shell', 'github');
    const text = read(home.p(at('github')));
    fs.appendFileSync(home.p(at('github')), 'drift\n');
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.ok(r.out.includes('REFUSE  ' + home.p(at('shell'))) && r.out.includes('; until that is fixed an agent that loads shell gets what the link leads to; remove the link only (what it leads to stays), then run install again'), r.out);
    assert.equal(read(home.p(at('github'))), text);
  });

  test('a skill linked to a directory beside it that mhw no longer renders is refused, and that directory stays', () => {
    const { home, install, link, move, has } = installed('alias-stale-dir');
    move(DIR + 'shell', DIR + 'old-one');
    link(DIR + 'shell', 'old-one');
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.ok(r.out.includes('REFUSE  ' + home.p(at('shell'))), r.out);
    assert.ok(has('old-one') && has('shell'));
  });

  test('two skills linked to one directory elsewhere are both refused, and a former name there is held', () => {
    const { home, install, link, move } = installed('alias-outside');
    move(DIR + 'github', 'elsewhere');
    link(DIR + 'github', '../../elsewhere');
    assert.equal(install().code, 0, 'control: one link to a directory elsewhere is written through');
    link(DIR + OLD, '../../elsewhere');
    const text = read(home.p('elsewhere/SKILL.md'));
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.ok(r.out.includes('REFUSE  ' + home.p(at('github'))) && r.out.includes('HELD    ' + home.p(at(OLD))), r.out);
    assert.equal(read(home.p('elsewhere/SKILL.md')), text);
  });

  test('a name of the user\'s, or an old name, linked to a skill that stays never removes it', () => {
    const { home, install, link, has } = installed('alias-user');
    link(DIR + OLD, 'github');
    link(DIR + 'my-shell', 'shell');
    link('.claude/commands', 'agents');
    for (const mode of ['check', 'dry-run', 'install']) {
      const r = home.run(['--mode=' + mode]);
      assert.equal(r.code, 0, mode + r.out);
      assert.doesNotMatch(r.out, /STALE|REMOVE/, mode);
    }
    assert.ok(has('github') && has('shell') && has('my-shell') && fs.existsSync(home.p('.claude/agents/software-engineer.md')));
    assert.equal(install().code, 0);
  });

  test('a skill that moved to project level stays held when a second name leads to its directory', () => {
    const { home, link, install } = installed('alias-moved');
    const copy = (/** @type {string} */ to) => fs.cpSync(home.p(DIR + 'shell'), home.p(to), { recursive: true });
    const stays = (/** @type {string} */ store) => {
      for (const mode of ['check', 'dry-run', 'install', 'install']) {
        const r = home.run(['--mode=' + mode]);
        assert.equal(r.code, 0, mode + r.out);
        assert.equal(count(r.out, 'HELD    ' + home.p(at('published-voice'))), 1, mode + r.out);
        assert.ok(fs.existsSync(home.p(store + '/SKILL.md')), mode + r.out);
      }
    };
    copy(DIR + 'mine');
    link(DIR + 'published-voice', 'mine');
    stays(DIR + 'mine');
    fs.unlinkSync(home.p(DIR + 'published-voice'));
    assert.equal(install().code, 0);
    assert.ok(!fs.existsSync(home.p(DIR + 'mine')), 'control: with nothing held there, the stale copy goes');
    copy('outside');
    link(DIR + 'published-voice', '../../outside');
    link(DIR + 'foo', '../../outside');
    stays('outside');
  });

  test('a skill linked to a store inside the skills directory is refused as that, and one outside is written through', () => {
    const { home, install, link, move } = installed('store');
    fs.mkdirSync(home.p(DIR + '.store'));
    move(DIR + 'shell', DIR + '.store/shell');
    link(DIR + 'shell', '.store/shell');
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.match(r.out, /which is inside the skills directory, so mhw does not write there; until that is fixed an agent that loads \S+ gets what the link leads to; remove the link only \(what it leads to stays\); to keep a store of your own, move it outside the skills directory and link there, then run install again/);
    assert.ok(!r.out.includes('another skill'), r.out);
    move(DIR + '.store', 'store');
    fs.unlinkSync(home.p(DIR + 'shell'));
    link(DIR + 'shell', '../../store/shell');
    assert.equal(install().code, 0, 'what the refusal says to do works');
  });

  test('a user name linked to a held copy does not remove that copy', () => {
    const { home, install, link, move, has } = installed('alias-held');
    move(DIR + 'github', DIR + OLD);
    fs.mkdirSync(home.p(DIR + 'github'));
    fs.writeFileSync(home.p(at('github')), 'mine\n');
    link(DIR + 'a-name', OLD);
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.ok(has(OLD) && has('a-name'), r.out);
  });

  test('a stale skill and a link to it: the file goes once, and uninstall over links ends clean', () => {
    const { home, install, link, move, has } = installed('alias-stale');
    fs.cpSync(home.p(DIR + 'shell'), home.p(DIR + 'old-one'), { recursive: true });
    link(DIR + 'a-link', 'old-one');
    fs.cpSync(home.p(DIR + 'shell'), home.p('outside'), { recursive: true });
    for (const n of ['out-a', 'out-b']) link(DIR + n, '../../outside');
    const r = install();
    assert.equal(r.code, 0, r.out);
    assert.ok(!has('old-one') && !fs.existsSync(home.p(DIR + 'old-one')), 'the directory itself goes');
    assert.ok(!fs.existsSync(home.p('outside/SKILL.md')));
    move(DIR + 'github', DIR + OLD);
    link(DIR + 'github', OLD);
    link('.claude/commands', 'agents');
    const u = home.run(['--mode=uninstall']);
    assert.equal(u.code, 0, u.out);
    assert.ok(!fs.existsSync(home.p(DIR + OLD)) && !has('shell') && !fs.existsSync(home.p('.claude/agents/software-engineer.md')), u.out);
  });

  test('a skills or agents directory that is a link leading nowhere is refused once, by name, and the other one is written', () => {
    for (const [dead, other] of [['skills', 'agents/software-engineer.md'], ['agents', 'skills/shell/SKILL.md']]) {
      const { home, install, link } = installed('dead-' + dead);
      for (const d of ['skills', 'agents']) fs.rmSync(home.p('.claude/' + d), { recursive: true });
      link('.claude/' + dead, 'nowhere');
      for (const mode of ['check', 'dry-run', 'install']) {
        const r = home.run(['--mode=' + mode, '--opt-in']);
        assert.equal(r.code, 3, mode + r.out);
        assert.equal(count(r.out, 'REFUSE  '), 1, mode + r.out);
        assert.ok(r.out.includes('REFUSE  ' + home.p('.claude/' + dead) + ': is a link that leads nowhere'), r.out);
        assert.match(r.out, /leads nowhere, so nothing can be written there; remove or repair the link, then run install again/);
      }
      assert.ok(fs.existsSync(home.p('.claude/' + other)));
      fs.unlinkSync(home.p('.claude/' + dead));
      assert.equal(install().code, 0);
    }
  });

  test('a project: the same refusals and the same protection', () => {
    const { home } = installed('project');
    const project = tempDir('linked-project');
    const put = (/** @type {string} */ name) => {
      const f = path.join(project, '.mhw', 'method', 'skills', name, 'SKILL.md');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, '---\nname: ' + name + '\ndescription: d\nuser-invocable: false\n---\nBody of ' + name + '.\n');
    };
    const p = (/** @type {string} */ n) => path.join(project, '.claude', 'skills', n);
    const install = () => home.run(['--mode=install', '--project=' + project]);
    put('one');
    put('two');
    const agent = path.join(project, '.mhw', 'method', 'agents', 'own-agent.md');
    fs.mkdirSync(path.dirname(agent));
    fs.writeFileSync(agent, '---\nname: own-agent\ndescription: d\ntools: Read\nskills:\n  - one\n---\nBody.\n');
    assert.equal(install().code, 0);
    fs.symlinkSync('agents', path.join(project, '.claude', 'commands'));
    assert.equal(install().code, 0);
    assert.ok(fs.existsSync(path.join(project, '.claude', 'agents', 'own-agent.md')), 'a second path to a kept agent');
    const own = read(agent);
    fs.unlinkSync(agent);
    const gone = install();
    assert.equal(gone.code, 0, gone.out);
    assert.equal(count(gone.out, 'own-agent.md (no longer in'), 1, 'one file behind two paths goes once: ' + gone.out);
    fs.writeFileSync(agent, own);
    assert.equal(install().code, 0);
    fs.symlinkSync('one', p('a-name'));
    assert.equal(install().code, 0);
    assert.ok(fs.existsSync(path.join(p('one'), 'SKILL.md')), 'a link to a kept skill');
    fs.rmSync(p('two'), { recursive: true });
    fs.symlinkSync('one', p('two'));
    const r = install();
    assert.equal(r.code, 3, r.out);
    assert.ok(r.out.includes('REFUSE  ' + path.join(p('two'), 'SKILL.md')), r.out);
    assert.match(read(path.join(p('one'), 'SKILL.md')), /Body of one/);
    const u = home.run(['--mode=uninstall', '--project=' + project]);
    assert.equal(u.code, 0, u.out);
    assert.ok(!fs.existsSync(p('one')));
    fs.rmSync(path.join(project, '.claude', 'skills'), { recursive: true, force: true });
    fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
    fs.symlinkSync('nowhere', path.join(project, '.claude', 'skills'));
    const d = install();
    assert.equal(d.code, 3, d.out);
    assert.equal(count(d.out, 'REFUSE  '), 1, d.out);
    assert.ok(!d.out.includes('ENOENT'));
  });
});
