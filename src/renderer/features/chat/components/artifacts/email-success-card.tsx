import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";

interface EmailSuccessCardProps {
  subject?: string;
  to?: string[];
}

export function EmailSuccessCard({ subject, to = [] }: EmailSuccessCardProps) {
  const recipients = to.length > 0 ? to.join(", ") : "recipients";

  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-success/30 bg-success/10 border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-success">
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="shrink-0 transition-colors" />
            <span>Email sent</span>
          </div>

          <div className="text-sm">
            <p className="font-medium text-foreground">{subject ?? "Email"}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              To: {recipients}
            </p>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
