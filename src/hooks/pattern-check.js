// The fixed-pattern check (#588, slice 2a of the CLI native baseline PRD, sections 5 and 6; ADR-0033 and
// ADR-0035 decision 7, 2026-11-23 amendments). A script `mhw install` installs as a file, beside a copy of
// the cleaning core it imports (../lib/clean.js, ../lib/clean-unicode.js), and that each agent harness runs
// from a NATIVE command hook. No hook command names `mhw`. ~~It checks the fixed-format categories only
// (FIXED_CATEGORIES: credentials, e-mail addresses, card and identity numbers, phone numbers); the term
// categories are the model's since `mhw hook prompt` left the CLI (#600; PRD section 6).~~ It checks the
// fixed-format categories (FIXED_CATEGORIES: credentials, e-mail addresses, card and identity numbers,
// phone numbers) and, in its prompt mode only, the owner's listed terms below; any other term is left to
// the agent's judgement through the global brief.
// Since #733 (ADR-0072) the prompt mode also blocks the owner's own listed terms, read from MHW_BLOCK_TERMS
// (`category=term;category=term`, see termsOf): case- and accent-insensitive, whole words, never printed.
// The pre-tool mode reads no term. The heuristic colleague and health patterns stay off.
//
//   node pattern-check.js prompt   --harness claude|codex|kiro [--config FILE]
//       Before each prompt (UserPromptSubmit). A finding blocks the prompt and shows a redacted copy, in the
//       protocol `mhw hook prompt` used on that harness until #600: Claude Code and Codex print
//       {"decision": "block", "reason": ...} (Claude Code also suppressOriginalPrompt) and exit 0; Kiro exits
//       2 with the message on stderr. A clean prompt prints nothing. A check that could not run says so
//       ({"systemMessage": ...}; on Kiro on stderr, which Kiro drops at exit 0) and the prompt passes.
//       Since #600 it is the only prompt hook, in every session: in one the paste wrapper started (until
//       #590) the wrapper has already cleaned a pasted finding, so this hook reads the cleaned text, and it
//       blocks what is typed. (--defer-to-paste-filter, which kept it silent while `mhw hook prompt` ran
//       beside it, went with that hook.)
//   node pattern-check.js pre-tool --harness claude|codex|kiro [--config FILE]
//       Before a tool call (PreToolUse). Only a shell command that runs `git push` (`git -C DIR push`
//       included) or `gh pr create` is checked; every other call passes at once. Checked: the command text
//       (a pull request's title and body included), the file a `--body-file`/`-F` names, and every commit
//       that push would send: its message and the lines it adds (as the outbound scan reads them; the vendor
//       no-reply address of the attribution trailer excepted). A finding blocks the call on every harness:
//       exit 2, the findings on stderr, never the matched text. A check that could not run blocks too
//       (fail closed): the outbound act is the boundary, and the owner can still push from his own terminal.
//       A call that both creates a commit (git commit, merge, am, cherry-pick, revert, commit-tree) and pushes
//       (git push or gh pr create) is refused before any git read, with a notice to split it into two calls:
//       the hook cannot see a commit made in the same call when it reads what the push would send (#725, option B).
//       A call that only quotes such a command passes (#759): every command in it must be on a short list of
//       programs that cannot run their arguments (quotesOnly below); any other call keeps the reading above.
//       The 20 s deadline holds for what can be interrupted: each git call gets the time left as its
//       timeout and is killed at it, a --body-file that is not a regular file or is over max_bytes is
//       refused unread, and a pass that arrives after the deadline is turned into a block. The core's own
//       pattern work on the text runs to its end (it is bounded by max_bytes, not by the clock).
//
// --config is the paste filter's clipboard.conf: its block_categories (intersected with the fixed set) and
// its notice templates apply, so a localised overlay localises these messages too. Without it, the defaults.
// It prints positions and categories, never the matched text, and writes nothing. node: modules and the
// two core files only (test/install/pattern-check.test.js holds the closure).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../lib/clean.js';

export const HARNESSES = Object.freeze(['claude', 'codex', 'kiro']);
export const MODES = Object.freeze(['prompt', 'pre-tool']);
/** The hook gives up after this long; every agent harness here allows the hook 30 s. */
export const DEADLINE_MS = 20000;

/**
 * The deadline: DEADLINE_MS, or a shorter one from MHW_HOOK_DEADLINE_MS (a whole number of milliseconds),
 * read only when MHW_HOOK_TEST=1 is set too, as `mhw hook prompt` read it: tests only, and it can only
 * shorten the wait.
 * @param {Record<string, string | undefined>} env
 */
export function deadlineOf(env) {
  const v = env.MHW_HOOK_TEST === '1' ? env.MHW_HOOK_DEADLINE_MS || '' : '';
  return /^\d{1,6}$/.test(v) && Number(v) > 0 && Number(v) < DEADLINE_MS ? Number(v) : DEADLINE_MS;
}
const FIXED = new Set(core.FIXED_CATEGORIES);

/** The notices. The first four keep the keys `mhw hook prompt` used (until #600), so an overlay localising them still applies. */
export const NOTICES = Object.freeze({
  notice_blocked: 'Paste filter (ADR-0033): {categories} in this prompt. It was NOT sent, and nothing '
    + 'was changed. A redacted copy is below: submit that instead, or edit your prompt.',
  notice_cleaned_too_long: 'The redacted copy is {chars} characters, too long to show here.',
  notice_too_large: 'Paste filter (ADR-0033): this prompt is over {max} bytes and was NOT checked.',
  notice_error: 'Paste filter (ADR-0033): internal error ({error}); this prompt was NOT checked.',
  notice_outbound_blocked: 'Outbound check (ADR-0035 decision 7): this command would send {categories}. It was NOT '
    + 'run. Where, never the text:',
  notice_outbound_fix: 'Remove it from the command, or rewrite the unpushed commit that introduced it (not with a '
    + 'follow-up commit, which still sends the first), then run the command again.',
  notice_outbound_error: 'Outbound check (ADR-0035 decision 7): the check could not run ({error}), so this command '
    + 'was NOT run. Run it from your own terminal if you have checked it yourself.',
  notice_outbound_split: 'Outbound check (ADR-0035 decision 7): this command creates a commit and pushes in one call, '
    + 'and the hook cannot see a commit made in the same call, so it cannot check it before it is sent. It was NOT run. '
    + 'Split it: run the commit in one call, then the push (or gh pr create) in the next.',
});
const DEFAULTS = Object.freeze({ ...core.DEFAULTS, ...NOTICES });

// --------------------------------------------------------------------------------------- shared

/** The class name of an error, never its message. @param {unknown} e */
export function errorClass(e) {
  if (e instanceof core.PyError) return e.pyClass;
  if (e && typeof e === 'object' && 'code' in e && typeof (/** @type {any} */ (e).code) === 'string') return core.osErrorClass(e);
  return e instanceof Error && /^[A-Za-z]+$/.test(e.name) ? e.name : 'Error';
}

/** A notice, or its default when the configured template is broken. @param {Record<string, string>} conf @param {string} key @param {Record<string, string | number>} [v] */
function notice(conf, key, v = {}) {
  try {
    return core.pyFormat(conf[key], v);
  } catch {
    return core.pyFormat(/** @type {Record<string, string>} */ (DEFAULTS)[key], v);
  }
}

/** The settings, or the defaults when there is no file. @param {string | null} file @param {Record<string, string | undefined>} env */
export function loadConfig(file, env) {
  return core.loadConfig(file, { env, defaults: DEFAULTS });
}

