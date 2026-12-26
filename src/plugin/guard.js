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
// alias), a path written with a shell wildcard, and a denied file that a recursive search meets on its way.
// An error blocks the call (exit 2): a check that could not run is not a pass. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {{ words: string[], reads: string[] }} Command words, and the files `<` reads */
/** @typedef {{ deny: Record<string, string[]>, ask: string[] }} Rules */
/** @typedef {{ decision: 'deny' | 'ask', rule: string, group: string }} Finding */

// ------------------------------------------------------------------------------------------ the shell text

/**
 * Where the text opened at `i` (just past its opening bracket) closes: quotes and nested brackets are skipped.
 * @param {string} t @param {number} i
 */
function closing(t, i) {
  let depth = 1;
  for (; i < t.length; i++) {
    const c = t[i];
    if (c === '\\') i++;
    else if (c === "'") {
      const e = t.indexOf("'", i + 1);
      if (e < 0) return t.length;
      i = e;
    } else if (c === '"') {
      for (i++; i < t.length && t[i] !== '"'; i++) {
        if (t[i] === '\\') i++;
        else if (t[i] === '$' && t[i + 1] === '(') i = closing(t, i + 2);
      }
    } else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return t.length;
}

/** Where a backtick text opened before `i` closes. @param {string} t @param {number} i */
function backtick(t, i) {
  while (i < t.length && t[i] !== '`') i += t[i] === '\\' ? 2 : 1;
  return Math.min(i, t.length);
}

/**
 * Every simple command of a shell text, those inside `$(...)`, backticks and `<(...)` included. Text that sh would only
 * print (single quotes, a heredoc's body, a comment) is not a command.
 */
class Reader {
  /** @param {string} text */
  constructor(text) {
    this.t = text;
    this.i = 0;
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
    if (this.cmd.words.length || this.cmd.reads.length) this.out.push(this.cmd);
    this.cmd = { words: [], reads: [] };
    this.redirect = '';
  }

  /** The commands of a nested text; its output is unknown, so a mark that no rule names stands for it. @param {string} text */
  nested(text) {
    this.out.push(...commandsOf(text));
    this.word += '\u0001';
    this.inWord = true;
  }

  /** `$(`, `<(`, a backtick: true when one opened here. */
  substitution() {
    const { t, i } = this;
    if (t[i] === '`') {
      const e = backtick(t, i + 1);
      this.nested(t.slice(i + 1, e).replace(/\\([`\\$])/g, '$1'));
      this.i = e + 1;
      return true;
    }
    if (t[i + 1] === '(' && '$<>'.includes(t[i])) {
      const e = closing(t, i + 2);
      this.nested(t.slice(i + 2, e));
      this.i = e + 1;
      return true;
    }
    return false;
  }

  doubleQuoted() {
    const { t } = this;
    this.i++;
    this.inWord = true;
    while (this.i < t.length && t[this.i] !== '"') {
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

  /** The bodies of the heredocs opened on the line that just ended. */
  bodies() {
    for (const h of this.heredocs) {
      let body = '';
      while (this.i < this.t.length) {
        const nl = this.t.indexOf('\n', this.i);
        const stop = nl < 0 ? this.t.length : nl;
        const line = this.t.slice(this.i, stop);
        this.i = stop + 1;
        if ((h.tabs ? line.replace(/^\t+/, '') : line) === h.end) break;
        body += line + '\n';
      }
      if (!h.literal) this.out.push(...substitutionsOf(body));
    }
    this.heredocs = [];
  }

  /** `<`, `>` and their longer forms. */
  redirection() {
    const m = /** @type {RegExpExecArray} */ (/^(<<<|<<-?|<>|<&|<|>>|>&|>\||>)/.exec(this.t.slice(this.i, this.i + 3)));
    if (/^\d+$/.test(this.word)) {
      this.word = ''; // the file descriptor of `2>`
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

  step() {
    const { t } = this;
    const c = t[this.i];
    if (c === '\\') {
      if (this.i + 1 < t.length && t[this.i + 1] !== '\n') {
        this.word += t[this.i + 1];
        this.inWord = true;
      }
      this.i += 2;
    } else if (c === "'") this.singleQuoted();
    else if (c === '"') this.doubleQuoted();
    else if (c === '$' && (t[this.i + 1] === "'" || t[this.i + 1] === '"')) this.i++; // $'...' and $"..."
    else if ('`$<>'.includes(c) && this.substitution()) return;
    else if (c === '&' && t[this.i + 1] === '>') this.i++; // `&>` is a redirection, not the end of a command
    else if (c === '<' || c === '>') this.redirection();
    else if (c === '#' && !this.inWord) {
      const nl = t.indexOf('\n', this.i);
      this.i = nl < 0 ? t.length : nl;
    } else if (c === '(' && this.inWord && this.word.endsWith('=')) {
      const e = closing(t, this.i + 1); // an array's values are not commands; what it substitutes is
      this.out.push(...substitutionsOf(t.slice(this.i + 1, e)));
      this.i = e + 1;
    } else if (';&|()\n'.includes(c)) {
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
    while (this.i < this.t.length) this.step();
    this.endCmd();
    return this.out;
  }
}

/** @param {string} text @returns {Command[]} */
export function commandsOf(text) {
  return new Reader(text).read();
}

/** The commands that a text which is not itself a command would still run: its substitutions. @param {string} text */
function substitutionsOf(text) {
  /** @type {Command[]} */
  const out = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '`') {
      const e = backtick(text, i + 1);
      out.push(...commandsOf(text.slice(i + 1, e)));
      i = e;
    } else if (text[i] === '$' && text[i + 1] === '(') {
      const e = closing(text, i + 2);
      out.push(...commandsOf(text.slice(i + 2, e)));
      i = e;
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------ one command

const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{', 'coproc']);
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
 * The commands to compare: each command past its wrappers, and the ones it hands to another shell.
 * @param {string} text @param {number} [depth] @returns {Command[]}
 */
export function comparable(text, depth = 0) {
  /** @type {Command[]} */
  const out = [];
  for (const { words, reads } of commandsOf(text)) {
    const w = bare(words);
    if (w.length) w[0] = program(w[0]) || w[0];
    out.push({ words: w, reads });
    if (depth > 4 || !w.length) continue;
    if (SHELLS.has(w[0])) {
      const c = w.findIndex((x, i) => i > 0 && /^-[a-z]*c[a-z]*$/i.test(x));
      const script = c < 0 ? undefined : w.slice(c + 1).find((x) => !x.startsWith('-'));
      if (script) out.push(...comparable(script, depth + 1));
    } else if (w[0] === 'eval') out.push(...comparable(w.slice(1).join(' '), depth + 1));
    else if (w[0] === 'find') {
      const e = w.findIndex((x) => /^-(exec|execdir|ok|okdir)$/.test(x));
      if (e > 0) {
        const run = bare(w.slice(e + 1));
        if (run.length) out.push({ words: [program(run[0]), ...run.slice(1)], reads: [] });
      }
    }
  }
  return out;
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

// Their first plain word is a pattern or a program, not a file, unless an option already gave one.
const PATTERN_FIRST = new Set('grep egrep fgrep rg ag sed awk gawk jq yq'.split(' '));
const GIT_READERS = new Set(['diff', 'show', 'blame', 'grep']);

/** The words of a command that may name a file it reads. @param {string[]} words */
function fileWords(words) {
  if (words[0] === 'git') {
    const i = words.findIndex((w) => GIT_READERS.has(w));
    return i > 0 ? words.slice(i + 1) : [];
  }
  if (!FILE_READERS.has(words[0])) return [];
  const rest = words.slice(1);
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
