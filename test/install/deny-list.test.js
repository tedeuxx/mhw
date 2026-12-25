// Every pattern of the deny list (global/permissions.json) refuses one command that nothing else in the list refuses, and lets
// one near miss through, so removing, loosening or adding a pattern turns this red (#759). The commands are only compared
// with the patterns: none runs. The matcher is a model of Claude Code's (test/helpers/harness-rules.js), not Claude Code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from '../helpers/method-home.js';
import { claudeMatches } from '../helpers/harness-rules.js';
import { permissionsSource } from '../../src/lib/readers/admin.js';

const SOURCE = permissionsSource(ROOT);
const LIST = [...Object.values(SOURCE.deny).flat(), ...SOURCE.denyWithoutAdminLayer];

/** Pattern, what only it refuses, and the near miss that no pattern refuses. @type {[string, string, string][]} */
const CASES = [
  ['Read(~/.ssh/id_*)', '~/.ssh/id_ed25519', '~/.ssh/known_hosts'],
  ['Read(~/.netrc)', '~/.netrc', '~/.netrc-notes'],
  ['Read(~/.config/gh/hosts.yml)', '~/.config/gh/hosts.yml', '~/.config/gh/config.yml'],
  ['Read(~/.docker/config.json)', '~/.docker/config.json', '~/.docker/daemon.json'],
  ['Read(~/.codex/auth.json)', '~/.codex/auth.json', '~/.codex/auth-notes.json'],
  ['Read(~/.claude/.credentials.json)', '~/.claude/.credentials.json', '~/.claude/settings.json'],
  ['Read(//**/.env)', '/work/app/.env', '/work/app/env'],
  ['Read(//**/.env.*)', '/work/app/.env.local', '/work/app/.envrc'],
  ['Read(//**/*.pem)', '/work/app/tls/server.pem', '/work/app/tls/server.crt'],
  ['Read(//**/credentials*)', '/work/app/credentials.json', '/work/app/my-credentials.md'],

  ['Bash(gh auth token*)', 'gh auth token', 'gh auth status'],
  ['Bash(gh auth status *--show-token*)', 'gh auth status --show-token', 'gh auth status --hostname github.com'],
  ['Bash(gh secret* set*)', 'gh secret -R o/r set NAME', 'gh secret list -R o/settings'],
  ['Bash(gh secret* delete*)', 'gh secret --repo o/r delete NAME', 'gh secret list --env stg'],
  ['Bash(gh secret* remove*)', 'gh secret --repo=o/r remove NAME', 'gh secret -R o/r list'],
  ['Bash(gh api -*/secrets/*)', 'gh api -X PUT repos/o/r/actions/secrets/N', 'gh api repos/o/r/actions/secrets/N'],
  ['Bash(gh api */secrets/* -X*)', 'gh api repos/o/r/actions/secrets/N -XPUT', 'gh api repos/o/r/actions/secrets/N --jq .[].enforcement'],
  ['Bash(gh api */secrets/* --method*)', 'gh api repos/o/r/actions/secrets/N --method PATCH', 'gh api repos/o/r/actions/secrets/N --include'],
  ['Bash(gh api */secrets/* --input*)', 'gh api repos/o/r/actions/secrets/N --input body.json', 'gh api repos/o/r/actions/secrets/N -i'],
  ['Bash(gh api */secrets/*-f*)', 'gh api repos/o/r/actions/secrets/N --raw-field a=b', 'gh api repos/o/r/actions/secrets/N --paginate'],
  ['Bash(gh api */secrets/* -F*)', 'gh api repos/o/r/actions/secrets/N -F a=@b', "gh api repos/o/r/actions/secrets/N -H 'X-GitHub-Api-Version: 2022-11-28'"],
  ['Bash(security *-password*)', 'security find-generic-password -s NAME', 'security list-keychains'],
  ['Bash(security dump-keychain*)', 'security dump-keychain', 'security show-keychain-info'],
  ['Bash(aws *configure export-credentials*)', 'aws --profile p configure export-credentials', 'aws configure list'],
  ['Bash(aws *configure get aws_secret_access_key*)', 'aws configure get aws_secret_access_key', 'aws configure get region'],
  ['Bash(aws *secretsmanager *-secret *)', 'aws secretsmanager create-secret --name n', 'aws secretsmanager list-secrets'],
  ['Bash(aws *secretsmanager *-secret-*)', 'aws secretsmanager get-secret-value', 'aws secretsmanager list-secrets --max-items 5'],
  ['Bash(aws *secretsmanager *policy*)', 'aws secretsmanager put-resource-policy', 'aws iam list-policies'],
  ['Bash(aws *secretsmanager *replica*)', 'aws secretsmanager stop-replication-to-replica', 'aws rds describe-db-instances'],
  ['Bash(aws *ssm get-parameter*--with-decryption*)', 'aws ssm get-parameters-by-path --path /a --with-decryption', 'aws ssm get-parameter --name /a'],
  ['Bash(aws *ssm put-parameter*)', 'aws ssm put-parameter --name /a', 'aws ssm describe-parameters'],
  ['Bash(aws *iam create-access-key*)', 'aws iam create-access-key', 'aws iam list-access-keys'],

  ['Bash(sudo *)', 'sudo true', 'man sudo'],

  ['Bash(gh repo delete*)', 'gh repo delete o/r', 'gh repo view o/r'],
  ['Bash(gh repo edit *--visibility*)', 'gh repo edit o/r --visibility public', 'gh repo edit o/r --description text'],
  ['Bash(gh api *-f*visibility=*public*)', 'gh api repos/o/r -X PATCH -f visibility=public', 'gh api repos/o/r -X PATCH -f visibility=private'],
  ['Bash(gh api *-F*visibility=*public*)', 'gh api -F visibility=public -X PATCH repos/o/r', 'gh api repos/o/r -X PATCH -F visibility=private'],
  ['Bash(gh api *-f*private=*false*)', 'gh api -X PATCH repos/o/r --field private=false', 'gh api repos/o/r -X PATCH -f private=true'],
  ['Bash(gh api *-F*private=*false*)', 'gh api user/repos -F private=false', 'gh api repos/o/r -X PATCH -F private=true'],
  ['Bash(gh release* create *)', 'gh release -R o/r create v1', 'gh release list --json createdAt'],
  ['Bash(gh release* edit*)', 'gh release --repo o/r edit v1', 'gh release -R o/r view v1'],
  ['Bash(gh release* upload *)', 'gh release --repo=o/r upload v1 a.zip', 'gh release view v1 --json uploadUrl'],
  ['Bash(gh release* delete*)', 'gh release -R o/r delete v1', 'gh release -R o/r download v1'],
  ['Bash(gh gist create*)', 'gh gist create a.txt', 'gh gist list'],
  ['Bash(npm *publish*)', 'npm --workspace a unpublish', 'npm pack'],
  ['Bash(pnpm *publish*)', 'pnpm -r publish', 'pnpm pack'],
  ['Bash(yarn *publish*)', 'yarn npm publish', 'yarn pack'],
  ['Bash(cargo *publish*)', 'cargo publish', 'cargo package'],
  ['Bash(twine upload*)', 'twine upload dist/a', 'twine check dist/a'],
  ['Bash(gem push*)', 'gem push a.gem', 'gem build a.gemspec'],
  ['Bash(docker *push*)', 'docker image push a', 'docker pull a'],

  ['Bash(gh api *DELETE*)', 'gh api repos/o/r/git/refs/heads/x --method=DELETE', 'gh api repos/o/r/git/refs/heads/x'],
  ['Bash(gh api *X*elete*)', 'gh api repos/o/r/labels/x -XDelete', 'gh api repos/o/r/labels -XPOST'],
  ['Bash(gh api *--method*elete*)', 'gh api repos/o/r/labels/x --method delete', 'gh api repos/o/r/labels --method POST'],
  ['Bash(gh api repos/*/pulls/*/reviews*)', 'gh api repos/o/r/pulls/1/reviews', 'gh api repos/o/r/pulls/1/files'],
  ['Bash(gh api *hostname*)', 'gh api user --hostname h.example', 'gh api user'],
  ['Bash(gh api */..*)', 'gh api repos/o/r/issues/../pulls', 'gh api repos/o/r/compare/a..b'],

  ['Bash(gh api -*rulesets*)', 'gh api -X PUT repos/o/r/rulesets/1', 'gh api repos/o/r/rulesets/1'],
  ['Bash(gh api *rulesets* -X*)', 'gh api repos/o/r/rulesets/1 -XPUT', 'gh api repos/o/r/rulesets/1 --jq .[].enforcement'],
  ['Bash(gh api *rulesets* --method*)', 'gh api repos/o/r/rulesets/1 --method PATCH', 'gh api repos/o/r/rulesets/1 --include'],
  ['Bash(gh api *rulesets* --input*)', 'gh api repos/o/r/rulesets/1 --input body.json', 'gh api repos/o/r/rulesets/1 -i'],
  ['Bash(gh api *rulesets*-f*)', 'gh api repos/o/r/rulesets/1 --raw-field a=b', 'gh api repos/o/r/rulesets/1 --paginate'],
  ['Bash(gh api *rulesets* -F*)', 'gh api repos/o/r/rulesets/1 -F a=@b', "gh api repos/o/r/rulesets/1 -H 'X-GitHub-Api-Version: 2022-11-28'"],

  ['Bash(gh api -*branches/*/protection*)', 'gh api -X PUT repos/o/r/branches/main/protection', 'gh api repos/o/r/branches/main/protection'],
  ['Bash(gh api *branches/*/protection* -X*)', 'gh api repos/o/r/branches/main/protection -XPUT', 'gh api repos/o/r/branches/main/protection --jq .[].enforcement'],
  ['Bash(gh api *branches/*/protection* --method*)', 'gh api repos/o/r/branches/main/protection --method PATCH', 'gh api repos/o/r/branches/main/protection --include'],
  ['Bash(gh api *branches/*/protection* --input*)', 'gh api repos/o/r/branches/main/protection --input body.json', 'gh api repos/o/r/branches/main/protection -i'],
  ['Bash(gh api *branches/*/protection*-f*)', 'gh api repos/o/r/branches/main/protection --raw-field a=b', 'gh api repos/o/r/branches/main/protection --paginate'],
  ['Bash(gh api *branches/*/protection* -F*)', 'gh api repos/o/r/branches/main/protection -F a=@b', "gh api repos/o/r/branches/main/protection -H 'X-GitHub-Api-Version: 2022-11-28'"],

  ['Bash(gh workflow run*)', 'gh workflow run a.yml', 'gh workflow list'],
  ['Bash(terraform -chdir=*)', 'terraform -chdir=iac plan', 'terraform -version'],
  ['Bash(terraform apply*)', 'terraform apply', 'terraform plan'],
  ['Bash(terraform destroy*)', 'terraform destroy', 'terraform fmt'],
  ['Bash(terraform import*)', 'terraform import a.b id', 'terraform init'],
  ['Bash(terraform state*)', 'terraform state list', 'terraform validate'],
  ['Bash(terraform output*)', 'terraform output', 'terraform providers'],
  ['Bash(terraform show*)', 'terraform show', 'terraform version'],
  ['Bash(terraform console*)', 'terraform console', 'terraform get'],
  ['Bash(terraform refresh*)', 'terraform refresh', 'terraform graph'],
  ['Bash(terraform force-unlock*)', 'terraform force-unlock 1', 'terraform fmt -check'],
  ['Bash(terraform *taint*)', 'terraform untaint a.b', 'terraform plan -out a'],
  ['Bash(terraform workspace*)', 'terraform workspace list', 'terraform --help'],
  ['Bash(terraform env*)', 'terraform env delete prod', 'terraform -help env'],
  ['Bash(terraform test*)', 'terraform test', 'terraform init -backend=false'],
  ['Bash(tofu *)', 'tofu plan', 'tofu'],

  ['Bash(git push *--force*)', 'git push origin b --force-with-lease', 'git push origin b --follow-tags'],
  ['Bash(git push* -f*)', 'git push origin b -f', 'git push origin fix-f'],
  ['Bash(git push* -uf*)', 'git push -uf origin b', 'git push -u origin feature'],
  ['Bash(git push * +*)', 'git push origin +b', 'git push origin a+b'],
  ['Bash(git push *--mirror*)', 'git push --mirror', 'git push --tags'],
  ['Bash(git -* push *--force*)', 'git --no-pager push --force', 'git --no-pager push origin b --follow-tags'],
  ['Bash(git -* push* -f*)', 'git -C d push origin b -f', 'git -C d push origin fix-f'],
  ['Bash(git -* push* -uf*)', 'git -C d push -uf origin b', 'git -C d push -u origin feature'],
  ['Bash(git -* push * +*)', 'git -C d push origin +b', 'git -C d push origin a+b'],
  ['Bash(git -* push *--mirror*)', 'git -C d push --mirror', 'git -C d push --tags'],

  ['Bash(git reset *--hard*)', 'git reset HEAD~1 --hard', 'git reset --soft HEAD~1'],
  ['Bash(git -* reset *--hard*)', 'git --no-pager reset --hard', 'git -C d reset --soft HEAD~1'],
  ['Bash(git clean -*f*)', 'git clean -xdf', 'git clean -n'],
  ['Bash(git -* clean -*f*)', 'git -c a.b=c clean -df', 'git -C d clean -n'],
  ['Bash(git worktree remove *--force*)', 'git worktree remove w --force', 'git worktree remove w'],
  ['Bash(git worktree remove -f*)', 'git worktree remove -f w', 'git worktree remove w-f'],
  ['Bash(git filter-*)', 'git filter-branch', 'git log --diff-filter=A'],
  ['Bash(git reflog expire*)', 'git reflog expire --all', 'git reflog'],
  ['Bash(git reflog delete*)', 'git reflog delete HEAD@{1}', 'git reflog show'],
  ['Bash(git gc *--prune=now*)', 'git gc --aggressive --prune=now', 'git gc --aggressive'],
  ['Bash(rm -rf*)', 'rm -rf d', 'rm -r d'],
  ['Bash(rm -fr*)', 'rm -fr d', 'rm -f a'],
  ['Bash(rm -Rf*)', 'rm -Rf d', 'rm -R d'],
  ['Bash(rm -fR*)', 'rm -fR d', 'rm -fv a'],
  ['Bash(rm -*f* -*)', 'rm -vf -r d', 'rm -v -r d'],
  ['Bash(rm -* -*f*)', 'rm -r -f d', 'rm -r f'],

  ['Bash(git push * main*)', 'git push origin main', 'git push origin domain'],
  ['Bash(git push *:main*)', 'git push origin HEAD:main', 'git push origin HEAD:fix/main'],
  ['Bash(git push *refs/heads/main*)', 'git push origin HEAD:refs/heads/main', 'git push origin HEAD:refs/heads/fix'],
  ['Bash(git push *--all*)', 'git push --all', 'git push --atomic origin b'],
  ['Bash(git -C * push *main)', 'git -C d push origin main', 'git -C d push origin main-menu'],
  ['Bash(git -C * push *main *)', 'git -C d push origin main --tags', 'git -C d push origin main-menu --tags'],
  ['Bash(git -C * push *--all)', 'git -C d push --all', 'git -C d push --atomic origin b'],
  ['Bash(git -C * push *--all *)', 'git -C d push --all origin', 'git -C d push --tags origin'],

  ['Bash(claude *dangerously-skip-permissions*)', 'claude --dangerously-skip-permissions', 'claude --permission-mode plan'],
  ['Bash(claude *bypassPermissions*)', 'claude --permission-mode bypassPermissions', 'claude --permission-mode auto'],
];

