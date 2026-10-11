import type { IpcOverrides } from "../home-redesign/mock-ipc";
import { DEFAULT_DICTATION_SHORTCUT } from "../../src/shared/dictation-shortcut";

export const settingsMocks: IpcOverrides = {
  permissions: {
    check: async () => ({ microphone: "granted", screen: "denied", notifications: "granted" }),
    startMonitoring: async () => undefined,
    onChanged: () => () => {},
  },
  dictation: {
    getShortcut: async () => DEFAULT_DICTATION_SHORTCUT,
    getHistory: async () => [
      { id: "d1", text: "Can you send Maya the pricing deck before Thursday's review?", createdAt: new Date(Date.now() - 40 * 60000).toISOString() },
      { id: "d2", text: "Note for standup: the redirect fix is merged, session refresh is next.", createdAt: new Date(Date.now() - 26 * 3600000).toISOString() },
    ],
    onHistory: () => () => {},
    getAllowance: async () => ({ limited: true, used: 1840, limit: 5000 }),
  },
  org: {
    getSettings: async () => ({
      id: "os1", organizationId: "o1", displayName: "Collabute", timezone: null,
      allowMemberInvites: true, requireAdminApproval: true,
      meetingAutoShareMode: "selected", meetingAutoShareUserIds: ["u2", "u4"],
      defaultTaskDestination: "LINEAR", createdAt: "2026-01-04T10:00:00Z", updatedAt: "2026-10-01T10:00:00Z",
    }),
    getActivityLog: async () => [
      { id: "a1", organizationId: "o1", actorId: "u1", actorName: "Behrooz Evans", actorEmail: "behrooz@collabute.com", action: "MEMBER_INVITED", resourceType: "INVITATION", resourceId: null, metadata: {}, createdAt: "2026-10-08T10:00:00Z" },
      { id: "a2", organizationId: "o1", actorId: "u2", actorName: "Sara Chen", actorEmail: "sara@collabute.com", action: "SETTINGS_UPDATED", resourceType: "ORGANIZATION", resourceId: null, metadata: {}, createdAt: "2026-10-06T15:20:00Z" },
    ],
    getMyPermissions: async () => ({
      role: "owner",
      organizationId: "o1",
      permissions: ["org:view", "org:update", "member:view", "member:invite", "member:remove", "member:role_update", "integration:view", "integration:connect", "integration:disconnect", "integration:configure"],
    }),
  },
  team: {
    getMembers: async () => [],
    listMembers: async () => [
      { id: "m1", userId: "u1", name: "Behrooz Evans", email: "behrooz@collabute.com", role: "owner", jobTitle: "Founder", image: null, joinedAt: "2026-01-04T10:00:00Z" },
      { id: "m2", userId: "u2", name: "Sara Chen", email: "sara@collabute.com", role: "admin", jobTitle: "Engineering", image: null, joinedAt: "2026-02-11T10:00:00Z" },
      { id: "m3", userId: "u3", name: "Leo Park", email: "leo@collabute.com", role: "member", jobTitle: "Engineering", image: null, joinedAt: "2026-03-02T10:00:00Z" },
      { id: "m4", userId: "u4", name: "Maya Ross", email: "maya@collabute.com", role: "pm", jobTitle: "Product", image: null, joinedAt: "2026-04-20T10:00:00Z" },
    ],
    listInvitations: async () => [
      { id: "i1", email: "dana@collabute.com", role: "member", status: "pending", expiresAt: "2026-10-20T10:00:00Z", createdAt: "2026-10-08T10:00:00Z", inviterName: "Behrooz Evans" },
      { id: "i2", email: "priya@collabute.com", role: "member", status: "pending_approval", expiresAt: "2026-10-20T10:00:00Z", createdAt: "2026-10-09T10:00:00Z", inviterName: "Leo Park" },
    ],
  },
  imessage: {
    getStatus: async () => ({
      connected: true, enabled: true, status: "active", phoneNumber: "+1 415 555 0142",
      appleIdEmail: null, deviceName: "Behrooz’s iPhone", lastSeenAt: new Date(Date.now() - 12 * 60000).toISOString(),
      verifiedAt: "2026-09-12T10:00:00Z", error: null, pendingSetup: null,
      settings: { meetingPrepEnabled: true, followUpsEnabled: true, afterMeetingAnnouncementsEnabled: false, quietHoursEnabled: true, quietHoursStart: "21:00", quietHoursEnd: "08:00", timezone: "Asia/Dubai", tone: "balanced" },
    }),
  },
};
