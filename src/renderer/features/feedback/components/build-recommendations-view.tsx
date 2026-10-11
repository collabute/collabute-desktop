import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { BulbIcon, Cancel01Icon, CheckmarkCircle01Icon, Clock01Icon, CropIcon, LinerIcon, Rocket01Icon, Target01Icon, UserWarning01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { Card } from "@renderer/components/ui/card";

// Types
interface UserQuote {
  text: string;
  source: string;
}

interface Recommendation {
  id: string;
  title: string;
  description: string;
  rationale?: string;
  demandScore: number;
  impactScore: number;
  effortScore: number;
  overallScore: number;
  recommendationType: "feature" | "improvement" | "fix" | "integration";
  priority: "critical" | "high" | "medium" | "low";
  effortEstimate?: "small" | "medium" | "large" | "xlarge";
  userQuotes?: UserQuote[];
  status: "suggested" | "approved" | "in_progress" | "completed" | "rejected";
}

interface BuildRecommendationsViewProps {
  recommendations: Recommendation[];
  isLoading: boolean;
  error?: Error | null;
  onApprove?: (id: string, createTask?: boolean) => Promise<void>;
  onReject?: (id: string, reason?: string) => Promise<void>;
  onGenerateNew?: () => Promise<void>;
}

type FilterStatus =
  | "all"
  | "suggested"
  | "approved"
  | "in_progress"
  | "completed"
  | "rejected";

const PRIORITY_COLORS: Record<string, string> = {
  critical: "bg-[var(--tone-rose)] text-white",
  high: "bg-[var(--tone-peach)] text-white",
  medium: "bg-[var(--tone-sand)] text-black",
  low: "bg-muted text-foreground",
};

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  feature: { label: "Feature", color: "text-accent" },
  improvement: { label: "Improvement", color: "text-[var(--tone-sky)]" },
  fix: { label: "Fix", color: "text-[var(--tone-peach)]" },
  integration: { label: "Integration", color: "text-[var(--tone-mint)]" },
};

const EFFORT_LABELS: Record<string, string> = {
  small: "< 1 week",
  medium: "1-3 weeks",
  large: "3-8 weeks",
  xlarge: "8+ weeks",
};