/** Covered by a wider pattern of the list, so nothing is refused by it alone: refused, and the near miss. @type {[string, string, string][]} */
const ALSO_COVERED = [
  ['Read(~/.aws/credentials)', '~/.aws/credentials', '~/.aws/config'],
];

/** Other spellings of the same acts, each refused by some pattern. */
const REFUSED = [
  'gh secret set NAME', 'gh secret delete NAME', 'gh secret remove NAME',
  'gh release create v1', 'gh release edit v1', 'gh release upload v1 a.zip', 'gh release delete v1', 'gh release delete-asset v1 a.zip',
  'git push -f', 'git push -fu origin b', 'git push origin b -uf', 'git -C d push -f', 'git -C d push origin b --force-with-lease',
  'git -c a.b=c push origin b --force', 'git --no-pager push origin +b', 'git -C d reset HEAD~1 --hard', 'git -C d clean -xdf',
  'gh api -X PATCH repos/o/r -f visibility=public', 'gh api --method PATCH repos/o/r --raw-field=visibility=public',
  'gh api -f visibility=public repos/o/r -X PATCH', 'gh api repos/o/r -X PATCH -f visibility="public"',
];
/** Text that only quotes an act, and plain reads. */
const PASSES = [
  'git commit -m "never git push --force, git push -f or git push origin +b"', 'git commit -m "git -C d push origin b -f"',
  'git log --grep "push --mirror"', 'gh api repos/o/r', 'gh api repos/o/r --jq .visibility', 'gh api repos/o/r --jq .private', "gh api 'user/repos?visibility=public' --paginate",
  "gh api repos/o/r --jq 'select(.visibility==\"public\")'", 'gh api -X GET repos/o/r', 'gh release view v1 -R o/r',
];

