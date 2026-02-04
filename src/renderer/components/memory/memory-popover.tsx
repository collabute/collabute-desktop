import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, X, ArrowUp, ArrowDown, Minus } from '@phosphor-icons/react';
import { useOrgMemory } from '../../hooks';
import { cn } from '../../lib/utils';

const TREND_ICONS = {
  up: ArrowUp,
  down: ArrowDown,
  stable: Minus,
} as const;

export function MemoryPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: memory, isLoading } = useOrgMemory();

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  const hasMemory = memory && memory.health.totalNodes > 0;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'relative flex items-center justify-center w-8 h-8 rounded-md',
          'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800',
          'transition-colors no-drag',
        )}
      >
        <motion.div
          animate={
            hasMemory
              ? { opacity: [0.4, 0.7, 0.4] }
              : { opacity: 0.4 }
          }
          transition={
            hasMemory
              ? { duration: 4, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <Brain size={16} weight="fill" />
        </motion.div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={cn(
              'absolute top-full right-0 mt-1 z-50',
              'w-[320px] bg-neutral-900 border border-neutral-900 rounded-none',
              'overflow-hidden',
            )}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-900">
              <span className="text-[12px] font-medium text-neutral-300">
                Org Memory
              </span>
              <button
                onClick={() => setIsOpen(false)}
                className="text-neutral-500 hover:text-neutral-300 transition-colors"
              >
                <X size={12} />
              </button>
            </div>

            {isLoading ? (
              <PopoverSkeleton />
            ) : !hasMemory ? (
              <EmptyState />
            ) : (
              <PopoverContent memory={memory} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PopoverContent({ memory }: { memory: NonNullable<ReturnType<typeof useOrgMemory>['data']> }) {
  const { terminology, activeTopics, health, lastUpdated } = memory;
  const maxTags = 8;
  const visibleTags = terminology.slice(0, maxTags);
  const remaining = terminology.length - maxTags;

  const longTermPct = health.totalNodes > 0
    ? (health.longTerm / health.totalNodes) * 100
    : 0;

  const timeAgo = lastUpdated ? formatTimeAgo(lastUpdated) : 'never';

  return (
    <div className="divide-y divide-neutral-900">
      {visibleTags.length > 0 && (
        <div className="px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500 mb-1.5">
            Terminology
          </p>
          <div className="flex flex-wrap gap-1">
            {visibleTags.map((tag, i) => (
              <motion.span
                key={tag}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.03 }}
                className="px-1.5 py-0.5 text-[11px] text-neutral-400 bg-neutral-800 rounded-none"
              >
                {tag}
              </motion.span>
            ))}
            {remaining > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] text-neutral-600">
                +{remaining}
              </span>
            )}
          </div>
        </div>
      )}

      {activeTopics.length > 0 && (
        <div className="px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500 mb-1.5">
            Active Topics
          </p>
          <div className="space-y-1">
            {activeTopics.slice(0, 5).map((topic) => {
              const TrendIcon = TREND_ICONS[topic.trend];
              return (
                <div
                  key={topic.name}
                  className="flex items-center justify-between text-[11px]"
                >
                  <span className="text-neutral-400 truncate mr-2">
                    {topic.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {topic.mentions > 0 && (
                      <span className="text-neutral-600">{topic.mentions}</span>
                    )}
                    <TrendIcon
                      size={10}
                      className={cn(
                        topic.trend === 'up' && 'text-green-500',
                        topic.trend === 'down' && 'text-red-500',
                        topic.trend === 'stable' && 'text-neutral-600',
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="px-3 py-2.5">
        <p className="text-[10px] uppercase tracking-wider text-neutral-500 mb-1.5">
          Memory Health
        </p>
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${longTermPct}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="h-full bg-blue-500/60 rounded-full"
            />
          </div>
          <span className="text-[11px] text-neutral-500 shrink-0">
            {health.totalNodes}
          </span>
        </div>
        <div className="flex gap-3 mt-1">
          <span className="text-[10px] text-neutral-600">
            Long-term: {health.longTerm}
          </span>
          <span className="text-[10px] text-neutral-600">
            Short: {health.shortTerm}
          </span>
        </div>
      </div>

      <div className="px-3 py-2">
        <span className="text-[10px] text-neutral-600">
          Last learned: {timeAgo}
        </span>
      </div>
    </div>
  );
}

function PopoverSkeleton() {
  return (
    <div className="p-3 space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-1.5">
          <div className="h-2 w-16 bg-neutral-800 rounded-none animate-pulse" />
          <div className="h-3 w-full bg-neutral-800 rounded-none animate-pulse" />
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="px-3 py-6 text-center">
      <Brain size={24} className="text-neutral-700 mx-auto mb-2" />
      <p className="text-[12px] text-neutral-500">
        Memory builds as you use Collabute
      </p>
      <p className="text-[10px] text-neutral-600 mt-1">
        Meetings, decisions, and feedback train the system
      </p>
    </div>
  );
}

function formatTimeAgo(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  } catch {
    return 'unknown';
  }
}
