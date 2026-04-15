# Extractable Components

## Shell (vercel-artifact-cards.tsx)
- Source: `src/renderer/components/chat/artifacts/vercel-artifact-cards.tsx:106-145`
- Props: `title: string`, `count?: number`, `critical?: boolean`, `children: ReactNode`
- Card wrapper with animated entry, corner radius, border color based on critical state

## Row (vercel-artifact-cards.tsx)
- Source: `src/renderer/components/chat/artifacts/vercel-artifact-cards.tsx:147-175`
- Props: `index: number`, `children: ReactNode`, `className?: string`
- Staggered animated row entry with spring physics

## CollapsibleToolCall (collapsible-tool-call.tsx)
- Source: `src/renderer/components/chat/artifacts/collapsible-tool-call.tsx:16-65`
- Props: `label: string`, `icon: ComponentType`, `iconClassName?: string`, `children: ReactNode`, `defaultExpanded?: boolean`
- Expand/collapse wrapper with animated arrow rotation

## Badge (ui/badge.tsx)
- Source: `src/renderer/components/ui/badge.tsx:29-37`
- Props: `className`, `variant: "default"|"secondary"|"destructive"|"outline"|"ghost"`
- Too simple for extraction — use inline HTML

## ToolCallProgress (tool-call-progress.tsx)
- Source: `src/renderer/components/chat/tool-call-progress.tsx:17-72`
- Props: `toolName: string`, `status: "loading"|"complete"|"error"`, `progress?: number`
- Loading/complete/error indicator with icon and label