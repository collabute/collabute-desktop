import { useQuery } from "@tanstack/react-query";
import { insightsKeys } from "./query-keys";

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

interface InsightsListResponse {
  insights: InsightItem[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * Get full insights dashboard data
 */
export function useInsightsDashboard() {
  return useQuery({
    queryKey: insightsKeys.dashboard(),
    queryFn: async () => {
      const result = await window.collabute.insights.dashboard();
      if (!result) {
        throw new Error("Failed to load insights dashboard");
      }
      return result as DashboardData;
    },
    retry: 1,
  });
}

/**
 * Get paginated pain points
 */
export function usePainPoints(options?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: insightsKeys.painPoints(options),
    queryFn: async () => {
      return window.collabute.insights.painPoints(options) as Promise<InsightsListResponse>;
    },
  });
}

/**
 * Get paginated feature requests
 */
export function useFeatureRequests(options?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: insightsKeys.featureRequests(options),
    queryFn: async () => {
      return window.collabute.insights.featureRequests(options) as Promise<InsightsListResponse>;
    },
  });
}

/**
 * Get single insight details
 */
export function useInsightDetail(id: string) {
  return useQuery({
    queryKey: insightsKeys.detail(id),
    queryFn: async () => {
      return window.collabute.insights.detail(id) as Promise<InsightItem>;
    },
    enabled: !!id,
  });
}

/**
 * Get trend data for insights
 */
export function useTrends(timeRange?: string) {
  return useQuery({
    queryKey: insightsKeys.trends(timeRange),
    queryFn: async () => {
      return window.collabute.insights.trends(timeRange) as Promise<{
        painPoints: Array<{ date: string; count: number }>;
        featureRequests: Array<{ date: string; count: number }>;
        sentiment: Array<{ date: string; score: number }>;
      }>;
    },
  });
}
