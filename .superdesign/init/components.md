# Shared UI Primitives

## Badge (`src/renderer/components/ui/badge.tsx`)
- `Badge` — span element with variants: `default`, `secondary`, `destructive`, `outline`, `ghost`
- CVA-based: `h-5 gap-1 rounded-[calc(var(--radius)*0.75)] border px-2 py-0.5 text-xs font-medium inline-flex items-center justify-center`
- Outline variant: `border-border text-foreground`
- Used in Vercel cards for state badges, deployment targets, filter tags

## HugeIcons (`@renderer/lib/hugeicons`)
- `HugeiconsIcon` wrapper component used throughout
- Icons used in Vercel cards: `CloudIcon`, `NineCircleIcon`, `CheckmarkCircle01Icon`, `SquareArrowUp01Icon`, `CheckListIcon`, `ArrowRight01Icon`

## Vercel Logo Icon (`VercelLogoIcon` in types.ts)
- Custom: renders `<img src="/vercel-logo.svg">` inside a `rounded-sm bg-white p-[2px]` span

## CollapsibleToolCall (`src/renderer/components/chat/artifacts/collapsible-tool-call.tsx`)
- Wraps completed artifacts in expand/collapse with animated arrow
- Props: `label`, `icon`, `iconClassName`, `children`, `defaultExpanded`
- Horizontal layout: icon + label text (flex-1 truncate) + animated arrow

## ToolCallProgress (`src/renderer/components/chat/tool-call-progress.tsx`)
- Loading state: icon + label + spinning indicator
- Complete: icon + label + green check
- Error: icon + label + red X