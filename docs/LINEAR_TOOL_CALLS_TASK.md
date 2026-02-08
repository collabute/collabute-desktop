# Linear Task Management AI Tools Implementation

**Assignee:** Milad Adli  
**Type:** Feature / Onboarding Evaluation Task  
**Priority:** Medium  
**Labels:** `ai`, `linear-integration`, `desktop-app`, `backend`, `frontend`

---

## Overview

Enable users to create, update, and assign Linear tasks directly through the AI chat interface. Currently, the AI chatbot only supports read-only task operations. This feature will expose the existing backend capabilities as AI tools and add corresponding UI components in the macOS desktop app.

**Key Design Decisions:**

- ✅ Support bulk task creation (multiple tasks in one request)
- ✅ Require user confirmation before executing task mutations
- ❌ No task deletion via AI (safety measure)

---

## Background & Context

### Current Architecture

```
┌─────────────────────┐     HTTP/WS      ┌──────────────────────────┐
│  collabute-desktop  │ ───────────────► │ collabute-meeting-service│
│   (macOS Electron)  │                  │   (AI Chat + Tools)      │
└─────────────────────┘                  └────────────┬─────────────┘
                                                      │ Internal API
                                                      ▼
                                         ┌──────────────────────────┐
                                         │collabute-task-management │
                                         │       -service           │
                                         │  (Linear API, CRUD)      │
                                         └──────────────────────────┘
```

### Existing Components

| Location        | File                                          | Purpose                                    |
| --------------- | --------------------------------------------- | ------------------------------------------ |
| Meeting Service | `src/chat/chat.service.ts`                    | AI chat with tool definitions              |
| Meeting Service | `src/chat/chat.types.ts`                      | Tool groups, intents, schemas              |
| Task Service    | `src/linear/linear-api.service.ts`            | Linear GraphQL API calls                   |
| Task Service    | `src/suggestions/suggestion-executor.service.ts` | Task creation/update execution          |
| Desktop App     | `src/renderer/components/`                    | React UI components                        |

### Current Read-Only Task Tools

- `getMyTasks` - Fetch user's assigned tasks
- `getOverdueTasks` - Fetch overdue tasks
- `searchTasks` - Search by status/priority
- `getProjectStatus` - Project metrics
- `getRecentActivity` - Recently updated tasks

---

## Requirements

### 1. Backend: New AI Tools (Meeting Service)

Add tools in `collabute-meeting-service/src/chat/chat.service.ts`:

#### 1.1 `prepareCreateTask` (Single Task)

```typescript
prepareCreateTask: {
  description: 'Prepare a new task for creation in Linear. Returns a preview for user confirmation. Use when user asks to create a task, add a todo, or make a new issue.',
  inputSchema: z.object({
    title: z.string().min(1).max(200).describe('Task title'),
    description: z.string().optional().describe('Task description (markdown supported)'),
    priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    assigneeEmail: z.string().email().optional().describe('Email of user to assign'),
    dueDate: z.string().optional().describe('Due date in ISO format'),
  }),
  execute: async (args) => {
    // Validate inputs, resolve assignee, return preview (DO NOT create yet)
    return {
      type: 'task_preview',
      action: 'create',
      pendingId: generatePendingId(), // Temporary ID for confirmation
      task: { title, description, priority, assignee, dueDate },
      requiresConfirmation: true,
    };
  }
}
```

#### 1.2 `prepareBulkCreateTasks` (Multiple Tasks)

```typescript
prepareBulkCreateTasks: {
  description: 'Prepare multiple tasks for creation in Linear. Returns previews for user confirmation. Use when user asks to create multiple tasks at once.',
  inputSchema: z.object({
    tasks: z.array(z.object({
      title: z.string().min(1).max(200),
      description: z.string().optional(),
      priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
      assigneeEmail: z.string().email().optional(),
      dueDate: z.string().optional(),
    })).min(1).max(10).describe('Array of tasks to create (max 10)'),
  }),
  execute: async (args) => {
    return {
      type: 'bulk_task_preview',
      action: 'create',
      pendingId: generatePendingId(),
      tasks: [...], // Validated task previews
      count: args.tasks.length,
      requiresConfirmation: true,
    };
  }
}
```

#### 1.3 `prepareUpdateTask`

