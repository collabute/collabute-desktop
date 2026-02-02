import { motion } from "framer-motion";
import { Link2, Calendar, Mail, MessageSquare } from "lucide-react";
import type { IntegrationType } from "../types";

interface ConnectPromptCardProps {
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
  onConnect?: () => void;
}

const INTEGRATION_CONFIG: Record<
  IntegrationType,
  { icon: typeof Link2; color: string; bgColor: string }
> = {
  LINEAR: {
    icon: Link2,
    color: "text-purple-400",
    bgColor: "bg-purple-500/10",
  },
  GOOGLE: {
    icon: Calendar,
    color: "text-blue-400",
    bgColor: "bg-blue-500/10",
  },
  GMAIL: {
    icon: Mail,
    color: "text-red-400",
    bgColor: "bg-red-500/10",
  },
  SLACK: {
    icon: MessageSquare,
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
      className="bg-neutral-900/80 rounded-xl p-4 border border-neutral-800"
    >
      <div className="flex items-start gap-3">
        <div className={`${config.bgColor} p-2 rounded-lg shrink-0`}>
          <Icon className={`w-5 h-5 ${config.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white">{message}</p>
          <p className="text-xs text-neutral-500 mt-1">
            Connect {integrationName} to access this feature
          </p>
          {onConnect && (
            <button
              type="button"
              onClick={onConnect}
              className="mt-3 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-xs font-medium text-white transition-colors"
            >
              Connect {integrationName}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
