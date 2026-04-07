# Jira Integration Fixes

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 18 critical/warning bugs across gateway, task-service, and desktop introduced during Jira integration

**Architecture:** Three independent repos each get targeted fixes. Security fixes first (webhook auth, HMAC fallback), then correctness (Inngest counters, disconnect regression, UI parity), then quality (N+1, analytics, dead code).

**Tech Stack:** NestJS (gateway + task-service), Drizzle ORM, Electron + React (desktop), Inngest (workflows)

---

## Repo A: collabute-task-management-service

Base path: `/Users/behroozshahabedin/Documents/builds/collabute-task-management-service`

### Task A1: Fix webhook auth bypass (CRITICAL)

**Files:**
- Modify: `src/webhooks/webhook.service.ts:447-490` (processJiraWebhook)

The current code only verifies signature if `connection.webhookSecret && signature`, and only verifies bearer if `authorization` is present. If neither header is sent, the webhook is processed with zero auth.

- [ ] **Step 1: Add auth enforcement after both verification branches**

In `processJiraWebhook`, after the existing `if/else if` block (after line ~478), add a guard that rejects unauthenticated requests:

```typescript
  // Verify webhook authenticity:
  // 1. Admin webhooks use X-Hub-Signature (HMAC with configured secret)
  // 2. Dynamic webhooks (OAuth 2.0) use Authorization header with JWT signed by client secret
  if (connection.webhookSecret && signature) {
    const isValid = this.verifyJiraSignature(rawBody, signature, connection.webhookSecret);
    if (!isValid) {
      throw new BadRequestException('Invalid Jira webhook signature');
    }
  } else if (authorization) {
    this.verifyJiraBearerToken(authorization);
  } else {
    this.logger.warn('Jira webhook received with no authentication headers');
    throw new BadRequestException('Missing webhook authentication');
  }
```

- [ ] **Step 2: Commit**

```bash
git add src/webhooks/webhook.service.ts
git commit -m "fix: reject unauthenticated Jira webhook requests"
```

---

### Task A2: Fix verifyJiraBearerToken silent pass (CRITICAL)

**Files:**
- Modify: `src/webhooks/webhook.service.ts:695-720` (verifyJiraBearerToken)

When `JIRA_CLIENT_SECRET` is not configured, the method silently returns, allowing any bearer token through.

- [ ] **Step 1: Throw when client secret is missing**

```typescript
private verifyJiraBearerToken(authorization: string): void {
  const clientSecret = this.configService.get<string>('JIRA_CLIENT_SECRET');
  if (!clientSecret) {
    this.logger.error('JIRA_CLIENT_SECRET not configured - cannot verify webhook JWT');
    throw new BadRequestException('Webhook verification not configured');
  }
  // ... rest unchanged
```

- [ ] **Step 2: Commit**

```bash
git add src/webhooks/webhook.service.ts
git commit -m "fix: throw when JIRA_CLIENT_SECRET missing instead of silently passing"
```

---

### Task A3: Fix stale token in client cache

**Files:**
- Modify: `src/jira/jira-api.service.ts:36-51` (getClientForOrg)

Cache only checks `connectionId` change but not token change after refresh.

- [ ] **Step 1: Include accessToken in cache invalidation check**

```typescript
private async getClientForOrg(organizationId: string): Promise<CachedClient> {
  const resolved = await this.jiraToken.getValidToken(organizationId);

  const cached = this.clients.get(organizationId);
  if (cached && cached.connectionId === resolved.connectionId && cached.accessToken === resolved.accessToken) {
    return cached;
  }

  const client: CachedClient = {
    accessToken: resolved.accessToken,
    cloudId: resolved.cloudId,
    connectionId: resolved.connectionId,
  };
  this.clients.set(organizationId, client);
  return client;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/jira/jira-api.service.ts
git commit -m "fix: invalidate Jira client cache when access token changes"
```

---

### Task A4: Fix findJiraConnection multi-tenant fallback

**Files:**
- Modify: `src/webhooks/webhook.service.ts:645-680` (findJiraConnection)