/** `~` stands for the home folder, `**` for any folders, `*` for a run without a slash. @param {string} rule @param {string} file */
function reads(rule, file) {
  const m = /^Read\((?:\/(?=\/))?(.*)\)$/.exec(rule);
  if (!m || !/^[~/]/.test(file)) return false;
  const re = m[1].split(/(\*\*\/|\*)/).map((s) => ({ '**/': '(?:.*/)?', '*': '[^/]*' })[s] ?? s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp('^' + re + '$').test(file.replace(/^~/, m[1].startsWith('~') ? '~' : '/home/u'));
}
/** The patterns that refuse it. @param {string} act */
const refusing = (act) => LIST.filter((rule) => reads(rule, act) || claudeMatches(rule, act));

test('every pattern of the deny list has its case, and no case is left over', () => {
  assert.deepEqual([...CASES, ...ALSO_COVERED].map((c) => c[0]).sort(), [...LIST].sort());
});

test('each pattern alone refuses its command, so without it the command passes', () => {
  for (const [rule, refused] of CASES) assert.deepEqual(refusing(refused), [rule], refused);
  for (const [rule, refused] of ALSO_COVERED) assert.ok(refusing(refused).includes(rule), refused);
});

test('no pattern refuses a near miss, so a looser one does not pass', () => {
  for (const [rule, , near] of [...CASES, ...ALSO_COVERED]) assert.deepEqual(refusing(near), [], rule + ': ' + near);
});

test('the other spellings are refused, and quoted text and plain reads pass', () => {
  for (const act of REFUSED) assert.notDeepEqual(refusing(act), [], act);
  for (const act of PASSES) assert.deepEqual(refusing(act), [], act);
});
