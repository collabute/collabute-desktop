import { t } from "@renderer/lib/i18n";
import { useState } from "react";
import {
  UploadIcon,
  ChartBarIcon,
  LightbulbIcon,
} from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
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
    { id: "upload", label: t("Upload Feedback"), icon: UploadIcon },
    { id: "dashboard", label: t("Dashboard"), icon: ChartBarIcon },
    { id: "recommendations", label: t("Recommendations"), icon: LightbulbIcon },
  ];

  return (
    <PageScrollLayout contentClassName="space-y-8">
      <div className="flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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

      <div>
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
    </PageScrollLayout>
  );
}
