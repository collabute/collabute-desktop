import { useState } from "react";
import { UploadIcon, ChartBarIcon, LightbulbIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { FeedbackUpload } from "@renderer/features/feedback/components/feedback-upload";
import { InsightsDashboard } from "@renderer/features/feedback/components/insights-dashboard";
import { BuildRecommendationsView } from "@renderer/features/feedback/components/build-recommendations-view";
import { useInsightsDashboard } from "@renderer/features/insights/hooks/use-insights-queries";
import {
  useRecommendations,
  useApproveRecommendation,
  useRejectRecommendation,
  useGenerateRecommendations,
} from "@renderer/features/insights/hooks/use-recommendations-queries";
import { useQueryClient } from "@tanstack/react-query";
import { insightsKeys } from "@renderer/hooks/query-keys";

type TabId = "upload" | "dashboard" | "recommendations";

export function InsightsContainerView() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const queryClient = useQueryClient();

  // Data hooks
  const {
    data: dashboardData,
    isLoading: isDashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useInsightsDashboard();
  const {
    data: recommendationsData,
    isLoading: isRecommendationsLoading,
    error: recommendationsError,
  } = useRecommendations();
  const approveMutation = useApproveRecommendation();
  const rejectMutation = useRejectRecommendation();
  const generateMutation = useGenerateRecommendations();

  const handleUploadComplete = () => {
    // Refresh dashboard and switch to it
    queryClient.invalidateQueries({ queryKey: insightsKeys.all });
    setActiveTab("dashboard");
  };

  const handleApprove = async (id: string, createTask?: boolean) => {
    await approveMutation.mutateAsync({ id, options: { createTask } });
  };

  const handleReject = async (id: string, reason?: string) => {
    await rejectMutation.mutateAsync({ id, reason });
  };

  const handleGenerateNew = async () => {
    await generateMutation.mutateAsync();
  };

  const tabs: { id: TabId; label: string; icon: typeof UploadIcon }[] = [
    { id: "upload", label: "Upload Feedback", icon: UploadIcon },
    { id: "dashboard", label: "Dashboard", icon: ChartBarIcon },
    { id: "recommendations", label: "Recommendations", icon: LightbulbIcon },
  ];

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Tab Navigation */}
      <div className="border-b border-border px-6">
        <div className="flex gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2",
                  activeTab === tab.id
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon
                  size={16}
                  weight={activeTab === tab.id ? "fill" : "regular"}
                />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "upload" && (
          <FeedbackUpload onUploadComplete={handleUploadComplete} />
        )}
        {activeTab === "dashboard" && (
          <InsightsDashboard
            data={dashboardData ?? null}
            isLoading={isDashboardLoading}
            error={dashboardError ?? undefined}
            onRefresh={() => refetchDashboard()}
          />
        )}
        {activeTab === "recommendations" && (
          <BuildRecommendationsView
            recommendations={recommendationsData?.recommendations ?? []}
            isLoading={isRecommendationsLoading}
            error={recommendationsError ?? undefined}
            onApprove={handleApprove}
            onReject={handleReject}
            onGenerateNew={handleGenerateNew}
          />
        )}
      </div>
    </div>
  );
}
