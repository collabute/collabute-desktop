import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

interface ScheduleErrorCardProps {
  message?: string;
}

export function ScheduleErrorCard({ message }: ScheduleErrorCardProps) {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="overflow-hidden border border-destructive/30 bg-destructive/10 py-0">
        <CardContent className="space-y-2 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-destructive">
            <HugeiconsIcon icon={Cancel01Icon} className="shrink-0" />
            <span>Couldn't start routine</span>
          </div>
          <p className="text-sm text-muted-foreground">
            {message ?? "An error occurred. Please try again."}
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