```typescript
prepareUpdateTask: {
  description: 'Prepare changes to an existing Linear task. Returns a preview for user confirmation.',
  inputSchema: z.object({
    taskIdentifier: z.string().describe('Task ID or key (e.g., "ENG-123" or UUID)'),
    title: z.string().optional(),
    description: z.string().optional(),
    priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELLED']).optional(),
    dueDate: z.string().optional(),
  }),
  execute: async (args) => {
    // Fetch current task, compute diff, return preview
    return {
      type: 'task_preview',
      action: 'update',
      pendingId: generatePendingId(),
      taskIdentifier: args.taskIdentifier,
      currentValues: { ... },
      proposedChanges: { ... },
      requiresConfirmation: true,
    };
  }
}
```

#### 1.4 `prepareAssignTask`

```typescript
prepareAssignTask: {
  description: 'Prepare to assign a task to a team member. Returns a preview for user confirmation.',
  inputSchema: z.object({
    taskIdentifier: z.string().describe('Task ID or key'),
    assigneeEmail: z.string().email().describe('Email of user to assign'),
  }),
  execute: async (args) => {
    return {
      type: 'task_preview',
      action: 'assign',
      pendingId: generatePendingId(),
      taskIdentifier: args.taskIdentifier,
      currentAssignee: { ... } | null,
      proposedAssignee: { name, email },
      requiresConfirmation: true,
    };
  }
}
```

#### 1.5 `confirmTaskAction` (Execute After Confirmation)

```typescript
confirmTaskAction: {
  description: 'Execute a previously prepared task action after user confirmation. Only call this when user explicitly confirms.',
  inputSchema: z.object({
    pendingId: z.string().describe('The pendingId from the prepare step'),
    confirmed: z.boolean().describe('True if user confirmed, false if cancelled'),
  }),
  execute: async (args) => {
    if (!args.confirmed) {
      return { type: 'task_cancelled', message: 'Action cancelled by user' };
    }
    // Retrieve pending action from cache, execute via task-service
    return {
      type: 'task_executed',
      action: 'create' | 'update' | 'assign',
      task: { id, key, title, url, ... },
    };
  }
}
```

#### Tool Group Registration

Update `collabute-meeting-service/src/chat/chat.types.ts`:

```typescript
task: [
  'getMyTasks',
  'getOverdueTasks',
  'searchTasks',
  'getProjectStatus',
  'getRecentActivity',
  // NEW - Prepare actions (return preview):
  'prepareCreateTask',
  'prepareBulkCreateTasks',
  'prepareUpdateTask',
  'prepareAssignTask',
  // NEW - Execute after confirmation:
  'confirmTaskAction',
],
```

### 2. Backend: Pending Actions Cache

Store prepared actions temporarily for confirmation flow:

```typescript
// In chat.service.ts or dedicated service
private pendingActions = new Map<string, PendingTaskAction>();

interface PendingTaskAction {
  pendingId: string;
  userId: string;
  organizationId: string;
  action: 'create' | 'bulk_create' | 'update' | 'assign';
  payload: CreateTaskPayload | BulkCreatePayload | UpdateTaskPayload | AssignTaskPayload;
  createdAt: Date;
  expiresAt: Date; // Auto-expire after 5 minutes
}
```

Use Redis for persistence across service restarts:

```typescript
const cacheKey = `pending:task:${pendingId}`;
await this.redis.set(cacheKey, JSON.stringify(action), 'EX', 300); // 5 min TTL
```

### 3. Backend: Task Service Endpoints

Add endpoints in `collabute-task-management-service`:

| Method  | Endpoint                     | Purpose               |
| ------- | ---------------------------- | --------------------- |
| `POST`  | `/external-tasks`            | Create single task    |
| `POST`  | `/external-tasks/bulk`       | Create multiple tasks |
| `PATCH` | `/external-tasks/:id`        | Update task           |
| `PATCH` | `/external-tasks/:id/assign` | Assign task to user   |

**Bulk create endpoint:**

```typescript
@Post('bulk')
async bulkCreate(@Body() body: { tasks: CreateTaskInput[] }) {
  const results = await Promise.allSettled(
    body.tasks.map(task => this.linearApi.createIssue(...))
  );
  return {
    created: results.filter(r => r.status === 'fulfilled').map(r => r.value),
    failed: results.filter(r => r.status === 'rejected').map((r, i) => ({
      index: i,
      error: r.reason.message,
    })),
  };
}
```

### 4. Frontend: Desktop App UI (React)

Location: `collabute-desktop/src/renderer/components/`

#### 4.1 Confirmation Flow UI

**Single Task Preview Card:**

