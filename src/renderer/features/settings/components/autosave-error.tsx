import { t } from "@renderer/lib/i18n";
import { InlineNotice } from "@renderer/components/ui/inline-notice";

interface AutosaveErrorProps {
  message: string | null;
  onRetry: () => void;
}

export function AutosaveError({ message, onRetry }: AutosaveErrorProps) {
  if (!message) return null;

  return (
    <InlineNotice tone="error">
      <div className="flex items-center justify-between gap-3">
        <span>{message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 font-medium underline underline-offset-2 hover:no-underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-destructive"
        >
          {t("Retry")}
        </button>
      </div>
    </InlineNotice>
  );
}
