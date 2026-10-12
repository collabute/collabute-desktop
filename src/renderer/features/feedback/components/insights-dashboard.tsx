import { HugeiconsIcon, TrendUpIcon } from "@renderer/lib/hugeicons";
import {
  BulbIcon,
  CallMinus02Icon,
  ChartLineData01Icon,
  Chat01Icon,
  SmileIcon,
  TradeDownIcon,
  UserWarning01Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { Card } from "@renderer/components/ui/card";

// Types
interface InsightItem {
  id: string;
  title: string;
  description?: string;
  frequency: number;
  impactScore?: number;
  trend?: "increasing" | "stable" | "decreasing";
  sourceQuotes?: Array<{
    text: string;
    sourceType: string;
  }>;
}

interface DashboardData {
  painPoints: {
    total: number;
    topItems: InsightItem[];
    trending: InsightItem[];
  };
  featureRequests: {
    total: number;
    topItems: InsightItem[];
    trending: InsightItem[];
  };
  themes: Array<{
    name: string;
    frequency: number;
    trend?: "increasing" | "stable" | "decreasing";
  }>;
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
    averageScore: number;
  };
  summary: {
    totalFeedback: number;
    processedFeedback: number;
    totalInsights: number;
    lastProcessedAt: string | null;
  };
}

interface InsightsDashboardProps {
  data: DashboardData | null;
  isLoading: boolean;
  error?: Error | null;
  onRefresh?: () => void;
}

type ActiveTab = "overview" | "pain-points" | "features" | "themes";

function formatCount(value: number): string {
  return new Intl.NumberFormat(getIntlLocale()).format(value);
}

function sourceTypeLabel(sourceType: string): string {
  switch (sourceType) {
    case "interview":
      return t("User Interview");
    case "survey":
      return t("Survey Response");
    case "support_ticket":
      return t("Support Ticket");
    case "manual":
      return t("Manual Entry");
    default:
      return sourceType;
  }
}

const TrendIcon = ({
  trend,
}: {
  trend?: "increasing" | "stable" | "decreasing";
}) => {
  if (trend === "increasing")
    return <TrendUpIcon className="w-4 h-4 text-[var(--tone-mint)]" />;
  if (trend === "decreasing")
    return (
      <HugeiconsIcon
        icon={TradeDownIcon}
        className="w-4 h-4 text-[var(--tone-rose)]"
      />
    );
  return (
    <HugeiconsIcon
      icon={CallMinus02Icon}
      className="w-4 h-4 text-muted-foreground"
    />
  );
};

export function InsightsDashboard({
  data,
  isLoading,
  error,
  onRefresh,
}: InsightsDashboardProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">{t("Loading insights...")}</div>
      </div>
    );
  }

  if (error) {
    const isAuthError = error.message?.includes("Not authenticated");
    const isConnectionError = error.message?.includes("Cannot connect");

    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <HugeiconsIcon
          icon={UserWarning01Icon}
          className="w-12 h-12 text-destructive"
        />
        <p className="text-foreground font-medium">
          {isAuthError
            ? t("Authentication required")
            : isConnectionError
              ? t("Connection failed")
              : t("Failed to load insights")}
        </p>
        <p className="text-sm text-muted-foreground text-center max-w-md">
          {error.message || t("An error occurred while loading insights")}
        </p>
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh}>
            {t("Try again")}
          </Button>
        )}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <HugeiconsIcon
          icon={Chat01Icon}
          className="w-12 h-12 text-muted-foreground"
        />
        <p className="text-muted-foreground">{t("No feedback data yet")}</p>
        <p className="text-sm text-muted-foreground/70">
          {t("Upload user feedback to see insights")}
        </p>
      </div>
    );
  }

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: "overview", label: t("Overview") },
    {
      id: "pain-points",
      label: t("Pain Points ({count})", { count: data.painPoints.total }),
    },
    {
      id: "features",
      label: t("Feature Requests ({count})", {
        count: data.featureRequests.total,
      }),
    },
    { id: "themes", label: t("Themes") },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("Product Insights")}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t("{processed} of {total} feedback items analyzed", {
              processed: data.summary.processedFeedback,
              total: data.summary.totalFeedback,
            })}
          </p>
        </div>
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh}>
            {t("Refresh")}
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
              activeTab === tab.id
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === "overview" && (
        <OverviewTab data={data} setActiveTab={setActiveTab} />
      )}
      {activeTab === "pain-points" && (
        <InsightsListTab
          items={data.painPoints.topItems}
          trending={data.painPoints.trending}
          type="pain_point"
        />
      )}
      {activeTab === "features" && (
        <InsightsListTab
          items={data.featureRequests.topItems}
          trending={data.featureRequests.trending}
          type="feature_request"
        />
      )}
      {activeTab === "themes" && <ThemesTab themes={data.themes} />}
    </div>
  );
}