```
┌─────────────────────────────────────────────────────────┐
│ 📋 Create Task?                                         │
│                                                         │
│ Title: Implement user onboarding flow                   │
│ Priority: 🔴 High                                       │
│ Due: Feb 15, 2026                                       │
│ Assignee: john@company.com                              │
│                                                         │
│ ┌─────────────┐  ┌─────────────┐                        │
│ │  ✓ Confirm  │  │  ✗ Cancel   │                        │
│ └─────────────┘  └─────────────┘                        │
└─────────────────────────────────────────────────────────┘
```

**Bulk Task Preview Card:**

```
┌─────────────────────────────────────────────────────────┐
│ 📋 Create 3 Tasks?                                      │
│                                                         │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ 1. Set up authentication service         🟡 Medium  │ │
│ │ 2. Design user dashboard mockups         🟢 Low     │ │
│ │ 3. Write API documentation               🟡 Medium  │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ ┌─────────────────┐  ┌─────────────┐                    │
│ │  ✓ Create All   │  │  ✗ Cancel   │                    │
│ └─────────────────┘  └─────────────┘                    │
└─────────────────────────────────────────────────────────┘
```

**Update Task Preview (with diff):**

```
┌─────────────────────────────────────────────────────────┐
│ 📝 Update ENG-123?                                      │
│                                                         │
│ "Fix authentication bug"                                │
│                                                         │
│ Changes:                                                │
│   Priority:  None  →  🔴 High                           │
│   Status:    TODO  →  🔵 In Progress                    │
│   Due Date:  —     →  Feb 20, 2026                      │
│                                                         │
│ ┌─────────────┐  ┌─────────────┐                        │
│ │  ✓ Confirm  │  │  ✗ Cancel   │                        │
│ └─────────────┘  └─────────────┘                        │
└─────────────────────────────────────────────────────────┘
```

**Assign Task Preview:**

```
┌─────────────────────────────────────────────────────────┐
│ 👤 Assign ENG-456?                                      │
│                                                         │
│ "Implement payment integration"                         │
│                                                         │
│ Current:  Unassigned                                    │
│ Assign to: Sarah Chen (sarah@company.com)               │
│                                                         │
│ ┌─────────────┐  ┌─────────────┐                        │
│ │  ✓ Assign   │  │  ✗ Cancel   │                        │
│ └─────────────┘  └─────────────┘                        │
└─────────────────────────────────────────────────────────┘
```

#### 4.2 Execution Status States

**During Execution:**

```
┌─────────────────────────────────────────────┐
│ 🔄 Creating task in Linear...               │
│ ━━━━━━━━━━━━━━━━━━━━━░░░░░░░░░░░░░░░░░░░░░ │
└─────────────────────────────────────────────┘
```

**Bulk Creation Progress:**

```
┌─────────────────────────────────────────────┐
│ 🔄 Creating tasks... (2/3)                  │
│ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━░░░░░░░░░░░░░░ │
│                                             │
│ ✅ Set up authentication service            │
│ ✅ Design user dashboard mockups            │
│ 🔄 Write API documentation                  │
└─────────────────────────────────────────────┘
```

#### 4.3 Success Confirmation Cards

**Single Task Created:**

```
┌─────────────────────────────────────────────┐
│ ✅ Task Created                             │
│                                             │
│ ENG-456: Implement user onboarding flow     │
│ Priority: 🔴 High  │  Due: Feb 15, 2026     │
│ Assigned to: john@company.com               │
│                                             │
│ [View in Linear ↗]                          │
└─────────────────────────────────────────────┘
```

**Bulk Tasks Created:**

```
┌─────────────────────────────────────────────┐
│ ✅ 3 Tasks Created                          │
│                                             │
│ • ENG-457: Set up authentication service    │
│ • ENG-458: Design user dashboard mockups    │
│ • ENG-459: Write API documentation          │
│                                             │
│ [View in Linear ↗]                          │
└─────────────────────────────────────────────┘
```

**Partial Success (Bulk):**

```
┌─────────────────────────────────────────────┐
│ ⚠️ 2 of 3 Tasks Created                     │
│                                             │
│ ✅ ENG-457: Set up authentication service   │
│ ✅ ENG-458: Design user dashboard mockups   │
│ ❌ Write API documentation - Invalid assignee│
│                                             │
│ [View in Linear ↗]  [Retry Failed →]        │
└─────────────────────────────────────────────┘
```

**Cancelled by User:**

```
┌─────────────────────────────────────────────┐
│ ℹ️ Task creation cancelled                  │
│                                             │
│ No changes were made.                       │
└─────────────────────────────────────────────┘
```

