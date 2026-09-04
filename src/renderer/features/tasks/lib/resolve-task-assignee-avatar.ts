import type { ExternalTask, TeamMember } from "@shared/types";
import { getSafeAvatarUrl } from "@renderer/lib/avatar-url";
import { isNativeCollabuteProvider } from "./task-provider-display";

export function buildMemberImageByUserId(
  members: TeamMember[]
): Map<string, string | null> {
  return new Map(
    members.map((member) => [member.userId, getSafeAvatarUrl(member.image)])
  );
}

export function resolveTaskAssigneeAvatarUrl(
  task: ExternalTask,
  memberImageByUserId: Map<string, string | null>
): string | null {
  const cached = getSafeAvatarUrl(task.assigneeAvatarUrl);
  if (cached) return cached;

  if (!isNativeCollabuteProvider(task.providerType)) {
    return null;
  }

  const userId = task.assigneeUserId ?? task.assigneeExternalId;
  if (!userId) return null;

  return getSafeAvatarUrl(memberImageByUserId.get(userId));
}

export function enrichTaskAssigneeAvatar(
  task: ExternalTask,
  memberImageByUserId: Map<string, string | null>
): ExternalTask {
  const avatarUrl = resolveTaskAssigneeAvatarUrl(task, memberImageByUserId);
  if (avatarUrl === getSafeAvatarUrl(task.assigneeAvatarUrl)) {
    return task;
  }

  return { ...task, assigneeAvatarUrl: avatarUrl };
}

export function enrichTasksAssigneeAvatars(
  tasks: ExternalTask[],
  members: TeamMember[]
): ExternalTask[] {
  if (tasks.length === 0 || members.length === 0) {
    return tasks;
  }

  const memberImageByUserId = buildMemberImageByUserId(members);
  return tasks.map((task) =>
    enrichTaskAssigneeAvatar(task, memberImageByUserId)
  );
}
