# Integration Access Control

How members access Linear and Slack when an owner/admin connects them, and how org admins control who can use each integration.

---

## Overview

- **Org-level integrations**: Linear and Slack are connected at the organization level by admins/owners.
- **Role-based access**: Admins choose which roles (member, admin, owner) can use each integration via "Who can use" switches.
- **Enforcement**: The gateway checks `canUseIntegration()` before allowing access to integration-specific endpoints.

---

## 1. Admin Configuration

In **Settings → Integrations**, when Linear or Slack is connected, admins/owners see an **"Who can use"** section with switches for **member**, **admin**, and **owner**.

| Setting                          | Default           | Who can edit                               |
| -------------------------------- | ----------------- | ------------------------------------------ |
| Who can use (member/admin/owner) | All three enabled | Admins/Owners with `integration:configure` |
| Default Linear team              | —                 | Admins/Owners                              |
| Monitored Slack channels         | —                 | Admins/Owners                              |

- Members see integrations as read-only (e.g. "Connected", "Team: X").
- Members see "Ask your admin to connect" if they try to connect org-level integrations.

---

## 2. How Members Access Linear

When an admin has connected Linear:

| Step            | Endpoint                                              | Gated? | Behavior                                                          |
| --------------- | ----------------------------------------------------- | ------ | ----------------------------------------------------------------- |
| 1. Status check | `GET /api/linear/status`                              | Yes    | `canUseIntegration()` checks user role vs `allowedRoles`          |
| 2. Tasks view   | —                                                     | —      | Desktop only fetches tasks when `linearStatus.connected === true` |
| 3. Teams / sync | `GET /api/linear/teams`, `team-members`, `sync-users` | Yes    | 403 if not in `allowedRoles`                                      |
| 4. Tasks list   | `GET /api/external-tasks`                             | No\*   | Desktop never calls this when status shows "not connected"        |

**If member is in `allowedRoles`:** Sees Linear as connected, can view tasks, sync, pick team (if admin configured).

**If member is NOT in `allowedRoles`:** Gets 403 on status → UI shows "not connected" → tasks never load.

---

## 3. How Members Access Slack

| Endpoint                          | Gated? | Purpose                 |
| --------------------------------- | ------ | ----------------------- |
| `GET /api/slack/status`           | Yes    | Connection status       |
| `GET /api/slack/channels`         | Yes    | Channel list for picker |
| `GET /api/slack/suggestions`      | Yes    | AI suggestions          |
| `POST /api/slack/share-meeting/*` | Yes    | Share meeting to Slack  |

**If member is in `allowedRoles`:** Can use Slack features (channels, suggestions, share).

**If member is NOT in `allowedRoles`:** 403 on all gated endpoints.

---

## 4. How AI Tools Use Linear/Slack

| Integration | AI usage path                                                          | Gateway gating                          |
| ----------- | ---------------------------------------------------------------------- | --------------------------------------- |
| **Slack**   | Communication service (`/api/slack/*`)                                 | Status, channels, suggestions are gated |
| **Linear**  | Task service (`/api/tasks`, `/api/external-tasks`, `/api/suggestions`) | **Not gated** by `canUseIntegration`    |

**Slack:** AI usage goes through gated endpoints; access is enforced.

**Linear:** AI can call task endpoints directly. The task service does not enforce `allowedRoles`. Enforcement is effectively via the desktop not showing Linear when status returns 403. A direct API client could still hit task endpoints.

---

## 5. What the Org Admin Controls

| Control                              | Who         | Location                                        |
| ------------------------------------ | ----------- | ----------------------------------------------- |
| Connect/disconnect Linear/Slack      | Admin/Owner | Settings → Integrations                         |
| Default Linear team                  | Admin/Owner | Linear card                                     |
| Monitored Slack channels             | Admin/Owner | Slack card                                      |
| **Who can use** (member/admin/owner) | Admin/Owner | "Who can use" switches on each integration card |

---

## 6. Implementation Details

### Gateway (`canUseIntegration`)

- **Location:** `collabute-gateway/src/permissions/permissions.service.ts`
- **Logic:**
  - User must have `integration:view` permission.
  - If no org integration settings exist → allow all (backward compat).
  - If integration disabled → deny.
  - If `allowedRoles` is set → user's role must be in the list.

### Gated routes (gateway controller)

- **Linear:** `/api/linear/teams*`, `/api/linear/team-members`, `/api/linear/sync-users`
- **Linear status:** `/api/linear/status` (Linear controller)
- **Slack:** `/api/slack/status`, `/api/slack/channels`, `/api/slack/suggestions`

### Not gated

- `/api/external-tasks*`
- `/api/tasks*`
- `/api/suggestions*`

---

## 7. Potential Gap

`/api/external-tasks`, `/api/tasks`, and `/api/suggestions` are **not** gated by `canUseIntegration` in the gateway. The task service does not enforce `allowedRoles`.

**Current behavior:** The desktop only fetches tasks when Linear status returns "connected", so members without access never reach the tasks list.

**Recommendation:** To fully enforce access, the gateway could gate these task/suggestion routes with `canUseIntegration` before proxying to the task service.