/** The fixed categories this configuration blocks. @param {Record<string, string>} conf */
export function blocked(conf) {
  return new Set([...core.blockingSet(conf)].filter((c) => FIXED.has(c)));
}

/**
 * The fixed-format findings in text that conf blocks, as spans. No term list is read: the core runs its
 * patterns only.
 * @param {string} text @param {Set<string>} cats
 * @returns {Array<[number, number, string]>}
 */
export function fixedSpans(text, cats) {
  return core.findSpans(text).filter((s) => cats.has(s[2]));
}

/** JSON as `mhw hook prompt` wrote it: ASCII only, ", " and ": " separators. @param {unknown} v @returns {string} */
export function asciiJson(v) {
  if (typeof v === 'string') return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  if (v === null || typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return '[' + v.map(asciiJson).join(', ') + ']';
  return '{' + Object.entries(/** @type {Record<string, unknown>} */ (v)).map(([k, x]) => asciiJson(k) + ': ' + asciiJson(x)).join(', ') + '}';
}

/** The payload object; throws a PyError naming why it is not one. @param {Buffer} raw */
export function payloadOf(raw) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    throw new core.PyError('UnicodeDecodeError');
  }
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    throw new core.PyError('JSONDecodeError');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new core.PyError('ValueError');
  return /** @type {Record<string, unknown>} */ (v);
}

// --------------------------------------------------------------------------------------- listed terms

/**
 * The categories a listed term may carry (#733, ADR-0072), by the name written before the `=`: the category
 * itself, or its short form. Any other name makes the entry malformed, and it is skipped.
 */
export const TERM_CATEGORIES = Object.freeze({
  'employer-client-term': 'employer-client-term', 'employer-client': 'employer-client-term',
  'colleague-name': 'colleague-name', colleague: 'colleague-name',
});

/**
 * The owner's listed terms (#733, ADR-0072), from MHW_BLOCK_TERMS: `category=term;category=term`. Each entry
 * splits on its first `=`; the category is trimmed and lower-cased, and the term becomes its normalised word
 * sequence (the core's tokens: NFKD, case folded, letters and digits). An entry with no `=`, an unknown
 * category or a term with no word is skipped. Unset or empty lists nothing: no default ships, and install
 * never writes the variable. The terms are never printed.
 * @param {string | undefined} value
 * @returns {Array<{ category: string, words: string[] }>}
 */
export function termsOf(value) {
  if (typeof value !== 'string') return [];
  /** @type {Array<{ category: string, words: string[] }>} */
  const out = [];
  for (const entry of value.split(';')) {
    const eq = entry.indexOf('=');
    if (eq < 0) continue;
    const name = entry.slice(0, eq).trim().toLowerCase();
    const category = Object.hasOwn(TERM_CATEGORIES, name) ? /** @type {Record<string, string>} */ (TERM_CATEGORIES)[name] : null;
    const words = core.tokens(entry.slice(eq + 1)).map((t) => t[2]);
    if (category && words.length) out.push({ category, words });
  }
  return out;
}

/**
 * The listed terms in text, as spans: each term's word sequence against consecutive words of the text, so
 * a term matches whole words only, whatever their case or accents ("ana" never matches inside "banana").
 * @param {string} text @param {Array<{ category: string, words: string[] }>} terms
 * @returns {Array<[number, number, string]>}
 */
export function termSpans(text, terms) {
  if (!terms.length) return [];
  const toks = core.tokens(text);
  /** @type {Array<[number, number, string]>} */
  const spans = [];
  for (const { category, words } of terms) {
    for (let i = 0; i + words.length <= toks.length; i++) {
      if (words.every((w, j) => toks[i + j][2] === w)) spans.push([toks[i][0], toks[i + words.length - 1][1], category]);
    }
  }
  return spans;
}

// --------------------------------------------------------------------------------------- prompt

/**
 * What the prompt hook writes for one payload. A listed term (#733) blocks whatever block_categories says:
 * the owner listed it on purpose.
 * @param {Record<string, string>} conf @param {string} harness @param {Buffer} raw
 * @param {Array<{ category: string, words: string[] }>} [terms] the owner's listed terms (termsOf)
 * @returns {{ stdout: string, stderr: string, code: number }}
 */
export function promptCheck(conf, harness, raw, terms = []) {
  /** @param {string} msg */
  const warnOut = (msg) => (harness === 'kiro' ? { stdout: '', stderr: msg + '\n', code: 0 } : { stdout: asciiJson({ systemMessage: msg }) + '\n', stderr: '', code: 0 });
  try {
    const max = core.pyInt(conf.max_bytes);
    if (raw.length > max * 6 + 65536) return warnOut(notice(conf, 'notice_too_large', { max: conf.max_bytes }));
    const prompt = payloadOf(raw).prompt;
    if (typeof prompt !== 'string') throw new core.PyError('ValueError');
    if (Buffer.byteLength(prompt, 'utf8') > max) return warnOut(notice(conf, 'notice_too_large', { max: conf.max_bytes }));
    const spans = [...fixedSpans(prompt, blocked(conf)), ...termSpans(prompt, terms)];
    if (!spans.length) return { stdout: '', stderr: '', code: 0 };
    const cleaned = core.sanitise(prompt, spans);
    const chars = [...cleaned].length;
    const parts = [notice(conf, 'notice_blocked', { categories: core.categories(spans).join(', ') })];
    parts.push(chars <= core.pyInt(conf.show_cleaned_chars) ? '\n' + cleaned : notice(conf, 'notice_cleaned_too_long', { chars }));
    const reason = parts.join('\n');
    if (harness === 'kiro') return { stdout: '', stderr: reason + '\n', code: 2 };
    /** @type {Record<string, unknown>} */
    const out = { decision: 'block', reason };
    if (harness === 'claude') out.hookSpecificOutput = { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true };
    return { stdout: asciiJson(out) + '\n', stderr: '', code: 0 };
  } catch (e) {
    return warnOut(notice(conf, 'notice_error', { error: errorClass(e) }));
  }
}

// --------------------------------------------------------------------------------------- the command

/**
 * The simple commands of a shell command text, each as its words: quotes and backslashes are read the way
 * sh reads them; ; & | ( ) and a newline end a command. Substitutions are not expanded (the text-level
 * trigger below catches what this misses).
 * @param {string} text
 * @returns {string[][]}
 */
export function simpleCommands(text) {
  /** @type {Lexer} */
  const L = { text, i: 0, word: '', inWord: false, words: [], cmds: [] };
  while (L.i < text.length) lexStep(L);
  endCmd(L);
  return L.cmds;
}

/** @typedef {{ text: string, i: number, word: string, inWord: boolean, words: string[], cmds: string[][] }} Lexer */

/** @param {Lexer} L */
function endWord(L) {
  if (L.inWord) L.words.push(L.word);
  L.word = '';
  L.inWord = false;
}

/** @param {Lexer} L */
function endCmd(L) {
  endWord(L);
  if (L.words.length) L.cmds.push(L.words);
  L.words = [];
}

/** '...': everything to the next single quote, literally (or to the end, unterminated). @param {Lexer} L */
function singleQuoted(L) {
  const end = L.text.indexOf("'", L.i + 1);
  const stop = end < 0 ? L.text.length : end;
  L.word += L.text.slice(L.i + 1, stop);
  L.inWord = true;
  L.i = stop + 1;
}

