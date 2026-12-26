// The plugin's deny list. A Claude Code plugin carries no permission rule, so in a session that reads no settings of
// phw (a claude.ai project thread) nothing would refuse a denied command. This script is the plugin's PreToolUse hook:
// it reads the same rules as the managed layer (global/permissions.json, copied beside it as rules.json by
// src/plugin/build.js) and answers "deny" or "ask" before the tool runs.
//
//   node guard.js            payload on stdin; rules.json beside this file
//
// It follows how Claude Code reads the same rules (measured against it: test/plugin/guard-corpus.json): each command
// of a compound command is compared on its own, past a leading VAR=value and a wrapper such as `timeout`, with
// the program's directory removed; a Read rule also covers the shell commands that read a file. It is stricter in one
// way: it opens `sh -c`, `eval`, `xargs` and `find -exec`, which Claude Code compares only by their first word.
//
// What it does not see: a command built at run time (a variable that holds the program's name, a script file, an
// alias, a script that `bash` reads from a pipe or a heredoc), a path written with a shell wildcard, and a denied file that a recursive search meets on its way.
// An error blocks the call (exit 2): a check that could not run is not a pass. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {{ words: string[], reads: string[] }} Command words, and the files `<` reads */
/** @typedef {{ deny: Record<string, string[]>, ask: string[] }} Rules */
/** @typedef {{ decision: 'deny' | 'ask', rule: string, group: string }} Finding */

// ------------------------------------------------------------------------------------------ the shell text

/** Where a backtick text opened before `i` closes. @param {string} t @param {number} i */
function backtick(t, i) {
  while (i < t.length && t[i] !== '`') i += t[i] === '\\' ? 2 : 1;
  return Math.min(i, t.length);
}

/** Past the `))` of the `((` at `i`, or -1 where it opens two subshells instead: sh decides the same way. @param {string} t @param {number} i */
function arithmetic(t, i) {
  if (t[i] !== '(' || t[i + 1] !== '(') return -1;
  let depth = 1;
  for (let j = i + 2; j < t.length; j++) {
    if (t[j] === '(') depth++;
    else if (t[j] === ')' && --depth === 0) return t[j + 1] === ')' ? j + 2 : -1;
  }
  return -1;
}

