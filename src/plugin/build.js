// Builds the Claude Code plugin (plugins/phw/) from the files that `phw install` renders, so the two never say different
// things. A session that reads no settings of phw, such as a claude.ai project thread, loads the plugin from the owner's account.
//
//   node src/plugin/build.js          write plugins/phw/
//   node src/plugin/build.js --check  exit 1 when plugins/phw/ differs from what the sources give
//   node src/plugin/build.js --mine   write a copy with your profile in it to a new temporary folder, to upload to your own
//                                     account. WORKSTATION_OVERLAY must name the profile: a folder, or repository for
//                                     this repository's overlay/
//
// What goes in: the common brief as two SessionStart texts (Claude Code cuts a hook's text at 10,000 characters), the deny
// list and the connector acts for guard.js, the fixed-pattern check, and the method's skills and agents. The owner's profile
// stays out of plugins/phw/, which anyone can install: it goes only into the copy that --mine builds.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { overlayDir } from '../lib/admin-paths.js';
import { claudeAgent, load, loadDocuments, resolveScripts, skillMd } from '../render/method.js';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = 'plugins/phw';
export const HOOK_TEXT_MAX = 10000;

/** Sections of global/AGENTS.md that describe an installed machine; the preamble says what holds here instead. */
export const LEFT_OUT = ['Configuration changes require a fresh session', 'Session-start runtime summary', 'Hooks only for existential risk'];
/** The sections a subagent needs too; the others go to the main session alone. */
export const FIRST = ['What you must do', "A project's adjustments to phw skills"];

/** Skills that act on an installed machine only. */
export const SKILLS_LEFT_OUT = ['cleanup'];
/** The method's managed-by line names no commit here, so that the files change only when the method does. */
const STAMP = 'plugin phw';

/** The `## ` sections of a brief, by title. @param {string} text @returns {Map<string, string>} */
export function sections(text) {
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const part of text.split(/^## /m).slice(1)) out.set(part.slice(0, part.indexOf('\n')), '## ' + part.trimEnd() + '\n');
  return out;
}

/** The auto-mode rules as instructions: a plugin cannot set the permission mode. @param {Record<string, string[]>} auto */
function boundaries(auto) {
  const rules = [...auto.hard_deny, ...auto.soft_deny].filter((r) => r !== '$defaults');
  return '## Acts that wait for the owner\n\n' + rules.map((r) => '- ' + r).join('\n') + '\n';
}

/** The two texts of the brief. @param {(file: string) => string} read @returns {[string, string]} */
export function briefs(read) {
  const all = sections(read('global/AGENTS.md'));
  for (const title of [...LEFT_OUT, ...FIRST]) if (!all.has(title)) throw new Error('global/AGENTS.md has no section "' + title + '"');
  const auto = JSON.parse(read('global/permissions.json')).autoMode;
  const first = [read('src/plugin/preamble.md').trimEnd() + '\n', ...FIRST.map((t) => /** @type {string} */ (all.get(t))), boundaries(auto)];
  const second = ['# phw working rules, second part\n', ...[...all].filter(([t]) => !LEFT_OUT.includes(t) && !FIRST.includes(t)).map(([, s]) => s)];
  /** @type {[string, string]} */
  const texts = [first.join('\n'), second.join('\n')];
  for (const t of texts) if (t.length > HOOK_TEXT_MAX) throw new Error('a brief text has ' + t.length + ' characters; the limit is ' + HOOK_TEXT_MAX);
  return texts;
}

/**
 * A profile's brief as texts under the limit, each a run of whole sections, with the profile's own auto-mode rules.
 * @param {string} dir the folder that `phw install` takes as the profile @returns {string[]}
 */
export function profileTexts(dir) {
  const parts = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8').replace(/^<!--.*-->\n+/, '').split(/^(?=## )/m).map((s) => s.trimEnd() + '\n');
  const autoFile = path.join(dir, 'auto-mode.json');
  const auto = fs.existsSync(autoFile) ? JSON.parse(fs.readFileSync(autoFile, 'utf8')) : {};
  const rules = [...(auto.hard_deny ?? []), ...(auto.soft_deny ?? [])];
  if (rules.length) parts.push("## The owner's own limits\n\n" + rules.map((r) => '- ' + r).join('\n') + '\n');
  /** @type {string[]} */
  const texts = [];
  for (const part of parts) {
    if (part.length > HOOK_TEXT_MAX) throw new Error('a profile section has ' + part.length + ' characters; the limit is ' + HOOK_TEXT_MAX);
    const last = texts.at(-1);
    if (last !== undefined && last.length + 1 + part.length <= HOOK_TEXT_MAX) texts[texts.length - 1] = last + '\n' + part;
    else texts.push(part);
  }
  return texts;
}

/** @param {string} event @param {string} text */
const context = (event, text) => JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }) + '\n';

