// The release version (#473, S02 of #470; #607; ADR-0002). It reads .bumpversion.toml (the file keeps that
// name, because other readers parse it; ADR-0050 says why). One command per moment of a release:
//
//   node src/commands/release-bump.js prepare major|minor|patch [--base=REF] [--git=PATH] [--repo=DIR]
//   node src/commands/release-bump.js check   major|minor|patch [--git=PATH] [--repo=DIR]
//   node src/commands/release-bump.js tag     major|minor|patch [--git=PATH] [--repo=DIR]
//
//   prepare  before the release candidate merges, on a branch that contains --base (default origin/main):
//            rewrite the configured files to the version --base carries plus the part, in one commit with
//            the configured message. It counts from --base, not from the tree, so a second run after a
//            label change corrects the version and never adds to it, and one after a bump that reached
//            only some of the files completes it. It makes no tag.
//   check    on the release candidate's merge commit (HEAD^1 is main): HEAD must carry exactly the version
//            of HEAD^1 plus the part, and the highest vX.Y.Z tag must be HEAD^1's version.
//            .github/workflows/semver-label.yml runs it. It writes nothing.
//   tag      on the merge commit on main: the same version rule, then the annotated tag at HEAD. A tag that
//            is already at HEAD is kept; one that is anywhere else is refused.
//            .github/workflows/version-main.yml runs it. It sends nothing to the remote.
//
// Each prints the version's tag name, and nothing else, on stdout. prepare then tag give the same commit
// message, tag name, tag message and file diff as bump-my-version 1.5.1 on this repository's configuration
// (test/release/bump.test.js holds that against golden transcripts). It is stricter where bump-my-version
// was lenient, each difference refusing before anything is written:
//   - a current version that is not exactly MAJOR.MINOR.PATCH is refused (bump-my-version 1.5.1 matched
//     the parse pattern as a prefix and dropped a suffix: "10.1.0-rc1" became "10.1.1");
//   - a tag that already exists is refused before the commit (bump-my-version committed, then failed);
//   - (the one lenient difference) a configured file at another version than the configuration is set to the
//     new one, where bump-my-version refused; a file without exactly one version line is still refused.
//   - a configuration key it does not implement is refused, rather than silently ignored.
// git is run by an absolute path (--git, or found once on PATH), never through a shell. node: modules and
// this repository's own files only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseToml } from '../lib/toml.js';
import { runAbsolute } from '../lib/run.js';
import { resolveTool } from '../lib/gh.js';

export const COMMANDS = ['prepare', 'check', 'tag'];
export const PARTS = ['major', 'minor', 'patch'];
const CONFIG = '.bumpversion.toml';
const NUMERIC = /^(\d+)\.(\d+)\.(\d+)$/;
const TOP_KEYS = new Set(['current_version', 'parse', 'serialize', 'commit', 'tag', 'tag_name', 'message',
  'tag_message', 'allow_dirty', 'files']);
const FILE_KEYS = new Set(['filename', 'search', 'replace']);

export class Refusal extends Error {}
/** The version rule itself is broken, as against an input or a repository the script cannot judge. */
export class WrongVersion extends Refusal {}

/**
 * A message on one line, with every control character and line separator written as an escape. A pull request
 * writes the configuration, and a CI runner reads a log line that starts with `::`, or holds `##[`, as a command.
 * @param {string} text
 */
export const oneLine = (text) => text
  .replace(/[\p{Cc}\u2028\u2029]/gu, (c) => String.raw`\u` + c.charCodeAt(0).toString(16).padStart(4, '0'))
  .replaceAll('##[', '## [');

/**
 * Python str.format with named fields only, as bump-my-version uses it: {name} from ctx. Any other
 * brace form is refused, so a template this script does not understand never renders half-right.
 * @param {string} template
 * @param {Record<string, string>} ctx
 * @param {string} where
 */
export function format(template, ctx, where) {
  return template.replace(/\{([^{}]*)\}|[{}]/g, (m, name) => {
    if (name === undefined || !Object.hasOwn(ctx, name)) {
      throw new Refusal(where + ': unsupported placeholder ' + JSON.stringify(m) + ' in ' + JSON.stringify(template));
    }
    return ctx[name];
  });
}

/**
 * The [tool.bumpversion] table of the configuration text, validated against what this script implements.
 * @param {string} text
 */
