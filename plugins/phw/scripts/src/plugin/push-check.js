// The plugin's outbound check: src/hooks/pattern-check.js where the hook can read the repository, and the command's own text where
// it cannot. In a claude.ai project thread the agent may run apart from the machine that holds the checkout. The
// installed check would refuse every push there, because it cannot read what the push sends.
// ready-check.js follows it, where the repository declares it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { actionsOf, blocked, fixedSpans, gitOnPath, loadConfig, preToolCheck, quotesOnly, withoutCommandAttribution } from '../hooks/pattern-check.js';
import { categories } from '../lib/clean.js';

/** @param {string} dir */
function isRepository(dir) {
  const git = gitOnPath(process.env);
  return git !== null && fs.existsSync(dir) && spawnSync(git, ['-C', dir, 'rev-parse', '--git-dir'], { stdio: 'ignore', timeout: 5000 }).status === 0;
}

try {
  const raw = fs.readFileSync(0);
  const payload = JSON.parse(raw.toString('utf8'));
  const command = payload?.tool_input?.command;
  const cwd = typeof payload?.cwd === 'string' && path.isAbsolute(payload.cwd) ? payload.cwd : process.cwd();
  const acts = typeof command === 'string' ? actionsOf(command, cwd) : [];
  if (acts.length && !quotesOnly(command)) {
    const conf = loadConfig(null, process.env);
    if (acts.some((a) => isRepository(a.dir))) {
      const r = preToolCheck(conf, raw, process.env);
      fs.writeSync(2, r.stderr);
      process.exitCode = r.code;
    } else {
      const spans = fixedSpans(withoutCommandAttribution(command), blocked(conf));
      if (spans.length) {
        fs.writeSync(2, 'Blocked by phw: this command would send ' + categories(spans).join(', ') + '. It was NOT run. Remove it from the command, then run it again.\n');
        process.exitCode = 2;
      }
    }
  }
  // Only after the check above passed. Loaded here, so that a fault in it never takes that check with it.
  if (!process.exitCode) {
    try {
      const r = (await import('./ready-check.js')).readyCheck(raw, process.env);
      fs.writeSync(1, r.stdout);
      fs.writeSync(2, r.stderr);
      process.exitCode = r.code;
    } catch {
      // It never blocks: the pull request's status holds what this would have said early.
    }
  }
} catch (e) {
  fs.writeSync(2, 'phw could not check this push (' + (e instanceof Error ? e.name : 'Error') + '), so it was NOT run.\n');
  process.exitCode = 2;
}