/** A double-quoted run: a backslash escapes only a double quote, a backslash, a dollar sign, a backtick and a newline. @param {Lexer} L */
function doubleQuoted(L) {
  const t = L.text;
  let j = L.i + 1;
  L.inWord = true;
  while (j < t.length && t[j] !== '"') {
    if (t[j] === '\\' && j + 1 < t.length && '"\\$`\n'.includes(t[j + 1])) j++;
    L.word += t[j];
    j++;
  }
  L.i = j + 1;
}

/** A backslash outside quotes: the next character literally; before a newline, a line continuation. @param {Lexer} L */
function backslash(L) {
  // A backslash that ends the text escapes nothing: the length is checked, never an undefined read.
  if (L.i + 1 < L.text.length && L.text[L.i + 1] !== '\n') {
    L.word += L.text[L.i + 1];
    L.inWord = true;
  }
  L.i += 2;
}

/** One character (or quoted run) of the command text. @param {Lexer} L */
function lexStep(L) {
  const c = L.text[L.i];
  if (c === "'") return singleQuoted(L);
  if (c === '"') return doubleQuoted(L);
  if (c === '\\') return backslash(L);
  if (c === '#' && !L.inWord) {
    const nl = L.text.indexOf('\n', L.i);
    L.i = nl < 0 ? L.text.length : nl; // the comment runs to the newline, which still ends the command
    return undefined;
  }
  if (';&|()\n'.includes(c)) endCmd(L);
  else if (c === ' ' || c === '\t' || c === '\r') endWord(L);
  else {
    L.word += c;
    L.inWord = true;
  }
  L.i++;
  return undefined;
}

const WRAPPERS = new Set(['command', 'env', 'nohup', 'time', 'exec', 'builtin', 'noglob']);
// git's global options that take the next word as their value (git(1), "OPTIONS").
const GIT_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--super-prefix', '--config-env', '--list-cmds']);
const GH_VALUE = new Set(['-R', '--repo', '--hostname']);

/**
 * @typedef {{ kind: 'push', dir: string, gitDir: string | null, args: string[] }
 *   | { kind: 'pr', dir: string, args: string[] }} Action
 */

/**
 * The outbound acts in one command text: `git ... push` (each -C applied in order, relative to cwd) and
 * `gh ... pr create`, plus one textual fallback act when the word reading found none.
 * @param {string} text @param {string} cwd @param {Action[]} [parsed] parsedActionsOf(text, cwd), when already read
 * @returns {Action[]}
 */
export function actionsOf(text, cwd, parsed = parsedActionsOf(text, cwd)) {
  const acts = [...parsed];
  // A push or pull request the word reading did not see (inside $(...), backticks, eval, sh -c):
  // check this directory's outgoing commits anyway. Over-triggering costs one check; missing one costs a leak.
  if (!acts.length && (mentionsInOrder(text, ['git', 'push']) || mentionsInOrder(text, ['gh', 'pr', 'create']))) {
    acts.push({ kind: 'push', dir: cwd, gitDir: null, args: [] });
  }
  return acts;
}

/**
 * The outbound acts the word reading parses in one command text, without actionsOf's textual fallback act.
 * @param {string} text @param {string} cwd
 * @returns {Action[]}
 */
export function parsedActionsOf(text, cwd) {
  /** @type {Action[]} */
  const acts = [];
  for (const cmd of simpleCommands(text)) {
    const i = programIndex(cmd);
    const prog = path.basename(cmd[i] || '');
    const read = Object.hasOwn(READERS, prog) ? READERS[/** @type {'git' | 'gh'} */ (prog)] : null;
    const act = read ? read(cmd, i, cwd) : null;
    if (act) acts.push(act);
  }
  return acts;
}

const ASSIGNMENT = /^[A-Za-z_]\w*=/;

/**
 * True when one line of text holds the words of seq, in that order (other words between them): what
 * /\bgit\b[^\n]*\bpush\b/ tested, in one linear pass. That regular expression backtracked over every pair
 * of positions (about 24 KB of command text took 50 s), and the text is the agent's command.
 * @param {string} text @param {string[]} seq
 */
export function mentionsInOrder(text, seq) {
  for (const line of text.split('\n')) {
    let k = 0;
    for (const w of line.split(/\W+/)) {
      if (w === seq[k]) k++;
      if (k === seq.length) return true;
    }
  }
  return false;
}

// The git subcommands that create a commit (#725, option B). A commit made and pushed in the same call does
// not exist yet when this hook reads what the push would send, so such a call is refused and the agent is
// told to split it. Not here, and stated in the README: rebase, pull, stash, tag and notes; a git alias
// (`git ci`); a wrapper or script file that commits and pushes without naming both in the command text.
export const COMMIT_VERBS = new Set(['commit', 'merge', 'am', 'cherry-pick', 'revert', 'commit-tree']);

/** The index of the subcommand word of `git [options] <sub>` (past -C, -c and the other global options). @param {string[]} words @param {number} i the index of the git word */
function gitSubcommandIndex(words, i) {
  let j = i + 1;
  while (j < words.length && words[j].startsWith('-')) j += GIT_VALUE.has(words[j]) ? 2 : 1;
  return j;
}

/** True when a command the word reading sees is `git [options] <a COMMIT_VERBS subcommand>`. @param {string} text */
export function createsCommit(text) {
  return simpleCommands(text).some((cmd) => {
    const i = programIndex(cmd);
    return path.basename(cmd[i] || '') === 'git' && COMMIT_VERBS.has(cmd[gitSubcommandIndex(cmd, i)]);
  });
}

/**
 * The text-level fallback (#725): a `git <commit verb>` followed, later in the text, by a `git push` or a
 * `gh pr create`, read over the whole text (newlines included) as words split at blanks, quotes and shell
 * punctuation. It sees what the word reading does not: `sh -c '...'`, `bash -lc "..."`, $(...), backticks
 * and eval. One linear pass (the scan resumes at the subcommand). It can over-trigger (`git push` quoted in
 * a commit message): quotesOnly sets that aside when every command is inert (#759); else it costs one extra call.
 * @param {string} text
 */
