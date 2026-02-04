import { useState } from "react";
import {
  TrendUp,
  TrendDown,
  Minus,
  Warning,
  Lightbulb,
  ChatText,
  ChartLine,
  Smiley,
  SmileyMeh,
  SmileySad,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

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

const TrendIcon = ({
  trend,
}: {
  trend?: "increasing" | "stable" | "decreasing";
}) => {
  if (trend === "increasing")
    return <TrendUp className="w-4 h-4 text-green-400" />;
  if (trend === "decreasing")
    return <TrendDown className="w-4 h-4 text-red-400" />;
  return <Minus className="w-4 h-4 text-zinc-500" />;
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
        <div className="text-zinc-500">Loading insights...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <Warning className="w-12 h-12 text-red-400" />
        <p className="text-zinc-300 font-medium">Failed to load insights</p>
        <p className="text-sm text-zinc-500 text-center max-w-md">
          {error.message || "An error occurred while loading insights"}
        </p>
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh}>
            Try Again
          </Button>
        )}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <ChatText className="w-12 h-12 text-zinc-600" />
        <p className="text-zinc-500">No feedback data yet</p>
        <p className="text-sm text-zinc-600">
          Upload user feedback to see insights
        </p>
      </div>
    );
  }

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "pain-points", label: `Pain Points (${data.painPoints.total})` },
    {
      id: "features",
      label: `Feature Requests (${data.featureRequests.total})`,
    },
    { id: "themes", label: "Themes" },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-zinc-100">
            Product Insights
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            {data.summary.processedFeedback} of {data.summary.totalFeedback}{" "}
            feedback items analyzed
          </p>
        </div>
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh}>
            Refresh
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-zinc-800 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
              activeTab === tab.id
                ? "bg-accent text-white"
                : "text-zinc-400 hover:text-zinc-200"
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
      <Card className="p-4 bg-zinc-900 border-zinc-800">
        <div className="flex items-center gap-2 mb-3">
          <ChartLine className="w-5 h-5 text-accent" />
          <h3 className="font-medium text-zinc-200">Summary</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-2xl font-semibold text-zinc-100">
              {data.summary.totalFeedback}
            </div>
            <div className="text-sm text-zinc-500">Total Feedback</div>
          </div>
          <div>
            <div className="text-2xl font-semibold text-zinc-100">
              {data.summary.totalInsights}
            </div>
            <div className="text-sm text-zinc-500">Insights Found</div>
          </div>
        </div>
      </Card>

      {/* Sentiment */}
      <Card className="p-4 bg-zinc-900 border-zinc-800">
        <div className="flex items-center gap-2 mb-3">
          <Smiley className="w-5 h-5 text-accent" />
          <h3 className="font-medium text-zinc-200">Sentiment</h3>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Smiley className="w-5 h-5 text-green-400" />
            <span className="text-zinc-300">{data.sentiment.positive}</span>
          </div>
          <div className="flex items-center gap-2">
            <SmileyMeh className="w-5 h-5 text-yellow-400" />
            <span className="text-zinc-300">{data.sentiment.neutral}</span>
          </div>
          <div className="flex items-center gap-2">
            <SmileySad className="w-5 h-5 text-red-400" />
            <span className="text-zinc-300">{data.sentiment.negative}</span>
          </div>
        </div>
        {sentimentTotal > 0 && (
          <div className="mt-3">
            <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
              <div
                className="bg-green-500"
                style={{
                  width: `${(data.sentiment.positive / sentimentTotal) * 100}%`,
                }}
              />
              <div
                className="bg-yellow-500"
                style={{
                  width: `${(data.sentiment.neutral / sentimentTotal) * 100}%`,
                }}
              />
              <div
                className="bg-red-500"
                style={{
                  width: `${(data.sentiment.negative / sentimentTotal) * 100}%`,
                }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Top Pain Points */}
      <Card className="p-4 bg-zinc-900 border-zinc-800">
        <button
          onClick={() => setActiveTab("pain-points")}
          className="flex items-center gap-2 mb-3 w-full text-left hover:opacity-80"
        >
          <Warning className="w-5 h-5 text-orange-400" />
          <h3 className="font-medium text-zinc-200">Top Pain Points</h3>
        </button>
        <div className="flex flex-col gap-2">
          {data.painPoints.topItems.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between text-sm"
            >
              <span className="text-zinc-300 truncate flex-1">
                {item.title}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-zinc-500">{item.frequency}x</span>
                <TrendIcon trend={item.trend} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Top Feature Requests */}
      <Card className="p-4 bg-zinc-900 border-zinc-800">
        <button
          onClick={() => setActiveTab("features")}
          className="flex items-center gap-2 mb-3 w-full text-left hover:opacity-80"
        >
          <Lightbulb className="w-5 h-5 text-yellow-400" />
          <h3 className="font-medium text-zinc-200">Top Feature Requests</h3>
        </button>
        <div className="flex flex-col gap-2">
          {data.featureRequests.topItems.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between text-sm"
            >
              <span className="text-zinc-300 truncate flex-1">
                {item.title}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-zinc-500">{item.frequency}x</span>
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
          <h3 className="text-sm font-medium text-zinc-400 mb-3 flex items-center gap-2">
            <TrendUp className="w-4 h-4 text-green-400" />
            Trending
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
        <h3 className="text-sm font-medium text-zinc-400 mb-3">
          All {type === "pain_point" ? "Pain Points" : "Feature Requests"}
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
    <Card className="p-4 bg-zinc-900 border-zinc-800">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            {type === "pain_point" ? (
              <Warning className="w-4 h-4 text-orange-400 flex-shrink-0" />
            ) : (
              <Lightbulb className="w-4 h-4 text-yellow-400 flex-shrink-0" />
            )}
            <h4 className="font-medium text-zinc-200">{item.title}</h4>
          </div>
          {item.description && (
            <p className="text-sm text-zinc-400 mt-1">{item.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="text-center">
            <div className="font-medium text-zinc-200">{item.frequency}</div>
            <div className="text-xs text-zinc-500">mentions</div>
          </div>
          {item.impactScore !== undefined && (
            <div className="text-center">
              <div className="font-medium text-zinc-200">
                {Math.round(item.impactScore * 100)}%
              </div>
              <div className="text-xs text-zinc-500">impact</div>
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
              ? "Hide quotes"
              : `Show ${item.sourceQuotes.length} user quotes`}
          </button>
          {expanded && (
            <div className="mt-2 flex flex-col gap-2">
              {item.sourceQuotes.slice(0, 3).map((quote, i) => (
                <div
                  key={i}
                  className="pl-3 border-l-2 border-zinc-700 text-sm text-zinc-400 italic"
                >
                  "{quote.text}"
                  <span className="text-xs text-zinc-500 ml-2">
                    — {quote.sourceType}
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
  const maxFrequency = Math.max(...themes.map((t) => t.frequency), 1);

  return (
    <div className="flex flex-col gap-3">
      {themes.map((theme, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="w-32 text-sm text-zinc-300 truncate">{theme.name}</div>
          <div className="flex-1 h-6 bg-zinc-800 rounded-full overflow-hidden relative">
            <div
              className="h-full bg-accent rounded-full transition-all"
              style={{ width: `${(theme.frequency / maxFrequency) * 100}%` }}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
              {theme.frequency} mentions
            </span>
          </div>
          <TrendIcon trend={theme.trend} />
        </div>
      ))}
    </div>
  );
}
