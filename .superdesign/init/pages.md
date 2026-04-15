# Page Component Dependency Trees

## Vercel Artifact Cards (Main Target)

### `vercel-artifact-cards.tsx`
Depends on:
- `framer-motion` → `motion`, `useReducedMotion`
- `@renderer/lib/hugeicons` → `HugeiconsIcon`
- `@hugeicons/core-free-icons` → `CheckListIcon`, `CheckmarkCircle01Icon`, `CloudIcon`, `NineCircleIcon`, `SquareArrowUp01Icon`
- `../types` → VercelArtifactData types
- `../../ui/badge` → `Badge`
- `../../../lib/utils` → `cn`

Cards Exported:
1. **VercelProjectSelectionCard** — teams/projects list or project detail
2. **VercelDeploymentStatusCard** — deployment state badge, URL, timestamps, recent list
3. **VercelBuildLogSummaryCard** — root causes, likely fixes, sample log lines
4. **VercelRuntimeIncidentSummaryCard** — incident patterns, filter badges
5. **VercelBillingSummaryCard** — total cost, top services/projects, daily mini-bar-chart, optimization gaps

### `artifact-renderer.tsx`
Depends on all card components + `CollapsibleToolCall` + `LoadingArtifact`

### `collapsible-tool-call.tsx`
Depends on: `framer-motion`, `HugeiconsIcon`, `ArrowRight01Icon`, `cn`

### `tool-call-progress.tsx`
Depends on: `framer-motion`, `CheckCircleIcon`, `XCircleIcon`, `SpinnerIcon`, `cn`, `getToolLabel`, `getToolIcon`

### `types.ts`
Depends on: `ArtifactType` union, tool label/icon mapping