/** @param {unknown} v */
const json = (v) => JSON.stringify(v, null, 2) + '\n';

/** @param {number} profiles how many texts the profile has */
function hooks(profiles) {
  const at = (/** @type {string} */ f) => '"${CLAUDE_PLUGIN_ROOT}/' + f + '"';
  const cat = (/** @type {string} */ f) => ({ type: 'command', command: 'cat ' + at('hooks/' + f), timeout: 10 });
  const run = (/** @type {string} */ check) => ({ type: 'command', command: 'sh ' + at('scripts/run.sh') + ' ' + check, timeout: 30 });
  const profile = (/** @type {string} */ event) => Array.from({ length: profiles }, (_, i) => cat('profile-' + event + '-' + (i + 1) + '.json'));
  return {
    hooks: {
      // Not on resume: the session still has the text, and a project thread resumes at every message.
      SessionStart: [{ matcher: 'startup|clear|compact|fork', hooks: [cat('brief-1.json'), cat('brief-2.json'), ...profile('session'), run('where')] }],
      SubagentStart: [{ hooks: [cat('brief-subagent.json'), ...profile('subagent')] }],
      UserPromptSubmit: [{ hooks: [run('prompt')] }],
      PreToolUse: [
        { matcher: '*', hooks: [{ ...run('guard'), onFailure: 'block' }] },
        { matcher: 'Bash', hooks: [{ ...run('push'), onFailure: 'block' }] },
      ],
    },
  };
}

