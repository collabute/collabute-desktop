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
    <div style={{ minHeight: "60px" }}> {/* Reserve space to prevent layout shift */}
      <ToolCallProgress
        toolName={toolName}
        status={status}
        progress={progress}
      />
    </div>
  );
}
