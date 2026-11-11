import { useLiveElapsedSeconds } from "@renderer/features/recording/hooks/use-live-elapsed-seconds";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";

/**
 * Text-only live recording timer. Owns the per-second subscription so the
 * parent doesn't re-render every tick. Renders no wrapper element.
 */
export function RecordingElapsedTime({
  fallbackSeconds = 0,
}: {
  /** Shown until the first live recording state arrives. */
  fallbackSeconds?: number;
}) {
  return <>{formatRecordingDuration(useLiveElapsedSeconds(fallbackSeconds))}</>;
}