export function mentionsCommitThenPush(text) {
  const w = text.split(/[\s'"`;&|()$\\]+/);
  let committed = false;
  let i = 0;
  while (i < w.length) {
    const prog = path.basename(w[i]);
    let next = i + 1;
    if (prog === 'git') {
      const j = gitSubcommandIndex(w, i);
      if (w.slice(i + 1, j).some((x) => GIT_VALUE.has(x) || (x.includes('=') && GIT_VALUE.has(x.slice(0, x.indexOf('=')))))) {
        // A value-taking option was skipped, and the split may have cut its quoted value (`-C "x push"`) into
        // several words, so the verb's position is unknown. Read the whole span up to the next git or gh word:
        // a push in it after an earlier commit refuses, and a commit verb in it counts as a commit for a later
        // span. A push in the same span as the commit does not refuse, so a commit alone whose message says
        // "push" still passes (#725, QA round 3).
        let end = j;
        while (end < w.length && !['git', 'gh'].includes(path.basename(w[end]))) end++;
        const span = w.slice(j, end);
        if (committed && span.includes('push')) return true;
        if (span.some((x) => COMMIT_VERBS.has(x))) committed = true;
        i = end;
        continue;
      }
      if (COMMIT_VERBS.has(w[j])) committed = true;
      else if (committed && w[j] === 'push') return true;
      next = Math.max(next, j);
    } else if (prog === 'gh' && committed) {
      const j = ghSubcommandIndex(w, i);
      if (w[j] === 'pr' && w[j + 1] === 'create') return true;
      next = Math.max(next, j);
    }
    i = next;
  }
  return false;
}

/** The index of the subcommand word of `gh [options] <sub>`. @param {string[]} words @param {number} i the index of the gh word */
function ghSubcommandIndex(words, i) {
  let j = i + 1;
  while (j < words.length && words[j].startsWith('-')) j += GH_VALUE.has(words[j]) ? 2 : 1;
  return j;
}

/**
 * True when one call both creates a commit and pushes (#725): a commit verb and an outbound act the word
 * reading parsed, in any order, or the text-level commit-then-push fallback. `parsed` must be the acts of
 * parsedActionsOf, never actionsOf's textual fallback act: that act fires on the words `git` and `push` on
 * one line, so a commit whose message says "push" would be refused although it pushes nothing.
 * @param {string} text @param {Action[]} parsed the outbound acts parsedActionsOf found in text
 */
export function commitAndPush(text, parsed) {
  return (parsed.length > 0 && createsCommit(text)) || mentionsCommitThenPush(text);
}

// ------------------------------------------------------------------- a call that only quotes an outbound act

// #759: a call that only QUOTES a push (a search, a commit message, a heredoc written to a file) sends
// nothing. The readers above cannot tell, so they over-refuse. quotesOnly() is a second, separate reader that
// answers one question: is every command of the call on a short list of programs that cannot run their
// arguments? Only then does preToolCheck set the readers' answer aside. It accepts a small subset of the
// shell and answers false for anything else, so what it cannot read keeps the refusal it had: a missed push
// is far worse than a refused quotation. When in doubt, take a form or a program OUT of this list.
//
// Not on the list on purpose: printf (zsh evaluates a numeric argument, and -v assigns a variable), tee (a
// redirection writes the file, under the rule below), gh (it sends its own arguments out, so its text is
// worth the scan), sed, awk, find, xargs, and every interpreter.

// grep and rg: short options, minus -z (rg starts a decompressor) and -Q (interactive). No long option but
// these four: rg --pre and --hostname-bin run a program, and so do --filter, --pager and --view of ugrep,
// which Claude Code can put behind the name grep.
const SEARCH_OPTIONS = /^(?:--?|-[A-PR-Za-y0-9]+|--(?:include|exclude|exclude-dir|color)(?:=.*)?)$/s;
const HISTORY_OPTIONS = new RegExp(String.raw`^(?:--|-[pnSG]|-n?\d+|-U\d+|--(?:oneline|stat|shortstat|name-only|name-status|cached`
  + String.raw`|staged|all|graph|decorate|reverse|merges|no-merges|no-color|follow|check|quiet)|--(?:grep|author|since|until|format|pretty)(?:=.*)?)$`, 's');
/** The git subcommands on the list, each with the only options it may carry (never --output, --ext-diff or grep -O). */
const GIT_INERT = new Map([
  ['commit', /^(?:--?|-[aqs]|-a?m|-F|--(?:all|quiet|signoff|amend|no-edit|allow-empty)|--(?:message|file)(?:=.*)?)$/s],
  ['add', /^(?:--|-[AuvfnN]+|--(?:all|update|force|dry-run))$/],
  ['status', /^(?:--|-[sbu]+|--(?:short|branch|ignored|porcelain(?:=v[12])?))$/],
  ['log', HISTORY_OPTIONS], ['show', HISTORY_OPTIONS], ['diff', HISTORY_OPTIONS],
  ['grep', /^(?:--|-[nliwEFPcIhHe]+|-[ABC]\d+|--(?:cached|count))$/],
]);
const COMMIT_VALUE = /^(?:-a?m|-F|--message|--file)$/;
/** The inert programs: null when no argument of the program can run anything, else its option list. @type {Map<string, RegExp | null>} */
const INERT = new Map([
  ['cat', null], ['echo', null], ['head', null], ['tail', null], ['wc', null], ['ls', null], ['cd', null],
  ['grep', SEARCH_OPTIONS], ['rg', SEARCH_OPTIONS],
]);
const MAX_DEPTH = 8;
const NOT_INERT = new Error('not inert');

/**
 * One word. many: it may become several words, or its first character is the shell's to choose (an unquoted
 * expansion or a leading glob or brace). unknown: it is one word whose first character an expansion supplies,
 * so it may turn out to be an option.
 * @typedef {{ value: string, many: boolean, unknown: boolean }} Word
 * @typedef {{ words: Word[], redirected: boolean, writes: boolean }} Cmd
 * @typedef {{ delim: string, live: boolean, at: number }} Doc
 * @typedef {{ cmd: Cmd, doc: Doc | null, depth: number, quoted: boolean }} List
 * @typedef {{ text: string, i: number, wrote: boolean, git: boolean }} Reader
 */

/** @returns {never} */
function notInert() {
  throw NOT_INERT;
}

/**
 * True when every command of the text is inert, so that no word of it can run git push or gh pr create. A
 * file may be written only by the last command, in a call without git: a file this call writes could be a git
 * hook, a git configuration or a program that a later command of the same call runs.
 * @param {string} text
 */
export function quotesOnly(text) {
  if (/[^\t\n -~\u0080-\uffff]/.test(text)) return false; // a carriage return or another control character
  /** @type {Reader} */
  const R = { text, i: 0, wrote: false, git: false };
  try {
    readList(R, 0, false);
    return !(R.wrote && R.git);
  } catch (e) {
    if (e === NOT_INERT) return false;
    throw e;
  }
}

/** Match a sticky expression here and move past it. @param {Reader} R @param {RegExp} re */
function take(R, re) {
  re.lastIndex = R.i;
  const m = re.exec(R.text);
  if (m) R.i = re.lastIndex;
  return m;
}

/** @returns {Cmd} */
const newCmd = () => ({ words: [], redirected: false, writes: false });

/** The commands up to the end of the text or, inside $(...), up to its `)`. @param {Reader} R @param {number} depth @param {boolean} quoted */
function readList(R, depth, quoted) {
  if (depth > MAX_DEPTH) notInert();
  /** @type {List} */
  const L = { cmd: newCmd(), doc: null, depth, quoted };
  while (R.i < R.text.length && R.text[R.i] !== ')') listStep(R, L);
  if (L.doc || (R.i < R.text.length) !== (depth > 0)) notInert();
  endInert(R, L);
}

const CONTINUATION = /\\\n/y;
const SEPARATOR = /&&|\|\|?|;/y;
const COMMENT = /#[^'"\\`$<>&;|()\n]*(?=\n|$)/y;
const DUP = /[12]?>&[12](?=[ \t\n;|&)]|$)/y;
const WRITE = /[12]?>>?[ \t]*/y;
const HEREDOC = /<<[ \t]*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)"|([A-Za-z_]\w*))(?=[ \t\n;|&)>]|$)/y;

/** One separator, redirection, comment or word. @param {Reader} R @param {List} L */
function listStep(R, L) {
  const c = R.text[R.i];
  if (c === ' ' || c === '\t') R.i++;
  else if (c === '\n') newline(R, L);
  else if (take(R, CONTINUATION)) return;
  else if (take(R, SEPARATOR)) endInert(R, L);
  else if (c === '#') {
    // Read as a comment only where nothing in it would matter if the shell did not take it for one.
    if (L.depth || !take(R, COMMENT)) notInert();
  } else if (take(R, DUP)) L.cmd.redirected = true;
  else if (take(R, WRITE)) writeTarget(R, L);
  else if (c === '<') heredoc(R, L);
  else L.cmd.words.push(readWord(R, L.depth));
}