#### 4.4 Error States

**Linear Not Connected:**

```
┌─────────────────────────────────────────────┐
│ ❌ Cannot create task                       │
│                                             │
│ Linear workspace not connected.             │
│                                             │
│ [Connect Linear →]                          │
└─────────────────────────────────────────────┘
```

**Task Not Found:**

```
┌─────────────────────────────────────────────┐
│ ❌ Task not found                           │
│                                             │
│ Could not find task "ENG-999" in Linear.    │
│ It may have been deleted.                   │
└─────────────────────────────────────────────┘
```

**User Not Found:**

```
┌─────────────────────────────────────────────┐
│ ❌ Cannot assign task                       │
│                                             │
│ User "unknown@company.com" is not a member  │
│ of your Linear workspace.                   │
└─────────────────────────────────────────────┘
```

#### 4.5 Component Structure

```
src/renderer/components/chat/
├── task-actions/
│   ├── TaskPreviewCard.tsx       # Single task confirmation
│   ├── BulkTaskPreviewCard.tsx   # Multiple tasks confirmation
│   ├── TaskUpdatePreview.tsx     # Update diff view
│   ├── TaskAssignPreview.tsx     # Assign confirmation
│   ├── TaskExecutionProgress.tsx # Loading/progress state
│   ├── TaskSuccessCard.tsx       # Success confirmation
│   ├── TaskErrorCard.tsx         # Error states
│   └── index.ts
├── ChatMessage.tsx               # Update to render task action cards
└── ...
```

#### 4.6 Stream Event Handling

```typescript
// src/renderer/hooks/useChatStream.ts

interface TaskPreviewEvent {
  type: 'task_preview' | 'bulk_task_preview';
  pendingId: string;
  action: 'create' | 'update' | 'assign';
  requiresConfirmation: true;
  // ... task details
}

const handleToolResult = (event: ToolResultEvent) => {
  const result = event.toolResult.result;

  if (result.requiresConfirmation) {
    // Show confirmation UI, wait for user action
    setPendingAction(result);
    return;
  }

  if (result.type === 'task_executed') {
    // Show success card
    showTaskSuccess(result);
  }

  if (result.type === 'task_cancelled') {
    // Show cancellation message
    showTaskCancelled();
  }
};

const handleConfirmAction = async (pendingId: string, confirmed: boolean) => {
  // Send confirmation back through chat
  await sendMessage(confirmed ? `confirm:${pendingId}` : `cancel:${pendingId}`);
  // Or call confirmTaskAction tool directly via WebSocket
};
```

---

## Confirmation Flow Sequence

```
User: "Create 3 tasks for the sprint"
            │
            ▼
┌───────────────────────────────────┐
│ AI calls prepareBulkCreateTasks   │
│ Returns preview with pendingId    │
└───────────────────────────────────┘
            │
            ▼
┌───────────────────────────────────┐
│ Desktop shows BulkTaskPreviewCard │
│ User clicks "Create All"          │
└───────────────────────────────────┘
            │
            ▼
┌───────────────────────────────────┐
│ AI calls confirmTaskAction        │
│ { pendingId, confirmed: true }    │
└───────────────────────────────────┘
            │
            ▼
┌───────────────────────────────────┐
│ Task Service creates in Linear    │
│ Returns created task details      │
└───────────────────────────────────┘
            │
            ▼
┌───────────────────────────────────┐
│ Desktop shows TaskSuccessCard     │
│ with links to created tasks       │
└───────────────────────────────────┘
```

---

## Expected Behavior

### User Scenarios

| User Says                                    | AI Behavior                                                 |
| -------------------------------------------- | ----------------------------------------------------------- |
| "Create a task to fix the login bug"         | Calls `prepareCreateTask`, shows preview, waits for confirm |
| "Create 3 tasks for the onboarding feature"  | Calls `prepareBulkCreateTasks`, shows multi-task preview    |
| "Yes, create them" / clicks Confirm          | Calls `confirmTaskAction`, executes, shows success          |
| "No, cancel" / clicks Cancel                 | Calls `confirmTaskAction(confirmed: false)`, shows cancelled|
| "Update ENG-123 to urgent"                   | Calls `prepareUpdateTask`, shows diff preview               |
| "Assign ENG-456 to sarah@company.com"        | Calls `prepareAssignTask`, shows assignment preview         |

### Conversation Context Handling

```
User: "Create a task for the payment integration"
AI: [Shows preview card for "Payment integration"]
User: "Actually make it high priority"
AI: [Updates preview to include high priority, shows updated card]
User: "Confirm"
AI: [Executes creation, shows success]
```

