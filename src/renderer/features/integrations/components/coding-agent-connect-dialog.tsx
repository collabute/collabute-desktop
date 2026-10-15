import { t } from "@renderer/lib/i18n";
import { useEffect, useId, useState, type FormEvent } from "react";
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { Switch } from "@renderer/components/ui/switch";
import { IntegrationProviderLogo } from "./integration-provider-logo";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { CODING_AGENT_SETUP } from "@shared/lib/implementation";
import type { CodingAgentProvider } from "@shared/types";

type ProviderCopy = {
  label: string;
  description: string;
  placeholder: string;
  keyLink: string;
  trust: string;
  logoSrc: string;
  inputName: string;
  keyUrl: string;
  keySteps: string;
  requirement: string;
  accessUrl: string;
};

const PROVIDER_COPY = {
  cursor: {
    label: "Cursor",
    description: t("Paste an API key."),
    placeholder: "key_…",
    keyLink: t("Get a key in {app}", { app: "Cursor" }),
    trust: t("{app} writes to GitHub; Collabute only starts runs.", {
      app: "Cursor",
    }),
    inputName: "cursor-api-key",
    ...CODING_AGENT_SETUP.cursor,
  },
  tembo: {
    label: "Tembo",
    description: t("Paste an API key."),
    placeholder: "tembo_…",
    keyLink: t("Get a key in {app}", { app: "Tembo" }),
    trust: t("{app} writes to GitHub; Collabute only starts runs.", {
      app: "Tembo",
    }),
    inputName: "tembo-api-key",
    ...CODING_AGENT_SETUP.tembo,
  },
  devin: {
    label: "Devin",
    description: t("Paste a service-user API key."),
    placeholder: "cog_…",
    keyLink: t("Get a key in {app}", { app: "Devin" }),
    trust: t("{app} writes to GitHub; Collabute only starts runs.", {
      app: "Devin",
    }),
    inputName: "devin-api-key",
    ...CODING_AGENT_SETUP.devin,
  },
} satisfies Record<CodingAgentProvider, ProviderCopy>;

type ConnectInput = {
  apiKey: string;
  displayName?: string;
  isDefault?: boolean;
};

export function CodingAgentConnectDialog({
  open,
  provider,
  hasAnyCodingAgent,
  replacing = false,
  currentIsDefault = false,
  onOpenChange,
  onSubmit,
  isPending,
}: {
  open: boolean;
  provider: CodingAgentProvider | null;
  hasAnyCodingAgent: boolean;
  /** The agent is already connected; a new key replaces the saved one. */
  replacing?: boolean;
  /** Replacing a key keeps the agent's current default setting unless changed. */
  currentIsDefault?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ConnectInput) => void | Promise<void>;
  isPending: boolean;
}) {
  const copy = PROVIDER_COPY[provider ?? "cursor"];
  const apiKeyId = useId();
  const displayNameId = useId();
  const apiKeyErrorId = useId();
  const [apiKey, setApiKey] = useState("");
  const [displayName, setDisplayName] = useState("");
  const initialIsDefault = replacing ? currentIsDefault : !hasAnyCodingAgent;
  const [isDefault, setIsDefault] = useState(initialIsDefault);
  const [showKey, setShowKey] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setApiKey("");
    setDisplayName("");
    setIsDefault(initialIsDefault);
    setShowKey(false);
    setOptionsOpen(false);
    setFieldError(null);
    setSubmitError(null);
  }, [open, provider, initialIsDefault]);

  const handleOpenChange = (next: boolean) => {
    if (isPending && !next) return;
    onOpenChange(next);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setSubmitError(null);
      setFieldError(t("Paste an API key to connect."));
      document.getElementById(apiKeyId)?.focus();
      return;
    }

    setFieldError(null);
    setSubmitError(null);
    void Promise.resolve(
      onSubmit({
        apiKey: trimmedKey,
        displayName: displayName.trim() || undefined,
        isDefault,
      })
    ).catch((error: unknown) => {
      setSubmitError(cleanIpcErrorMessage(error));
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-2 pt-4">
          <div className="flex items-start gap-3 pe-8">
            <IntegrationProviderLogo
              src={copy.logoSrc}
              alt={copy.label}
              fill
              className="mb-0 mt-0.5 h-8 w-8"
            />
            <div className="min-w-0">
              <DialogTitle className="text-sm font-semibold tracking-tight">
                {replacing
                  ? t("Replace {app} key", { app: copy.label })
                  : t("Connect {name}", { name: copy.label })}
              </DialogTitle>
              <DialogDescription>{copy.description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            {submitError ? (
              <InlineNotice tone="error">{submitError}</InlineNotice>
            ) : null}

            <div className="flex flex-col gap-2">
              <label
                htmlFor={apiKeyId}
                className="text-xs font-medium text-muted-foreground"
              >
                API key
              </label>
              <div className="relative">
                <Input
                  id={apiKeyId}
                  name={copy.inputName}
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(event) => {
                    setApiKey(event.target.value);
                    if (fieldError) setFieldError(null);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder={copy.placeholder}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? apiKeyErrorId : undefined}
                  className="pe-14"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setShowKey((current) => !current)}
                >
                  {showKey ? t("Hide") : t("Show")}
                </Button>
              </div>
              {fieldError ? (
                <p
                  id={apiKeyErrorId}
                  className="text-xs text-destructive"
                  role="alert"
                >
                  {fieldError}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground text-pretty">
                {copy.keySteps}{" "}
                <button
                  type="button"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                  onClick={() =>
                    void window.collabute.shell.openExternal(copy.keyUrl)
                  }
                >
                  {copy.keyLink}
                </button>
              </p>
            </div>

            <div>
              <button
                type="button"
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                aria-expanded={optionsOpen}
                onClick={() => setOptionsOpen((current) => !current)}
              >
                <HugeiconsIcon
                  icon={optionsOpen ? ArrowDown01Icon : ArrowRight01Icon}
                  className={
                    optionsOpen ? "h-3.5 w-3.5" : "h-3.5 w-3.5 rtl:-scale-x-100"
                  }
                  aria-hidden="true"
                />
                {t("Options")}
              </button>
              {optionsOpen ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor={displayNameId}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {t("Display name")}
                    </label>
                    <Input
                      id={displayNameId}
                      name="coding-agent-display-name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      placeholder={copy.label}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs">
                    <Switch
                      checked={isDefault}
                      onCheckedChange={setIsDefault}
                      className="mt-0.5"
                    />
                    <span>
                      {t("Use as the default agent when launching from a task")}
                    </span>
                  </label>
                </div>
              ) : null}
            </div>

            <p className="text-xs text-muted-foreground text-pretty">
              {copy.requirement} {copy.trust}
            </p>
          </div>
          <DialogFooter className="px-5 pb-5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              aria-busy={isPending}
            >
              {isPending ? (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-e-transparent"
                />
              ) : null}
              {isPending
                ? t("Checking key…")
                : replacing
                  ? t("Save key")
                  : t("Connect {name}", { name: copy.label })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