const README = `# phw plugin

phw's working rules and protections for a session where phw is not installed, such as a claude.ai project thread.

- **Refused:** the commands and files of phw's deny list, for example \`sudo\`, a forced \`git push\`, \`rm -rf\` and reading \`.env\`.
- **Asked first:** a connector act that sends, shares, publishes or deletes.
- **Checked:** a prompt that holds a credential is stopped; so is a \`git push\` or a pull request that would send personal data.
- **Asked early:** where a repository's \`docs/loop-mode.md\`, as committed, names it on \`loop-mode-repos:\`, a \`git push\` whose
  commits name no open Issue with the \`ready\` label is stopped. Put \`Refs #N\`, at the start of a line, in a commit. Where the
  check cannot tell where the push goes or what it sends, or cannot read the checkout or GitHub, the push passes and one line
  says so. A push to a repository that the record does not name makes no GitHub call. It can get that line too, for example
  where the hook cannot tell which checkout is pushed, or cannot read it. A push inside \`bash -c\` or a script, or behind a
  wrapper such as \`timeout\`, is not judged.
- **Loaded:** the working rules, when a session starts. They are instructions, and they can arrive after the first action.
- **Commands:** \`/need-me\`, \`/what-else\`, \`/new-issue\` and the other owner commands, with the skills and agents they use. An agent answers to
  \`phw:<name>\`. \`/cleanup\` is not here: it clears an installed machine.

Its checks run on Node.js. Where the hooks find none, a rough reading of each call refuses the usual forms of \`sudo\`,
\`rm -r\`, a forced push and \`.env\` files. Other forms can pass, nothing checks a prompt or a push, connector acts
do not ask first, and a line at session start says so. Where the hooks cannot see the checkout, a push is checked by the command's
text only, not by the commits it sends.

## Install

- **On your claude.ai account**, for project threads and cloud sessions: follow
  [the numbered steps in the phw README](https://github.com/tedeuxx/phw#a-claudeai-project-thread).
- **In Claude Code alone:** \`/plugin install phw --marketplace tedeuxx/phw\`.

**To go back**, wait for the next release: a bad one is undone by a new release that reverts it, never by moving an old tag. In
Claude Code, take it in with \`claude plugin marketplace update phw\`, then \`claude plugin update phw@phw\`, and open a new session.
On a claude.ai account, a new release reached project threads by itself, seen with
[v13.1.0](https://github.com/tedeuxx/phw/issues/821#issuecomment-8118009333) and
[v13.3.0](https://github.com/tedeuxx/phw/issues/821#issuecomment-8196085213). In a regular cloud session or Cowork that is not seen.

If a bad release stops your sessions, turn the plugin off until then: \`claude plugin disable phw@phw\` in Claude Code, or its switch
under Customize > Plugins on claude.ai. Open a new session: it has none of phw's protections. In Claude Code, an update does not turn the plugin
on again: after it, run \`claude plugin enable phw@phw\` and open a new session. On claude.ai that is not measured: check the switch.

This copy holds nobody's profile. Put yours in your account's preferences or in the project's instructions. If you uploaded a
copy of phw before, remove it first, or every command is listed twice.

phw is under the [Apache License 2.0](LICENSE).

Generated by \`node src/plugin/build.js\` from the files that \`phw install\` uses. Do not edit it here.
`;

/**
 * The skills, the agents and the files they name. A plugin's agent answers only to `phw:<name>`, while the method writes the
 * short name, also inside the verdicts that CI reads: so a skill that names an agent opens with a line that says it, and its
 * text stays as it is.
 * @param {string} root @returns {[string, string][]}
 */
export function method(root) {
  const source = path.join(root, 'method');
  const { skills, agents } = load(source, 'method', process.platform);
  for (const name of SKILLS_LEFT_OUT) if (!skills.delete(name)) throw new Error('method/skills has no ' + name);
  const documents = loadDocuments(source, process.platform);
  /** @type {Set<string>} */
  const used = new Set();
  const body = (/** @type {{ body: string, where: string }} */ item) => resolveScripts(item.body, item.where, '${CLAUDE_PLUGIN_ROOT}/scripts/method', documents, used);
  // claude.ai refuses the upload of a plugin with an angle bracket in a description, which `claude plugin validate` lets through.
  const plain = (/** @type {string} */ description) => description.replace(/<([^<>]*)>/g, '{$1}');
  const names = new RegExp('`(?:' + [...agents.keys()].join('|') + ')`');
  /** @type {[string, string][]} */
  const out = [];
  for (const [name, s] of skills) {
    let text = body(s);
    if (name === 'welcome') for (const gone of SKILLS_LEFT_OUT) text = text.replace(new RegExp('^### `/' + gone + '`\\n[^]*?(?=^### )', 'm'), '');
    if (names.test(text)) text = '\nThe phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.\n' + text;
    out.push(['skills/' + name + '/SKILL.md', skillMd(name, { ...s, description: plain(s.description), body: text }, STAMP)]);
  }
  for (const [name, a] of agents) out.push(['agents/' + name + '.md', claudeAgent({ ...a, description: plain(a.description), body: body(a) }, name, STAMP)]);
  for (const name of used) out.push(['scripts/method/' + name, /** @type {string} */ (documents.get(name))]);
  return out;
}