Single-connection fallback can attribute webhooks to wrong org in multi-tenant.

- [ ] **Step 1: Remove the dangerous fallback, log clearly instead**

```typescript
private async findJiraConnection(payload: {
  webhookEvent: string;
  issue?: { self: string };
}) {
  if (payload.issue?.self) {
    const cloudIdMatch = payload.issue.self.match(/\/ex\/jira\/([^/]+)\//);
    if (cloudIdMatch) {
      const cloudId = cloudIdMatch[1];
      const [conn] = await this.drizzle.db
        .select()
        .from(taskProviderConnections)
        .where(
          and(
            eq(taskProviderConnections.providerType, 'JIRA'),
            eq(taskProviderConnections.providerWorkspaceId, cloudId),
          ),
        )
        .limit(1);
      if (conn) return conn;
    }
  }

  this.logger.warn('Cannot determine Jira connection from webhook payload - no cloudId match');
  return null;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/webhooks/webhook.service.ts
git commit -m "fix: remove ambiguous single-connection fallback in Jira webhook routing"
```

---

### Task A5: Fix broken external URL generation

**Files:**
- Modify: `src/webhooks/webhook.service.ts:545` (handleJiraIssueCreated)

`issue.self` for cloud is `https://api.atlassian.com/ex/jira/{cloudId}/rest/api/3/issue/...`. The current replacement produces `api.atlassian.com/browse/...` which isn't a user-facing URL. Need the site URL from the connection's associated jiraSite.

- [ ] **Step 1: Build external URL from jiraSite.siteUrl instead of parsing self URL**

Change the `handleJiraIssueCreated` method. Replace the externalUrl line:

```typescript
// Old:
externalUrl: issue.self.replace('/rest/api/3/issue/', '/browse/').replace(/\/\d+$/, `/${issue.key}`),

// New - look up site URL from database:
externalUrl: await this.buildJiraIssueUrl(connection.organizationId, issue.key),
```

Add a new private helper method:

