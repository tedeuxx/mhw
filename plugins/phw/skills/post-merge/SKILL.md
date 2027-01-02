---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/post-merge/SKILL.md; plugin phw; do not edit, re-run the installer
name: "post-merge"
description: "Prove and finish a merge on GitHub: the tests on the merged head, the published release, the slice's worktree, branch and Issues, and the record of a merge the owner made with no verdict. Use before you merge, then right after, whoever merged. Not for whether or how to merge (see github)."
user-invocable: false
metadata:
  purpose: "finish every merge the same way, so that nothing is reported delivered before its tests and its release are proved, only the Issues it delivered are closed, and no unmerged work is deleted"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

Finish a merge that has already happened. Whether a pull request may merge, who merges it, the holds and the verdicts
are in `github`, *Merge authority*: nothing here clears a merge. Have this
skill loaded before you merge: a merge without it leaves no proof and no closing steps.

Every step is an instruction: nothing mechanical runs it. Do them in this order:

1. The proof on the merged head, for every merge.
2. When the owner merged a pull request himself: *When the owner merged it himself*.
3. For a slice: *A slice*. For the release candidate, or any merge that releases: *A release*.

## The proof on the merged head

**Whoever merged: `delivery-ci` succeeded on the merged head.** A merge can land before the tests finish, so read their
conclusion on the pull request's `headRefOid`, after the merge, and do not report the merge delivered until it is
`success`. In a local session: `gh pr checks N --repo OWNER/REPO --json name,state,startedAt`, where the newest
`delivery-ci` says `SUCCESS`. In a cloud session:

```
gh api 'repos/OWNER/REPO/commits/HEAD_SHA/check-runs?check_name=delivery-ci' --jq '.check_runs|max_by(.started_at)|.status + " " + (.conclusion // "none")'
```

- **Still running**: wait and read again.
- **Anything else**: the failure path, which is a revert of the merge or a forward fix in a new slice. Where the merge published to
  production, `github`, *A merge that publishes to production*, says which one waits for the owner.
- The proof cites the merge commit, not `merged_by`: agents act through the owner's account, so that field does not say
  who merged.

## When the owner merged it himself

**In a local session, read each field of a pull request below with `gh pr view N --repo OWNER/REPO --json <fields>`**: `state`,
`mergeCommit`, `mergedAt`, `mergedBy`, `headRefName`, `headRefOid`, `baseRefName`, `url`. The `gh api` forms are for a cloud session.

The proof also cites the merge commit and `merged_at`
(`gh api repos/OWNER/REPO/pulls/N --jq '[.merge_commit_sha, .merged_at, .head.sha] | @tsv'`), and:

- **the URL of the newest `quality-assurance` verdict at the merged head, when it is `APPROVE-PENDING-HUMAN`**: his merge
  discharged the hold, and that verdict's `closes:` line is the one *Close the Issues* reads;
- **the URL of that verdict, when it is `APPROVE-AND-MERGE`**: the gate had cleared the merge, a second refused one
  included (`github`, *The act to ask of him*), and its `closes:` line is the one read;
- **otherwise the URL of the post-merge record** below: the merge discharged nothing.

**The post-merge record.** `quality-assurance` posts it once per merge, then judges the merged diff against the
same written criteria as a verdict would. It never clears and never withdraws a verdict:

```
<!-- post-merge-record: quality-assurance -->
pr: <the pull request's full URL>
merge_commit_sha: <the full 40-character merge commit>
merged_at: <the merged_at timestamp the forge reports>
merged_by: <the merged_by login the forge reports — it does NOT attribute the merge>
newest-verdict: <the URL of the newest gate verdict at the merged head and its literal, or none>
merged-head: <the full 40-character head that was merged>
delivery-ci: <the conclusion of delivery-ci on the merged head: success, failure, or still running>
finding: none   ← or each unmet criterion, with evidence; a finding goes to the failure path
closes: <every Issue number this PR delivers — only when finding is none; omit the line otherwise>

…then the per-criterion table.
```

Read its fields with `gh api repos/OWNER/REPO/pulls/N --jq '[.html_url, .merge_commit_sha, .merged_at, .merged_by.login, .head.sha] | @tsv'`,
and `delivery-ci` as above. **A finding is not a re-verdict**, because the merge happened: name it to the owner. With a
finding the record carries no `closes:` line, so no Issue closes.

## A slice

`gh api repos/OWNER/REPO/pulls/N -X GET --jq '[.merged, .merge_commit_sha, .head.ref, .head.sha, .base.ref] | @tsv'` shows `true` and a merge
commit, and the proof above holds. Where the project has an integration branch, a slice creates no tag and no release.
Report the merged pull request, then do both parts below.

### Remove the worktree and the local branch

The worktree is the entry of `git worktree list --porcelain`, in this repository, whose `branch refs/heads/...` line names
the pull request's `head.ref`; never the main checkout, and nothing when no entry names it. Run `git fetch origin`
first, so that `origin/BASE`, the branch the slice merged into, holds the merge. Remove it only when all four hold:

