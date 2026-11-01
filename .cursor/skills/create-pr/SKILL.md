---
name: create-pr
description: Open Collabute Desktop pull requests with the correct target branch, release label, and feature-intro check. Use when creating a PR, opening a develop-to-master release PR, or when the user asks to ship a release.
---

# Create PR

## Targets

- Feature/fix work → PR into `develop`
- Production ship → PR `develop` → `master` (Release Manager)

Never add a feature intro on a PR into `develop`.

## Release PRs (`develop` → `master`)

1. Add **exactly one** label: `release:major` | `release:minor` | `release:patch` | `release:skip`
2. `release:minor` and `release:major` ship something new, so they **must** add a feature intro in the same PR. Read [../feature-intro/SKILL.md](../feature-intro/SKILL.md) and add the catalog entry and images before asking for review.
   - Several features? Don't stop for a product call: feature the most user-visible ones (up to four) as `numbered-features`, in order of how many people will notice them.
   - Check the catalog for earlier releases that shipped something without an intro, and include it (Flow shipped in #156 with the intro "skipped for now" and was never announced).
   - Never write "skipped for now": the next release won't come back for it.
   - Images generate with the OpenRouter key (zero-data-retention model; see the feature-intro skill). A missing key is a reason to ask for it, not to skip.
3. To skip an intro on a minor/major release on purpose, apply the `intro:none` label and say why in the PR body. The **Feature intro** check fails without either.
4. `release:patch` and `release:skip` don't get intros; leave the catalog unchanged and say so in the PR body.
5. If the release carries the Flow migration (MCP connectors, per-user memory, notifications in gateway, Tasks/Teams/Jira/Slack-sync UI removed), the old task-management and communication services and Memgraph can come down once it's live. Follow [collabute-infra `docs/DECOMMISSION-flow-migration.md`](https://github.com/collabute/collabute-infra/blob/main/docs/DECOMMISSION-flow-migration.md) and check every precondition first. This desktop release becomes the minimum supported version.

## PR body

Follow `.github/pull_request_template.md`. For release PRs, also note: intro added / intro skipped + why.