/** Every file of the plugin, by its path inside it. @param {string} [root] @param {string} [profile] @returns {Map<string, string>} */
export function render(root = ROOT, profile) {
  const own = profile ? profileTexts(profile) : [];
  const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), 'utf8');
  const p = JSON.parse(read('global/permissions.json'));
  const [one, two] = briefs(read);
  return new Map([
    ['.claude-plugin/plugin.json', json({
      // No version: Claude Code then takes the commit as the version, so a release needs no second place to raise it.
      name: 'phw',
      description: 'phw working rules and protections for sessions where phw is not installed, such as claude.ai project threads',
      author: { name: 'tedeuxx' },
      repository: 'https://github.com/tedeuxx/phw',
      license: 'Apache-2.0',
    })],
    ['README.md', README],
    // An install copies the plugin's folder alone, so the licence travels in it.
    ['LICENSE', read('LICENSE')],
    ['hooks/hooks.json', json(hooks(own.length))],
    ['hooks/brief-1.json', context('SessionStart', one)],
    ['hooks/brief-2.json', context('SessionStart', two)],
    ['hooks/brief-subagent.json', context('SubagentStart', one)],
    ...own.flatMap((text, i) => /** @type {[string, string][]} */ ([
      ['hooks/profile-session-' + (i + 1) + '.json', context('SessionStart', text)],
      ['hooks/profile-subagent-' + (i + 1) + '.json', context('SubagentStart', text)],
    ])),
    ['scripts/package.json', '{"type": "module"}\n'],
    ['scripts/run.sh', read('src/plugin/run.sh')],
    ['scripts/src/plugin/rules.json', json({ deny: { ...p.deny, 'Without the managed layer': p.denyWithoutAdminLayer }, ask: p.ask })],
    ['scripts/clipboard.conf', read('src/plugin/clipboard.conf')],
    ...['src/plugin/guard.js', 'src/plugin/push-check.js', 'src/plugin/ready-check.js', 'src/hooks/pattern-check.js', 'src/lib/clean.js', 'src/lib/clean-unicode.js', 'src/lib/onpath.js'].map((f) => /** @type {[string, string]} */ (['scripts/' + f, read(f)])),
    ...method(root),
  ]);
}

/** The files under a directory, by their path inside it. @param {string} dir @returns {string[]} */
function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
}

/** What differs between the plugin on disk and its sources. @param {string} [root] @returns {string[]} */
export function drift(root = ROOT) {
  const dir = path.join(root, OUT);
  const want = render(root);
  const out = filesIn(dir).filter((f) => !want.has(f)).map((f) => f + ': not generated');
  for (const [f, text] of want) {
    const file = path.join(dir, f);
    if (!fs.existsSync(file)) out.push(f + ': missing');
    else if (fs.readFileSync(file, 'utf8') !== text) out.push(f + ': differs');
  }
  return out;
}

/** Replaces a plugin folder. @param {string} dir @param {Map<string, string>} files */
function write(dir, files) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [f, text] of files) {
    const file = path.join(dir, f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  process.stdout.write('WROTE  ' + dir + '\n');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' }, mine: { type: 'boolean' } } });
  if (values.check) {
    const d = drift();
    process.stdout.write(d.length ? d.map((l) => 'DRIFT  ' + l).join('\n') + '\nRun: node src/plugin/build.js\n' : 'OK  ' + OUT + '\n');
    process.exitCode = d.length ? 1 : 0;
  } else if (values.mine) {
    // A copy with a profile always goes to a new temporary folder, so it is never written where it could be committed.
    // A copy with a profile is asked for by name: it never takes the repository owner's by default.
    if (process.env.WORKSTATION_OVERLAY === undefined) {
      throw new Error('name the profile: WORKSTATION_OVERLAY=DIR for your folder, or =repository for overlay/ of this copy');
    }
    const profile = overlayDir(process.env, ROOT);
    if (!profile) throw new Error('WORKSTATION_OVERLAY names no profile');
    write(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-plugin-')), 'phw'), render(ROOT, profile));
    process.stdout.write('PROFILE  ' + profile + '\n');
  } else write(path.join(ROOT, OUT), render());
}
