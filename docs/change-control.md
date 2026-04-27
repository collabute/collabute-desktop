# System Change Control Procedure

**Owner:** Behrooz Shahabedin (CTO)
**Last reviewed:** 2026-04-25
**Applies to:** `collabute/collabute-desktop` and all production-bearing Collabute repositories.

This document defines how source code changes are reviewed, approved, and promoted to production. It exists to satisfy the Secure Development Policy and the SOC 2 Common Criteria for change management (CC8.1).

---

## 1. Purpose

Ensure that:

- No code reaches production without independent review.
- The author of a change is not the sole approver (separation of duties).
- Every production change is traceable to a pull request, an approver, and a CI run.
- Emergency changes follow a documented, retroactively reviewed path.

## 2. Scope

Covers all source code merged into the `develop` and `master` branches of Collabute production repositories, including:

- `collabute-desktop` (this repo)
- `collabute-gateway`
- `collabute-meeting-service`
- `collabute-task-management-service`
- `collabute-communication-service`

## 3. Roles

| Role                    | Responsibility                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------- |
| **Author**              | Engineer making the change. Opens the PR. May not approve their own PR.               |
| **Reviewer / Approver** | A second engineer with write access. Reviews the diff and gives an explicit approval. |
| **Release Manager**     | Approves promotion from `develop` to `master`. Currently the CTO.                     |

In a single-engineer state (see §10), an external advisor with repo access serves as Reviewer.

## 4. Branch model

| Branch               | Purpose                             | Direct commits allowed? |
| -------------------- | ----------------------------------- | ----------------------- |
| `feature/*`, `fix/*` | Active development                  | Yes (author only)       |
| `develop`            | Default branch; integration target  | **No — PR required**    |
| `master`             | Release branch; what ships to users | **No — PR required**    |

## 5. Change workflow

1. Author creates a branch from `develop` (`feature/<short-name>` or `fix/<short-name>`).
2. Author commits and pushes.
3. Author opens a pull request targeting `develop` via GitHub.
4. CI runs automatically (lint, type-check, build — see §6).
5. A Reviewer who is **not the author** inspects the diff and either approves or requests changes.
6. Once approved and CI is green, the PR is squash-merged into `develop` by the Reviewer or the Author after approval.
7. To ship a release, the Release Manager opens a PR from `develop` to `master`. The same review and CI requirements apply.
8. Merging into `master` triggers the release workflow (`.github/workflows/release.yml`), which builds and signs the macOS artifact and publishes the update.

## 6. Required checks before merge

Before any PR may be merged:

- [ ] At least one approving review from someone other than the author.
- [ ] All required CI checks pass (lint, type-check, build).
- [ ] No unresolved review comments.
- [ ] Branch is up to date with the target branch.
- [ ] No secrets, credentials, or `.env` files in the diff.

## 7. Production deploys

- Production deploys are produced exclusively from `master` via the `release.yml` GitHub Actions workflow.
- The release artifact is code-signed and notarized using credentials stored in GitHub Actions secrets.
- Only the Release Manager may push tags or trigger the release workflow.
- Rollback is performed by reverting the offending commit on `master` via a new PR (never by force-push).

## 8. Emergency / hotfix changes

If a critical production bug requires a fix outside the normal flow:

1. Author opens a PR from `hotfix/<short-name>` directly to `master`.
2. The PR must still receive a review from a non-author before merge.
3. If no Reviewer is available within the response window (max 4 hours for sev-1), the change may be merged by the Author with a written justification in the PR description, and **must** be reviewed retroactively within 1 business day.
4. The hotfix is back-merged into `develop` immediately after release.
5. All emergency merges are logged in the monthly change-management review.

## 9. Evidence and auditability

The following GitHub-native artifacts serve as audit evidence:

- **PR history** — every change is a PR with author, reviewer, timestamp, and diff.
- **Required reviews** — enforced by branch protection (see §10).
- **CI run logs** — retained per GitHub's default retention.
- **Release workflow runs** — ties each release artifact to a specific commit on `master`.
- **Audit log** — GitHub organization audit log retains administrative actions.

Auditors can be granted read-only access to the repository on request.

## 10. Current limitations and remediation

The repository is currently on the GitHub Free plan, which does **not** support branch protection rules on private repositories. Until the org is upgraded to GitHub Team:

- The controls in §5 and §6 are followed by convention, not enforced by GitHub.
- The CTO performs a monthly review of the merge log to verify all merges to `master` had a non-author approver.

**Remediation:** upgrade `collabute` org to GitHub Team (target: next billing cycle) and enable branch protection on `develop` and `master` with the settings listed in Appendix A.

While operating with a single full-time engineer, separation of duties is satisfied by an external advisor with `Maintain` access who reviews PRs to `master`. This compensating control is documented and reviewed quarterly.

## 11. Review and revision

This procedure is reviewed at least annually by the CTO, or whenever a material change to the development workflow occurs. Changes to this document are themselves made via pull request.

---

## Appendix A — Branch protection settings (target state)

To be applied to both `develop` and `master` once the org is on GitHub Team:

- Require a pull request before merging
- Require approvals: **1**
- Dismiss stale pull request approvals when new commits are pushed
- Require review from Code Owners _(once `CODEOWNERS` is added)_
- Require status checks to pass before merging
  - Required checks: `lint`, `typecheck`, `build`
- Require branches to be up to date before merging
- Require linear history
- Do not allow bypassing the above settings (including admins)
- Restrict who can push to matching branches: empty (force PRs)
- Block force pushes
- Block deletions
