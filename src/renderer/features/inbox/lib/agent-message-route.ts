/**
 * Where an agent message's app path (`actionUrl` starting with `/`) leads.
 * The app has no URL router, so known paths map onto the views and
 * selections App.tsx already has; unknown paths open nothing.
 */
export type AgentMessageRoute =
  | { kind: "view"; view: "home" | "meetings" | "dictation" | "settings" }
  | { kind: "activity"; tab: "jobs" | "inbox" | "scheduled" }
  | { kind: "chat"; sessionId: string }
  | { kind: "meeting"; meetingId: string }
  | { kind: "schedule"; scheduleId: string };

const ID = /^[A-Za-z0-9_-]{1,128}$/;

export function resolveAgentMessageRoute(
  path: string
): AgentMessageRoute | null {
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  const segments = pathname.split("/").filter(Boolean);
  const [section, id, ...rest] = segments;
  if (rest.length > 0) return null;
  if (id !== undefined && !ID.test(id)) return null;

  switch (section) {
    case undefined:
    case "home":
      return id === undefined ? { kind: "view", view: "home" } : null;
    case "meetings":
      return id === undefined
        ? { kind: "view", view: "meetings" }
        : { kind: "meeting", meetingId: id };
    case "dictation":
    case "settings":
      return id === undefined ? { kind: "view", view: section } : null;
    case "activity":
      if (id === undefined) return { kind: "activity", tab: "inbox" };
      return id === "jobs" || id === "inbox" || id === "scheduled"
        ? { kind: "activity", tab: id }
        : null;
    case "inbox":
      return id === undefined ? { kind: "activity", tab: "inbox" } : null;
    case "chat":
      return id === undefined ? null : { kind: "chat", sessionId: id };
    case "schedules":
      return id === undefined
        ? { kind: "activity", tab: "scheduled" }
        : { kind: "schedule", scheduleId: id };
    default:
      return null;
  }
}
