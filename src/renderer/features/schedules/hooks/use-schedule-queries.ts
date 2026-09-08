import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateScheduleInput,
  Schedule,
  ScheduleRun,
  ScheduleStatus,
  UpdateScheduleInput,
} from "@shared/types";
import { scheduleKeys } from "@renderer/hooks/query-keys";

export { scheduleKeys };

export function useSchedules() {
  return useQuery({
    queryKey: scheduleKeys.list(),
    queryFn: async () => {
      const result = await window.collabute.schedules.list();
      return result.schedules;
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useSchedule(scheduleId: string | null) {
  return useQuery({
    queryKey: scheduleKeys.detail(scheduleId ?? ""),
    queryFn: () => window.collabute.schedules.get(scheduleId!),
    enabled: Boolean(scheduleId),
    staleTime: 15 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useScheduleRuns(scheduleId: string | null) {
  return useQuery({
    queryKey: scheduleKeys.runs(scheduleId ?? ""),
    queryFn: async () => {
      const result = await window.collabute.schedules.listRuns(scheduleId!);
      return result.runs;
    },
    enabled: Boolean(scheduleId),
    staleTime: 15 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 15 * 1000,
  });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateScheduleInput) =>
      window.collabute.schedules.create(input),
    onSuccess: (created) => {
      queryClient.setQueryData<Schedule[]>(scheduleKeys.list(), (old) =>
        old ? [created, ...old] : [created]
      );
      queryClient.setQueryData(scheduleKeys.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.lists() });
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      scheduleId,
      input,
    }: {
      scheduleId: string;
      input: UpdateScheduleInput;
    }) => window.collabute.schedules.update(scheduleId, input),
    onMutate: async ({ scheduleId, input }) => {
      await queryClient.cancelQueries({ queryKey: scheduleKeys.all });

      const previousList = queryClient.getQueryData<Schedule[]>(
        scheduleKeys.list()
      );
      const previousDetail = queryClient.getQueryData<Schedule>(
        scheduleKeys.detail(scheduleId)
      );

      const patch = (schedule: Schedule): Schedule => ({
        ...schedule,
        ...input,
        scheduleSpec: input.scheduleSpec ?? schedule.scheduleSpec,
        deadlineSpec:
          input.deadlineSpec !== undefined
            ? input.deadlineSpec
            : schedule.deadlineSpec,
        delivery: input.delivery ?? schedule.delivery,
        context:
          input.context !== undefined ? input.context : schedule.context,
      });

      queryClient.setQueryData<Schedule[]>(scheduleKeys.list(), (old) =>
        old?.map((s) => (s.id === scheduleId ? patch(s) : s))
      );
      if (previousDetail) {
        queryClient.setQueryData(
          scheduleKeys.detail(scheduleId),
          patch(previousDetail)
        );
      }

      return { previousList, previousDetail };
    },
    onError: (_err, { scheduleId }, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(scheduleKeys.list(), context.previousList);
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(
          scheduleKeys.detail(scheduleId),
          context.previousDetail
        );
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(scheduleKeys.detail(updated.id), updated);
      queryClient.setQueryData<Schedule[]>(scheduleKeys.list(), (old) =>
        old?.map((s) => (s.id === updated.id ? updated : s))
      );
    },
    onSettled: (_data, _err, { scheduleId }) => {
      void queryClient.invalidateQueries({
        queryKey: scheduleKeys.detail(scheduleId),
      });
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.lists() });
    },
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (scheduleId: string) =>
      window.collabute.schedules.delete(scheduleId),
    onSuccess: (_void, scheduleId) => {
      queryClient.setQueryData<Schedule[]>(scheduleKeys.list(), (old) =>
        old?.filter((s) => s.id !== scheduleId)
      );
      queryClient.removeQueries({ queryKey: scheduleKeys.detail(scheduleId) });
      queryClient.removeQueries({ queryKey: scheduleKeys.runs(scheduleId) });
    },
  });
}

export function useRunScheduleNow() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (scheduleId: string) =>
      window.collabute.schedules.runNow(scheduleId),
    onSuccess: (result, scheduleId) => {
      if (result?.run) {
        queryClient.setQueryData<Schedule>(
          scheduleKeys.detail(scheduleId),
          (current) =>
            current ? { ...current, lastRun: result.run } : current
        );
        queryClient.setQueryData<Schedule[]>(scheduleKeys.list(), (current) =>
          current?.map((schedule) =>
            schedule.id === scheduleId
              ? { ...schedule, lastRun: result.run }
              : schedule
          )
        );
      }
      void queryClient.invalidateQueries({
        queryKey: scheduleKeys.runs(scheduleId),
      });
      void queryClient.invalidateQueries({
        queryKey: scheduleKeys.detail(scheduleId),
      });
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.lists() });
    },
  });
}

export function useCancelScheduleRun() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ scheduleId, runId }: { scheduleId: string; runId: string }) =>
      window.collabute.schedules.cancelRun(scheduleId, runId),
    onSuccess: (_void, { scheduleId, runId }) => {
      queryClient.setQueryData<ScheduleRun[]>(scheduleKeys.runs(scheduleId), (old) =>
        old?.filter((run) => run.id !== runId)
      );
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.runs(scheduleId) });
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.detail(scheduleId) });
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.lists() });
    },
  });
}

export function useSetScheduleStatus() {
  const update = useUpdateSchedule();

  return {
    ...update,
    mutate: (scheduleId: string, status: Extract<ScheduleStatus, "active" | "paused">) =>
      update.mutate({ scheduleId, input: { status } }),
    mutateAsync: (
      scheduleId: string,
      status: Extract<ScheduleStatus, "active" | "paused">
    ) => update.mutateAsync({ scheduleId, input: { status } }),
  };
}
