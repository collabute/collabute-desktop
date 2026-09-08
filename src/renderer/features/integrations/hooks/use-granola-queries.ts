import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GranolaImportJob } from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import { granolaJobPollIntervalMs } from "../lib/granola-import-state";
import { integrationsStatusKeys } from "./use-integrations-status";

export const granolaKeys = {
  all: ["granola"] as const,
  status: () => [...granolaKeys.all, "status"] as const,
  job: (jobId: string) => [...granolaKeys.all, "job", jobId] as const,
};

export function useGranolaStatus() {
  return useQuery({
    queryKey: granolaKeys.status(),
    queryFn: () => window.collabute.granola.getStatus(),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useConnectGranola() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (apiKey: string) => window.collabute.granola.connect(apiKey),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "granola",
      });
      queryClient.invalidateQueries({ queryKey: granolaKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "granola",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

export function useDisconnectGranola() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.granola.disconnect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: granolaKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

export function usePreviewGranolaImport() {
  return useMutation({
    mutationFn: () => window.collabute.granola.previewImport(),
  });
}

export function usePreviewGranolaCsvImport() {
  return useMutation({
    mutationFn: (csv: string) => window.collabute.granola.previewCsvImport(csv),
  });
}

export function useStartGranolaImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => window.collabute.granola.startImport(jobId),
    onSuccess: (job) => {
      queryClient.setQueryData(granolaKeys.job(job.id), job);
      queryClient.invalidateQueries({ queryKey: granolaKeys.status() });
    },
  });
}

/** Polls while the gateway worker is still ingesting; stops once terminal. */
export function useGranolaImportJob(jobId: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: granolaKeys.job(jobId ?? "none"),
    queryFn: async () => {
      const job = await window.collabute.granola.getImportStatus(jobId ?? "");
      if (job.status === "completed" || job.status === "failed") {
        queryClient.invalidateQueries({ queryKey: granolaKeys.status() });
      }
      return job;
    },
    enabled: jobId !== null,
    refetchInterval: (query) =>
      granolaJobPollIntervalMs(
        query.state.data as GranolaImportJob | undefined
      ),
  });
}