/** The word after > or >>: /dev/null writes nothing, another device or /proc entry is refused. @param {Reader} R @param {List} L */
function writeTarget(R, L) {
  const w = readWord(R, L.depth);
  L.cmd.redirected = true;
  if (w.value === '/dev/null') return;
  if (w.many || w.unknown || /^\/+(?:dev|proc)\b/.test(w.value)) notInert();
  L.cmd.writes = true;
}

/** <<'EOF', <<"EOF" or <<EOF; one per line. Every other < form is refused. @param {Reader} R @param {List} L */
function heredoc(R, L) {
  const m = take(R, HEREDOC);
  if (!m || L.doc) return notInert();
  L.cmd.redirected = true;
  L.doc = { delim: m[1] || m[2] || m[3], live: m[3] !== undefined, at: R.i };
  return undefined;
}

/** A newline ends the command; the body of a pending heredoc follows it. @param {Reader} R @param {List} L */
function newline(R, L) {
  endInert(R, L);
  const { doc } = L;
  if (doc) {
    if (R.text.slice(doc.at, R.i).includes('\n')) notInert(); // a string or a continuation spans the line
    L.doc = null;
    const body = heredocBody(R, doc);
    if (doc.live && liveBodyRuns(body)) notInert();
    // bash 3.2 ends $(...) at the first `)` it meets, inside a heredoc too; a double quote after it would then
    // close the outer string and turn the rest of the body into commands.
    if (L.depth && (L.depth > 1 || !L.quoted || (body.includes('"') && body.includes(')')))) notInert();
    return;
  }
  R.i++;
}

/** The lines up to the delimiter line; R moves to the end of that line. @param {Reader} R @param {Doc} doc */
function heredocBody(R, doc) {
  const start = R.i + 1;
  let from = start;
  for (;;) {
    const nl = R.text.indexOf('\n', from);
    const end = nl < 0 ? R.text.length : nl;
    const line = R.text.slice(from, end);
    if (line === doc.delim) {
      R.i = end;
      return R.text.slice(start, from);
    }
    // A line some shell might take for the delimiter (`EOF)`, `  EOF`), or no delimiter at all.
    if (nl < 0 || line.trimStart().startsWith(doc.delim)) return notInert();
    from = nl + 1;
  }
}

