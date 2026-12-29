// The plugin's early warning at a `git push`: the commits must name an open Issue that carries `ready`. push-check.js loads it
// only after the credential check passed. It acts only where the repository's own docs/loop-mode.md, as committed in the
// revision being pushed, names that repository on `loop-mode-repos:`. It refuses only what it has read: whatever it cannot
// read passes, with one line that says so.
//
// It reads real `git push` commands alone, as the fixed-pattern check's word reading parses them: a push inside `bash -c`,
// `eval`, a script file or a here-document is not judged.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deadlineOf, gitOnPath, parsedActionsOf, programIndex, quotesOnly, simpleCommands } from '../hooks/pattern-check.js';
import { onPath } from '../lib/onpath.js';

/** What this check may take, and the latest moment of the hook's process at which it may still wait: the hook has 30 s. */
export const BUDGET_MS = 6000;
export const LATEST_MS = 25000;
export const MAX_ISSUES = 10;
const MAX_COMMITS = 500;
const RECORD = 'docs/loop-mode.md';
const DECLARATION = 'loop-mode-repos: ';
/** The reference selector of method/scripts/effectiveness-report.js; a test holds the two equal. */
export const REFERENCE = /^[`*_]*(?:refs?|close[sd]?|fix(?:e[sd])?|resolve[sd]?) #(\d+)/gim;

/** git's push options that take the next word (git-push(1)). */
const PUSH_VALUE = new Set(['--repo', '--receive-pack', '--exec', '-o', '--push-option']);
/** git commands that can change, in the same call, what a later push sends or where. */
const MOVES = new Set(['checkout', 'switch', 'reset', 'rebase', 'pull', 'update-ref']);
/** git's global options that take the next word. */
const GIT_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env']);
/** `git branch` options that only list or name. */
const BRANCH_READS = /^(?:-[arv]+|--(?:all|remotes|verbose|show-current|list|no-color|color(?:=.*)?))$/;
/** `git config` options that do not write by themselves, and those among them that only read. */
const CONFIG_OPTION = /^(?:-z|-l|--(?:get|get-all|get-regexp|list|null|global|local|system|worktree|show-origin|show-scope|includes|bool|int|path|type=.*))$/;
const CONFIG_READ = /^(?:-l|--(?:get|get-all|get-regexp|list))$/;
/** Shell words that can stand before a command. */
const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{']);
/** The same words at the start of a command's text. */
const LEADING = /^\s*(?:(?:if|then|elif|else|while|until|do|!|\{)\s+)+/;
/** The GIT_ variables that cannot change which repository a push reads or where it goes. Any other one may. */
const GIT_HARMLESS = /^GIT_(?:TERMINAL_PROMPT|ASKPASS|SSH|SSH_COMMAND|SSH_VARIANT|TRACE\w*|CURL_VERBOSE|PROGRESS_DELAY|PAGER|EDITOR|HTTP_LOW_SPEED_\w+)=/;
/** A word the shell would change before `cd` reads it. */
const EXPANDS = /[$`*?[~]|^-/;

class Unreadable extends Error {}

/** @param {string} text @returns {Set<number>} */
export function issueNumbers(text) {
  return new Set([...text.matchAll(REFERENCE)].map((m) => Number(m[1])));
}

/**
 * The command text cut at the shell's separators, outside quotes, comments and here-documents, with redirections
 * taken out. `before` is the separator that stands before the segment.
 * @param {string} text @returns {Array<{ before: string, text: string }>}
 */
export function segments(text) {
  /** @type {Array<{ before: string, text: string }>} */
  const out = [];
  let current = '';
  let before = '';
  /** @type {Array<{ end: string, tabs: boolean }>} */
  const heredocs = [];
  let i = 0;
  const cut = (/** @type {string} */ separator) => {
    out.push({ before, text: current });
    current = '';
    before = separator;
  };
  /** The index past the quoted run or escape at i. */
  const skip = () => {
    const c = text[i];
    if (c === '\\') return i + 2;
    let j = i + 1;
    while (j < text.length && text[j] !== c) j += c === '"' && text[j] === '\\' ? 2 : 1;
    return j + 1;
  };
  const quoted = () => {
    const j = skip();
    const part = text.slice(i, j);
    i = j;
    return part;
  };
  /** One word, as a redirection's target or a here-document's delimiter is. */
  const word = () => {
    while (text[i] === ' ' || text[i] === '\t') i++;
    let w = '';
    while (i < text.length && !' \t\n;&|()<>'.includes(text[i])) w += '\'"\\'.includes(text[i]) ? quoted() : text[i++];
    return w;
  };
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if ('\'"\\'.includes(c)) current += quoted();
    else if (c === '#' && (i === 0 || ' \t\n;&|()'.includes(text[i - 1]))) {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (two === '<<' && text[i + 2] !== '<') {
      i += 2;
      const tabs = text[i] === '-';
      if (tabs) i++;
      heredocs.push({ end: word().replace(/['"\\]/g, ''), tabs });
    } else if (c === '<' || c === '>' || two === '&>') {
      current = current.replace(/(^|[ \t])\d+$/, '$1');
      while (i < text.length && '<>&|'.includes(text[i])) i++;
      word();
      current += ' ';
    } else if (two === '&&' || two === '||') {
      cut(two);
      i += 2;
    } else if (c === '\n') {
      cut(';');
      i++;
      for (const h of heredocs.splice(0)) {
        while (i < text.length) {
          const nl = text.indexOf('\n', i);
          const line = text.slice(i, nl < 0 ? text.length : nl);
          i = nl < 0 ? text.length : nl + 1;
          if ((h.tabs ? line.replace(/^\t+/, '') : line) === h.end) break;
        }
      }
    } else if (';&|()'.includes(c)) {
      cut(c);
      i++;
    } else {
      current += c;
      i++;
    }
  }
  cut('');
  return out;
}

/** True when a command is a git one that can change what a later push sends. Unsure forms count. @param {string[]} words */
function moves(words) {
  const i = programIndex(words);
  if (path.basename(words[i] || '') !== 'git') return false;
  let j = i + 1;
  while (j < words.length && words[j].startsWith('-')) j += GIT_VALUE.has(words[j]) ? 2 : 1;
  const sub = words[j] ?? '';
  if (MOVES.has(sub)) return true;
  const rest = words.slice(j + 1);
  const options = rest.filter((w) => w.startsWith('-'));
  const values = rest.filter((w) => !w.startsWith('-'));
  if (sub === 'remote') return !(options.every((w) => w === '-v' || w === '--verbose' || (values[0] === 'get-url' && /^--(?:push|all)$/.test(w)))
    && (!values.length || values[0] === 'get-url' || values[0] === 'show'));
  if (sub === 'branch') return !(options.every((w) => BRANCH_READS.test(w)) && (!values.length || options.includes('--list')));
  if (sub === 'config') return !(options.every((w) => CONFIG_OPTION.test(w))
    && (options.some((w) => CONFIG_READ.test(w)) || values[0] === 'get' || values[0] === 'list' || (values.length === 1 && values[0].includes('.'))));
  if (sub === 'symbolic-ref') return !(options.every((w) => /^(?:-q|--quiet|--short)$/.test(w)) && values.length <= 1);
  if (sub === 'worktree') return values[0] !== 'list';
  return false;
}

/**
 * @typedef {{ dir: string | null, gitDir: string | null, args: string[], moved: boolean }} Push
 */

/**
 * The pushes of one command text, each with the directory it runs in (null when a `cd` cannot be followed) and whether an
 * earlier command of the call can change what it sends.
 * @param {string} text @param {string} cwd @returns {Push[]}
 */
export function pushesOf(text, cwd) {
  /** @type {Push[]} */
  const out = [];
  /** @type {Array<string | null>} */
  const stack = [];
  /** @type {string | null} */
  let dir = cwd;
  let moved = false;
  const all = segments(text);
  for (let k = 0; k < all.length; k++) {
    const { before } = all[k];
    if (before === '(') stack.push(dir);
    else if (before === ')' && stack.length) dir = /** @type {string | null} */ (stack.pop());
    const words = simpleCommands(all[k].text)[0] ?? [];
    let at = 0;
    while (at < words.length && KEYWORDS.has(words[at])) at++;
    const cmd = words.slice(at);
    const program = cmd[programIndex(cmd)];
    if (program === 'cd' || program === 'pushd' || program === 'popd') {
      // Only a plain `cd DIR` before `&&`, `;` or a new line is followed: anything else leaves the directory unknown.
      const plain = at === 0 && cmd[0] === 'cd' && cmd.length === 2 && !EXPANDS.test(cmd[1])
        && ['&&', ';', ')', ''].includes(all[k + 1]?.before ?? '') && !['||', '|', '&'].includes(before);
      dir = plain && dir !== null ? path.resolve(dir, cmd[1]) : null;
      continue;
    }
    if (moves(cmd)) moved = true;
    for (const a of parsedActionsOf(all[k].text.replace(LEADING, ''), dir ?? cwd)) {
      if (a.kind !== 'push') continue;
      const elsewhere = cmd.slice(0, programIndex(cmd)).some((w) => w.startsWith('GIT_') && !GIT_HARMLESS.test(w));
      out.push({ dir: dir === null || elsewhere ? null : a.dir, gitDir: a.gitDir, args: a.args, moved });
    }
  }
  return out;
}

/** What a push's arguments name. @param {string[]} args */
export function pushArgs(args) {
  /** @type {string[]} */
  const positional = [];
  /** @type {string | null} */
  let repo = null;
  const has = new Set();
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') {
      positional.push(...args.slice(k + 1));
      break;
    }
    if (!a.startsWith('-')) positional.push(a);
    else if (a.startsWith('--repo=')) repo = a.slice('--repo='.length);
    else if (PUSH_VALUE.has(a)) {
      if (a === '--repo') repo = args[k + 1] ?? null;
      k++;
    } else if (a.startsWith('--')) has.add(a);
    else {
      // Short options in one word end at `o`, which takes the rest of the word, or the next one, as its value.
      const o = a.indexOf('o');
      for (const c of a.slice(1, o < 0 ? undefined : o)) has.add('-' + c);
      if (o === a.length - 1) k++;
    }
  }
  return { remote: positional[0] ?? repo, specs: positional.slice(1), has };
}

/**
 * owner/name of a push URL that names a host: its last two path segments, never its host or its credentials. A local path,
 * a `file:` URL included, has none.
 * @param {string} url
 */
export function slugOf(url) {
  const bare = /^(?!file:)[a-z][a-z0-9+.-]*:\/\/[^/]*(\/.*)?$/i.exec(url);
  const scp = bare || url.includes('://') ? null : /^[^/]+:(.*)$/.exec(url);
  if (!bare && !scp) return null;
  const at = bare ? bare[1] ?? '' : /** @type {RegExpExecArray} */ (scp)[1];
  const parts = at.replace(/\/+$/, '').replace(/\.git$/i, '').split('/').filter(Boolean).slice(-2);
  return parts.length === 2 && parts.every((p) => /^[\w.-]+$/.test(p) && p !== '.' && p !== '..') ? parts.join('/') : null;
}

/** @typedef {{ git: string, env: Record<string, string | undefined>, deadlineAt: number }} Ctx */

/** Runs a program, never through a shell, killed at the deadline. @param {Ctx} ctx @param {string} file @param {string[]} args @param {string} cwd */
function run(ctx, file, args, cwd) {
  const left = ctx.deadlineAt - Date.now();
  if (left <= 0) throw new Unreadable();
  const p = spawnSync(file, args, {
    cwd, env: ctx.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: false, windowsHide: true,
    timeout: left, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024,
  });
  if (p.error || p.signal) throw new Unreadable();
  return { code: p.status, out: p.stdout };
}

/** git in one push's repository. @param {Ctx} ctx @param {Push & { dir: string }} push */
function gitIn(ctx, push) {
  return (/** @type {string[]} */ ...args) => run(ctx, ctx.git, [...(push.gitDir ? ['--git-dir=' + push.gitDir] : []), ...args], push.dir);
}

/** @typedef {ReturnType<typeof gitIn>} Git */

/** The first line of a git answer, or '' when git says there is none. @param {Git} git @param {string[]} args */
function line(git, ...args) {
  const r = git(...args);
  return r.code === 0 ? r.out.split('\n')[0].trim() : '';
}

/** The repositories the record declares in one revision, lower case. @param {Git} git @param {string} rev */
function declared(git, rev) {
  if (git('cat-file', '-e', rev + ':' + RECORD).code !== 0) return new Set();
  const r = git('cat-file', 'blob', rev + ':' + RECORD);
  if (r.code !== 0) throw new Unreadable();
  const found = r.out.split(/\r?\n/).find((l) => l.startsWith(DECLARATION));
  return new Set((found ?? '').slice(DECLARATION.length).toLowerCase().split(/\s+/).filter(Boolean));
}

/** The push URL of a remote, as git resolves it: a name, or a URL given as the remote. @param {Git} git @param {string} remote */
function pushUrl(git, remote) {
  return line(git, 'remote', 'get-url', '--push', remote) || (/[:/]/.test(remote) ? line(git, 'ls-remote', '--get-url', remote) : '');
}

/** owner/name of every URL of the checkout's remotes, fetch and push. @param {Git} git */
function ownRepositories(git) {
  return git('remote', '-v').out.split('\n')
    .map((l) => slugOf(/^[^\t]*\t(.*) \((?:fetch|push)\)(?: \[[^\]]*\])?$/.exec(l)?.[1] ?? ''))
    .filter((s) => s !== null);
}

/**
 * The Issue numbers one push asks to be judged, by the declared repository it goes to. A repository that does not declare
 * itself adds nothing. Throws Unreadable where a declared one cannot be judged.
 * @param {Ctx} ctx @param {Push} push @param {Map<string, Set<number>>} wanted
 */
function read(ctx, push, wanted) {
  const { remote: named, specs, has } = pushArgs(push.args);
  if (has.has('--dry-run') || has.has('-n') || has.has('--delete') || has.has('-d')) return;
  if (specs.length && specs.every((s) => /^\+?:./.test(s))) return; // deletions
  if (has.has('--tags') && !specs.length) return;
  if (push.dir === null) throw new Unreadable();
  const git = gitIn(ctx, /** @type {Push & { dir: string }} */ (push));
  if (git('rev-parse', '--git-dir').code !== 0) throw new Unreadable();

  const branch = line(git, 'symbolic-ref', '-q', '--short', 'HEAD');
  const config = (/** @type {string} */ key) => line(git, 'config', '--get', key);
  const names = git('remote').out.split('\n').filter(Boolean);
  const remote = named ?? ((branch && config('branch.' + branch + '.pushRemote')) || config('remote.pushDefault')
    || (branch && config('branch.' + branch + '.remote')) || (names.length === 1 ? names[0] : 'origin'));
  const slug = slugOf(pushUrl(git, remote));
  /**
   * The push cannot be judged: says so only where the record at HEAD names its destination or, where that has no
   * owner/name, a repository that this checkout itself is, by any URL of its remotes. Elsewhere it passes in silence.
   */
  const cannot = () => {
    const at = line(git, 'rev-parse', '--verify', '-q', 'HEAD^{commit}');
    const repos = at ? declared(git, at) : new Set();
    if ((slug ? [slug] : ownRepositories(git)).some((r) => repos.has(r.toLowerCase()))) throw new Unreadable();
  };
  if (!slug || push.moved || has.has('--all') || has.has('--mirror') || has.has('--branches') || has.has('--prune') || specs.includes('tag')) return cannot();

  for (const spec of specs.length ? specs : [null]) {
    const [src, dst] = spec === null ? ['HEAD', undefined] : spec.replace(/^\+/, '').split(':');
    if (!src) {
      if (!dst) cannot(); // `:` pushes every matching branch
      continue;
    }
    const rev = line(git, 'rev-parse', '--verify', '-q', '--end-of-options', src + '^{commit}');
    if (!rev) {
      cannot();
      continue;
    }
    if (!declared(git, rev).has(slug.toLowerCase())) continue;
    let dest = dst;
    if (dest === undefined) {
      const full = src === 'HEAD' ? (branch ? 'refs/heads/' + branch : '') : git('rev-parse', '--symbolic-full-name', '--end-of-options', src).out.trim().split('\n').pop() ?? '';
      if (full.startsWith('refs/tags/')) continue;
      if (!full.startsWith('refs/heads/')) throw new Unreadable();
      dest = full;
      if (spec === null && ['upstream', 'tracking'].includes(config('push.default'))) dest = config('branch.' + branch + '.merge') || full;
    }
    if (dest.startsWith('refs/tags/')) continue;
    dest = dest.replace(/^refs\/heads\//, '');

    // Outgoing: what this remote's tracking refs do not hold yet. Only merges, such as taking in the base, is nothing to judge.
    const absent = ['--not', names.includes(remote) ? '--remotes=' + remote : '--remotes', '--'];
    const outgoing = git('rev-list', '-n', '1', '--no-merges', rev, ...absent);
    if (outgoing.code !== 0) throw new Unreadable();
    if (!outgoing.out.trim()) continue;
    // The references are read from the outgoing commits and from the branch's own: those no remote-tracking ref holds but
    // the destination's own, in any remote of the same repository. So a later small fix passes when the branch already
    // named its Issue, and a commit that another remote holds still counts when it is sent. With --remotes, an --exclude
    // pattern is written without refs/remotes/.
    const same = names.filter((n) => n === remote || slugOf(pushUrl(git, n))?.toLowerCase() === slug.toLowerCase());
    const numbers = wanted.get(slug) ?? new Set();
    for (const not of [absent, ['--not', ...same.map((n) => '--exclude=' + n + '/' + dest), '--remotes', '--']]) {
      const log = git('log', '-n', String(MAX_COMMITS), '--no-show-signature', '--format=%B', rev, ...not);
      if (log.code !== 0) throw new Unreadable();
      for (const n of issueNumbers(log.out)) numbers.add(n);
    }
    wanted.set(slug, numbers);
  }
}

/** Why one Issue does not qualify, or '' when it does. @param {Ctx} ctx @param {string} gh @param {string} slug @param {number} n @param {string} cwd */
function against(ctx, gh, slug, n, cwd) {
  const r = run(ctx, gh, ['api', 'repos/' + slug + '/issues/' + n, '-X', 'GET'], cwd);
  if (r.code !== 0) throw new Unreadable();
  const issue = JSON.parse(r.out);
  if (issue?.number !== n || typeof issue.state !== 'string' || !Array.isArray(issue.labels)) throw new Unreadable();
  if (issue.pull_request) return 'it is a pull request';
  if (issue.state !== 'open') return 'it is closed';
  return issue.labels.some((/** @type {any} */ l) => l?.name === 'ready') ? '' : 'it has no `ready` label';
}

/** @param {string} slug @param {string[]} why */
const refusal = (slug, why) => 'Blocked by phw: the commits of this push name no Issue of ' + slug + ' that is open and `ready`. It was NOT run.\n'
  + (why.length ? why.map((w) => '  ' + w + '\n').join('') : '  They name no Issue at all.\n')
  + 'Put `Refs #N`, at the start of a line, in a commit message, for the Issue this work belongs to. `ready` is given as the '
  + 'definition-of-ready skill says: never add the label to get past this check.\n';

const SKIPPED = 'phw did not check this push for a `ready` Issue: it could not tell which repository the push goes to or what it '
  + 'sends, or could not read all it needs from the checkout or GitHub. This check does not stop the push.';

const skipped = () => ({ code: 0, stderr: '', stdout: JSON.stringify({ systemMessage: SKIPPED, hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: SKIPPED } }) + '\n' });

/**
 * What the push hook writes after the credential check passed. It never throws.
 * @param {Buffer} raw @param {Record<string, string | undefined>} env
 * @returns {{ stdout: string, stderr: string, code: number }}
 */
export function readyCheck(raw, env) {
  const pass = { stdout: '', stderr: '', code: 0 };
  try {
    const payload = JSON.parse(raw.toString('utf8'));
    const command = payload?.tool_input?.command;
    if (typeof command !== 'string' || quotesOnly(command)) return pass;
    const cwd = typeof payload.cwd === 'string' && path.isAbsolute(payload.cwd) ? payload.cwd : process.cwd();
    const pushes = pushesOf(command, cwd);
    if (!pushes.length) return pass;
    const now = Date.now();
    const deadlineAt = Math.min(now + Math.min(BUDGET_MS, deadlineOf(env)), now - process.uptime() * 1000 + LATEST_MS);
    const git = gitOnPath(env);
    if (!git) return skipped();
    const ctx = { git, env, deadlineAt };
    let unread = false;
    /** @type {Map<string, Set<number>>} */
    const wanted = new Map();
    for (const push of pushes) {
      try {
        read(ctx, push, wanted);
      } catch {
        unread = true;
      }
    }
    for (const [slug, numbers] of wanted) {
      /** @type {string[]} */
      const why = [];
      let found = false;
      let failed = numbers.size > MAX_ISSUES;
      const gh = numbers.size ? onPath('gh', env) : null;
      for (const n of [...numbers].slice(0, MAX_ISSUES)) {
        try {
          if (!gh) throw new Unreadable();
          const reason = against(ctx, gh, slug, n, cwd);
          if (!reason) {
            found = true;
            break;
          }
          why.push('#' + n + ': ' + reason + '.');
        } catch {
          failed = true;
        }
      }
      if (found) continue;
      // What was not read might have qualified.
      if (failed || unread) unread = true;
      else return { stdout: '', stderr: refusal(slug, why), code: 2 };
    }
    return unread ? skipped() : pass;
  } catch {
    return skipped();
  }
}