export function readConfig(text) {
  const doc = parseToml(text, CONFIG);
  const cfg = doc.tool && doc.tool.bumpversion;
  if (!cfg || typeof cfg !== 'object') throw new Refusal(CONFIG + ': no [tool.bumpversion] table');
  for (const k of Object.keys(cfg)) {
    if (!TOP_KEYS.has(k)) throw new Refusal(CONFIG + ': unsupported key ' + k);
  }
  for (const k of ['current_version', 'parse', 'tag_name', 'message', 'tag_message']) {
    if (typeof cfg[k] !== 'string') throw new Refusal(CONFIG + ': ' + k + ' must be a string');
  }
  if (!Array.isArray(cfg.serialize) || cfg.serialize.length !== 1 || typeof cfg.serialize[0] !== 'string') {
    throw new Refusal(CONFIG + ': serialize must hold exactly one format');
  }
  if (cfg.commit !== true || cfg.tag !== true || cfg.allow_dirty !== false) {
    throw new Refusal(CONFIG + ': only commit = true, tag = true and allow_dirty = false are implemented');
  }
  const files = cfg.files === undefined ? [] : cfg.files;
  if (!Array.isArray(files)) throw new Refusal(CONFIG + ': files must be an array of tables');
  for (const f of files) {
    for (const k of Object.keys(f)) {
      if (!FILE_KEYS.has(k)) throw new Refusal(CONFIG + ': unsupported files key ' + k);
    }
    for (const k of FILE_KEYS) {
      if (typeof f[k] !== 'string' || !f[k]) throw new Refusal(CONFIG + ': every files entry needs ' + k);
    }
    if (path.isAbsolute(f.filename) || f.filename.split(/[\\/]/).includes('..')) {
      throw new Refusal(CONFIG + ': files entry outside the repository: ' + f.filename);
    }
  }
  return {
    current: /** @type {string} */ (cfg.current_version),
    parse: /** @type {string} */ (cfg.parse),
    serialize: /** @type {string} */ (cfg.serialize[0]),
    tagName: /** @type {string} */ (cfg.tag_name),
    message: /** @type {string} */ (cfg.message),
    tagMessage: /** @type {string} */ (cfg.tag_message),
    files: /** @type {Array<{ filename: string, search: string, replace: string }>} */ (files),
  };
}

/**
 * The next version: the current one parsed whole by the configured pattern and the numeric rule, the
 * part incremented, every lower part reset to 0, serialized with the configured format.
 * @param {ReturnType<typeof readConfig>} cfg
 * @param {string} part
 */
