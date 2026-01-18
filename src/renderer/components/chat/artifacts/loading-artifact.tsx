import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { getToolLabel } from './types';

interface LoadingArtifactProps {
  toolName: string;
}

export function LoadingArtifact({ toolName }: LoadingArtifactProps) {
  const label = getToolLabel(toolName);

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -5 }}
      transition={{ duration: 0.2 }}
      className="flex items-center gap-2 text-neutral-400 text-sm py-2 px-3 bg-neutral-900/50 rounded-lg"
    >
      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
      <span>{label}...</span>
    </motion.div>
  );
}