1. **the merged head is the local head**: `git -C WORKTREE rev-parse HEAD` equals the pull request's `head.sha`;
2. **nothing would be lost**: `git -C WORKTREE status --porcelain --ignored --untracked-files=normal` prints no line but
   `!!` entries, and every `!!` entry is regenerable (`node_modules/`, `__pycache__/`, `.DS_Store`),
   matched on the entry's last path segment, so `app/node_modules/` is regenerable.
   Any other `!!` path keeps the worktree; report the paths. Use the command as written: a plain `--porcelain` hides
   ignored files such as `.env` or `auth.json`, a `status.showUntrackedFiles=no` setting hides untracked ones too, and
   an unforced `git worktree remove` deletes what is hidden;
3. **the branch is merged**: `git merge-base --is-ancestor BRANCH origin/BASE` exits 0;
4. **no edit is hidden from status**: `git -C WORKTREE ls-files -v` prints no line starting with `S` or a lowercase letter.
   A file flagged skip-worktree (`S`) or assume-unchanged (lowercase) can be edited without `status` showing it. Any such
   line keeps the worktree; report it.

Then, from the main checkout, `git worktree remove WORKTREE` and `git branch -d BRANCH`. Never `--force` and never `-D`:
the deny floor catches only some spellings of them. `git branch -d` may still refuse when the main checkout's `HEAD` does
not contain the branch: condition 3 already proved the merge, so report the refusal and keep the branch. If any condition
fails or git refuses, keep the worktree and the branch and report which one and why. **The remote branch is not touched**:
no `git push --delete`, no branch deletion on the forge.

### Close the Issues

**Only on a merge into the integration branch, when the project declares one.** GitHub runs a closing keyword only on a
merge into the default branch, so this merge closes nothing by itself.

1. **The Issues are exactly the `closes:` line of the `APPROVE-AND-MERGE` verdict at the merged head**, the verdict whose
   `head:` line equals the `head.sha` the merge was pinned to. A verdict that carries to it
   counts too (`github`, *When only the base moved*: its command reads a merged pull request). **When the owner merged a held slice himself**, read it
   from the newest `APPROVE-PENDING-HUMAN` verdict at the merged head instead, or from the post-merge record. With no
   `closes:` line, close nothing and report that. Never widen the set from the PR body: a `Refs #N` there may name an
   Issue the pull request does not deliver.
2. **You may cross-check it** with the selector in `github`, *The reads and posts of the merge rules*. An Issue the
   selector returns and `closes:` does not name stays open: comment on it that this pull request
   referenced it but it is not declared delivered on the gate's `closes:` line.
3. **The merge commit is the one this merge made**: `merge_commit_sha` from the read above.
4. **For each Issue on the `closes:` line that is still open**, post the closing comment below, then close it as completed:
   `gh api repos/OWNER/REPO/issues/ISSUE/comments -X POST -F body=@"<scratchpad>/closing-comment.md"`
   `gh api repos/OWNER/REPO/issues/ISSUE -X PATCH -f state=closed -f state_reason=completed`

**The closing comment says what the Issue delivered, to a person who did not follow it.** The session that closes the Issue writes it, after its own
usage event (`worklog`) and before the close. Take each fact from the verdict, the events and the diff, never from memory, and write in the tracker's
language, in plain words, all six parts in this order:

```
<!-- closing-comment:v1 -->
**Problem:** <what was wrong or missing, and for whom>
**What was done:** <the change>; <in version X, or "not in a release when this Issue closed">
**What the owner gains:** <what is different from now on, or "no user will notice">
**What is missing or not proven:** <each thing, or "nothing known">
**Usage:** <the Issue's tokens, split by agent where its events hold it, or "not recorded">
**Evidence:** <the thing itself>

Delivered into INTEGRATION_BRANCH by #N, merge commit MERGE_SHA.
```

- **Evidence is the thing itself, readable without opening a link**: a short excerpt of the configuration or code before and after, with the link to
  the file at its commit, or the direct result of using it, such as the figure recorded. A link to a comment or to an Issue's discussion is not evidence.
- **An Issue that stays open after the merge gets no closing comment** until it closes. One closed for another reason gets one line with that reason.
- It is public: what `worklog` refuses in a posted field stays out of it too. Nothing checks its parts, and nothing notices a missing one.

**Never run this on a merge into the trunk, and do not count on that merge to close a slice's Issue.** A release
candidate's body carries no closing keyword, and commits use `Refs #N` by convention. A stray closing keyword in a commit
message still closes its Issue when the release candidate merges, so this step is the close a slice relies on, not the
only possible one.

## A release

Do not announce a release until all of these hold:

1. the pull request is `MERGED` with a merge commit;
2. the newest run of the release workflow for that change succeeded (in phw's own repository, `version-main.yml`, which
   runs for the pull request's head:
   `gh run list --workflow version-main.yml --repo OWNER/REPO --json headSha,event,conclusion,databaseId`);
3. the latest release is published, neither draft nor prerelease, and its numeric SemVer tag is newer than the version
   before the merge (`gh release view --repo OWNER/REPO --json tagName,isDraft,isPrerelease,publishedAt,url`);
4. that tag contains the merge commit (`git fetch --tags origin`, then `git merge-base --is-ancestor MERGE_COMMIT TAG`);
5. `delivery-ci` succeeded on the merged head, whoever merged.

Where the project deploys, also check that the tip's run finished its deploy (`versioning`, rule 6).

**If publishing failed after a tag was pushed**, inspect the tag and the failed step, and load `versioning` before any
re-run. When the project follows its standard, re-run the same run: it keeps the existing tag and creates the missing
release. When the project has not moved to it, a second run can bump twice: follow that skill's paragraph on such a
project first.
