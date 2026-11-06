import {
  LOCAL_AGENT_INSTALL_URLS,
  LOCAL_AGENT_KINDS,
  type LocalAgentKind,
  type LocalAgentsSettings,
  type LocalAgentsState,
} from "../../../shared/local-agents";
import { IPC_CHANNELS } from "../../../shared/types";
import type { LocalAgentsSettingsStore } from "./agents-settings";
import type { LocalAgentsService } from "./local-agents-service";
import type { LocalProjects } from "./projects";

type Handle = (
  channel: string,
  listener: (event: unknown, ...args: unknown[]) => unknown
) => void;

export type LocalAgentsIpcDeps = {
  handle: Handle;
  service: Pick<LocalAgentsService, "status" | "activeRuns">;
  projects: Pick<
    LocalProjects,
    "list" | "add" | "remove" | "searchesProtected"
  >;
  settings: LocalAgentsSettingsStore;
  signIn(id: LocalAgentKind): Promise<{ success: boolean; error?: string }>;
  openExternal(url: string): Promise<void>;
  /** A folder the user picked, or null when they cancelled. */
  pickFolder(): Promise<string | null>;
  /** Something changed: tell Flow (presence) and every window. */
  changed(state: LocalAgentsState): void;
};

const isKind = (value: unknown): value is LocalAgentKind =>
  LOCAL_AGENT_KINDS.includes(value as LocalAgentKind);

/** What Settings shows: each agent, the projects, and the user's choices. */
export async function localAgentsState(
  deps: Pick<LocalAgentsIpcDeps, "service" | "projects" | "settings">,
  options: { refresh?: boolean } = {}
): Promise<LocalAgentsState> {
  const [statuses, projects, settings] = await Promise.all([
    deps.service.status(options),
    deps.projects.list(options),
    deps.settings.get(),
  ]);
  const byId = new Map(statuses.map((status) => [status.id, status]));
  return {
    agents: LOCAL_AGENT_KINDS.map((id) => {
      const status = byId.get(id);
      return {
        id,
        installed: status?.installed ?? false,
        signedIn: status?.signedIn ?? null,
        enabled: !settings.disabled.includes(id),
        ...(status?.version ? { version: status.version } : {}),
        ...(status?.account ? { account: status.account } : {}),
        ...(status?.error ? { error: status.error } : {}),
      };
    }),
    projects,
    settings,
    running: deps.service.activeRuns,
    searchesDocuments: deps.projects.searchesProtected,
  };
}

/** IPC for Settings → Agents on this Mac. */
export function registerLocalAgentsIpc(deps: LocalAgentsIpcDeps): void {
  const after = async (options: { refresh?: boolean } = {}) => {
    const state = await localAgentsState(deps, options);
    deps.changed(state);
    return state;
  };

  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_STATE, (_event, refresh) =>
    localAgentsState(deps, { refresh: refresh === true })
  );

  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_UPDATE, async (_event, patch) => {
    const value = (
      patch && typeof patch === "object" ? patch : {}
    ) as Partial<LocalAgentsSettings>;
    const next: Partial<LocalAgentsSettings> = {};
    if (Array.isArray(value.disabled))
      next.disabled = value.disabled.filter(isKind);
    if (value.preferred === "auto" || isKind(value.preferred))
      next.preferred = value.preferred;
    if (
      value.autonomy === "sends" ||
      value.autonomy === "edits" ||
      value.autonomy === "commands"
    )
      next.autonomy = value.autonomy;
    await deps.settings.update(next);
    return after();
  });

  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_SIGN_IN, async (_event, id) => {
    if (!isKind(id)) return { success: false, error: "Unknown agent" };
    const result = await deps.signIn(id);
    await after({ refresh: true });
    return result;
  });

  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_INSTALL, async (_event, id) => {
    if (isKind(id)) await deps.openExternal(LOCAL_AGENT_INSTALL_URLS[id]);
  });

  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_ADD_PROJECT, async () => {
    const folder = await deps.pickFolder();
    if (folder) await deps.projects.add(folder);
    return after();
  });

  deps.handle(
    IPC_CHANNELS.LOCAL_AGENTS_REMOVE_PROJECT,
    async (_event, folder) => {
      if (typeof folder === "string" && folder)
        await deps.projects.remove(folder);
      return after();
    }
  );

  // Documents and Desktop need macOS permission, so they're only searched
  // once the user asks; macOS shows its prompt then.
  deps.handle(IPC_CHANNELS.LOCAL_AGENTS_FIND_PROJECTS, async () => {
    await deps.settings.update({ searchProtected: true });
    return after({ refresh: true });
  });
}
