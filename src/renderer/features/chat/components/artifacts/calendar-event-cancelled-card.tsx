import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CovidInfoIcon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

export function CalendarEventCancelledCard() {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-1">
          <div className="flex items-center gap-2 text-label">
            <HugeiconsIcon icon={CovidInfoIcon} className="shrink-0 transition-colors" />
            <span>Event creation cancelled</span>
          </div>
          <p className="text-xs text-muted-foreground">No changes were made.</p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
