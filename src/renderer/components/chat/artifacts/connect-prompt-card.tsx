import { motion } from "framer-motion";
import {
  LinkIcon,
  CalendarIcon,
  EnvelopeIcon,
  ChatIcon,
  CloudIcon,
} from "@renderer/lib/hugeicons";
import type { IntegrationType } from "../types";
import { Card, CardContent } from "../../ui/card";
import { Button } from "../../ui/button";
import { cn } from "../../../lib/utils";

interface ConnectPromptCardProps {
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
  onConnect?: () => void;
}

const INTEGRATION_CONFIG: Record<
  IntegrationType,
  { icon: typeof LinkIcon; color: string; bgColor: string }
> = {
  linear: {
    icon: LinkIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
  },
  jira: {
    icon: LinkIcon,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  google: {
    icon: CalendarIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
  },
  gmail: {
    icon: EnvelopeIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
  },
  slack: {
    icon: ChatIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
  },
  vercel: {
    icon: CloudIcon,
    color: "text-white dark:text-black",
    bgColor: "bg-neutral-900 dark:bg-white dark:text-black",
  },
  github: {
    icon: LinkIcon,
    color: "text-foreground",
    bgColor: "bg-muted/60",
  },
  posthog: {
    icon: LinkIcon,
    color: "text-orange-400",
    bgColor: "bg-orange-500/10",
  },
};

export function ConnectPromptCard({
  integrationType,
  integrationName,
  message,
  onConnect,
}: ConnectPromptCardProps) {
  const config = INTEGRATION_CONFIG[integrationType];
  const Icon = config.icon;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "h-10 w-10 rounded-full flex items-center justify-center shrink-0 border border-border",
                config.bgColor
              )}
            >
              <Icon
                className={cn(
                  config.color,
                  "transition-colors hover:opacity-90"
                )}
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{message}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Connect {integrationName} to access this feature
              </p>
              {onConnect && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={onConnect}
                  className="mt-3"
                >
                  Connect {integrationName}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
