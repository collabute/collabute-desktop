import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { LinerIcon } from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

interface TaskExecutionProgressProps {
  message: string;
  progress?: { current: number; total: number };
  taskStatuses?: Array<{
    title: string;
    status: "pending" | "success" | "failed";
  }>;
}

export function TaskExecutionProgress({
  message,
  progress,
  taskStatuses,
}: TaskExecutionProgressProps) {
  const shouldReduceMotion = useReducedMotion();
  const progressPercent = progress
    ? Math.round((progress.current / progress.total) * 100)
    : undefined;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy="true"
      data-confirmation-state="executing"
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
      className="motion-reduce:transition-none"
    >
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <HugeiconsIcon
              icon={LinerIcon}
              className="animate-spin shrink-0 motion-reduce:animate-none"
            />
            <span>{message}</span>
          </div>
          {progressPercent !== undefined && (
            <div className="space-y-1">
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.3 }}
                  className="h-full bg-accent/60 rounded-full"
                />
              </div>
            </div>
          )}
          {taskStatuses && taskStatuses.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {taskStatuses.map((t, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                >
                  {t.status === "pending" && (
                    <span className="inline-block w-3 h-3 rounded-full border border-current animate-pulse" />
                  )}
                  {t.status === "success" && (
                    <span className="text-success">✓</span>
                  )}
                  {t.status === "failed" && (
                    <span className="text-destructive">✗</span>
                  )}
                  <span className="truncate">{t.title}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
