import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { RotateClockwiseIcon, SquareArrowUp01Icon, UserWarning01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import type { DuplicateIndicator } from "@shared/types";

interface DuplicateWarningProps {
  indicator: DuplicateIndicator;
  onUpdateExisting: () => void;
  onCreateAnyway: () => void;
  isTransforming?: boolean;
}

export function DuplicateWarning({
  indicator,
  onUpdateExisting,
  onCreateAnyway,
  isTransforming,
}: DuplicateWarningProps) {
  if (!indicator.likelyDuplicate) return null;

  const matchPercentage = Math.round(indicator.similarityScore * 100);

  return (
    <div
      className={cn(
        "mt-4 rounded-md p-3",
        "bg-amber-500/10 border border-amber-500/30"
      )}
    >
      <div className="flex items-start gap-2">
        <HugeiconsIcon icon={UserWarning01Icon} size={16} weight="fill" className="text-amber-500 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-amber-400">
            Possible duplicate of{" "}
            <span className="font-semibold">{indicator.matchingIssueKey}</span>
            <span className="text-amber-500/70 ml-1">
              ({matchPercentage}% match)
            </span>
          </p>
          {indicator.matchingIssueTitle && (
            <p className="text-[11px] text-amber-500/60 mt-0.5 truncate">
              "{indicator.matchingIssueTitle}"
            </p>
          )}

          <div className="flex items-center gap-2 mt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateExisting();
              }}
              disabled={isTransforming}
              className={cn(
                "h-7 text-[11px] gap-1.5",
                "border-amber-500/30 hover:border-amber-500/50",
                "text-amber-400 hover:text-amber-300",
                "bg-transparent hover:bg-amber-500/10"
              )}
            >
              {isTransforming ? (
                <HugeiconsIcon icon={RotateClockwiseIcon} size={12} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={SquareArrowUp01Icon} size={12} />
              )}
              Update existing
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onCreateAnyway();
              }}
              disabled={isTransforming}
              className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
            >
              Create anyway
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
