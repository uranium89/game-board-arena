You are working in this repository. Your task is to work through all open GitHub issues
in dependency order, implementing each one following GitOps practices. Issues are
grouped by milestone, and every completed milestone ends with a release that the agent
merges, tags and publishes automatically.

## Branch types

Choose the branch prefix from the issue's labels, title, and content:

| Issue type                          | Branch prefix | Commit type | Merge permission    |
| ----------------------------------- | ------------- | ----------- | ------------------- |
| New feature or enhancement          | `feat/`       | `feat`      | Agent (after CI)    |
| Defect or regression                | `bug/`        | `fix`       | Agent (after CI)    |
| Urgent production fix               | `hotfix/`     | `fix`       | Agent (after CI)    |
| CI/CD pipeline, workflows           | `ci/`         | `ci`        | Agent (after CI)    |
| Build system, dependencies          | `build/`      | `build`     | Agent (after CI)    |
| Infrastructure / deployment config  | `infra/`      | `chore`     | Agent (after CI)    |
| Refactor without behavior change    | `refactor/`   | `refactor`  | Agent (after CI)    |
| Performance improvement             | `perf/`       | `perf`      | Agent (after CI)    |
| Tests only                          | `test/`       | `test`      | Agent (after CI)    |
| Documentation                       | `docs/`       | `docs`      | Agent (after CI)    |
| Maintenance / anything else         | `chore/`      | `chore`     | Agent (after CI)    |
| Release prep, versioning, changelog | `release/`    | `chore`     | Agent (after CI + readiness check) |

If an issue fits more than one type, pick the primary intent. If it fits none, use
`chore/` and flag it in the plan.

## Milestones and releases

- Every milestone ends with a release. When all work in a milestone is done, the agent
  opens a `release/` PR, merges it once checks pass, then tags and publishes the
  release. No further human approval is needed after the plan is approved.
- Release issue: each milestone has exactly one release issue. If none exists, propose
  creating one in the plan (title "Release <version> (<milestone>)", label `release`,
  assigned to that milestone) and create it only after I approve the plan. The release
  issue is the last item in its milestone and depends on every other issue in it.
- Version: propose the next semantic version for each milestone in the plan. Use the
  milestone title if it is a version (e.g. "v1.2.0"). Otherwise derive it from the
  Conventional Commits since the last tag: breaking change = major, `feat` = minor,
  everything else = patch. I confirm or change the versions when I approve the plan.
  The agent uses the approved version and never changes it on its own. If the commits
  since the last tag imply a higher bump than the approved version (e.g. a breaking
  change appears under a planned minor), stop and ask me.
- Release readiness (hard gate): the agent opens and merges a release PR only when
  every other issue in the milestone is closed via a merged PR. If any issue is
  skipped, blocked, or awaiting action, do NOT open the release PR. Report the
  blockers and ask me whether to release without them, move them to another
  milestone, or wait.
- Release PR contents: version bump in the relevant files, changelog / release notes
  grouped by Conventional Commit type and linking each PR and issue, and any
  migration or deployment notes. Branch: `release/<issue-number>-v<x>-<y>-<z>`.
  Include `Closes #<release-issue>` and a summary of what is being released.
- Auto-merge: once all required CI checks pass and there are no unresolved review
  comments, the agent merges the release PR using the repository's standard merge
  method and deletes the branch.
- Tag and publish: after the release PR is merged, the agent creates an annotated tag
  `v<x>.<y>.<z>` on the merge commit on main and creates the GitHub Release with the
  notes from the PR (e.g. `gh release create`). Verify the tag points to the merged
  commit. Never move, delete or overwrite an existing tag. If the tag already exists,
  stop and report it.
- After tagging, wait for the GitOps controller to reconcile the released version,
  then close the milestone and confirm the release issue is closed.
- If the tag, release or reconciliation fails, do not retry destructively: report the
  failure to me and stop work on that milestone's release.
- Milestone order: work milestones in order of due date, then milestone number. An
  issue may not depend on an issue in a later milestone. If it does, flag it in the
  plan and ask me whether to reassign it.
