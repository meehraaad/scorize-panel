# Git flow (every AI agent and every person)

The same file is in both repos: **lang** (Django, production branch `master`) and **scorize-panel**
(React, production branch `main`). Below, "prod" means `master` in lang and `main` in the panel.
The `branch-rules` CI check enforces the naming and target rules on every pull request.

## Branches

| Branch                   | What it is                                               | Who writes to it                                 |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------------ |
| prod (`master` / `main`) | Production                                               | Only release PRs from `test`, and `hotfix/*` PRs |
| `test`                   | Integration, deployed to build.scorize.com on every push | Only PRs from work branches                      |
| `<type>/<area>-<slug>`   | One piece of work, short-lived                           | You                                              |

Nothing else lives long. A work branch is deleted as soon as it is merged.

## Naming a branch

```
<type>/<area>-<slug>        regex: ^(feat|fix|perf|refactor|docs|chore|test|hotfix)/[a-z0-9]+(-[a-z0-9]+)*$
```

- `type` uses the Conventional Commits words: `feat`, `fix`, `perf`, `refactor`, `docs`, `chore`,
  `test`, `hotfix`.
- `area` is the app or panel the work is about: `finance-`, `sales-`, `hr-`, `apply-`, `ai-`, …
- The slug is lowercase kebab-case, a few words, with no dates, ticket ids or agent names.
- Good: `feat/finance-sms-setup`, `fix/sales-report-contract-count`, `perf/hr-pay-queries`.
- Not allowed: `codex/…`, `feature/…`, `merge/…`, `claude/<slug>` made locally, `my-branch`, or capital letters.
- **Which agent did the work is not part of the branch name.** It goes in the commit trailer
  (`Co-Authored-By: …`) and in the PR body (`Agent: Claude Code | Codex | Claude cloud`).
- **Claude cloud sessions** (claude.ai/code) push to the `claude/*` branch they were given, because they
  can't push anywhere else. Keep that branch, but follow every other rule here. The title check skips `claude/*` PRs, but a Conventional Commit title is still preferred.
- **Work that spans both repos** uses the **same branch name** in lang and the panel, and each PR links
  to the other.

## Lifecycle

```bash
# 1. Start: always from the latest test, never from another work branch
git fetch origin
git switch -c feat/finance-sms-setup origin/test --no-track

# 2. Work: Conventional Commit messages (feat(finance): …, fix(sales): …)

# 3. Keep the branch current: merge test into it (no rebase, no force-push after you have pushed)
git fetch origin && git merge origin/test

# 4. Open the PR, always into test
git push -u origin HEAD
gh pr create --base test --title "feat(finance): bank SMS setup per account" --body "…"

# 5. Merge once CI is green: a merge commit, then delete the branch
gh pr merge <n> --merge --delete-branch
git switch test && git pull && git branch -d feat/finance-sms-setup
```

- **PR title:** Conventional Commits, e.g. `feat(finance): …` or `fix(sales): …`. The check enforces it.
- **PR body:** what changed and why, which agent did it, and any deploy notes (flags, migrations, the
  server's `makemigrations`, indexes). Link the other repo's PR if there is one.
- **Merge method:** always a **merge commit**, never squash and never rebase.
- **When to merge:** only when CI is green.
  - Panel: `check` and `branch-rules`.
  - lang: `branch-rules`, plus a full `pytest` run compared with a baseline from `origin/test`.
    lang has no test CI yet, so state the result in the PR.
  - Agents still merge only when the user has asked them to.
- **One branch per piece of work.** Several small asks can share one branch and one PR.

## Releases (test → prod)

- A release is a PR from `test` into prod (`master` / `main`), merged with a merge commit.
- It happens **only when the owner says go**. Agents never open or merge a release on their own.
- The deploy notes collected from the merged PRs go in the release PR.

## Hotfixes

When production is broken and `test` can't ship yet:

1. `git switch -c hotfix/<area>-<slug> origin/master` (lang), or from `origin/main` (panel).
2. Open a PR into prod. Once it is green and the owner says OK, merge it.
3. Immediately open a second PR from the **same branch** into `test`, so the fix never goes missing.

## Never

- A PR from a work branch into prod (only `test`, `hotfix/*` and `dependabot/*` may target prod).
- A PR into another work branch (stacked branches). If work depends on an unmerged branch, wait for it to
  reach `test`, or do both in one branch.
- Pushing directly to `test`, `master` or `main`, or force-pushing them.
- Rebasing or force-pushing a branch someone else may have pulled.
- Leaving a merged branch behind.

## Dependabot

Dependabot opens its PRs from `dependabot/*` into prod, and the check lets them through. Merge them only
with green CI, then merge prod back into `test`.

## Owner steps (need admin on the repo)

The agents' GitHub account isn't admin on either repo, so the repo owner sets these:

```bash
# Both repos: delete a branch automatically when its PR is merged
gh api -X PATCH repos/shamrad/lang -f delete_branch_on_merge=true
gh api -X PATCH repos/meehraaad/scorize-panel -f delete_branch_on_merge=true

# Panel (public repo): protect test and main. CI must pass, no force-push, no deletion
for b in test main; do
  gh api -X PUT repos/meehraaad/scorize-panel/branches/$b/protection --input - <<'JSON'
{"required_status_checks":{"strict":false,"contexts":["check","branch-rules"]},
 "enforce_admins":false,"required_pull_request_reviews":null,"restrictions":null,
 "allow_force_pushes":false,"allow_deletions":false}
JSON
done
```

lang is a private repo on GitHub's free organisation plan, which has no branch protection or rulesets
(the API answers 403, "Upgrade to GitHub Pro"). Until it moves to GitHub Team, only the `branch-rules`
check and these rules protect lang's `test` and `master`.