export function nextVersion(cfg, part) {
  if (!PARTS.includes(part)) throw new Refusal('unknown part ' + JSON.stringify(part) + '; use major, minor or patch');
  if (!NUMERIC.test(cfg.current)) {
    throw new Refusal('current_version ' + JSON.stringify(cfg.current) + ' is not a numeric MAJOR.MINOR.PATCH');
  }
  let re;
  try {
    // Python's named group (?P<name>...) is (?<name>...) in JavaScript. The match must cover the whole
    // version: bump-my-version accepted a prefix match.
    re = new RegExp('^(?:' + cfg.parse.replace(/\(\?P</g, '(?<') + ')$');
  } catch (e) {
    throw new Refusal(CONFIG + ': parse is not a valid pattern (' + (e instanceof Error ? e.message : String(e)) + ')');
  }
  const m = re.exec(cfg.current);
  const g = m && m.groups;
  if (!g || PARTS.some((p) => !/^\d+$/.test(g[p] || ''))) {
    throw new Refusal('current_version ' + JSON.stringify(cfg.current) + ' does not match parse as major, minor and patch');
  }
  const n = PARTS.map((p) => Number(g[p]));
  const i = PARTS.indexOf(part);
  const next = n.map((v, j) => (j < i ? v : j === i ? v + 1 : 0));
  /** @type {Record<string, string>} */
  const ctx = { major: String(next[0]), minor: String(next[1]), patch: String(next[2]) };
  const version = format(cfg.serialize, ctx, 'serialize');
  if (!NUMERIC.test(version)) throw new Refusal('serialize produced ' + JSON.stringify(version) + ', not MAJOR.MINOR.PATCH');
  return version;
}

/** Text as a literal inside a regular expression. @param {string} text */
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/**
 * What an entry's search matches with any version in the place of the current one.
 * @param {ReturnType<typeof readConfig>['files'][number]} f
 * @param {{ current_version: string, new_version: string }} ctx
 */
const anyVersion = (f, ctx) => new RegExp(format(f.search, { ...ctx, current_version: '\0' }, f.filename + ' search')
  .split('\0').map(literal).join(String.raw`\d+\.\d+\.\d+`), 'g');

/**
 * The text to replace in a configured file: search as configured, or, in a file that carries another version
 * there, the one place that matches search with any version. Refused when there is not exactly one.
 * @param {ReturnType<typeof readConfig>['files'][number]} f
 * @param {string} before the file's text
 * @param {{ current_version: string, new_version: string }} ctx
 * @returns {string}
 */
function versionText(f, before, ctx) {
  const search = format(f.search, ctx, f.filename + ' search');
  if (before.includes(search)) return search;
  const others = before.match(anyVersion(f, ctx)) || [];
  if (others.length !== 1) {
    throw new Refusal('did not find ' + JSON.stringify(search) + ' in ' + f.filename + ', nor one other version there (found '
      + others.length + '); write ' + JSON.stringify(format(f.replace, ctx, f.filename + ' replace'))
      + ' there by hand, commit it and run this again');
  }
  return others[0];
}

/**
 * Every file change, computed in memory before anything is written: the configuration's own
 * current_version line, then each configured file with every occurrence of search replaced (Python's
 * str.replace). A file that carries another version there (a partial bump, #607) gets the new one too, when
 * exactly one place in it matches search with any version; otherwise it is refused.
 * @param {string} repo
 * @param {string} configText
 * @param {ReturnType<typeof readConfig>} cfg
 * @param {string} next
 * @returns {Array<{ filename: string, before: string, after: string }>}
 */
export function plannedChanges(repo, configText, cfg, next) {
  const line = new RegExp(String.raw`^(current_version[ \t]*=[ \t]*")` + literal(cfg.current) + '"', 'gm');
  const hits = configText.match(line) || [];
  if (hits.length !== 1) throw new Refusal(CONFIG + ': expected one current_version line, found ' + hits.length);
  /** @type {Array<{ filename: string, before: string, after: string }>} */
  const changes = [{ filename: CONFIG, before: configText, after: configText.replace(line, '$1' + next + '"') }];
  const ctx = { current_version: cfg.current, new_version: next };
  for (const f of cfg.files) {
    const replace = format(f.replace, ctx, f.filename + ' replace');
    const prior = changes.find((c) => c.filename === f.filename);
    let before;
    try {
      before = prior ? prior.after : fs.readFileSync(path.join(repo, f.filename), 'utf8');
    } catch (e) {
      throw new Refusal('cannot read ' + f.filename + ' (' + (e instanceof Error ? e.message : String(e)) + ')');
    }
    const after = before.split(versionText(f, before, ctx)).join(replace);
    if (prior) prior.after = after;
    else changes.push({ filename: f.filename, before, after });
  }
  return changes;
}

/**
 * @typedef {{ command: string, part: string, git: string, repo: string, base: string }} Options
 */

/**
 * @param {string[]} argv
 * @returns {Options}
 */
export function parseArgs(argv) {
  /** @type {string[]} */
  const words = [];
  let git = '';
  let repo = process.cwd();
  let base = 'origin/main';
  for (const a of argv) {
    if (a.startsWith('--git=')) git = a.slice('--git='.length);
    else if (a.startsWith('--repo=')) repo = path.resolve(a.slice('--repo='.length));
    else if (a.startsWith('--base=')) base = a.slice('--base='.length);
    else if (a.startsWith('-')) throw new Refusal('unknown option ' + a);
    else words.push(a);
  }
  if (words.length < 2) {
    throw new Refusal('usage: release-bump.js prepare|check|tag major|minor|patch [--base=REF] [--git=/absolute/path/to/git] [--repo=DIR]');
  }
  const [command, part, ...more] = words;
  if (!COMMANDS.includes(command)) throw new Refusal('unknown command ' + JSON.stringify(command) + '; use prepare, check or tag');
  if (more.length) throw new Refusal('one part only');
  if (!PARTS.includes(part)) throw new Refusal('unknown part ' + JSON.stringify(part) + '; use major, minor or patch');
  if (!git) git = resolveTool('git', process.env, process.platform) || '';
  if (!git || !path.isAbsolute(git)) throw new Refusal('--git must name git by an absolute path');
  return { command, part, git, repo, base };
}

/**
 * git in o.repo: ok() returns stdout and throws on failure; code() reports only the exit status.
 * @param {Options} o
 */
function gitIn(o) {
  /** @param {string[]} args @param {string} [input] @param {Record<string, string | undefined>} [extra] */
  const run = (args, input, extra) => runAbsolute(o.git, args, { cwd: o.repo, input, env: { ...process.env, ...extra } });
  return {
    /** @param {string[]} args */
    code: (args) => run(args).code,
    /** @param {string[]} args @param {string} [input] @param {Record<string, string | undefined>} [extra] */
    ok: (args, input, extra) => {
      const r = run(args, input, extra);
      if (r.code !== 0) {
        throw new Error('git ' + args.join(' ') + ' failed (' + r.code + '): ' + (r.error ? r.error.message : r.stderr.trim()));
      }
      return r.stdout;
    },
  };
}

/** The configuration a commit carries. @param {ReturnType<typeof gitIn>} git @param {string} rev */
const configAt = (git, rev) => readConfig(git.ok(['show', rev + ':' + CONFIG]));

/**
 * prepare, end to end. Every refusal happens before the first write.
 * @param {Options} o
 * @returns {string} the tag the merge will get
 */
export function prepare(o) {
  const git = gitIn(o);
  let configText;
  try {
    configText = fs.readFileSync(path.join(o.repo, CONFIG), 'utf8');
  } catch (e) {
    throw new Refusal('cannot read ' + CONFIG + ' (' + (e instanceof Error ? e.message : String(e)) + ')');
  }
  const cfg = readConfig(configText);
  // allow_dirty = false: bump-my-version's rule, git status --porcelain without untracked (??) lines.
  const dirty = git.ok(['status', '--porcelain']).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('??'));
  if (dirty.length) throw new Refusal('git working directory is not clean:\n' + dirty.join('\n'));
  const base = git.ok(['rev-parse', '--verify', o.base + '^{commit}']).trim();
  if (git.code(['merge-base', '--is-ancestor', base, 'HEAD']) !== 0) {
    throw new Refusal('this branch does not contain ' + o.base + '; merge it first, or the release candidate stays behind main');
  }
  const released = configAt(git, base);
  const next = nextVersion(released, o.part);
  const changes = plannedChanges(o.repo, configText, cfg, next);
  if (changes.every((c) => c.before === c.after)) {
    throw new Refusal('the tree already carries ' + next + ', the ' + o.part + ' release after ' + o.base
      + '; nothing to commit. If the label changed, run prepare with its part');
  }
  // Completing a bump whose configuration is already right: the message counts from the released version.
  const from = cfg.current === next ? released.current : cfg.current;
  const ctx = { current_version: from, new_version: next };
  const tagName = format(cfg.tagName, ctx, 'tag_name');
  const message = format(cfg.message, ctx, 'message');
  if (git.code(['rev-parse', '--quiet', '--verify', 'refs/tags/' + tagName]) === 0) {
    throw new Refusal('tag ' + tagName + ' already exists; run git fetch --tags origin, merge origin/main and run this again');
  }
  for (const c of changes) fs.writeFileSync(path.join(o.repo, c.filename), c.after, 'utf8');
  git.ok(['add', '--update', '--', ...changes.map((c) => c.filename)]);
  // The same commit command as bump-my-version (git commit -F), the message on stdin, and the same two
  // variables it exports to git hooks.
  git.ok(['commit', '-F', '-'], message, { BUMPVERSION_CURRENT_VERSION: from, BUMPVERSION_NEW_VERSION: next });
  return tagName;
}

