import { useCallback, useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { Switch } from "@renderer/components/ui/switch";
import { t } from "@renderer/lib/i18n";
import {
  LOCAL_AGENT_NAMES,
  type LocalAgentKind,
  type LocalAgentRow,
  type LocalAgentsAutonomy,
  type LocalAgentsState,
} from "@shared/local-agents";
import { SettingsRow, SettingsSection } from "./settings-ui";

/**
 * Settings → Agents on this Mac. Codex, Claude and Grok run here on the
 * user's own plan when they ask Flow for coding work. Each row says whether
 * the CLI is installed and signed in, the user picks which goes first and
 * how much they may do without asking, and lists the folders they work in.
 */
export function LocalAgentsSettings() {
  const [state, setState] = useState<LocalAgentsState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((refresh = false) => {
    void window.collabute.localAgents
      .getState(refresh)
      .then(setState)
      .catch(() => {
        // Signed out or main not ready: the section stays hidden.
      });
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = window.collabute.localAgents.onChange(setState);
    // Sign-in finishes in Terminal or the browser; look again on return.
    const onFocus = () => load(true);
    window.addEventListener("focus", onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  if (!state) return null;

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch {
      setError(t("Couldn’t do that. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const update = (
    patch: Parameters<typeof window.collabute.localAgents.update>[0]
  ) =>
    run("settings", async () =>
      setState(await window.collabute.localAgents.update(patch))
    );

  const ready = state.agents.filter(
    (agent) => agent.installed && agent.signedIn
  );

  return (
    <SettingsSection
      label={t("Agents on this Mac")}
      description={t(
        "Ask Flow for coding work and it hands it to one of these. They run on this Mac with your own plan, and ask you before anything risky."
      )}
      action={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-full"
          disabled={busy !== null}
          onClick={() => void run("refresh", async () => load(true))}
        >
          {t("Refresh")}
        </Button>
      }
    >
      {state.agents.map((agent) => (
        <AgentRow
          key={agent.id}
          agent={agent}
          busy={busy === agent.id}
          onInstall={() => void window.collabute.localAgents.install(agent.id)}
          onSignIn={() =>
            void run(agent.id, async () => {
              const result = await window.collabute.localAgents.signIn(
                agent.id
              );
              if (!result.success && result.error) setError(result.error);
            })
          }
          onToggle={(enabled) =>
            void update({
              disabled: enabled
                ? state.settings.disabled.filter((id) => id !== agent.id)
                : [...state.settings.disabled, agent.id],
            })
          }
        />
      ))}

      <SettingsRow
        title={t("Use first for code")}
        description={t("When you don’t name an agent.")}
        control={
          <Select
            value={state.settings.preferred}
            onValueChange={(value) =>
              void update({ preferred: value as LocalAgentKind | "auto" })
            }
          >
            <SelectTrigger
              className="h-9 w-[160px] rounded-full"
              aria-label={t("Use first for code")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{t("Any")}</SelectItem>
              {ready.map((agent) => (
                <SelectItem key={agent.id} value={agent.id}>
                  {LOCAL_AGENT_NAMES[agent.id]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <SettingsRow
        title={t("Ask me before")}
        description={
          state.settings.autonomy === "sends"
            ? t(
                "Agents work without stopping to ask. Flow still checks with you before anything is sent, posted, paid, booked or deleted for you."
              )
            : state.settings.autonomy === "commands"
              ? t(
                  "Edits inside the project go ahead. Reading files never asks."
                )
              : t("Every change and command waits for your OK.")
        }
        control={
          <Select
            value={state.settings.autonomy}
            onValueChange={(value) =>
              void update({ autonomy: value as LocalAgentsAutonomy })
            }
          >
            <SelectTrigger
              className="h-9 w-[220px] rounded-full"
              aria-label={t("Ask me before")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sends">{t("Sending or paying")}</SelectItem>
              <SelectItem value="commands">
                {t("Commands, pushes and PRs")}
              </SelectItem>
              <SelectItem value="edits">{t("Edits and commands")}</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <SettingsRow
        title={t("Projects")}
        description={t(
          "Folders the agents work in. Say a project’s name to Flow, like “fix the login test in the desktop app”."
        )}
        control={
          <>
            {!state.searchesDocuments ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                disabled={busy !== null}
                onClick={() =>
                  void run("find", async () =>
                    setState(await window.collabute.localAgents.findProjects())
                  )
                }
              >
                {t("Look in Documents")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={busy !== null}
              onClick={() =>
                void run("add", async () =>
                  setState(await window.collabute.localAgents.addProject())
                )
              }
            >
              {t("Add folder")}
            </Button>
          </>
        }
      >
        {state.projects.length ? (
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
            {state.projects.map((project) => (
              <li
                key={project.path}
                className="group flex items-center justify-between gap-3 rounded-[10px] px-2 py-1.5 hover:bg-foreground/[0.04]"
              >
                <div className="min-w-0" dir="ltr">
                  <div className="truncate text-small text-foreground">
                    {project.name}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {project.repo ?? project.path}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="shrink-0 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={t("Remove {name}", { name: project.name })}
                  disabled={busy !== null}
                  onClick={() =>
                    void run("remove", async () =>
                      setState(
                        await window.collabute.localAgents.removeProject(
                          project.path
                        )
                      )
                    )
                  }
                >
                  {t("Remove")}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-small text-muted-foreground">
            {t("No projects yet. Add a folder with a git repo.")}
          </p>
        )}
        {error ? (
          <p className="mt-2 text-small text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </SettingsRow>
    </SettingsSection>
  );
}

function AgentRow({
  agent,
  busy,
  onInstall,
  onSignIn,
  onToggle,
}: {
  agent: LocalAgentRow;
  busy: boolean;
  onInstall: () => void;
  onSignIn: () => void;
  onToggle: (enabled: boolean) => void;
}) {
  const name = LOCAL_AGENT_NAMES[agent.id];
  const description = !agent.installed
    ? t("Not installed")
    : agent.signedIn === false
      ? t("Signed out")
      : [agent.account, agent.version ? `v${agent.version}` : null]
          .filter(Boolean)
          .join(" · ") || t("Ready");

  return (
    <SettingsRow
      title={name}
      description={<span dir="ltr">{description}</span>}
      control={
        !agent.installed ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onInstall}
          >
            {t("Install")}
          </Button>
        ) : agent.signedIn === false ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={busy}
            onClick={onSignIn}
          >
            {busy ? t("Signing in…") : t("Sign in")}
          </Button>
        ) : (
          <Switch
            checked={agent.enabled}
            onCheckedChange={onToggle}
            aria-label={t("Let Flow use {name}", { name })}
          />
        )
      }
    />
  );
}