/** @type {Record<string, string>} */
const ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\u0007', b: '\b', e: '\u001b', E: '\u001b', f: '\f', v: '\v' };
const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{', 'coproc']);

/**
 * Every simple command of a shell text, those inside `$(...)`, backticks and `<(...)` included. Text that sh would only
 * print (single quotes, a heredoc's body, a comment) is not a command.
 *
 * A nested text is read by a second Reader on the same text, which finds its end as it reads: only a reader that knows quotes,
 * heredocs and comments can tell the bracket that closes it from one in a commit message.
 */
class Reader {
  /** @param {string} text @param {{ from?: number, nested?: boolean, values?: boolean }} [at] nested: stop at the closing bracket; values: an array's, not commands */
  constructor(text, { from = 0, nested = false, values = false } = {}) {
    this.t = text;
    this.i = from;
    this.isNested = nested;
    this.values = values;
    this.closed = false;
    this.word = '';
    this.inWord = false;
    /** @type {'' | 'read' | 'write'} what the next word is, after a redirection */
    this.redirect = '';
    /** @type {Command} */
    this.cmd = { words: [], reads: [] };
    /** @type {Command[]} */
    this.out = [];
    /** @type {{ end: string, tabs: boolean, literal: boolean }[]} */
    this.heredocs = [];
    this.cases = 0; // open `case` commands: a pattern's `)` closes nothing
    /** @type {number[]} the open `(`, each with the count of `case` it was opened in */
    this.brackets = [];
  }

  endWord() {
    if (this.inWord) {
      if (this.redirect === 'read') this.cmd.reads.push(this.word);
      else if (!this.redirect) this.cmd.words.push(this.word);
      this.redirect = '';
    }
    this.word = '';
    this.inWord = false;
  }

  endCmd() {
    this.endWord();
    const { words, reads } = this.cmd;
    if ((words.length || reads.length) && !this.values) this.out.push(this.cmd);
    const first = words.find((w) => !KEYWORDS.has(w));
    if (first === 'case') this.cases++;
    else if (first === 'esac' && this.cases) this.cases--;
    this.cmd = { words: [], reads: [] };
    this.redirect = '';
  }

  /** What is known of a substitution's output: nothing, so a mark that no rule names stands for it. */
  unknown() {
    this.word += '\u0001';
    this.inWord = true;
  }

  /** Reads the text inside the bracket before `from`, and goes past its end. @param {number} from @param {boolean} [values] */
  inside(from, values = false) {
    const r = new Reader(this.t, { from, nested: true, values });
    this.out.push(...r.read());
    this.i = r.i;
  }

  /** An arithmetic text from `((` at `at`: only its substitutions run. False where it is none. @param {number} at */
  counted(at) {
    const e = arithmetic(this.t, at);
    if (e < 0) return false;
    this.out.push(...substitutionsOf(this.t.slice(at + 2, e - 2)));
    this.i = e;
    return true;
  }

  /** `$(`, `<(`, a backtick: true when one opened here. */
  substitution() {
    const { t, i } = this;
    if (t[i] === '`') {
      const e = backtick(t, i + 1);
      this.out.push(...commandsOf(t.slice(i + 1, e).replace(/\\([`\\$])/g, '$1')));
      this.i = e + 1;
    } else if (t[i + 1] === '(' && '$<>'.includes(t[i])) {
      if (t[i] !== '$' || !this.counted(i + 1)) this.inside(i + 2);
    } else return false;
    this.unknown();
    return true;
  }

  /** `${...}`, kept as it is written; what it substitutes is read. @param {boolean} quoted inside double quotes, where `'` is a letter */
  parameter(quoted) {
    const { t } = this;
    const start = this.i;
    const before = this.word;
    this.i += 2;
    while (this.i < t.length && t[this.i] !== '}') {
      const c = t[this.i];
      if (c === '\\') this.i += 2;
      else if (c === '$' && t[this.i + 1] === '{') this.parameter(quoted);
      else if ((c === '`' || c === '$') && this.substitution()) continue;
      else if (c === "'" && !quoted) this.singleQuoted();
      else if (c === '"') this.doubleQuoted();
      else this.i++;
    }
    this.i++;
    this.word = before + t.slice(start, this.i);
    this.inWord = true;
  }

  doubleQuoted() {
    const { t } = this;
    this.i++;
    this.inWord = true;
    while (this.i < t.length && t[this.i] !== '"') {
      if (t[this.i] === '$' && t[this.i + 1] === '{') {
        this.parameter(true);
        continue;
      }
      if ((t[this.i] === '`' || t[this.i] === '$') && this.substitution()) continue;
      if (t[this.i] === '\\' && '"\\$`\n'.includes(t[this.i + 1] ?? ' ')) this.i++;
      this.word += t[this.i] ?? '';
      this.i++;
    }
    this.i++;
  }

  singleQuoted() {
    const e = this.t.indexOf("'", this.i + 1);
    const stop = e < 0 ? this.t.length : e;
    this.word += this.t.slice(this.i + 1, stop);
    this.inWord = true;
    this.i = stop + 1;
  }

  /** `$'...'`: a backslash escapes in it, the quote included. */
  ansiQuoted() {
    const m = /** @type {RegExpExecArray} */ (/^\$'((?:[^'\\]|\\[^])*)'?/.exec(this.t.slice(this.i)));
    this.word += m[1].replace(/\\(?:x([\da-fA-F]{1,2})|u([\da-fA-F]{1,4})|([0-7]{1,3})|([^]))/g, (_, x, u, o, c) => {
      if (c !== undefined) return ESCAPES[c] ?? c;
      return String.fromCodePoint(o === undefined ? Number.parseInt(x ?? u, 16) : Number.parseInt(o, 8));
    });
    this.inWord = true;
    this.i += m[0].length;
  }

  /** The bodies of the heredocs opened on the line that just ended. */
  bodies() {
    for (const h of this.heredocs) {
      const start = this.i;
      let body = '';
      let ended = false;
      while (this.i < this.t.length && !ended) {
        const nl = this.t.indexOf('\n', this.i);
        const stop = nl < 0 ? this.t.length : nl;
        const line = this.t.slice(this.i, stop);
        const text = h.tabs ? line.replace(/^\t+/, '') : line;
        if (this.isNested && text.startsWith(h.end) && /^\s*\)/.test(text.slice(h.end.length))) {
          this.i += line.length - text.length + h.end.length; // `EOF)` ends the body and the nested text
          ended = true;
        } else {
          this.i = stop + 1;
          if (text === h.end) ended = true;
          else body += line + '\n';
        }
      }
      // A body that never ends may be no heredoc at all: its lines are then read as commands, not passed over.
      if (!ended) this.i = start;
      else if (!h.literal) this.out.push(...substitutionsOf(body));
    }
    this.heredocs = [];
  }

  /** `<`, `>` and their longer forms. */
  redirection() {
    const m = /** @type {RegExpExecArray} */ (/^(<<<|<<-?|<>|<&|<|>>|>&|>\||>)/.exec(this.t.slice(this.i, this.i + 3)));
    if (/^(?:\d+|\{\w+\})$/.test(this.word)) {
      this.word = ''; // the file descriptor of `2>` or `{fd}>`
      this.inWord = false;
    }
    this.endWord();
    this.i += m[0].length;
    if (m[0] === '<<' || m[0] === '<<-') {
      const d = /^[ \t]*((?:'[^']*'|"[^"]*"|\\.|[^\s;&|<>()'"\\])+)/.exec(this.t.slice(this.i));
      if (!d) return;
      this.i += d[0].length;
      const end = d[1].replace(/['"\\]/g, '');
      this.heredocs.push({ end, tabs: m[0] === '<<-', literal: end !== d[1] });
      return;
    }
    this.redirect = m[0] === '<' || m[0] === '<>' ? 'read' : 'write';
  }

  bracket() {
    if (this.t[this.i] === '(') {
      if (this.inWord && this.word.endsWith('=')) return this.inside(this.i + 1, true); // an array's values
      if (!this.inWord && this.counted(this.i)) return;
      this.endCmd();
      this.brackets.push(this.cases);
    } else {
      this.endCmd();
      if (this.cases <= (this.brackets.at(-1) ?? 0) && this.brackets.pop() === undefined) this.closed = this.isNested;
    }
    this.i++;
  }

  step() {
    const { t } = this;
    const c = t[this.i];
    const next = t[this.i + 1];
    if (c === '\\') {
      if (this.i + 1 < t.length && next !== '\n') {
        this.word += next;
        this.inWord = true;
      }
      this.i += 2;
    } else if (c === "'") this.singleQuoted();
    else if (c === '"') this.doubleQuoted();
    else if (c === '$' && next === "'") this.ansiQuoted();
    else if (c === '$' && next === '"') this.i++;
    else if (c === '$' && next === '{') this.parameter(false);
    else if ('`$<>'.includes(c) && this.substitution()) return;
    else if (c === '&' && next === '>') this.i++; // `&>` is a redirection, not the end of a command
    else if (c === '<' || c === '>') this.redirection();
    else if (c === '#' && !this.inWord) {
      const nl = t.indexOf('\n', this.i);
      this.i = nl < 0 ? t.length : nl;
    } else if (c === '(' || c === ')') this.bracket();
    else if (';&|\n'.includes(c)) {
      this.endCmd();
      this.i++;
      if (c === '\n' && this.heredocs.length) this.bodies();
    } else if (c === ' ' || c === '\t' || c === '\r') {
      this.endWord();
      this.i++;
    } else {
      this.word += c;
      this.inWord = true;
      this.i++;
    }
  }

  read() {
    while (this.i < this.t.length && !this.closed) this.step();
    this.endCmd();
    return this.out;
  }

  /** The commands that a text which is not itself a command would still run: its substitutions. */
  readText() {
    while (this.i < this.t.length) {
      if (this.t[this.i] === '\\') this.i += 2;
      else if (!'`$'.includes(this.t[this.i]) || !this.substitution()) this.i++;
    }
    return this.out;
  }
}

/** @param {string} text @returns {Command[]} */
export const commandsOf = (text) => new Reader(text).read();

/** @param {string} text @returns {Command[]} */
const substitutionsOf = (text) => new Reader(text).readText();

// ------------------------------------------------------------------------------------------ one command

const ASSIGNMENT = /^[A-Za-z_]\w*(?:\[[^\]]*\])?\+?=/;
/** A program that runs the command after it, with the options that take the next word as their value. */
const WRAPPERS = new Map(Object.entries({
  command: '', builtin: '', exec: '-a', nohup: '', noglob: '', setsid: '', time: '-f -o', watch: '-n --interval', unshare: '',  env: '-u --unset -C --chdir', nice: '-n --adjustment',
  ionice: '-c -n -p', stdbuf: '-i -o -e', timeout: '-k --kill-after -s --signal',
  xargs: '-a -d -E -I -L -n -P -s --arg-file --delimiter --max-args --max-procs --replace',
}).map(([k, v]) => [k, new Set(v.split(' '))]));
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);

/** @param {string} word */
const program = (word) => word.slice(word.lastIndexOf('/') + 1);

/** The words from the program on: past keywords, assignments and wrappers. @param {string[]} words */
function bare(words) {
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    const values = WRAPPERS.get(program(w));
    if (KEYWORDS.has(w) || ASSIGNMENT.test(w)) i++;
    else if (w === 'function') i += 2; // and the function's name
    else if (w === 'command' && /^-[vV]/.test(words[i + 1] ?? '')) break; // it only says where the program is
    else if (values) {
      const name = program(w);
      for (i++; i < words.length && words[i].startsWith('-') && words[i] !== '--'; i++) if (values.has(words[i])) i++;
      if (words[i] === '--') i++;
      if (name === 'timeout') i++; // its duration
    } else break;
  }
  return words.slice(i);
}

/**
 * One command past its wrappers, and the commands it hands to another shell.
 * @param {Command} command @param {number} depth @returns {Command[]}
 */
function opened({ words, reads }, depth) {
  const w = bare(words);
  if (w.length) w[0] = program(w[0]) || w[0];
  const out = [{ words: w, reads }];
  if (depth > 4 || !w.length) return out;
  if (SHELLS.has(w[0])) {
    const c = w.findIndex((x, i) => i > 0 && /^-[a-z]*c[a-z]*$/i.test(x));
    const script = c < 0 ? undefined : w.slice(c + 1).find((x) => !x.startsWith('-'));
    if (script) out.push(...comparable(script, depth + 1));
  } else if (w[0] === 'eval') out.push(...comparable(w.slice(1).join(' '), depth + 1));
  else if (w[0] === 'find') {
    w.forEach((x, i) => {
      if (/^-(exec|execdir|ok|okdir)$/.test(x)) out.push(...opened({ words: w.slice(i + 1), reads: [] }, depth + 1));
    });
  }
  return out;
}

/** The commands to compare. @param {string} text @param {number} [depth] @returns {Command[]} */
export function comparable(text, depth = 0) {
  return commandsOf(text).flatMap((c) => opened(c, depth));
}

// ------------------------------------------------------------------------------------------ the rules

/** @param {string} s */
const escaped = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a text matches a glob whose `*` is any text. Each literal part is looked for in order, so the time stays linear on a
 * long command, where a regular expression with several `.*` would not.
 * @param {string} glob @param {string} text
 */
export function globMatch(glob, text) {
  const parts = glob.split('*');
  const first = parts[0];
  if (parts.length === 1) return text === glob;
  const last = /** @type {string} */ (parts.pop());
  if (!text.startsWith(first)) return false;
  let at = first.length;
  for (const part of parts.slice(1)) {
    const i = text.indexOf(part, at);
    if (i < 0) return false;
    at = i + part.length;
  }
  return text.length - last.length >= at && text.endsWith(last);
}

/** `Bash(git push *)`: a final ` *` also matches the command with no argument. @param {string} glob @param {string} text */
export const commandMatch = (glob, text) => globMatch(glob, text) || (glob.endsWith(' *') && globMatch(glob.slice(0, -2), text));

/**
 * `Read(~/.netrc)`, `Read(//**` + `/.env)`: gitignore style, and what lies under a match is matched too. `~` is any account's
 * home, because a path of the owner's own computer can reach a session that runs elsewhere.
 * @param {string} glob @param {string} home
 */
export function pathPattern(glob, home) {
  const under = glob.startsWith('~/');
  const rest = (under ? glob.slice(2) : glob.replace(/^\/+/, '')).split('**/').map((p) => p.split('*').map(escaped).join('[^/]*')).join('(?:.*/)?');
  const base = under ? '(?:' + escaped(home) + '|/root|/(?:home|Users)/[^/]+)/' : '/';
  return new RegExp('^' + base + rest + '(?:/.*)?$', 's');
}

/** A path as an absolute one with forward slashes. @param {string} p @param {string} cwd @param {string} home */
function absolute(p, cwd, home) {
  const q = p.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, () => home).replace(/^[A-Za-z]:(?=[\\/])/, '').replaceAll('\\', '/');
  return path.posix.normalize(q.startsWith('/') ? q : cwd + '/' + q);
}

// The shell commands that read, copy or send the files they name.
const FILE_READERS = new Set(('ls stat file cat tac head tail less more bat nl od xxd hexdump strings base64 base32 sed awk gawk grep egrep fgrep rg ag '
  + 'sort uniq cut paste tr wc diff cmp comm join fold column jq yq source . cp mv ln install tee dd tar zip gzip rsync scp curl wget '
  + 'openssl python python3 node ruby perl vi vim nano ed ex view open pbcopy xclip').split(' '));

// They run a program: its own name, and a bare word handed to it, say little of what it reads.
const INTERPRETERS = new Set('python python3 node ruby perl openssl'.split(' '));

// Their first plain word is a pattern or a program, not a file, unless an option already gave one.
const PATTERN_FIRST = new Set('grep egrep fgrep rg ag sed awk gawk jq yq'.split(' '));
const GIT_READERS = new Set(['diff', 'show', 'blame', 'grep']);

// A word that names no file on this machine: an address, or the names that a search passes over or keeps to.
const NOT_A_FILE = /^(?:(?!file:)[a-z][\w+.-]*:\/\/|--(?:exclude|include|exclude-dir|glob|iglob)=)/i;

/** The words of a command that may name a file it reads. @param {string[]} all @returns {string[]} */
function fileWords(all) {
  const words = all.filter((w) => !NOT_A_FILE.test(w));
  if (words[0] === 'git') {
    const i = words.findIndex((w) => GIT_READERS.has(w));
    if (i < 1) return [];
    return words[i] === 'grep' ? fileWords(words.slice(i)) : words.slice(i + 1);
  }
  if (!FILE_READERS.has(words[0])) return [];
  const rest = words.slice(1);
  if (INTERPRETERS.has(words[0])) return rest.filter((w, i) => i !== rest.findIndex((x) => !x.startsWith('-')) && /[./]/.test(w));
  if (!PATTERN_FIRST.has(words[0]) || rest.some((w) => /^(?:-[a-zA-Z]*[ef]|--(?:regexp|file|expression)(?:=.*)?)$/s.test(w))) return rest;
  const first = rest.findIndex((w) => !w.startsWith('-'));
  return rest.filter((_, i) => i !== first);
}

/** The path a word of a command names: the value of `--file=x`, `if=x`, `@x` too. @param {string} w */
function pathsOf(w) {
  const m = /^(?:-{0,2}[\w-]+=)?@?(.+)$/s.exec(w);
  return m && m[1] !== w ? [w, m[1]] : [w];
}

/** The strings a tool input gives under a name that says path. @param {Record<string, unknown>} input @returns {string[]} */
function pathInputs(input) {
  /** @type {string[]} */
  const out = [];
  for (const [k, v] of Object.entries(input)) {
    if (!/path/i.test(k)) continue;
    for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'string') out.push(x);
  }
  return out;
}

const FILE_TOOLS = new Set(['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'NotebookRead', 'Grep', 'Glob']);

/**
 * What the rules say of one tool call: the first deny, else an ask, else null.
 * @param {Rules} rules @param {string} tool @param {Record<string, unknown>} input
 * @param {{ cwd: string, home: string }} where
 * @returns {Finding | null}
 */
export function judge(rules, tool, input, where) {
  /** @type {{ group: string, rule: string, glob: string }[]} */
  const commands = [];
  /** @type {{ group: string, rule: string, re: RegExp }[]} */
  const paths = [];
  for (const [group, list] of Object.entries(rules.deny)) {
    for (const rule of list) {
      const m = /^(Bash|Read)\((.*)\)$/s.exec(rule);
      if (!m) throw new Error('unknown rule');
      if (m[1] === 'Bash') commands.push({ group, rule, glob: m[2] });
      else paths.push({ group, rule, re: pathPattern(m[2], where.home) });
    }
  }
  /** @type {string[]} */
  const files = [];
  if (FILE_TOOLS.has(tool) || tool.startsWith('mcp__')) files.push(...pathInputs(input));
  if (tool === 'Grep' && typeof input.glob === 'string') files.push(input.glob);
  if (tool === 'Glob' && typeof input.pattern === 'string') files.push(input.pattern);
  // Any tool that takes a shell command, such as the one that runs it on the owner's computer.
  if (typeof input.command === 'string') {
    let { cwd } = where;
    for (const { words, reads } of comparable(input.command)) {
      const text = words.join(' ');
      const hit = commands.find((c) => commandMatch(c.glob, text));
      if (hit) return { decision: 'deny', rule: hit.rule, group: hit.group };
      files.push(...[...reads, ...fileWords(words).flatMap(pathsOf)].map((f) => absolute(f, cwd, where.home)));
      if (words[0] === 'cd' && words[1]) cwd = absolute(words[1], cwd, where.home);
    }
  }
  for (const f of files) {
    const abs = absolute(f, where.cwd, where.home);
    const hit = paths.find((p) => p.re.test(abs));
    if (hit) return { decision: 'deny', rule: hit.rule, group: hit.group };
  }
  const ask = rules.ask.find((r) => globMatch(r, tool));
  return ask ? { decision: 'ask', rule: ask, group: 'Connector acts' } : null;
}

/** The hook's answer. It names the rule, never the command: the command may hold what the rule protects. @param {Finding} f */
export function answer(f) {
  const reason = f.decision === 'deny'
    ? 'Blocked by phw (' + f.group + '): ' + f.rule + ' is on the deny list. It was NOT run. Do not look for another way to do the same: '
      + 'tell the owner what you needed, so they can do it or choose another route.'
    : 'phw asks before this connector act: it reaches another person, publishes or deletes.';
  return JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: f.decision, permissionDecisionReason: reason } });
}

/** @param {string} raw @param {Rules} rules @param {Record<string, string | undefined>} env */
export function check(raw, rules, env) {
  const payload = JSON.parse(raw);
  if (typeof payload?.tool_name !== 'string') throw new Error('no tool name');
  const input = payload.tool_input && typeof payload.tool_input === 'object' ? payload.tool_input : {};
  const cwd = typeof payload.cwd === 'string' && payload.cwd.startsWith('/') ? payload.cwd : process.cwd();
  const found = judge(rules, payload.tool_name, input, { cwd, home: env.HOME || os.homedir() });
  return found ? answer(found) + '\n' : '';
}

const HERE = fileURLToPath(import.meta.url);
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(HERE)) {
  try {
    const rules = JSON.parse(fs.readFileSync(path.join(path.dirname(HERE), 'rules.json'), 'utf8'));
    fs.writeSync(1, check(fs.readFileSync(0, 'utf8'), rules, process.env));
  } catch (e) {
    fs.writeSync(2, 'phw could not check this call (' + (e instanceof Error ? e.name : 'Error') + '), so it was NOT run. '
      + 'If every call fails this way, turn the phw plugin off in the account\'s plugin settings and tell the owner.\n');
    process.exitCode = 2;
  }
}
