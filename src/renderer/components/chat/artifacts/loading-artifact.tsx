import { ToolCallProgress } from '../tool-call-progress';

interface LoadingArtifactProps {
  toolName: string;
  status?: 'loading' | 'complete' | 'error';
  progress?: number;
}

export function LoadingArtifact({ 
  toolName, 
  status = 'loading',
  progress,
}: LoadingArtifactProps) {
  return (
    <ToolCallProgress
      toolName={toolName}
      status={status}
      progress={progress}
    />
  )
}