```typescript
private async buildJiraIssueUrl(organizationId: string, issueKey: string): Promise<string> {
  const [site] = await this.drizzle.db
    .select({ siteUrl: jiraSites.jiraSiteUrl })
    .from(jiraSites)
    .where(eq(jiraSites.organizationId, organizationId))
    .limit(1);

  if (site?.siteUrl) {
    return `${site.siteUrl}/browse/${issueKey}`;
  }

  // Fallback: best-effort from self URL
  return `https://jira.atlassian.com/browse/${issueKey}`;
}
```

Also update `handleJiraIssueUpdated` if it calls `updateCachedJiraTask` -- the URL is not updated there, which is fine since it doesn't change.

- [ ] **Step 2: Add jiraSites import if not already present**

Ensure `jiraSites` is imported from the database schema at the top of `webhook.service.ts`.

- [ ] **Step 3: Commit**

```bash
git add src/webhooks/webhook.service.ts
git commit -m "fix: build Jira issue URLs from site URL instead of API URL"
```

---

### Task A6: Add syncVersion increment to updateCachedJiraTask

**Files:**
- Modify: `src/webhooks/webhook.service.ts:722-744` (updateCachedJiraTask)

`handleJiraIssueDeleted` increments `syncVersion` but `updateCachedJiraTask` does not.

- [ ] **Step 1: Accept current task and increment syncVersion**

Change the method signature to accept the existing task for its syncVersion:

```typescript
private async updateCachedJiraTask(
  taskId: string,
  issue: { id: string; key: string; fields: Record<string, unknown> },
  currentSyncVersion: number,
): Promise<void> {
  const fields = issue.fields;
  const status = fields.status as { name: string; statusCategory?: { key: string } } | undefined;
  const priority = fields.priority as { name: string } | undefined;
  const assignee = fields.assignee as { accountId: string } | null | undefined;

  await this.drizzle.db
    .update(externalTasks)
    .set({
      title: fields.summary as string,
      description: typeof fields.description === 'string' ? fields.description : null,
      status: mapStatusFromJira(status?.name ?? 'To Do', status?.statusCategory?.key),
      priority: priority ? mapPriorityFromJira(priority.name) : 'NONE',
      assigneeExternalId: assignee?.accountId ?? null,
      dueDate: fields.duedate ? new Date(fields.duedate as string) : null,
      externalUpdatedAt: new Date(fields.updated as string),
      lastSyncedAt: new Date(),
      syncVersion: currentSyncVersion + 1,
    })
    .where(eq(externalTasks.id, taskId));
}
```

- [ ] **Step 2: Update call sites to pass syncVersion**

In `handleJiraIssueCreated` (the duplicate-update path):
```typescript
await this.updateCachedJiraTask(existing.id, issue, existing.syncVersion);
```

In `handleJiraIssueUpdated` (find the call):
```typescript
await this.updateCachedJiraTask(existing.id, issue, existing.syncVersion);
```

- [ ] **Step 3: Commit**

```bash
git add src/webhooks/webhook.service.ts
git commit -m "fix: increment syncVersion in updateCachedJiraTask"
```

---

### Task A7: Add @RequirePermissions to syncUsers

**Files:**
- Modify: `src/jira/jira.controller.ts:74-87`

- [ ] **Step 1: Add decorator**

```typescript
@Post('sync-users')
@RequirePermissions('INTEGRATION_CONFIGURE')
async syncUsers(
```

Ensure `RequirePermissions` is imported at the top of the file (check existing imports from other endpoints in same file).

- [ ] **Step 2: Commit**

```bash
git add src/jira/jira.controller.ts
git commit -m "fix: add RequirePermissions guard to Jira syncUsers endpoint"
```

---

### Task A8: Fix N+1 comment deletion in cleanup

**Files:**
- Modify: `src/jira/jira-sync.service.ts:37-42`

- [ ] **Step 1: Replace loop with single batch delete using inArray**

```typescript
if (taskIds.length > 0) {
  await this.drizzle.db
    .delete(externalTaskComments)
    .where(inArray(externalTaskComments.externalTaskId, taskIds));
}
```

Ensure `inArray` is imported from `drizzle-orm`.

- [ ] **Step 2: Apply same fix to Linear cleanup if it has the same pattern**

Check `src/linear/linear-sync.service.ts` for the same N+1 loop pattern and apply the identical batch delete.

- [ ] **Step 3: Commit**

```bash
git add src/jira/jira-sync.service.ts src/linear/linear-sync.service.ts
git commit -m "fix: batch delete comments in cleanup instead of N+1 loop"
```

---

### Task A9: Consolidate duplicate JiraWebhookPayload types

**Files:**
- Modify: `src/webhooks/webhook.controller.ts:26-47`
- Modify: `src/webhooks/webhook.service.ts` (inline type in processJiraWebhook)
- Reference: `src/jira/jira.types.ts:125-155`

- [ ] **Step 1: Remove inline type from webhook.controller.ts, import from jira.types.ts**

Delete the local `JiraWebhookPayload` interface in `webhook.controller.ts` and replace with:

```typescript
import { JiraWebhookPayload } from '@/jira/jira.types';
```

- [ ] **Step 2: Update webhook.service.ts processJiraWebhook parameter type**

Replace the inline type in the method signature with the imported `JiraWebhookPayload` from `@/jira/jira.types`.

- [ ] **Step 3: Do the same for LinearWebhookPayload if duplicated**

Check and consolidate.

- [ ] **Step 4: Commit**

```bash
git add src/webhooks/webhook.controller.ts src/webhooks/webhook.service.ts
git commit -m "refactor: consolidate duplicate webhook payload types"
```

---

## Repo B: collabute-gateway

Base path: `/Users/behroozshahabedin/Documents/builds/collabute-gateway`

### Task B1: Fix cleanupTaskServiceData disconnect regression (CRITICAL)

**Files:**
- Modify: `src/linear/linear-oauth.service.ts:694-701`

This was intentionally non-throwing before. The change to `throw error` means users can't disconnect Linear when task-service is down.

- [ ] **Step 1: Revert to non-throwing with error log**

```typescript
      if (!response.ok) {
        this.logger.error(`Task-service Linear cleanup failed: ${response.status}`);
      }
    } catch (error) {
      this.logger.error(`Failed to clean up task-service data for org ${organizationId}:`, error);
      // Don't re-throw: cleanup failure should not block disconnect
    }
