import { useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import type { CloudBrowserStatus } from "@shared/cloud-browser";
import { SettingsRow } from "./settings-ui";

/**
 * Flow's cloud browser: background jobs use it for work on websites,
 * signed in to the sites the user adds here (Connect sites opens a window
 * onto it; Done saves the sign-ins). Hidden until the service offers it.
 */
export function CloudBrowserSetting() {
  const [status, setStatus] = useState<CloudBrowserStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmForget, setConfirmForget] = useState(false);

  useEffect(() => {
    void window.collabute.cloudBrowser
      .getStatus()
      .then(setStatus)
      .catch(() => {
        // Offline or signed out: the row stays hidden.
      });
    return window.collabute.cloudBrowser.onStatus(setStatus);
  }, []);

  if (!status?.available) return null;

  const busy =
    status.state === "starting" ||
    status.state === "open" ||
    status.state === "saving";
  const saved = status.sites.length > 0 || status.savedAt !== null;

  const connect = async () => {
    setError(null);
    setConfirmForget(false);
    const result = await window.collabute.cloudBrowser.connect();
    if (result.status === "failed") setError(result.error);
  };

  const forget = async () => {
    if (!confirmForget) {
      setConfirmForget(true);
      return;
    }
    setConfirmForget(false);
    setError(null);
    try {
      setStatus(await window.collabute.cloudBrowser.forget());
    } catch {
      setError(t("Couldn’t forget your sign-ins. Try again."));
    }
  };

  const description =
    status.state === "starting"
      ? t("Starting your cloud browser…")
      : status.state === "open"
        ? t("Sign in to the sites in the window, then press Done.")
        : status.state === "saving"
          ? t("Saving your sign-ins…")
          : saved
            ? t(
                "Flow works on websites in the background, signed in to the sites you added."
              )
            : t(
                "Let Flow work on websites in the background. Sign in once to the sites it should use."
              );

  return (
    <SettingsRow
      title={t("Cloud browser")}
      description={description}
      control={
        <div className="flex gap-2">
          {saved && !busy ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => void forget()}
            >
              {confirmForget ? t("Forget all sign-ins?") : t("Forget")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={busy}
            onClick={() => void connect()}
          >
            {busy
              ? t("Connecting…")
              : saved
                ? t("Add sites")
                : t("Connect sites")}
          </Button>
        </div>
      }
    >
      {saved && status.sites.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {status.sites.map((site) => (
            <span
              key={site}
              dir="ltr"
              className="rounded-full border border-border bg-foreground/[0.04] px-2.5 py-0.5 text-small text-muted-foreground"
            >
              {site}
            </span>
          ))}
        </div>
      ) : null}
      {error || status.error ? (
        <p className="mt-2 text-small text-destructive">
          {error ?? status.error}
        </p>
      ) : null}
    </SettingsRow>
  );
}