/** True when an unquoted heredoc body could run something, or could hide where it ends. @param {string} body */
function liveBodyRuns(body) {
  if (body.includes('\\\n')) return true; // joined lines: the shell may not see the delimiter
  const rest = body.replace(/\\[\\$`]/g, ' ');
  return /`|\$[([]|\$\{(?!\w+\})|\$\{?\w+\}?\[/.test(rest);
}

/** One word, quotes removed. @param {Reader} R @param {number} depth @returns {Word} */
function readWord(R, depth) {
  const start = R.i;
  /** @type {Word} */
  const w = { value: '', many: false, unknown: false };
  while (R.i < R.text.length && !' \t\n;&|<>()'.includes(R.text[R.i])) wordStep(R, w, depth);
  if (R.i === start) notInert(); // an operator this reader does not know: `(`, a lone `&`, `>|`
  return w;
}

/** One character or quoted run of a word. @param {Reader} R @param {Word} w @param {number} depth */
function wordStep(R, w, depth) {
  const c = R.text[R.i];
  if (c === '$') return dollar(R, w, depth, false);
  if (c === "'" || c === '"' || c === '\\') {
    if (c === "'") return singleRun(R, w);
    if (c === '"') return doubleRun(R, w, depth);
    if (R.i + 1 >= R.text.length) return notInert();
    if (R.text[R.i + 1] !== '\n') w.value += R.text[R.i + 1];
    R.i += 2;
    return undefined;
  }
  if (c === '`' || c > '~') return notInert(); // bash 3.2 may split a word at a byte of a non-ASCII letter
  if (!w.value && !/[\w./:@%+,~-]/.test(c)) w.many = true;
  w.value += c;
  R.i++;
  return undefined;
}

/** '...' @param {Reader} R @param {Word} w */
function singleRun(R, w) {
  const end = R.text.indexOf("'", R.i + 1);
  if (end < 0) notInert();
  w.value += R.text.slice(R.i + 1, end);
  R.i = end + 1;
}

/** "...", with its $(...) read as commands. @param {Reader} R @param {Word} w @param {number} depth */
function doubleRun(R, w, depth) {
  R.i++;
  for (;;) {
    const c = R.text[R.i];
    if (c === undefined || c === '`') return notInert();
    if (c === '"') {
      R.i++;
      return undefined;
    }
    if (c === '$') dollar(R, w, depth, true);
    else if (c === '\\' && '"\\$`\n'.includes(R.text[R.i + 1] || ' ')) {
      if (R.text[R.i + 1] !== '\n') w.value += R.text[R.i + 1];
      R.i += 2;
    } else {
      w.value += c;
      R.i++;
    }
  }
}

const NAME = /\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*\})/y;

/**
 * $(...), read as commands, or $NAME and ${NAME}. Every other form is refused: ${x@P}, ${x:=...}, $((...)),
 * $'...' and a subscript can run a command or build a word this reader does not see.
 * @param {Reader} R @param {Word} w @param {number} depth @param {boolean} quoted
 */
function dollar(R, w, depth, quoted) {
  if (quoted && ' \n"'.includes(R.text[R.i + 1] || 'x')) {
    w.value += '$';
    R.i++;
    return;
  }
  if (!quoted) w.many = true;
  else if (!w.value) w.unknown = true;
  w.value += '\0'; // what the expansion gives: never equal to an option on a list
  if (R.text[R.i + 1] === '(') {
    R.i += 2;
    readList(R, depth + 1, quoted);
    R.i++;
  } else if (!take(R, NAME) || R.text[R.i] === '[') notInert();
}

/** The end of one command: it must be inert, and nothing may run after a file was written. @param {Reader} R @param {List} L */
function endInert(R, L) {
  const { words, redirected, writes } = L.cmd;
  L.cmd = newCmd();
  if (!words.length) {
    if (redirected) notInert(); // zsh runs a program of its own for a redirection alone
    return;
  }
  if (R.wrote) notInert();
  const prog = words[0].value;
  if (prog === 'git') {
    R.git = true;
    if (!gitInert(words)) notInert();
  } else {
    const options = INERT.get(prog);
    if (options === undefined || (options && !wordsAllowed(words.slice(1), options))) notInert();
  }
  if (writes) R.wrote = true;
}

/** Every word is known to be an argument, or an option on the list. @param {Word[]} words @param {RegExp} options */
function wordsAllowed(words, options) {
  return words.every((w) => !w.many && !w.unknown && (!w.value.startsWith('-') || options.test(w.value)));
}

/** `git [--no-pager] [-C DIR] <listed subcommand> <listed options and arguments>`: never -c. @param {Word[]} words */
function gitInert(words) {
  let k = 1;
  while (words[k] && (words[k].value === '--no-pager' || words[k].value === '-C')) k += words[k].value === '-C' ? 2 : 1;
  const sub = words[k]?.value;
  const options = GIT_INERT.get(sub ?? '');
  if (!options) return false;
  /** @type {Word[]} */
  const rest = [];
  for (let j = k + 1; j < words.length; j++) {
    rest.push(words[j]);
    // The value of -m or -F is one word, whatever it holds: a message may start with $(...) or a dash.
    if (sub === 'commit' && COMMIT_VALUE.test(words[j].value) && words[j + 1] && !words[j + 1].many) j++;
  }
  return words.slice(1, k + 1).every((w) => !w.many && !w.unknown) && wordsAllowed(rest, options);
}

/** Where the program word is: past every leading VAR=value and wrapper (env -i, command -p, ...). @param {string[]} cmd */
export function programIndex(cmd) {
  let i = 0;
  for (;;) {
    while (i < cmd.length && ASSIGNMENT.test(cmd[i])) i++;
    if (i >= cmd.length || !WRAPPERS.has(cmd[i])) return i;
    i++;
    while (i < cmd.length && cmd[i].startsWith('-')) i++;
  }
}

/**
 * The value of the option at cmd[j]: after its '=', else the next word, or null when there is none (a
 * trailing `git -C`).
 * @param {string[]} cmd @param {number} j @param {number} eq the index of '=' in cmd[j], or -1
 * @returns {string | null}
 */
function optionValue(cmd, j, eq) {
  if (eq > 0) return cmd[j].slice(eq + 1);
  return j + 1 < cmd.length ? cmd[j + 1] : null;
}

/** `git [options] push ...`, each -C applied in order. @param {string[]} cmd @param {number} i @param {string} cwd @returns {Action | null} */
function gitPush(cmd, i, cwd) {
  let dir = cwd;
  /** @type {string | null} */
  let gitDir = null;
  let j = i + 1;
  while (j < cmd.length && cmd[j].startsWith('-')) {
    const eq = cmd[j].indexOf('=');
    const name = eq > 0 ? cmd[j].slice(0, eq) : cmd[j];
    const value = optionValue(cmd, j, eq);
    if (name === '-C' && value !== null) dir = path.resolve(dir, value);
    if (name === '--git-dir' && value !== null) gitDir = path.resolve(dir, value);
    j += GIT_VALUE.has(name) && eq < 0 ? 2 : 1;
  }
  return cmd[j] === 'push' ? { kind: 'push', dir, gitDir, args: cmd.slice(j + 1) } : null;
}

/** `gh [options] pr create ...`. @param {string[]} cmd @param {number} i @param {string} cwd @returns {Action | null} */
function ghPrCreate(cmd, i, cwd) {
  let j = i + 1;
  while (j < cmd.length && cmd[j].startsWith('-')) j += GH_VALUE.has(cmd[j]) ? 2 : 1;
  if (cmd[j] !== 'pr') return null;
  return cmd.slice(j + 1).find((w) => !w.startsWith('-')) === 'create' ? { kind: 'pr', dir: cwd, args: cmd.slice(j + 2) } : null;
}

const READERS = Object.freeze({ git: gitPush, gh: ghPrCreate });

/** The files a `gh pr create` reads its body from (--body-file F, -F F, --body-file=F), relative to cwd. @param {string[]} args @param {string} cwd */
export function bodyFiles(args, cwd) {
  /** @type {string[]} */
  const out = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if ((a === '--body-file' || a === '-F') && k + 1 < args.length) out.push(args[++k]);
    else if (a.startsWith('--body-file=')) out.push(a.slice('--body-file='.length));
    else if (a.startsWith('-F') && a.length > 2) out.push(a.slice(2));
  }
  return out.filter((f) => f !== '-').map((f) => path.resolve(cwd, f));
}

// --------------------------------------------------------------------------------------- the commits

const OBJECT_ID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const ATTRIBUTION_ADDRESSES = ['noreply' + '@' + 'anthropic.com', 'noreply' + '@' + 'openai.com'];
const ATTRIBUTION_TRAILER = new RegExp(String.raw`(?<![^\n])` + core.ci('co-authored-by') + String.raw`:([^<>\n]*)<(?:`
  + ATTRIBUTION_ADDRESSES.map((a) => a.replaceAll('.', String.raw`\.`)).join('|') + String.raw`)>[ \t]*(?![^\n])`, 'gu');
// git's push options that take the next word (git-push(1)); a refspec is any other word after the remote.
const PUSH_VALUE = new Set(['--repo', '--receive-pack', '--exec', '-o', '--push-option', '--signed']);

/** The message with only the vendor address of each attribution trailer cut, as the outbound scan reads it. @param {string} message */
export function withoutAttributionTrailer(message) {
  return message.replace(ATTRIBUTION_TRAILER, (whole, name) => (core.strip(name) ? whole.slice(0, 'co-authored-by:'.length + name.length) : whole));
}

// The same trailer as it stands in a command's text (#724): an -m argument, a heredoc or a bash -lc string,
// where a quote or a ) may follow the address on its line. Only the address token itself is exempt.
const COMMAND_ATTRIBUTION = new RegExp(String.raw`(?<![^\n])(` + core.ci('co-authored-by') + String.raw`:([^<>\n]*)<)(?:`
  + ATTRIBUTION_ADDRESSES.map((a) => a.replaceAll('.', String.raw`\.`)).join('|') + String.raw`)(?=>[ \t]*(?:["')]|(?![^\n])))`, 'gu');

/**
 * The command text with only the vendor address cut from each attribution trailer line: a line that starts
 * with Co-Authored-By:, carries a non-empty name, then exactly a listed address inside <…>, followed by a
 * quote, a ) or the end of the line. The name, and everything else in the command, is still scanned.
 * @param {string} command
 */
export function withoutCommandAttribution(command) {
  return command.replace(COMMAND_ATTRIBUTION, (whole, head, name) => (core.strip(name) ? head : whole));
}

/**
 * The revisions a push names: each refspec's source (a leading + dropped; an empty source deletes and sends
 * nothing), --all/--branches/--mirror/--tags as git rev-list reads them, or HEAD when none is named.
 * @param {string[]} args
 */
export function pushRevisions(args) {
  /** @type {string[]} */
  const revs = [];
  /** @type {string[]} */
  const positional = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--all' || a === '--branches') revs.push('--branches');
    else if (a === '--mirror') revs.push('--all');
    else if (a === '--tags') revs.push('--tags');
    else if (a === '--') {
      positional.push(...args.slice(k + 1));
      break;
    } else if (a.startsWith('-')) {
      if (PUSH_VALUE.has(a)) k++;
    } else positional.push(a);
  }
  for (const spec of positional.slice(1)) {
    const src = spec.replace(/^\+/, '').split(':')[0];
    if (src) revs.push(src);
  }
  if (!revs.some((r) => !r.startsWith('--')) && !revs.includes('--branches') && !revs.includes('--all')) revs.push('HEAD');
  return revs;
}

/**
 * Run git; [exit code, stdout]. Never through a shell. It gets what is left of the hook's deadline as its
 * timeout and is killed when that runs out (SIGKILL): the check then throws TimeoutError, which blocks the
 * call. A synchronous child cannot be interrupted by the asynchronous deadline in run(), so this is where
 * the deadline holds for git.
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number }} ctx @param {string} dir @param {string | null} gitDir @param {string[]} args
 * @returns {[number, string]}
 */
function git(ctx, dir, gitDir, args) {
  const left = ctx.deadlineAt - Date.now();
  if (left <= 0) throw new core.PyError('TimeoutError');
  const p = spawnSync(ctx.git, [...(gitDir ? ['--git-dir=' + gitDir] : []), ...args], {
    cwd: dir, env: ctx.env, maxBuffer: 1 << 30, shell: false, windowsHide: true, timeout: left, killSignal: 'SIGKILL',
  });
  if (p.error && /** @type {NodeJS.ErrnoException} */ (p.error).code === 'ETIMEDOUT') throw new core.PyError('TimeoutError');
  if (p.error) throw new core.PyError('GitStartError');
  if (p.signal) throw new core.PyError('TimeoutError');
  return [p.status === null ? 1 : p.status, new TextDecoder('utf-8').decode(p.stdout)];
}

/**
 * [path, first line, text or null] from a -U0 patch: each hunk's added lines as one block; a binary file is
 * one entry with text null. The outbound scan (.github/scripts/outbound-scan.js) imports this reader.
 * @param {string} patch
 * @returns {Array<[string, number, string | null]>}
 */
export function addedBlocks(patch) {
  /** @type {Array<{ path: string, first: number, lines: string[] | null }>} */
  const blocks = [];
  /** @type {string | null} */
  let file = null;
  /** @type {{ path: string, first: number, lines: string[] } | null} */
  let current = null;
  for (const line of patch.split('\n')) {
    if (line.startsWith('diff --git ')) {
      current = null;
      file = headerPath(line);
    } else if (line.startsWith('@@')) {
      current = hunkStart(line, file);
      if (current) blocks.push(current);
    } else if (current !== null) {
      if (line.startsWith('+')) current.lines.push(line.slice(1));
    } else if (line.startsWith('+++ ')) {
      file = patchPath(line.slice(4));
    } else if (line.startsWith('Binary files ') && file) {
      blocks.push({ path: file, first: 0, lines: null });
    }
  }
  return blocks.map((b) => [b.path, b.first, b.lines === null ? null : b.lines.join('\n') + '\n']);
}

/** The new-side path of a 'diff --git a/<path> b/<path>' line, or null. @param {string} line */
export function headerPath(line) {
  const head = line.slice('diff --git '.length);
  if (head.endsWith('"') && head.includes(' "b/')) return head.slice(head.lastIndexOf(' "b/') + 4, -1);
  if (head.includes(' b/')) return head.slice(head.lastIndexOf(' b/') + 3);
  return null;
}

/**
 * The path of a '+++ b/<path>' line, or null for /dev/null. Trailing tabs are cut by a scan, not a regular
 * expression, so a long run of tabs costs linear time.
 * @param {string} name
 */
export function patchPath(name) {
  let end = name.length;
  while (end > 0 && name[end - 1] === '\t') end--;
  let n = name.slice(0, end);
  if (n.length > 1 && n.startsWith('"') && n.endsWith('"')) n = n.slice(1, -1);
  return n.startsWith('b/') ? n.slice(2) : null;
}

/** A hunk header's block, or null. @param {string} line @param {string | null} file */
function hunkStart(line, file) {
  const m = HUNK.exec(line);
  return m && file ? { path: file, first: Number(m[1]), lines: /** @type {string[]} */ ([]) } : null;
}

/** [line (1-based), category, length] for each finding in text. @param {string} text @param {Set<string>} cats */
function located(text, cats) {
  const o = core.offsets(text);
  return fixedSpans(text, cats).map(([s, e, cat]) => {
    const unit = o.toUnit(s);
    let line = 1;
    for (let i = text.indexOf('\n'); i >= 0 && i < unit; i = text.indexOf('\n', i + 1)) line++;
    return /** @type {[number, string, number]} */ ([line, cat, e - s]);
  }).sort((a, b) => a[0] - b[0] || core.CATEGORY_ORDER.indexOf(a[1]) - core.CATEGORY_ORDER.indexOf(b[1]));
}

/**
 * The findings in what one push would send: every commit reachable from its revisions and from no
 * remote-tracking ref, its message and the lines it adds (a merge's message only, as the outbound scan).
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number, limit: number, cats: Set<string> }} ctx
 * @param {string} dir @param {string | null} gitDir @param {string[]} revs
 * @returns {Array<[string, string, number]>} [where, category, length]
 */
export function outgoingFindings(ctx, dir, gitDir, revs) {
  if (!fs.existsSync(dir)) return []; // git -C <missing> push fails by itself and sends nothing
  const [inRepo] = git(ctx, dir, gitDir, ['rev-parse', '--git-dir']);
  if (inRepo) return []; // not a repository: git push itself fails, and sends nothing
  const wanted = resolvedRevisions(ctx, dir, gitDir, revs);
  if (!wanted.length) return []; // nothing that resolves: an empty repository, or a refspec git push refuses
  const [c2, log] = git(ctx, dir, gitDir, ['log', '--reverse', '--format=%x00%H %h %P%n%B%x00', '-p', '-U0', '--no-color',
    '--no-ext-diff', '--no-textconv', '--no-renames', '--diff-merges=off', ...wanted, '--not', '--remotes', '--']);
  if (c2) throw new core.PyError('GitLogError');
  if (Buffer.byteLength(log, 'utf8') > ctx.limit * 4) throw new core.PyError('TooLargeToCheck');
  /** @type {Array<[string, string, number]>} */
  const found = [];
  const parts = log.split('\0');
  for (let k = 1; k + 1 < parts.length; k += 2) found.push(...commitFindings(ctx, parts[k], parts[k + 1] || ''));
  return found;
}

/**
 * The revisions as git rev-list reads them: an option kept, a name resolved to its commit, a name that does
 * not resolve left out.
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number }} ctx @param {string} dir @param {string | null} gitDir @param {string[]} revs
 */
function resolvedRevisions(ctx, dir, gitDir, revs) {
  /** @type {string[]} */
  const wanted = [];
  for (const r of revs) {
    if (r.startsWith('--')) {
      wanted.push(r);
      continue;
    }
    const [code, out] = git(ctx, dir, gitDir, ['rev-parse', '--verify', '--quiet', '--end-of-options', r + '^{commit}']);
    if (!code && OBJECT_ID.test(core.strip(out))) wanted.push(core.strip(out));
  }
  return wanted;
}

/**
 * One commit's findings: its message (head line '<full> <short> <parents>', then the body), and the lines
 * its patch adds.
 * @param {{ limit: number, cats: Set<string> }} ctx @param {string} record @param {string} patch
 * @returns {Array<[string, string, number]>}
 */
function commitFindings(ctx, record, patch) {
  const nl = record.indexOf('\n');
  const short = (nl < 0 ? record : record.slice(0, nl)).split(' ')[1] || '';
  const message = nl < 0 ? '' : record.slice(nl + 1);
  /** @type {Array<[string, string, number]>} */
  const found = located(withoutAttributionTrailer(message), ctx.cats).map(([, cat, len]) => [short + ':message', cat, len]);
  for (const [file, first, text] of addedBlocks(patch)) {
    if (text === null) continue; // binary: a text pattern cannot read it (the outbound scan names it SKIPPED)
    if (Buffer.byteLength(text, 'utf8') > ctx.limit) throw new core.PyError('TooLargeToCheck');
    for (const [line, cat, len] of located(text, ctx.cats)) found.push([short + ':' + file + ':' + (first + line - 1), cat, len]);
  }
  return found;
}

/** The first git on PATH, by absolute path (src/lib/onpath.js's rule, kept here so the script stays self-contained). @param {Record<string, string | undefined>} env */
export function gitOnPath(env) {
  const win = process.platform === 'win32';
  const exts = win ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean) : [''];
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue;
    for (const ext of exts) {
      const p = path.join(dir, 'git' + ext.toLowerCase());
      try {
        if (fs.statSync(p).isFile()) {
          if (!win) fs.accessSync(p, fs.constants.X_OK);
          return p;
        }
      } catch {
        // not here
      }
    }
  }
  return null;
}

