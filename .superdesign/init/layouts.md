# Layout Components

## CollapsibleToolCall (`src/renderer/components/chat/artifacts/collapsible-tool-call.tsx`)
```tsx
<motion.div className="w-full">
  <button className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground">
    <Icon className="shrink-0" />
    <span className="flex-1 truncate">{label}</span>
    <ArrowRight01Icon className="shrink-0" /> {/* rotates 90deg when expanded */}
  </button>
  <AnimatePresence>
    {isExpanded && (
      <motion.div className="overflow-hidden pt-2">
        {children}
      </motion.div>
    )}
  </AnimatePresence>
</motion.div>
```

## Shell (`src/renderer/components/chat/artifacts/vercel-artifact-cards.tsx`)
```tsx
<motion.div className="bg-card rounded-xl p-4 border text-xs {critical ? 'border-red-500/30' : 'border-border'}">
  <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
    <CloudIcon className="shrink-0" />
    <span className="font-medium">{title}</span>
    {count && <span className="ml-auto bg-muted px-1.5 py-0.5 rounded text-muted-foreground">{count}</span>}
  </div>
  {children}
</motion.div>
```

## Row (`src/renderer/components/chat/artifacts/vercel-artifact-cards.tsx`)
```tsx
<motion.div className={className}>
  {children}
</motion.div>
// Animates: opacity 0→1, x -8→0, staggered delay: index * 35ms
```