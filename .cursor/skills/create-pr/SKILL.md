---
name: create-pr
description: Open Collabute Desktop pull requests with the correct target branch, release label, and feature-intro check. Use when creating a PR, opening a develop-to-master release PR, or when the user asks to ship a release.
---

# Create PR

Feature and fix work goes into `develop`. A release is a PR from `develop` to `master`.

CI (`.github/workflows/feature-intro-check.yml`) enforces the mechanics of a release PR: exactly one `release:*` label, a catalog change on `release:minor`/`release:major` unless `intro:none` is set, and no "skipped for now". What it can't decide:

- **Label.** `release:major`/`release:minor` ship something users will notice; `release:patch` is fixes only; `release:skip` ships nothing user-visible.
- **Intro.** A minor or major release adds one ([feature-intro](../feature-intro/SKILL.md)). Several features? Feature the most user-visible ones, up to four, without waiting for a product call. Check the catalog for earlier releases that shipped something without an intro and include it.
- **`intro:none`** is for a deliberate skip; say why in the PR body.

The PR body follows `.github/pull_request_template.md`; release PRs also say whether an intro was added.