```

- [ ] **Step 2: Apply same pattern to Jira's cleanupTaskServiceData**

In `src/jira/jira-oauth.service.ts`, find the equivalent method and ensure it also does not throw on failure (the disconnect flow must be resilient):

```typescript
    } catch (error) {
      this.logger.error(`Failed to clean up task-service Jira data for org ${organizationId}:`, error);
      // Don't re-throw: cleanup failure should not block disconnect
    }
```

- [ ] **Step 3: Commit**

```bash
git add src/linear/linear-oauth.service.ts src/jira/jira-oauth.service.ts
git commit -m "fix: don't throw on task-service cleanup failure during disconnect"
```

---

### Task B2: Fix Inngest step counter bug (CRITICAL)

**Files:**
- Modify: `src/inngest/workflows/webhook-lifecycle.workflow.ts:47-68`

`refreshed`/`failed` are outer-scope variables mutated inside `step.run()` callbacks. Inngest steps are isolated -- mutations don't persist.

- [ ] **Step 1: Collect results from step.run return values**

```typescript
      const results: Array<{ success: boolean }> = [];

      for (const conn of connections) {
        if (!conn.webhookId || !conn.accessToken || !conn.providerWorkspaceId) continue;

        const result = await step.run(`refresh-${conn.id}`, async () => {
          try {
            const token = deps.tokenEncryption.decrypt(conn.accessToken!);
            await deps.webhookRegistration.refreshJiraWebhooks(
              token,
              conn.providerWorkspaceId!,
              [conn.webhookId!],
            );
            return { success: true };
          } catch {
            return { success: false };
          }
        });
        results.push(result);
      }

      const refreshed = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success).length;

      return { refreshed, failed, total: connections.length };
```

- [ ] **Step 2: Commit**

```bash
git add src/inngest/workflows/webhook-lifecycle.workflow.ts
git commit -m "fix: collect Inngest step results via return values instead of outer-scope mutation"
```

---

### Task B3: Fix hmacSecret hardcoded fallback

**Files:**
- Modify: `src/jira/jira-oauth.service.ts:41`

- [ ] **Step 1: Throw at construction time if secret is missing**

```typescript
const key = this.configService.get('INTERNAL_SERVICE_KEY');
if (!key) {
  throw new Error('INTERNAL_SERVICE_KEY must be configured for Jira OAuth');
}
this.hmacSecret = key;
```

- [ ] **Step 2: Commit**

```bash
git add src/jira/jira-oauth.service.ts
git commit -m "fix: require INTERNAL_SERVICE_KEY at startup instead of falling back to default"
```

---

### Task B4: Fix JQL injection via projectKey

**Files:**
- Modify: `src/jira/jira-oauth.service.ts:298`

- [ ] **Step 1: Validate projectKey format before interpolation**

Add validation before the JQL construction:

```typescript
if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) {
  throw new BadRequestException('Invalid Jira project key format');
}
```

Then the existing JQL line is safe: `` `project = ${projectKey}` ``

- [ ] **Step 2: Commit**

```bash
git add src/jira/jira-oauth.service.ts
git commit -m "fix: validate Jira project key format to prevent JQL injection"
```

---

### Task B5: Fix providerWorkspaceId non-null assertion

**Files:**
- Modify: `src/inngest/workflows/webhook-lifecycle.workflow.ts:108-131`

- [ ] **Step 1: Add providerWorkspaceId check for JIRA branch**

After the existing `if (!connection?.accessToken)` check (line 108), update the JIRA branch guard:

```typescript
      if (providerType === 'JIRA' && !connection.providerWorkspaceId) {
        return { success: false, reason: 'No Jira cloud ID on connection' };
      }
