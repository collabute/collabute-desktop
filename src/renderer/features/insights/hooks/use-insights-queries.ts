import { useQuery } from "@tanstack/react-query";
import { insightsKeys } from "@renderer/hooks/query-keys";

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
      return (await window.collabute.insights.dashboard()) as DashboardData;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes — dashboard is expensive, cache longer
    gcTime: 15 * 60 * 1000,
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
      return window.collabute.insights.painPoints(
        options
      ) as Promise<InsightsListResponse>;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

/**
 * Get paginated feature requests
 */
export function useFeatureRequests(options?: {
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: insightsKeys.featureRequests(options),
    queryFn: async () => {
      return window.collabute.insights.featureRequests(
        options
      ) as Promise<InsightsListResponse>;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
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
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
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
    staleTime: 10 * 60 * 1000, // 10 minutes — trends don't change often
    gcTime: 30 * 60 * 1000,
  });
}
