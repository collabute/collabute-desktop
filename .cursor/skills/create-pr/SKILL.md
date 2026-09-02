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
2. Decide if this release deserves an in-app feature intro (user-visible capability, not chores/refactors/patches/`release:skip`)
3. If yes, read [../feature-intro/SKILL.md](../feature-intro/SKILL.md) and add the catalog entry + image in this same PR
4. If no, leave the catalog unchanged and say so in the PR body

## PR body

Follow `.github/pull_request_template.md`. For release PRs, also note: intro added / intro skipped + why.
