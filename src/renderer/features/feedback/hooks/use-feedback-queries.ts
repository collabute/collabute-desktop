import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { feedbackKeys, insightsKeys } from "@renderer/hooks/query-keys";

interface FeedbackItem {
  id: string;
  title: string;
  content: string;
  sourceType: "interview" | "survey" | "support_ticket" | "manual";
  createdAt: string;
  processedAt?: string;
  status: "pending" | "processing" | "completed" | "failed";
}

interface FeedbackListResponse {
  items: FeedbackItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface UploadFeedbackRequest {
  sourceType: string;
  title: string;
  content: string;
  files?: File[];
}

/**
 * Upload new feedback with optional file attachments
 */
export function useUploadFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UploadFeedbackRequest) => {
      // Convert File objects to serializable format for IPC
      const fileData = await Promise.all(
        (data.files || []).map(async (file) => {
          const arrayBuffer = await file.arrayBuffer();
          return {
            name: file.name,
            data: Array.from(new Uint8Array(arrayBuffer)),
            type: file.type,
          };
        })
      );

      return window.collabute.feedback.upload({
        sourceType: data.sourceType,
        title: data.title,
        content: data.content,
        files: fileData,
      });
    },
    onSuccess: () => {
      // Invalidate feedback list and insights dashboard
      queryClient.invalidateQueries({ queryKey: feedbackKeys.all });
      queryClient.invalidateQueries({ queryKey: ["insights"] });
      queryClient.invalidateQueries({ queryKey: insightsKeys.all });
    },
  });
}

/**
 * Get paginated list of feedback items
 */
export function useFeedbackList(filters?: {
  page?: number;
  limit?: number;
  sourceType?: string;
}) {
  return useQuery({
    queryKey: feedbackKeys.list(filters),
    queryFn: async () => {
      return window.collabute.feedback.list(
        filters
      ) as Promise<FeedbackListResponse>;
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000,
  });
}

/**
 * Get single feedback item details
 */
export function useFeedbackItem(id: string) {
  return useQuery({
    queryKey: feedbackKeys.detail(id),
    queryFn: async () => {
      return window.collabute.feedback.get(id) as Promise<FeedbackItem>;
    },
    enabled: !!id,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

/**
 * Search feedback items
 */
export function useSearchFeedback(query: string) {
  return useQuery({
    queryKey: feedbackKeys.search(query),
    queryFn: async () => {
      return window.collabute.feedback.search(
        query
      ) as Promise<FeedbackListResponse>;
    },
    enabled: query.length > 0,
    staleTime: 60 * 1000, // 1 minute — search results can be cached briefly
    gcTime: 5 * 60 * 1000,
  });
}
