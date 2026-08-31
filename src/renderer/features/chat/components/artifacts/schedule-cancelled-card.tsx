import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CovidInfoIcon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

export function ScheduleCancelledCard() {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="overflow-hidden border-border py-0">
        <CardContent className="space-y-1 p-4">
          <div className="flex items-center gap-2 text-label">
            <HugeiconsIcon icon={CovidInfoIcon} className="shrink-0" />
            <span>Routine cancelled</span>
          </div>
          <p className="text-xs text-muted-foreground">No changes were made.</p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
