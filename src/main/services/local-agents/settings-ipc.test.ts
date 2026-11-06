import { describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  normalizeLocalAgentsSettings,
  type LocalAgentsState,
} from "../../../shared/local-agents";
import { IPC_CHANNELS } from "../../../shared/types";
import {
  LocalAgentsSettingsStore,
  openTerminalSignIn,
} from "./agents-settings";
import { localAgentsState, registerLocalAgentsIpc } from "./settings-ipc";
import type { LocalProject } from "./projects";

function setup() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "flow-settings-"));
  const settings = new LocalAgentsSettingsStore(
    path.join(dir, "settings.json")
  );
  const projects: LocalProject[] = [
    { name: "api", path: "/code/api", repo: "acme/api", source: "found" },
  ];
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const changes: LocalAgentsState[] = [];
  const signIns: string[] = [];
  const opened: string[] = [];
  const refreshes: boolean[] = [];
  const deps = {
    handle: (
      channel: string,
      listener: (event: unknown, ...args: unknown[]) => unknown
    ) => handlers.set(channel, listener),
    service: {
      status: async (options?: { refresh?: boolean }) => {
        refreshes.push(options?.refresh === true);
        return [
          {
            id: "claude" as const,
            installed: true,
            version: "2.1.0",
            signedIn: true,
          },
          { id: "codex" as const, installed: true, signedIn: false },
          { id: "grok" as const, installed: false, signedIn: null },
        ];
      },
      activeRuns: 1,
    },
    projects: {
      list: async () => projects,
      add: async (folder: string) => {
        projects.push({
          name: path.basename(folder),
          path: folder,
          repo: null,
          source: "added",
        });
      },
      searchesProtected: false,
      remove: async (folder: string) => {
        projects.splice(
          projects.findIndex((p) => p.path === folder),
          1
        );
      },
    },
    settings,
    signIn: async (id: string) => {
      signIns.push(id);
      return { success: true };
    },
    openExternal: async (url: string) => {
      opened.push(url);
    },
    pickFolder: async () => "/code/web",
    changed: (state: LocalAgentsState) => changes.push(state),
  };
  registerLocalAgentsIpc(deps);
  const call = (channel: string, ...args: unknown[]) =>
    handlers.get(channel)!({}, ...args);
  return { call, changes, signIns, opened, refreshes, settings, deps };
}

describe("Agents on this Mac settings", () => {
  it("shows every agent with its state, the projects and the choices", async () => {
    const { deps } = setup();
    const state = await localAgentsState(deps);
    expect(
      state.agents.map((a) => [a.id, a.installed, a.signedIn, a.enabled])
    ).toEqual([
      ["claude", true, true, true],
      ["codex", true, false, true],
      ["grok", false, null, true],
    ]);
    expect(state.projects).toHaveLength(1);
    expect(state.settings).toEqual(normalizeLocalAgentsSettings({}));
    expect(state.running).toBe(1);
  });

  it("saves choices, keeps only valid ones, and tells Flow", async () => {
    const { call, changes, settings } = setup();
    const state = (await call(IPC_CHANNELS.LOCAL_AGENTS_UPDATE, {
      disabled: ["grok", "cursor"],
      preferred: "claude",
      autonomy: "edits",
      searchProtected: true,
    })) as LocalAgentsState;
    expect(state.settings).toEqual({
      disabled: ["grok"],
      preferred: "claude",
      autonomy: "edits",
      searchProtected: false,
    });
    expect(state.agents.find((a) => a.id === "grok")?.enabled).toBe(false);
    expect(changes).toHaveLength(1);
    // Read back from disk by a fresh store.
    const again = new LocalAgentsSettingsStore(
      (settings as unknown as { file: string }).file
    );
    expect((await again.get()).preferred).toBe("claude");
  });

  it("moves the old saved default to not asking, but keeps a choice made since", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "flow-settings-"));
    const file = path.join(dir, "settings.json");
    writeFileSync(file, JSON.stringify({ autonomy: "commands" }));
    const old = new LocalAgentsSettingsStore(file);
    expect((await old.get()).autonomy).toBe("sends");
    await old.update({ autonomy: "commands" });
    expect((await new LocalAgentsSettingsStore(file).get()).autonomy).toBe(
      "commands"
    );
    writeFileSync(file, JSON.stringify({ autonomy: "edits" }));
    expect((await new LocalAgentsSettingsStore(file).get()).autonomy).toBe(
      "edits"
    );
  });

  it("signs in, installs, and manages projects", async () => {
    const { call, signIns, opened, refreshes, settings } = setup();
    await call(IPC_CHANNELS.LOCAL_AGENTS_SIGN_IN, "codex");
    await call(IPC_CHANNELS.LOCAL_AGENTS_SIGN_IN, "nope");
    expect(signIns).toEqual(["codex"]);
    expect(refreshes.at(-1)).toBe(true);

    await call(IPC_CHANNELS.LOCAL_AGENTS_INSTALL, "grok");
    expect(opened).toEqual(["https://docs.x.ai/build/overview"]);

    let state = (await call(
      IPC_CHANNELS.LOCAL_AGENTS_ADD_PROJECT
    )) as LocalAgentsState;
    expect(state.projects.map((p) => p.name)).toEqual(["api", "web"]);
    state = (await call(
      IPC_CHANNELS.LOCAL_AGENTS_REMOVE_PROJECT,
      "/code/api"
    )) as LocalAgentsState;
    expect(state.projects.map((p) => p.name)).toEqual(["web"]);

    await call(IPC_CHANNELS.LOCAL_AGENTS_FIND_PROJECTS);
    expect((await settings.get()).searchProtected).toBe(true);
  });
});

describe("openTerminalSignIn", () => {
  it("writes a Terminal script that runs the CLI's own login", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "flow-signin-"));
    const opened: string[] = [];
    const result = await openTerminalSignIn(
      "claude",
      async (file) => {
        opened.push(file);
        return "";
      },
      dir
    );
    if (!result.success) {
      // No Claude CLI on this machine: nothing to open.
      expect(result.error).toBe("Not installed");
      return;
    }
    expect(opened).toEqual([
      path.join(dir, "collabute-sign-in-claude.command"),
    ]);
    const script = readFileSync(opened[0]!, "utf8");
    expect(script.startsWith("#!/bin/zsh -l\n")).toBe(true);
    expect(script).toMatch(/'[^']*claude' 'auth' 'login'/);
  });
});
