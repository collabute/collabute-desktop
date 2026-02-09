import { motion } from "framer-motion";
import { LinkIcon, CalendarIcon, EnvelopeIcon, ChatIcon } from "@phosphor-icons/react";
import type { IntegrationType } from "../types";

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
  google: {
    icon: CalendarIcon,
    color: "text-blue-400",
    bgColor: "bg-blue-500/10",
  },
  gmail: {
    icon: EnvelopeIcon,
    color: "text-red-400",
    bgColor: "bg-red-500/10",
  },
  slack: {
    icon: ChatIcon,
    color: "text-green-400",
    bgColor: "bg-green-500/10",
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
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="bg-card rounded-xl p-4 border border-border"
    >
      <div className="flex items-start gap-3">
        <div className={`${config.bgColor} p-2 rounded-lg shrink-0`}>
          <Icon weight="fill" className={`w-5 h-5 ${config.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground">{message}</p>
          <p className="text-xs text-muted-foreground mt-1">
            Connect {integrationName} to access this feature
          </p>
          {onConnect && (
            <button
              type="button"
              onClick={onConnect}
              className="mt-3 px-4 py-2 bg-muted hover:bg-muted/80 rounded-lg text-xs font-medium text-foreground transition-colors"
            >
              Connect {integrationName}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