/**
 * A --body-file's bytes. It is opened without blocking (a FIFO would otherwise wait for a writer), and
 * anything but a regular file (a FIFO, a device, a directory) or a file over limit bytes is refused before
 * a byte is read, so the check blocks the call instead of hanging or reading without end.
 * @param {string} file @param {number} limit
 */
export function readBodyFile(file, limit) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) throw new core.PyError('NotARegularFile');
    if (st.size > limit) throw new core.PyError('TooLargeToCheck');
    const buf = Buffer.alloc(st.size);
    let off = 0;
    while (off < st.size) {
      const n = fs.readSync(fd, buf, off, st.size - off, off);
      if (n === 0) break;
      off += n;
    }
    return buf.subarray(0, off);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * What the pre-tool hook writes for one payload. Every harness: exit 0 and nothing to pass; exit 2 and the
 * message on stderr to block.
 * @param {Record<string, string>} conf @param {Buffer} raw @param {Record<string, string | undefined>} env
 * @param {number} [deadlineAt] the epoch millisecond by which git must have answered
 * @returns {{ stdout: string, stderr: string, code: number }}
 */
export function preToolCheck(conf, raw, env, deadlineAt = Date.now() + DEADLINE_MS) {
  const pass = { stdout: '', stderr: '', code: 0 };
  /** @param {string} msg */
  const block = (msg) => ({ stdout: '', stderr: msg + '\n', code: 2 });
  let payload;
  try {
    payload = payloadOf(raw);
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
  const input = payload.tool_input;
  const rawCmd = input && typeof input === 'object' ? /** @type {Record<string, unknown>} */ (input).command : undefined;
  const command = typeof rawCmd === 'string' ? rawCmd : Array.isArray(rawCmd) && rawCmd.every((w) => typeof w === 'string') ? rawCmd.join(' ') : null;
  if (command === null) return pass; // not a shell command: nothing to check
  const cwd = typeof payload.cwd === 'string' && path.isAbsolute(payload.cwd) ? payload.cwd : process.cwd();
  let parsed;
  let acts;
  try {
    parsed = parsedActionsOf(command, cwd);
    acts = actionsOf(command, cwd, parsed);
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
  const split = commitAndPush(command, parsed);
  // #759: the acts above are only quoted when every command of the call is inert. Codex's argv form is
  // joined text here, not a shell text, so it is never read this way.
  if ((split || acts.length) && typeof rawCmd === 'string' && quotesOnly(command)) return pass;
  // Refused before any git read (#725): the commit this call would create cannot be checked yet.
  if (split) return block(notice(conf, 'notice_outbound_split'));
  if (!acts.length) return pass;
  try {
    const cats = blocked(conf);
    const limit = core.pyInt(conf.max_bytes);
    /** @type {Array<[string, string, number]>} */
    const found = located(withoutCommandAttribution(command), cats).map(([line, cat, len]) => /** @type {[string, string, number]} */ (['command:' + line, cat, len]));
    const g = gitOnPath(env);
    if (!g) throw new core.PyError('GitNotFound');
    const ctx = { git: g, env, limit, cats, deadlineAt };
    const seen = new Set();
    for (const a of acts) {
      if (a.kind === 'pr') {
        for (const f of bodyFiles(a.args, a.dir)) {
          const data = readBodyFile(f, limit);
          for (const [line, cat, len] of located(new TextDecoder('utf-8').decode(data), cats)) found.push([f + ':' + line, cat, len]);
        }
      }
      const gitDir = a.kind === 'push' ? a.gitDir : null;
      const revs = a.kind === 'push' ? pushRevisions(a.args) : ['HEAD']; // gh pr create may push the branch
      const key = a.dir + '\0' + gitDir + '\0' + revs.join('\0');
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(...outgoingFindings(ctx, a.dir, gitDir, revs));
    }
    if (!found.length) return pass;
    const names = core.CATEGORY_ORDER.filter((c) => found.some((f) => f[1] === c));
    return block([notice(conf, 'notice_outbound_blocked', { categories: names.join(', ') }),
      ...found.map(([where, cat, len]) => '  ' + where + ': ' + cat + ', ' + len + ' chars'),
      notice(conf, 'notice_outbound_fix')].join('\n'));
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
}

// --------------------------------------------------------------------------------------- the CLI

/** Read stdin up to max bytes (or its end). @param {NodeJS.ReadableStream} stdin @param {number} max @returns {Promise<Buffer>} */
function readUpTo(stdin, max) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let n = 0;
    const done = () => {
      stdin.removeAllListeners('data');
      if (typeof (/** @type {any} */ (stdin).pause) === 'function') stdin.pause();
      resolve(Buffer.concat(chunks).subarray(0, max));
    };
    stdin.on('data', (/** @type {Buffer} */ c) => {
      chunks.push(c);
      n += c.length;
      if (n >= max) done();
    });
    stdin.on('end', done);
    stdin.on('error', reject);
  });
}

