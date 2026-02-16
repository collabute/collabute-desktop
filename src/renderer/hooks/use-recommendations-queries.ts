import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { recommendationsKeys, insightsKeys } from "./query-keys";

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

interface RecommendationsListResponse {
  recommendations: Recommendation[];
  total: number;
  limit: number;
  offset: number;
}

interface ApproveRecommendationRequest {
  createTask?: boolean;
  taskTitle?: string;
  taskDescription?: string;
}

/**
 * Get list of recommendations with optional filters
 */
export function useRecommendations(filters?: {
  status?: string;
  priority?: string;
}) {
  return useQuery({
    queryKey: recommendationsKeys.list(filters),
    queryFn: async () => {
      return (await window.collabute.recommendations.list(filters)) as RecommendationsListResponse;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 15 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Generate new recommendations
 */
export function useGenerateRecommendations() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      return await window.collabute.recommendations.generate();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recommendationsKeys.all });
      queryClient.invalidateQueries({ queryKey: insightsKeys.all });
    },
  });
}

/**
 * Approve a recommendation and optionally create a task
 */
export function useApproveRecommendation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      options,
    }: {
      id: string;
      options?: ApproveRecommendationRequest;
    }) => {
      return await window.collabute.recommendations.approve(id, options);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recommendationsKeys.all });
      queryClient.invalidateQueries({ queryKey: insightsKeys.all });
    },
  });
}

/**
 * Reject a recommendation with optional reason
 */
export function useRejectRecommendation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      reason,
    }: {
      id: string;
      reason?: string;
    }) => {
      return await window.collabute.recommendations.reject(id, reason);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recommendationsKeys.all });
    },
  });
}