/**
 * Refuse a merge that takes an entry off the trunk's list while the file still carries a version where the entry
 * found it: nothing would compare that version again. A file that is gone, or no longer carries a version there,
 * may leave the list. An entry whose search changed must not leave the trunk's version behind.
 * @param {ReturnType<typeof gitIn>} git
 * @param {ReturnType<typeof readConfig>} before the trunk's configuration
 * @param {ReturnType<typeof readConfig>} cfg the merge's
 * @param {string} next
 */
function keptEntries(git, before, cfg, next) {
  const ctx = { current_version: before.current, new_version: next };
  for (const f of before.files) {
    const same = cfg.files.filter((c) => c.filename === f.filename);
    if (same.some((c) => c.search === f.search) || git.code(['cat-file', '-e', 'HEAD:' + f.filename]) !== 0) continue;
    const text = git.ok(['show', 'HEAD:' + f.filename]);
    const left = same.length ? text.includes(format(f.search, ctx, f.filename + ' search')) : anyVersion(f, ctx).test(text);
    if (left) {
      throw new WrongVersion(CONFIG + (same.length ? ' changes the search of ' : ' no longer lists ') + f.filename
        + ', which still carries ' + (same.length ? before.current : 'a version') + ' where the trunk looks for it. '
        + 'Put the entry back, or take the version out of the file');
    }
  }
}

