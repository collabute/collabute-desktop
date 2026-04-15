# Collabute Design System

## Product Context
Collabute is a desktop AI assistant that integrates with Linear, Slack, Gmail, Calendar, and Vercel. The AI chat interface shows tool call results as inline "artifact" cards within conversation messages. Vercel deployment tool calls are one category of these artifacts.

## Key Pages & Architecture
- Chat view (`/chat/[conversationId]`) — primary interface where all artifact cards render
- Artifact cards are embedded inside AI message bubbles, inline within conversation flow
- Width is constrained by chat message width (typically ~600-700px max)

## Design Tokens

### Colors (Dark Theme - Default)
| Token | Value |
|-------|-------|
| `--background` | `#1a1a1a` |
| `--foreground` | `#e7e7e7` |
| `--card` | `#232323` |
| `--muted` | `#262626` |
| `--muted-foreground` | `#a8a8a8` |
| `--accent` | `#217ce5` |
| `--destructive` | `#ef4444` |
| `--success` | `#22c55e` |
| `--warning` | `#f59e0b` |
| `--border` | `#333333` |
| `--radius` | `0.9rem` |

### Colors (Light Theme)
| Token | Value |
|-------|-------|
| `--background` | `#f6f7f9` |
| `--foreground` | `#0f172a` |
| `--card` | `#ffffff` |
| `--muted` | `#eef2f6` |
| `--muted-foreground` | `#6b7280` |
| `--accent` | `#217ce5` |
| `--destructive` | `#dc2626` |
| `--success` | `#16a34a` |
| `--border` | `#e2e8f0` |

### Vercel Card State Colors
| State | Background | Text | Border |
|-------|-------------|------|--------|
| Ready/Success | `bg-emerald-500/10` | `text-emerald-400` (dark) / `text-emerald-300` | `border-emerald-500/30` |
| Error/Failed | `bg-red-500/10` | `text-red-400` (dark) / `text-red-300` | `border-red-500/30` |
| Pending/Warning | `bg-orange-500/10` | `text-orange-400` (dark) / `text-orange-300` | `border-orange-500/30` |

### Typography
- **Font**: System stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`)
- **Angles**: Card title: `text-xs` medium, Card body: `text-xs` / `text-[11px]` / `text-[10px]`
- **Label**: `text-[10px] uppercase tracking-wide text-muted-foreground`

### Spacing
- Card padding: `p-4` (16px)
- Card gap: `space-y-2.5` (10px)
- Row padding: `px-2.5 py-1.5` (10px 4px)
- Row gap: `space-y-1.5` (6px)
- Section label margin: `mb-1`

### Border Radius
- Card outer: `rounded-xl` (12px)
- Inner rows: `rounded-lg` (8px)
- Badges: `rounded-[calc(var(--radius)*0.75)]`
- Small: `rounded-md` (6px)

### Shadows & Effects
- Card has no explicit shadow, uses `border` for definition
- Spring animation: `{ type: "spring", stiffness: 320-360, damping: 28-30 }`
- Entry animation: scale 0.985→1.0, opacity 0→1, y+8→0

## Component Patterns

### Card Shell Pattern
All Vercel cards share a common `Shell` wrapper:
- Outer: `bg-card rounded-xl p-4 border text-xs` (border switches between `border-border` and `border-red-500/30` for errors)
- Header: Cloud icon + title (font-medium) + optional count badge (ml-auto)
- Body: Staggered animated rows with spring physics

### Badge Pattern
Status/state indicators use `<Badge variant="outline">` with state-specific color classes
- Sizes: `text-[10px]` for status badges
- States follow semantic color pattern (emerald=success, red=error, orange=warning)

### Row Pattern
Content rows use `<Row index={n}>` with staggered spring animation
- Default row: `rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground`
- Interactive row (URL): `rounded-lg border border-border bg-muted/40 px-3 py-2` with external link button

### Mini Bar Chart Pattern (Billing)
- Container: `flex items-end gap-1 rounded-lg border border-border bg-muted/20 px-2 py-2`
- Bars: `flex-1 rounded-sm bg-emerald-400/70` with dynamic height
- Max height: 28px, min: 3px