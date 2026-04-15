# Design Tokens & Theme

## CSS Variables (Dark theme - default)
```
--background: #1a1a1a
--foreground: #e7e7e7
--card: #232323
--card-foreground: #e7e7e7
--muted: #262626
--muted-foreground: #a8a8a8
--accent: #217ce5 (blue)
--destructive: #ef4444
--success: #22c55e
--warning: #f59e0b
--border: #333333
--radius: 0.9rem
```

## CSS Variables (Light theme - [data-theme="light"])
```
--background: #f6f7f9
--foreground: #0f172a
--card: #ffffff
--muted: #eef2f6
--muted-foreground: #6b7280
--accent: #217ce5
--destructive: #dc2626
--success: #16a34a
--warning: #d97706
--border: #e2e8f0
```

## Fonts
- System: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- AI content uses: `text-sm`, `text-xs` for labels
- Type scale: `.text-label` (11px uppercase tracking-wide medium muted), `.text-body` (sm), `.text-heading` (base medium), `.text-title` (lg semibold)

## Border Radius
- `--radius: 0.9rem`
- Cards: `rounded-xl` (12px)
- Badges: `rounded-[calc(var(--radius)*0.75)]`
- Inner items: `rounded-lg` (8px)
- Small pills: `rounded` (4px)

## Colors used in Vercel cards
- Success/Ready: `bg-emerald-500/10 text-emerald-400 border-emerald-500/30`
- Error/Failed: `bg-red-500/10 text-red-400 border-red-500/30`
- Warning/Pending: `bg-orange-500/10 text-orange-400 border-orange-500/30`
- Orange incident: `border-orange-500/30 bg-orange-500/10 text-orange-300`
- Orange optimization: `border-orange-500/30 bg-orange-500/10 text-orange-200`
- Red error block: `border-red-500/30 bg-red-500/10 text-red-300`

## Animation
- Uses framer-motion with spring physics
- Shell: `{ type: "spring", stiffness: 320, damping: 28 }`, duration 0.24s
- Rows: staggered entry, `{ type: "spring", stiffness: 360, damping: 30 }`, 180ms + stagger
- Details: fade in after 200ms delay
- Collapsible: `height: 0 → auto`, `opacity: 0 → 1`, 200ms

## Tailwind Config
- Border radius: `lg: var(--radius)`, `md: calc(var(--radius) - 2px)`, `sm: calc(var(--radius) - 4px)`
- Custom transitions: `spring: cubic-bezier(0.34, 1.56, 0.64, 1)`, `smooth: cubic-bezier(0.4, 0, 0.2, 1)`