/**
 * The CLI. argv: the words after the script.
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ stdin?: NodeJS.ReadableStream, deadlineMs?: number }} [io]
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export async function run(argv, env, io = {}) {
  const [mode, ...rest] = argv;
  /** @type {string | null} */
  let config = null;
  /** @type {string | null} */
  let harness = null;
  while (rest.length) {
    const flag = /** @type {string} */ (rest.shift());
    if (flag === '--config' && rest.length) config = /** @type {string} */ (rest.shift());
    else if (flag === '--harness' && rest.length) harness = /** @type {string} */ (rest.shift());
    else return { stdout: '', stderr: 'pattern-check: unknown or incomplete argument: ' + flag + '\n', code: 2 };
  }
  if (!MODES.includes(mode) || !harness || !HARNESSES.includes(harness)) {
    return { stdout: '', stderr: 'usage: pattern-check.js prompt|pre-tool --harness claude|codex|kiro [--config FILE]\n', code: 2 };
  }
  const h = harness;
  /** @param {string} error */
  const failed = (error) => {
    if (mode === 'pre-tool') return { stdout: '', stderr: core.pyFormat(NOTICES.notice_outbound_error, { error }) + '\n', code: 2 };
    const msg = core.pyFormat(NOTICES.notice_error, { error });
    return h === 'kiro' ? { stdout: '', stderr: msg + '\n', code: 0 } : { stdout: asciiJson({ systemMessage: msg }) + '\n', stderr: '', code: 0 };
  };
  let conf;
  try {
    conf = loadConfig(config, env);
  } catch (e) {
    return failed(errorClass(e));
  }
  const c = conf;
  const ms = io.deadlineMs ?? deadlineOf(env);
  const deadlineAt = Date.now() + ms;
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(failed('TimeoutError')), ms);
  });
  const work = (async () => {
    let raw;
    try {
      raw = await readUpTo(io.stdin || process.stdin, core.pyInt(c.max_bytes) * 6 + 65536 + 1);
    } catch (e) {
      return failed(errorClass(e));
    }
    if (mode === 'prompt') return promptCheck(c, h, raw, termsOf(env.MHW_BLOCK_TERMS));
    const r = preToolCheck(c, raw, env, deadlineAt);
    // Synchronous work past the deadline (the core's patterns on a long text) cannot be interrupted; an
    // answer that comes in late is not trusted as a pass.
    return r.code === 0 && Date.now() > deadlineAt ? failed('TimeoutError') : r;
  })();
  try {
    return /** @type {{ stdout: string, stderr: string, code: number }} */ (await Promise.race([work, deadline]));
  } finally {
    clearTimeout(timer);
  }
}

// Run directly: exit as soon as the answer is written, even if stdin stays open.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  run(process.argv.slice(2), process.env).then((r) => {
    if (r.stdout) fs.writeSync(1, r.stdout);
    if (r.stderr) fs.writeSync(2, r.stderr);
    process.exit(r.code);
  }, () => process.exit(process.argv[2] === 'pre-tool' ? 2 : 0));
}