---

## Acceptance Criteria

### Backend (Meeting Service)

- [ ] `prepareCreateTask` returns task preview with `requiresConfirmation: true`
- [ ] `prepareBulkCreateTasks` handles 1-10 tasks, validates each
- [ ] `prepareUpdateTask` fetches current task, computes and returns diff
- [ ] `prepareAssignTask` validates assignee exists in Linear workspace
- [ ] `confirmTaskAction` retrieves pending action and executes via task-service
- [ ] Pending actions cached in Redis with 5-minute TTL
- [ ] Expired pending actions return clear error message
- [ ] All tools added to `task` intent group
- [ ] Unit tests for each tool

### Backend (Task Service)

- [ ] `POST /external-tasks` creates single task
- [ ] `POST /external-tasks/bulk` creates multiple tasks, returns partial success info
- [ ] `PATCH /external-tasks/:id` updates task fields
- [ ] `PATCH /external-tasks/:id/assign` assigns task to user by email
- [ ] Proper error responses for not found, invalid assignee, etc.

### Frontend (Desktop)

- [ ] `TaskPreviewCard` shows task details with Confirm/Cancel buttons
- [ ] `BulkTaskPreviewCard` shows list of tasks with Create All/Cancel
- [ ] `TaskUpdatePreview` shows before/after diff for each changed field
- [ ] `TaskAssignPreview` shows current → new assignee
- [ ] `TaskExecutionProgress` shows spinner/progress during API call
- [ ] `TaskSuccessCard` shows created task with "View in Linear" link
- [ ] `TaskErrorCard` shows actionable error messages
- [ ] Bulk creation shows progress (2/3 created...)
- [ ] Partial success shows which succeeded/failed
- [ ] Cancel action shows confirmation message
- [ ] Smooth animations for state transitions
- [ ] Keyboard support (Enter to confirm, Esc to cancel)

### Integration

- [ ] Full E2E: message → preview → confirm → execute → success UI
- [ ] Cancellation flow works correctly
- [ ] Pending action expiration handled gracefully
- [ ] Conversation context maintained (e.g., "make it urgent" before confirm)

---

## Technical Notes

### Relevant Files to Study

**Meeting Service:**

- `src/chat/chat.service.ts` - See `buildTools()` (~line 353) for tool pattern
- `src/chat/chat.types.ts` - Tool groups and schemas
- `src/ai/vercel-ai.service.ts` - Tool execution flow
- `src/redis/redis.service.ts` - For pending action caching

**Task Service:**

- `src/linear/linear-api.service.ts` - `createIssue()`, `updateIssue()`
- `src/linear/linear-user-matcher.service.ts` - Email → Linear user ID
- `src/external-tasks/external-tasks.controller.ts` - Existing endpoints pattern

**Desktop App:**

- `src/renderer/components/` - React component patterns
- `src/shared/` - Shared types
- Study existing chat message rendering for integration patterns

### Pending Action Schema

```typescript
interface PendingTaskAction {
  pendingId: string;
  userId: string;
  organizationId: string;
  action: 'create' | 'bulk_create' | 'update' | 'assign';
  createdAt: string; // ISO
  expiresAt: string; // ISO (createdAt + 5 min)
  payload: {
    // For create:
    title?: string;
    description?: string;
    priority?: string;
    assigneeId?: string;
    assigneeName?: string;
    dueDate?: string;

    // For bulk_create:
    tasks?: Array<{ title; description; priority; assigneeId; dueDate }>;

    // For update:
    taskId?: string;
    taskKey?: string;
    changes?: Record<string, { from: unknown; to: unknown }>;

    // For assign:
    taskId?: string;
    currentAssigneeId?: string;
    newAssigneeId?: string;
    newAssigneeName?: string;
  };
}
```

---

## Resources

- [Linear GraphQL API Docs](https://developers.linear.app/docs/graphql/working-with-the-graphql-api)
- [Vercel AI SDK - Tools](https://sdk.vercel.ai/docs/ai-sdk-core/tools-and-tool-calling)
- Existing tool implementations in `chat.service.ts` as reference
- `suggestion-executor.service.ts` for task execution patterns

---

## Out of Scope

- ❌ Task deletion via AI (safety concern - use Linear UI)
- ❌ Project/team creation
- ❌ Editing tasks created by others (v2 consideration)

---

**Estimated Scope:** 5-7 days  
**Review Required By:** [Lead Developer]
