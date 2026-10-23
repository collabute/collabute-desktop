import { useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import type { FlowChromeStatus } from "@shared/flow-chrome";
import { SettingsRow } from "./settings-ui";

/**
 * Flow in Chrome: Flow works in the user's own Chrome, where they're already
 * signed in. Connect installs (from the Chrome Web Store) and pairs it.
 */
export function FlowChromeSetting() {
  const [status, setStatus] = useState<FlowChromeStatus | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.collabute.flowChrome
      .getStatus()
      .then(setStatus)
      .catch(() => {
        // Offline or signed out: the row stays hidden.
      });
    return window.collabute.flowChrome.onStatus(setStatus);
  }, []);

  if (!status) return null;

  const connect = async () => {
    setError(null);
    setConnecting(true);
    try {
      const result = await window.collabute.flowChrome.connect();
      if (result.status === "failed") setError(result.error);
    } finally {
      setConnecting(false);
    }
  };

  const description = connecting
    ? t("Add Flow to Chrome, then press Let Flow work on websites.")
    : status.online
      ? t("Flow works on websites in your Chrome, where you're already signed in.")
      : status.connected
        ? t("Connected. Flow works here while Chrome is open.")
        : t("Let Flow do things on the websites you use, in your own Chrome.");

  return (
    <SettingsRow
      title={t("Flow in Chrome")}
      description={description}
      control={
        status.online ? (
          <span className="text-small text-muted-foreground">{t("On")}</span>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={connecting}
            onClick={() => void connect()}
          >
            {connecting
              ? t("Connecting…")
              : status.connected
                ? t("Open Chrome")
                : t("Connect Chrome")}
          </Button>
        )
      }
    >
      {error ? <p className="mt-2 text-small text-destructive">{error}</p> : null}
    </SettingsRow>
  );
}