/**
 * The version rule check and tag share: HEAD carries, in every configured file, exactly the version of its
 * first parent (the trunk before the merge) plus the part, and drops no file that still carries one. Other projects run this through the delivery gates
 * Action, so no message names a document, a workflow or a branch of this repository.
 * @param {ReturnType<typeof gitIn>} git
 * @param {string} part
 * @param {string} advice what to do when it refuses
 */
function mergedVersion(git, part, advice) {
  const before = configAt(git, 'HEAD^1');
  const cfg = configAt(git, 'HEAD');
  const next = nextVersion(before, part);
  if (cfg.current !== next) {
    throw new WrongVersion((cfg.current === before.current ? 'the version is not bumped' : 'the version is bumped wrongly')
      + ': the trunk carries ' + before.current + ' and the label says ' + part + ', so the merge must carry ' + next + ', not '
      + cfg.current + '. ' + advice);
  }
  for (const f of cfg.files) {
    const line = format(f.search, { current_version: next, new_version: next }, f.filename + ' search');
    if (!line.includes(next)) throw new Refusal(CONFIG + ': the search of ' + f.filename + ' names no version');
    if (!git.ok(['show', 'HEAD:' + f.filename]).includes(line)) {
      throw new WrongVersion(f.filename + ' does not carry ' + next + '. ' + advice);
    }
  }
  keptEntries(git, before, cfg, next);
  const ctx = { current_version: before.current, new_version: next };
  // The pull request can change tag_name, and the tag reaches a job output and other jobs' shell.
  const tagName = format(cfg.tagName, ctx, 'tag_name');
  if (tagName !== 'v' + next) throw new Refusal(CONFIG + ': tag_name must give v' + next + ', not ' + JSON.stringify(tagName));
  return { released: before.current, tagName, tagMessage: format(cfg.tagMessage, ctx, 'tag_message') };
}

/** @param {Options} o @returns {string} */
export function check(o) {
  const git = gitIn(o);
  const v = mergedVersion(git, o.part, 'Set the version in ' + CONFIG + ' and in every file it lists, in one commit on the pull request');
  const tags = git.ok(['tag', '--list', '--sort=-v:refname', 'v*']).split(/\r?\n/);
  const latest = tags.find((t) => NUMERIC.test(t.slice(1)));
  if (latest !== 'v' + v.released) {
    throw new WrongVersion('the trunk carries ' + v.released + ' but the highest release tag is ' + (latest || 'absent')
      + '; finish the release of ' + v.released + ' first, by running its release job again. If its tag exists, the checkout lacks it: fetch every tag');
  }
  return v.tagName;
}

/** @param {Options} o @returns {string} */
export function tag(o) {
  const git = gitIn(o);
  const v = mergedVersion(git, o.part,
    'If the label was edited after the merge, put it back and run this again; otherwise tag nothing by hand, the owner decides the repair');
  const ref = 'refs/tags/' + v.tagName;
  if (git.code(['rev-parse', '--quiet', '--verify', ref]) === 0) {
    const at = git.ok(['rev-parse', '--verify', ref + '^{commit}']).trim();
    const head = git.ok(['rev-parse', '--verify', 'HEAD']).trim();
    if (at !== head) throw new Refusal('tag ' + v.tagName + ' already exists at ' + at + ', not at this merge ' + head
      + '; do not move it, the owner decides the repair');
    return v.tagName;
  }
  // bump-my-version ran `git tag <name> --message <msg>`, an annotated tag; -F - is the same tag with
  // the message on stdin, which keeps a non-ASCII message off the Windows command line.
  git.ok(['tag', v.tagName, '-F', '-'], v.tagMessage);
  return v.tagName;
}

/** @param {string[]} argv */
export function main(argv) {
  try {
    const o = parseArgs(argv);
    const run = { prepare, check, tag }[/** @type {'prepare' | 'check' | 'tag'} */ (o.command)];
    process.stdout.write(run(o) + '\n');
    return 0;
  } catch (e) {
    const refused = e instanceof Refusal;
    const message = e instanceof Error ? e.message : String(e);
    // prepare runs in the author's own terminal, and lists files one per line.
    process.stderr.write((refused ? 'REFUSE  ' : 'FAIL    ') + (argv[0] === 'prepare' ? message : oneLine(message)) + '\n');
    return refused ? 2 : 1;
  }
}

/** @param {string} p */
const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