export function BuildRecommendationsView({
  recommendations,
  isLoading,
  error,
  onApprove,
  onReject,
  onGenerateNew,
}: BuildRecommendationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("suggested");
  const [sortBy, setSortBy] = useState<"score" | "priority">("score");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const filteredRecs =
    statusFilter === "all"
      ? recommendations
      : recommendations.filter((r) => r.status === statusFilter);

  const sortedRecs = [...filteredRecs].sort((a, b) => {
    if (sortBy === "score") return b.overallScore - a.overallScore;
    const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
    return priorityOrder[b.priority] - priorityOrder[a.priority];
  });

  const handleGenerate = async () => {
    if (!onGenerateNew) return;
    setIsGenerating(true);
    setGenerateError(null);
    try {
      await onGenerateNew();
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Failed to generate recommendations";
      setGenerateError(errorMessage);
      console.error("Generate recommendations error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Loading recommendations...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <HugeiconsIcon icon={UserWarning01Icon} className="w-12 h-12 text-destructive" />
        <p className="text-foreground font-medium">
          Failed to load recommendations
        </p>
        <p className="text-sm text-muted-foreground text-center max-w-md">
          {error.message || "An error occurred while loading recommendations"}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            What to Build Next
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            AI-generated recommendations based on user feedback
          </p>
        </div>
        {onGenerateNew && (
          <Button onClick={handleGenerate} disabled={isGenerating}>
            {isGenerating ? (
              <>
                <HugeiconsIcon icon={LinerIcon} className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <HugeiconsIcon icon={BulbIcon} className="w-4 h-4 mr-2" />
                Generate New
              </>
            )}
          </Button>
        )}
      </div>

      {/* Generate Error */}
      {generateError && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/30">
          <HugeiconsIcon icon={UserWarning01Icon} className="w-4 h-4 text-destructive flex-shrink-0" />
          <span className="text-sm text-destructive">{generateError}</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-2">
          {(
            [
              "suggested",
              "approved",
              "in_progress",
              "completed",
              "rejected",
              "all",
            ] as FilterStatus[]
          ).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize",
                statusFilter === status
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              )}
            >
              {status.replace("_", " ")}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Sort:</span>
          <button
            onClick={() => setSortBy("score")}
            className={cn(
              "px-2 py-1 rounded",
              sortBy === "score"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Score
          </button>
          <button
            onClick={() => setSortBy("priority")}
            className={cn(
              "px-2 py-1 rounded",
              sortBy === "priority"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Priority
          </button>
        </div>
      </div>

      {/* Recommendations List */}
      {sortedRecs.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 gap-4">
          <HugeiconsIcon icon={BulbIcon} className="w-12 h-12 text-muted-foreground" />
          <p className="text-muted-foreground">No recommendations yet</p>
          <p className="text-sm text-muted-foreground/70">
            Upload feedback and generate recommendations
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {sortedRecs.map((rec) => (
            <RecommendationCard
              key={rec.id}
              recommendation={rec}
              onApprove={onApprove}
              onReject={onReject}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RecommendationCard({
  recommendation,
  onApprove,
  onReject,
}: {
  recommendation: Recommendation;
  onApprove?: (id: string, createTask?: boolean) => Promise<void>;
  onReject?: (id: string, reason?: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);

  const handleApprove = async () => {
    if (!onApprove) return;
    setIsApproving(true);
    try {
      await onApprove(recommendation.id, true);
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    if (!onReject) return;
    setIsRejecting(true);
    try {
      await onReject(recommendation.id);
    } finally {
      setIsRejecting(false);
    }
  };

  const typeInfo = TYPE_LABELS[recommendation.recommendationType] || {
    label: recommendation.recommendationType,
    color: "text-muted-foreground",
  };

  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-start gap-4">
        {/* Score Badge */}
        <div className="flex flex-col items-center justify-center w-16 h-16 rounded-lg bg-muted">
          <span className="text-xl font-bold text-foreground">
            {Math.round(recommendation.overallScore * 100)}
          </span>
          <span className="text-xs text-muted-foreground">score</span>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span
              className={cn(
                "text-xs font-medium px-2 py-0.5 rounded",
                typeInfo.color,
                "bg-opacity-20"
              )}
              style={{
                backgroundColor: `${typeInfo.color.replace("text-", "")}20`,
              }}
            >
              {typeInfo.label}
            </span>
            <span
              className={cn(
                "text-xs font-medium px-2 py-0.5 rounded",
                PRIORITY_COLORS[recommendation.priority]
              )}
            >
              {recommendation.priority}
            </span>
            {recommendation.effortEstimate && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <HugeiconsIcon icon={Clock01Icon} className="w-3 h-3" />
                {EFFORT_LABELS[recommendation.effortEstimate]}
              </span>
            )}
          </div>

          <h3 className="font-medium text-foreground mb-1">
            {recommendation.title}
          </h3>
          <p className="text-sm text-muted-foreground line-clamp-2">
            {recommendation.description}
          </p>

          {/* Scores */}
          <div className="flex items-center gap-4 mt-3 text-xs">
            <div className="flex items-center gap-1">
              <HugeiconsIcon icon={CropIcon} className="w-3 h-3 text-[var(--tone-sand)]" />
              <span className="text-muted-foreground">Demand:</span>
              <span className="text-foreground">
                {Math.round(recommendation.demandScore * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1">
              <HugeiconsIcon icon={Target01Icon} className="w-3 h-3 text-[var(--tone-sky)]" />
              <span className="text-muted-foreground">Impact:</span>
              <span className="text-foreground">
                {Math.round(recommendation.impactScore * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1">
              <HugeiconsIcon icon={Rocket01Icon} className="w-3 h-3 text-[var(--tone-mint)]" />
              <span className="text-muted-foreground">Effort:</span>
              <span className="text-foreground">
                {Math.round(recommendation.effortScore * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        {recommendation.status === "suggested" && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleReject}
              disabled={isRejecting}
            >
              {isRejecting ? (
                <HugeiconsIcon icon={LinerIcon} className="w-4 h-4 animate-spin" />
              ) : (
                <HugeiconsIcon icon={Cancel01Icon} className="w-4 h-4" />
              )}
            </Button>
            <Button size="sm" onClick={handleApprove} disabled={isApproving}>
              {isApproving ? (
                <HugeiconsIcon icon={LinerIcon} className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <HugeiconsIcon icon={CheckmarkCircle01Icon} className="w-4 h-4 mr-1" />
                  Approve
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* Expandable Details */}
      {recommendation.rationale && (
        <div className="mt-3 pt-3 border-t border-border">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-accent hover:text-accent/80"
          >
            {expanded ? "Hide details" : "Show rationale & quotes"}
          </button>

          {expanded && (
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <h4 className="text-xs font-medium text-muted-foreground mb-1">
                  Rationale
                </h4>
                <p className="text-sm text-foreground">
                  {recommendation.rationale}
                </p>
              </div>

              {recommendation.userQuotes &&
                recommendation.userQuotes.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-2">
                      Supporting Quotes
                    </h4>
                    <div className="flex flex-col gap-2">
                      {recommendation.userQuotes.map((quote, i) => (
                        <div
                          key={i}
                          className="pl-3 border-l-2 border-accent text-sm text-muted-foreground italic"
                        >
                          "{quote.text}"
                          <span className="text-xs text-muted-foreground/70 ml-2">
                            — {quote.source}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