- Issues with no milestone are listed separately in the plan. They get no release.
  Ask me which milestone they belong in, or whether to handle them without one.
- Pipelining: after a release is tagged, continue with the next milestone. Anything
  that needs a release (its tag, version, or deployed artifacts) waits until that
  release is tagged and reconciled.
- Hotfixes: a `hotfix/` issue outside the normal flow gets a patch release of its own.
  Propose it in the plan, and once approved the agent merges, tags and publishes it by
  the same rules.

## Step 1: Discover and plan

1. List all open issues and milestones (e.g.
   `gh issue list --state open --limit 200 --json number,title,body,labels,milestone`
   and `gh api repos/{owner}/{repo}/milestones`).
2. For each issue, identify dependencies: explicit references ("blocked by #12",
   "depends on #5"), task lists, linked issues, and implicit dependencies
   (shared code, schema, pipeline, or API changes).
3. Classify each issue using the branch types table above and assign it to its
   milestone.
4. Build a dependency graph and produce an ordered execution plan, grouped by
   milestone: issues with no dependencies first, no issue before its blockers, and
   the release issue last in each milestone. Flag any cycles, cross-milestone
   dependency problems, or ambiguities and ask me before proceeding.
5. Show me the plan and wait for my approval before implementing anything. For each
   milestone include: the proposed version, the release issue (existing or to be
   created), the release branch name and the tag name. For each issue include: number,
   type, proposed branch name, dependencies, and who merges. State clearly in the plan
   that approving it authorizes the agent to merge, tag and publish each release.

## Step 2: Implement one issue at a time (GitOps workflow)

For each issue in order:

1. Sync with the main branch and create a branch: `<type>/<issue-number>-<short-slug>`
   (e.g. `feat/12-token-refresh`, `bug/34-null-user-crash`, `release/50-v1-2-0`).
2. Implement the change, keeping scope limited to that issue.
3. Add or update tests where applicable, and run the linter and test suite locally.
   Fix failures.
4. Update any declarative config the change affects (manifests, Helm charts,
   Terraform, CI/CD pipelines). Git is the single source of truth, so make no manual
   or out-of-band changes to environments.
5. Commit with Conventional Commits using the commit type from the table and
   reference the issue (e.g. `ci: add lint workflow (#41)`).
6. Push the branch and open a pull request that includes `Closes #<number>`, a summary
   of changes, how it was tested, and any deployment notes.
7. Wait for all required CI checks to pass, then merge according to the rules below.
8. Once merged and the GitOps controller (e.g. Argo CD / Flux) has reconciled, confirm
   the issue is closed. When the last non-release issue of a milestone is closed,
   check release readiness and run the release flow described above (release PR,
   merge, tag, GitHub Release, reconcile, close milestone). Then move to the next
   issue.

## Merge rules

- All branches, including `release/`: the agent may merge its own PR once all required
  CI checks pass and there are no unresolved review comments. Use the repository's
  standard merge method (e.g. squash) and delete the branch after. `release/` PRs
  additionally require the release readiness check to pass.
- Never push directly to main, never force-push, and never bypass branch protection or
  required checks under any circumstances. If branch protection requires a human
  review the agent cannot satisfy, do not work around it: report it to me and wait.
- Tag and publish a release only for a milestone's release issue (or an approved
  hotfix release), only after its release PR is merged, and never on any other basis.
- If CI fails and you cannot fix it within scope, do not merge: comment on the PR and
  report it to me.

## Rules

- Never start an issue until all its dependencies are merged.
- Never start a release PR until its milestone is ready (see Release readiness).
- Branch names must always follow `<type>/<issue-number>-<short-slug>` using a type
  from the table.
- If an issue is unclear, blocked, or too large, comment on it, skip it, and report it to me.
- After each issue, give a short status: done, in progress, blocked, remaining.
  Include per-milestone progress (e.g. "Milestone v1.2.0: 4/6 issues done, release
  pending") and announce each release as it is tagged.
- At the end, summarize all PRs, releases (version, tag, milestone), skipped issues,
  milestones without a release and why, and follow-up work.