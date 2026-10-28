import { Button } from "@renderer/components/ui/button";
import { BrowserAgentSetting } from "@renderer/features/browser";
import { useIntegrationsStatus } from "@renderer/features/integrations/hooks/use-integrations-status";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { t } from "@renderer/lib/i18n";
import type { SettingsTabId } from "@shared/types";
import { CloudBrowserSetting } from "./cloud-browser-setting";
import { FlowChromeSetting } from "./flow-chrome-setting";
import { LocalAgentsSettings } from "./local-agents-settings";
import { RepositoryDefaultsSettings } from "./repository-defaults";
import { SettingsRow, SettingsSection } from "./settings-ui";

/**
 * Settings → Agents → Coding: the coding CLIs on this Mac, and the repo,
 * branch and agent that Implement starts from.
 */
export function AgentsCodingSettings({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const { data: integrationsStatus } = useIntegrationsStatus();
  const { data: permissions } = useMyPermissions();
  const canConnect =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canConfigure =
    permissions?.permissions?.includes("integration:configure") ?? canConnect;
  const githubConnected = integrationsStatus?.github?.connected === true;

  return (
    <div className="space-y-10">
      <LocalAgentsSettings />

      <SettingsSection
        label={t("Coding in the cloud")}
        description={t(
          "When you hand a task off, Implement starts from these."
        )}
      >
        {githubConnected ? (
          <div className="px-5 py-4">
            <RepositoryDefaultsSettings canConfigure={canConfigure} />
          </div>
        ) : (
          <SettingsRow
            title={t("Repository defaults")}
            description={t(
              "Connect GitHub to pick a default repo, branch, and coding agent."
            )}
            control={
              onOpenTab ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => onOpenTab("integrations")}
                >
                  {t("Open Apps")}
                </Button>
              ) : undefined
            }
          />
        )}
      </SettingsSection>
    </div>
  );
}

/**
 * Settings → Agents → Browsers: where Flow works on websites. Your own
 * Chrome, a cloud browser for background jobs, or the built-in browser.
 */
export function AgentsBrowserSettings() {
  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("On the web")}
        description={t("Where Flow opens pages and fills forms for you.")}
      >
        <FlowChromeSetting />
        <CloudBrowserSetting />
        <BrowserAgentSetting />
      </SettingsSection>
    </div>
  );
}
