---
name: Task Project Grouping
overview: Add project-based grouping and filtering to the Tasks tab. Tasks will display grouped by Linear team/project, with selectable badge filters at the top. This is fully feasible -- the Linear API already has the data, we just need to pipe it through.
todos:
  - id: schema-gateway
    content: Add projectId + projectName columns to external_tasks in gateway schema and db:push
    status: pending
  - id: schema-task-service
    content: Mirror the same columns in task-management-service schema
    status: pending
  - id: linear-provider
    content: Add team { id name } to Linear GraphQL queries and map to projectId/projectName in normalization
    status: pending
  - id: service-filter
    content: Add projectId filter to listTasks + new /projects endpoint in task service
    status: pending
  - id: desktop-types-ipc
    content: Update ExternalTask type, IPC handlers, and hooks with project fields and filter
    status: pending
  - id: desktop-ui
    content: Add project badge filters and grouped-by-project display to tasks-view.tsx
    status: pending
isProject: false
---

# Task Project Grouping and Filtering

## Feasibility: Fully Feasible

The Linear GraphQL API already returns team/project data per issue -- we just never query it. The `providerMetadata` jsonb column can store it immediately, but adding first-class columns is cleaner for filtering.

## Current State

- Tasks are a **flat list** filtered only by status (All, Backlog, To Do, etc.)
- No `projectId` or `projectName` fields exist on `external_tasks` table or `ExternalTask` type
- Linear queries filter by `teamId` but **don't include** `team { id name key }` in the response
- `providerMetadata` only stores `{ stateId, stateName }`

## Data Flow

```mermaid
flowchart LR
  LinearAPI["Linear API"] -->|"Add team fields to GQL query"| Provider["LinearTaskProvider"]
  Provider -->|"Map to projectId/projectName"| DB["external_tasks table"]
  DB -->|"New filter param"| TaskService["ExternalTasksService"]
  TaskService -->|"Proxy"| Gateway["Gateway"]
  Gateway -->|"IPC"| Desktop["Desktop UI"]
  Desktop -->|"Badge filters + grouped list"| User["User"]
```



## Changes Required (6 layers)

### 1. Schema -- Gateway (source of truth)

**File**: [collabute-gateway/src/database/schema/external-tasks.ts](../collabute-gateway/src/database/schema/external-tasks.ts)

Add two columns to `external_tasks`:

- `projectId` (text, nullable) -- Linear team/project ID
- `projectName` (text, nullable) -- Display name (e.g., "Engineering", "Design")

Then `bun db:push` from gateway.

### 2. Schema -- Task Management Service (mirror)

**File**: [collabute-task-management-service/src/database/schema/external-tasks.ts](../collabute-task-management-service/src/database/schema/external-tasks.ts)

Add same two columns to match gateway.

### 3. Linear Provider -- Add team fields to GraphQL

**File**: [collabute-task-management-service/src/providers/linear/linear-task.provider.ts](../collabute-task-management-service/src/providers/linear/linear-task.provider.ts)

- Add `team { id name }` to both `listTasks()` and `getTasksSince()` GraphQL queries
- Update `LinearIssue` interface to include `team?: { id: string; name: string }`
- Update `toNormalizedTask()` to map `issue.team.id` -> `projectId`, `issue.team.name` -> `projectName`

### 4. Task Service -- Add project filter to listTasks

**File**: [collabute-task-management-service/src/external-tasks/external-tasks.service.ts](../collabute-task-management-service/src/external-tasks/external-tasks.service.ts)
**File**: [collabute-task-management-service/src/external-tasks/external-tasks.controller.ts](../collabute-task-management-service/src/external-tasks/external-tasks.controller.ts)

- Add `projectId?: string` to `listTasks` options
- Add `@Query('projectId') projectId` to controller
- Add new `GET /external-tasks/projects` endpoint that returns distinct `{ projectId, projectName }` pairs for an org

### 5. Desktop Types + IPC

**File**: [collabute-desktop/src/shared/types/index.ts](src/shared/types/index.ts)
**File**: [collabute-desktop/src/main/ipc/handlers.ts](src/main/ipc/handlers.ts)
**File**: [collabute-desktop/src/renderer/hooks/use-external-task-queries.ts](src/renderer/hooks/use-external-task-queries.ts)

- Add `projectId` and `projectName` to `ExternalTask` interface
- Add `projectId` query param to list handler
- Add new IPC channel + hook for fetching available projects
- Add `projectId` filter to `useExternalTasks` hook

### 6. Desktop UI -- Badge filters + grouped list

**File**: [collabute-desktop/src/renderer/components/tasks/tasks-view.tsx](src/renderer/components/tasks/tasks-view.tsx)

- Add a row of project `Badge` components above the existing status filters
- Clicking a badge toggles that project filter (multi-select)
- Group tasks by `projectName` with section headers when no project filter is active
- When a specific project is selected, show flat list for that project
- Use existing `Badge` component with `outline`/`secondary` variants for active/inactive state

## Unresolved Questions

1. **Multi-select or single-select?** Should users filter by one project at a time, or toggle multiple project badges simultaneously?
2. **Re-sync needed?** Existing tasks in the DB won't have `projectId` until next sync. Should we auto-trigger a full sync after schema update, or just let it populate on next manual sync?
3. **"All Projects" default?** When no badge is selected, show all tasks grouped by project -- or just flat list as today?