```

Place this before the `step.run('register-webhook', ...)` call. Then the `connection.providerWorkspaceId!` assertion on line 131 is safe.

- [ ] **Step 2: Commit**

```bash
git add src/inngest/workflows/webhook-lifecycle.workflow.ts
git commit -m "fix: guard against missing providerWorkspaceId before Jira webhook registration"
```

---

### Task B6: Use base64url for OAuth state encoding

**Files:**
- Modify: `src/jira/jira-oauth.service.ts:415-428`

- [ ] **Step 1: Switch to base64url encoding**

```typescript
  private encodeState(state: JiraOAuthState): string {
    return Buffer.from(JSON.stringify(state)).toString('base64url');
  }

  private parseOAuthState(stateParam: string): JiraOAuthState {
    try {
      const decoded = Buffer.from(stateParam, 'base64url').toString('utf-8');
```

- [ ] **Step 2: Commit**

```bash
git add src/jira/jira-oauth.service.ts
git commit -m "fix: use base64url encoding for Jira OAuth state parameter"
```

---

## Repo C: collabute-desktop

Base path: `/Users/behroozshahabedin/Documents/builds/collabute-desktop`

### Task C1: Handle JIRA_RECONNECT_REQUIRED across UI (CRITICAL)

**Files:**
- Modify: `src/renderer/components/tasks/tasks-view.tsx:63-65, 366-370, 427-430`
- Modify: `src/renderer/components/tasks/external-task-card.tsx:44, 104-116`
- Modify: `src/renderer/hooks/use-chat.ts:272, 302`

- [ ] **Step 1: Add Jira reconnect constants to tasks-view.tsx**

After the existing LINEAR constants (line 65):

```typescript
const LINEAR_RECONNECT_ERROR_CODE = "[LINEAR_RECONNECT_REQUIRED]";
const LINEAR_RECONNECT_MESSAGE =
  "Linear access expired. Reconnect Linear in Integrations.";
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";
const JIRA_RECONNECT_MESSAGE =
  "Jira access expired. Reconnect Jira in Integrations.";
```

- [ ] **Step 2: Update reconnect checks in tasks-view.tsx to handle both providers**

At lines ~366-370 (suggestion update error) and ~427-430 (sync error), add Jira check after the Linear check:

```typescript
if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
  toast.error(LINEAR_RECONNECT_MESSAGE);
  onSettingsClick?.("integrations");
  throw new Error(LINEAR_RECONNECT_MESSAGE);
}
if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
  toast.error(JIRA_RECONNECT_MESSAGE);
  onSettingsClick?.("integrations");
  throw new Error(JIRA_RECONNECT_MESSAGE);
}
```

Same pattern at the sync error handler (~427-430), using `return` instead of `throw`.

- [ ] **Step 3: Add Jira reconnect constant to external-task-card.tsx**

After line 44:
```typescript
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";
```

After the Linear reconnect handler (line ~110):
```typescript
if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
  toast.error("Jira access expired. Reconnect Jira in Integrations.");
  onSettingsClick?.("integrations");
  return;
}
```

- [ ] **Step 4: Add Jira reconnect handling to use-chat.ts**

At line ~272 (reconnect check), expand to include Jira:
```typescript
if (
  (recentFailure?.code === "LINEAR_RECONNECT_REQUIRED" ||
   recentFailure?.code === "JIRA_RECONNECT_REQUIRED") &&
  now - recentFailure.failedAt < 5 * 60 * 1000
) {
  return "";
}
```

At line ~302 (setting failure ref), expand:
```typescript
if (errorCode === "LINEAR_RECONNECT_REQUIRED" || errorCode === "JIRA_RECONNECT_REQUIRED") {
  linearMemberDirectoryFailureRef.current = {
    code: errorCode,
    failedAt: now,
  };
}
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/components/tasks/tasks-view.tsx src/renderer/components/tasks/external-task-card.tsx src/renderer/hooks/use-chat.ts
git commit -m "fix: handle JIRA_RECONNECT_REQUIRED across tasks UI and chat"
```

---

### Task C2: Wire up useJiraTeamMembers (CRITICAL)

**Files:**
- Modify: `src/renderer/components/tasks/tasks-view.tsx:150`

- [ ] **Step 1: Import and call useJiraTeamMembers, merge results**

Add import:
```typescript
import { useJiraTeamMembers } from "@/hooks/use-jira-queries";
```

Near line 150, add the Jira hook and merge:
```typescript
const { data: linearTeamMembers = [] } = useLinearTeamMembers(isLinearConnected);
const { data: jiraTeamMembers = [] } = useJiraTeamMembers();
const teamMembers = [...linearTeamMembers, ...jiraTeamMembers];
```

Then pass `teamMembers` to `TriagedSuggestionsList` (replacing the old `teamMembers` from Linear only). Check if `isJiraConnected` is available in the component (likely from `useJiraStatus`) to conditionally enable the hook. If not, the hook's `queryFn` will only run if the preload API exists.

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/tasks/tasks-view.tsx
git commit -m "fix: fetch and merge Jira team members for assignee picker"
```

