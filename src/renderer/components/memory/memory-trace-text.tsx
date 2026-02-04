import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { MemoryTrace } from '../../../shared/types';
import { useMemoryTraces } from './use-memory-traces';
import { MemoryTraceTooltip } from './memory-trace-tooltip';
import { cn } from '../../lib/utils';

interface MemoryTraceTextProps {
  text: string;
  traces: MemoryTrace[];
  onNavigate?: (trace: MemoryTrace) => void;
  className?: string;
}

export function MemoryTraceText({
  text,
  traces,
  onNavigate,
  className,
}: MemoryTraceTextProps) {
  const segments = useMemoryTraces(text, traces);
  const [isContainerHovered, setIsContainerHovered] = useState(false);
  const [activeTraceId, setActiveTraceId] = useState<string | null>(null);

  const hasTraces = segments.some((s) => s.trace);

  if (!hasTraces) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span
      className={cn('relative', className)}
      onMouseEnter={() => setIsContainerHovered(true)}
      onMouseLeave={() => {
        setIsContainerHovered(false);
        setActiveTraceId(null);
      }}
    >
      {segments.map((segment, i) => {
        if (!segment.trace) {
          return <span key={i}>{segment.text}</span>;
        }

        const isActive = activeTraceId === segment.trace.id;

        return (
          <span
            key={`${segment.trace.id}-${i}`}
            className="relative inline"
            onMouseEnter={() => setActiveTraceId(segment.trace!.id)}
            onMouseLeave={() => setActiveTraceId(null)}
          >
            <motion.span
              className={cn(
                'cursor-pointer transition-colors',
                'border-b border-dotted border-current',
              )}
              animate={{
                opacity: isActive ? 1 : isContainerHovered ? 0.4 : 0,
                borderBottomWidth: isActive || isContainerHovered ? 1 : 0,
              }}
              transition={{ duration: isActive ? 0.15 : 0.3 }}
              style={{
                borderBottomStyle: 'dotted',
                borderBottomColor: 'currentColor',
              }}
            >
              {segment.text}
            </motion.span>

            <AnimatePresence>
              {isActive && (
                <MemoryTraceTooltip
                  trace={segment.trace}
                  onNavigate={onNavigate}
                />
              )}
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}
