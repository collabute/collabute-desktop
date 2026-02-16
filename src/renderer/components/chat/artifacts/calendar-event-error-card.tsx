import { motion } from "framer-motion";
import { XIcon } from "@phosphor-icons/react";
import { Card, CardContent } from "../../ui/card";

interface CalendarEventErrorCardProps {
  message?: string;
}

export function CalendarEventErrorCard({ message }: CalendarEventErrorCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Card className="border-destructive/30 bg-destructive/10 border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-destructive">
            <XIcon className="shrink-0 transition-colors" />
            <span>Failed to create event</span>
          </div>

          <p className="text-sm text-muted-foreground">
            {message ?? "An error occurred. Please try again."}
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