---

### Task C3: Fix analytics firing wrong provider events

**Files:**
- Modify: `src/renderer/hooks/use-external-task-queries.ts:86-103`

- [ ] **Step 1: Accept provider type and fire correct events**

The `useSyncExternalTasks` hook needs to know which provider is active. Update:

```typescript
export function useSyncExternalTasks(providerType?: "LINEAR" | "JIRA") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.externalTasks.sync(),
    onSuccess: () => {
      const events = providerType === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_COMPLETED, {});
      queryClient.invalidateQueries({ queryKey: externalTaskKeys.all });
    },
    onError: (error) => {
      const events = providerType === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;
      trackEvent(events.SYNC_FAILED, {
        errorMessage: error instanceof Error ? error.message : String(error),
        errorCode: extractErrorCode(error) ?? undefined,
      });
    },
  });
}
```

Import `JIRA_EVENTS` at the top.

- [ ] **Step 2: Update call sites to pass the active provider type**

Find where `useSyncExternalTasks()` is called and pass the current provider. Likely in `tasks-view.tsx`.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/hooks/use-external-task-queries.ts src/renderer/components/tasks/tasks-view.tsx
git commit -m "fix: fire correct provider analytics events during sync"
```

---

### Task C4: Remove console.logs, dead code

**Files:**
- Modify: `src/main/ipc/handlers.ts` (lines ~349, ~394)
- Modify: `src/renderer/hooks/use-external-task-queries.ts:69-71`

- [ ] **Step 1: Remove console.log statements**

In handlers.ts, remove:
```typescript
console.log("[Jira] Fetched projects:", projects);
console.log("[Jira] Default project set to:", projectId);
```

- [ ] **Step 2: Remove unused useJiraTasks hook**

In `use-external-task-queries.ts`, remove:
```typescript
export function useJiraTasks() {
  return useExternalTasks({ providerType: "JIRA" });
}
```

- [ ] **Step 3: Extract Jira disconnected status constant in handlers.ts**

Find the 4 duplicated objects and extract:

```typescript
const JIRA_DISCONNECTED_STATUS = {
  connected: false,
  cloudId: null,
  siteUrl: null,
  siteName: null,
  projectId: null,
  projectName: null,
  lastSyncedAt: null,
} as const;
```

Then replace all 4 instances with `return { ...JIRA_DISCONNECTED_STATUS };`.

- [ ] **Step 4: Commit**

```bash
git add src/main/ipc/handlers.ts src/renderer/hooks/use-external-task-queries.ts
git commit -m "chore: remove console.logs, dead code, extract Jira status constant"
```

---

## Execution Order

Work the repos in parallel if using subagents. Within each repo, follow task order (security first).

**Repo A (task-service):** A1 -> A2 -> A3 -> A4 -> A5 -> A6 -> A7 -> A8 -> A9
**Repo B (gateway):** B1 -> B2 -> B3 -> B4 -> B5 -> B6
**Repo C (desktop):** C1 -> C2 -> C3 -> C4

Total: 19 tasks across 3 repos.
