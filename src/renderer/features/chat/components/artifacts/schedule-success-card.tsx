import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

interface ScheduleSuccessCardProps {
  name?: string;
  onView?: () => void;
}

export function ScheduleSuccessCard({ name, onView }: ScheduleSuccessCardProps) {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="overflow-hidden border border-success/30 bg-success/10 py-0">
        <CardContent className="space-y-2 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-success">
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="shrink-0" />
            <span>Routine started</span>
          </div>
          <p className="text-sm font-medium text-foreground">
            {name?.trim() || "Routine"}
          </p>
          {onView ? (
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={onView}
            >
              View routine
            </button>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}
