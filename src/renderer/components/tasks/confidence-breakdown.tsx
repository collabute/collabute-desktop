import { useState, useRef } from "react";
import { Sparkle, Info } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import type { ConfidenceFactors } from "../../../shared/types";

interface ConfidenceBreakdownProps {
  confidence: number;
  factors?: ConfidenceFactors;
}

const FACTOR_LABELS: Record<keyof ConfidenceFactors, string> = {
  explicitAssignment: "Assignment",
  agreementSignals: "Agreement",
  negationSignals: "No Negation",
  actionLanguageStrength: "Action Strength",
  specificity: "Specificity",
};

const FACTOR_DESCRIPTIONS: Record<keyof ConfidenceFactors, string> = {
  explicitAssignment: "Someone was explicitly asked to do this",
  agreementSignals: "Team agreed this should be done",
  negationSignals: "No one pushed back or declined",
  actionLanguageStrength: "Strong action language used",
  specificity: "Clear, specific deliverable",
};

function getBarColor(value: number): string {
  if (value >= 0.7) return "bg-emerald-500";
  if (value >= 0.4) return "bg-amber-500";
  return "bg-red-500";
}

function getTextColor(value: number): string {
  if (value >= 0.7) return "text-emerald-400";
  if (value >= 0.4) return "text-amber-400";
  return "text-red-400";
}

export function ConfidenceBreakdown({
  confidence,
  factors,
}: ConfidenceBreakdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="text-[10px] text-neutral-500 flex items-center gap-1 hover:text-neutral-400 transition-colors"
      >
        <Sparkle size={10} weight="fill" />
        {Math.round(confidence * 100)}% confidence
        {factors && <Info size={10} className="opacity-50" />}
      </button>

      {isOpen && factors && (
        <div
          className={cn(
            "absolute left-0 top-full mt-2 z-50",
            "w-64 p-3 rounded-lg",
            "border border-neutral-700 bg-neutral-900/95 backdrop-blur-sm",
            "shadow-xl shadow-black/30",
            "animate-in fade-in-0 zoom-in-95 duration-150"
          )}
          onMouseEnter={() => setIsOpen(true)}
          onMouseLeave={() => setIsOpen(false)}
        >
          <div className="flex items-center gap-2 mb-3">
            <Sparkle size={14} weight="fill" className="text-primary" />
            <span className="text-xs font-medium text-neutral-200">
              Confidence Breakdown
            </span>
          </div>

          <div className="space-y-2.5">
            {(Object.keys(factors) as Array<keyof ConfidenceFactors>).map(
              (key) => {
                // For negationSignals, we display 1 - value since high negation = bad
                const displayValue =
                  key === "negationSignals" ? 1 - factors[key] : factors[key];
                const percentage = Math.round(displayValue * 100);

                return (
                  <div key={key} className="group">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] text-neutral-400 group-hover:text-neutral-300 transition-colors">
                        {FACTOR_LABELS[key]}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-medium tabular-nums",
                          getTextColor(displayValue)
                        )}
                      >
                        {percentage}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          getBarColor(displayValue)
                        )}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <p className="text-[9px] text-neutral-600 mt-0.5 hidden group-hover:block">
                      {FACTOR_DESCRIPTIONS[key]}
                    </p>
                  </div>
                );
              }
            )}
          </div>

          <div className="mt-3 pt-2 border-t border-neutral-800">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-neutral-400">Overall</span>
              <span
                className={cn(
                  "text-xs font-semibold",
                  getTextColor(confidence)
                )}
              >
                {Math.round(confidence * 100)}%
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