function OverviewTab({
  data,
  setActiveTab,
}: {
  data: DashboardData;
  setActiveTab: (tab: ActiveTab) => void;
}) {
  const sentimentTotal =
    data.sentiment.positive + data.sentiment.neutral + data.sentiment.negative;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Summary Stats */}
      <Card className="p-4 bg-card border-border">
        <div className="flex items-center gap-2 mb-3">
          <HugeiconsIcon
            icon={ChartLineData01Icon}
            className="w-5 h-5 text-accent"
          />
          <h3 className="font-medium text-foreground">{t("Summary")}</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-2xl font-semibold text-foreground">
              {formatCount(data.summary.totalFeedback)}
            </div>
            <div className="text-sm text-muted-foreground">
              {t("Total Feedback")}
            </div>
          </div>
          <div>
            <div className="text-2xl font-semibold text-foreground">
              {formatCount(data.summary.totalInsights)}
            </div>
            <div className="text-sm text-muted-foreground">
              {t("Insights Found")}
            </div>
          </div>
        </div>
      </Card>

      {/* Sentiment */}
      <Card className="p-4 bg-card border-border">
        <div className="flex items-center gap-2 mb-3">
          <HugeiconsIcon icon={SmileIcon} className="w-5 h-5 text-accent" />
          <h3 className="font-medium text-foreground">{t("Sentiment")}</h3>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={SmileIcon}
              className="w-5 h-5 text-[var(--tone-mint)]"
            />
            <span className="text-foreground">
              {formatCount(data.sentiment.positive)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={SmileIcon}
              className="w-5 h-5 text-[var(--tone-sand)]"
            />
            <span className="text-foreground">
              {formatCount(data.sentiment.neutral)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={SmileIcon}
              className="w-5 h-5 text-[var(--tone-rose)]"
            />
            <span className="text-foreground">
              {formatCount(data.sentiment.negative)}
            </span>
          </div>
        </div>
        {sentimentTotal > 0 && (
          <div className="mt-3">
            <div className="h-2 rounded-full bg-muted overflow-hidden flex">
              <div
                className="bg-[var(--tone-mint)]"
                style={{
                  width: `${(data.sentiment.positive / sentimentTotal) * 100}%`,
                }}
              />
              <div
                className="bg-[var(--tone-sand)]"
                style={{
                  width: `${(data.sentiment.neutral / sentimentTotal) * 100}%`,
                }}
              />
              <div
                className="bg-[var(--tone-rose)]"
                style={{
                  width: `${(data.sentiment.negative / sentimentTotal) * 100}%`,
                }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Top Pain Points */}
      <Card className="p-4 bg-card border-border">
        <button
          onClick={() => setActiveTab("pain-points")}
          className="flex items-center gap-2 mb-3 w-full text-start hover:opacity-80"
        >
          <HugeiconsIcon
            icon={UserWarning01Icon}
            className="w-5 h-5 text-[var(--tone-peach)]"
          />
          <h3 className="font-medium text-foreground">
            {t("Top Pain Points")}
          </h3>
        </button>
        <div className="flex flex-col gap-2">
          {data.painPoints.topItems.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between text-sm"
            >
              <span dir="auto" className="text-foreground truncate flex-1">
                {item.title}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">
                  {t("{count}x", { count: item.frequency })}
                </span>
                <TrendIcon trend={item.trend} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Top Feature Requests */}
      <Card className="p-4 bg-card border-border">
        <button
          onClick={() => setActiveTab("features")}
          className="flex items-center gap-2 mb-3 w-full text-start hover:opacity-80"
        >
          <HugeiconsIcon
            icon={BulbIcon}
            className="w-5 h-5 text-[var(--tone-sand)]"
          />
          <h3 className="font-medium text-foreground">
            {t("Top Feature Requests")}
          </h3>
        </button>
        <div className="flex flex-col gap-2">
          {data.featureRequests.topItems.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between text-sm"
            >
              <span dir="auto" className="text-foreground truncate flex-1">
                {item.title}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">
                  {t("{count}x", { count: item.frequency })}
                </span>
                <TrendIcon trend={item.trend} />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function InsightsListTab({
  items,
  trending,
  type,
}: {
  items: InsightItem[];
  trending: InsightItem[];
  type: "pain_point" | "feature_request";
}) {
  return (
    <div className="flex flex-col gap-6">
      {/* Trending */}
      {trending.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
            <TrendUpIcon className="w-4 h-4 text-[var(--tone-mint)]" />
            {t("Trending")}
          </h3>
          <div className="grid gap-3">
            {trending.map((item) => (
              <InsightCard key={item.id} item={item} type={type} />
            ))}
          </div>
        </div>
      )}

      {/* All Items */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3">
          {type === "pain_point"
            ? t("All Pain Points")
            : t("All Feature Requests")}
        </h3>
        <div className="grid gap-3">
          {items.map((item) => (
            <InsightCard key={item.id} item={item} type={type} />
          ))}
        </div>
      </div>
    </div>
  );
}

function InsightCard({
  item,
  type,
}: {
  item: InsightItem;
  type: "pain_point" | "feature_request";
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            {type === "pain_point" ? (
              <HugeiconsIcon
                icon={UserWarning01Icon}
                className="w-4 h-4 text-[var(--tone-peach)] flex-shrink-0"
              />
            ) : (
              <HugeiconsIcon
                icon={BulbIcon}
                className="w-4 h-4 text-[var(--tone-sand)] flex-shrink-0"
              />
            )}
            <h4 dir="auto" className="font-medium text-foreground">
              {item.title}
            </h4>
          </div>
          {item.description && (
            <p dir="auto" className="text-sm text-muted-foreground mt-1">
              {item.description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="text-center">
            <div className="font-medium text-foreground">
              {formatCount(item.frequency)}
            </div>
            <div className="text-xs text-muted-foreground">{t("mentions")}</div>
          </div>
          {item.impactScore !== undefined && (
            <div className="text-center">
              <div className="font-medium text-foreground">
                {new Intl.NumberFormat(getIntlLocale(), {
                  style: "percent",
                }).format(Math.round(item.impactScore * 100) / 100)}
              </div>
              <div className="text-xs text-muted-foreground">{t("impact")}</div>
            </div>
          )}
          <TrendIcon trend={item.trend} />
        </div>
      </div>

      {/* Quotes */}
      {item.sourceQuotes && item.sourceQuotes.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-accent hover:text-accent/80"
          >
            {expanded
              ? t("Hide quotes")
              : t("Show {count} user quotes", {
                  count: item.sourceQuotes.length,
                })}
          </button>
          {expanded && (
            <div className="mt-2 flex flex-col gap-2">
              {item.sourceQuotes.slice(0, 3).map((quote, i) => (
                <div
                  key={i}
                  className="ps-3 border-s-2 border-border text-sm text-muted-foreground italic"
                >
                  <span dir="auto">"{quote.text}"</span>
                  <span className="text-xs text-muted-foreground/70 ms-2">
                    — {sourceTypeLabel(quote.sourceType)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function ThemesTab({
  themes,
}: {
  themes: Array<{
    name: string;
    frequency: number;
    trend?: "increasing" | "stable" | "decreasing";
  }>;
}) {
  const maxFrequency = Math.max(...themes.map((theme) => theme.frequency), 1);

  return (
    <div className="flex flex-col gap-3">
      {themes.map((theme, i) => (
        <div key={i} className="flex items-center gap-4">
          <div dir="auto" className="w-32 text-sm text-foreground truncate">
            {theme.name}
          </div>
          <div className="flex-1 h-6 bg-muted rounded-full overflow-hidden relative">
            <div
              className="h-full bg-accent rounded-full transition-all"
              style={{ width: `${(theme.frequency / maxFrequency) * 100}%` }}
            />
            <span className="absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              {t("{count} mentions", { count: theme.frequency })}
            </span>
          </div>
          <TrendIcon trend={theme.trend} />
        </div>
      ))}
    </div>
  );
}
