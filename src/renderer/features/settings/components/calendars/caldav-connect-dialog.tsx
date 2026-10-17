import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft01Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  LockIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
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
import { IntegrationProviderLogo } from "@renderer/features/integrations/components";
import {
  useConnectCaldav,
  useUpdateCaldavCalendars,
} from "@renderer/features/integrations/hooks/use-caldav-queries";
import {
  caldavAccountLabel,
  caldavErrorMessage,
  computeCalendarChanges,
  initialCalendarDraft,
  looksLikeAppleAppPassword,
  normalizeAppPassword,
  shouldRevealServerUrl,
  syncingCalendarCount,
  validateCaldavForm,
  type CalendarDraft,
  type CaldavFieldError,
} from "@renderer/features/integrations/lib/caldav-form";
import {
  OTHER_CALDAV_PRESETS,
  caldavPresetCopy,
} from "@renderer/features/integrations/lib/caldav-presets";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import type { CaldavAccount, CaldavPreset } from "@shared/types";
import { CaldavCalendarPicker } from "./caldav-calendar-picker";
import { CaldavPasswordField } from "./caldav-password-field";

type Step = "provider" | "guide" | "credentials" | "calendars" | "done";

export type CaldavConnectFlow =
  | { kind: "icloud" }
  | { kind: "other" }
  /** Reopens Step 3 for an account that's already connected. */
  | { kind: "manage"; account: CaldavAccount };

interface CaldavConnectDialogProps {
  open: boolean;
  flow: CaldavConnectFlow;
  onOpenChange: (open: boolean) => void;
  /** Prefills the email field; usually the signed-in user's address. */
  defaultEmail?: string | null;
}

const PROVIDER_HINTS: Record<CaldavPreset, () => string> = {
  icloud: () => t("App-specific password"),
  fastmail: () => t("App password"),
  yahoo: () => t("App password"),
  zoho: () => t("App password"),
  nextcloud: () => t("Your own server"),
  generic: () => t("Any CalDAV server"),
};

function startingStep(flow: CaldavConnectFlow): Step {
  if (flow.kind === "manage") return "calendars";
  if (flow.kind === "other") return "provider";
  return "guide";
}

/**
 * CalDAV has no OAuth, so this dialog makes the app-password detour feel
 * short: why it's needed, exactly where to click, a paste-friendly field,
 * then the calendars it found.
 *
 *   provider (Other only) → guide → credentials → calendars → done
 */
export function CaldavConnectDialog({
  open,
  flow,
  onOpenChange,
  defaultEmail,
}: CaldavConnectDialogProps) {
  const connect = useConnectCaldav();
  const updateCalendars = useUpdateCaldavCalendars();
  const usernameId = useId();
  const passwordId = useId();
  const serverId = useId();
  const usernameErrorId = useId();
  const passwordHelpId = useId();
  const serverHelpId = useId();
  const credentialsFormId = useId();
  const calendarsFormId = useId();

  const initialPreset: CaldavPreset =
    flow.kind === "manage"
      ? flow.account.preset
      : flow.kind === "icloud"
        ? "icloud"
        : "fastmail";

  const [step, setStep] = useState<Step>(startingStep(flow));
  const [preset, setPreset] = useState<CaldavPreset>(initialPreset);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [serverVisible, setServerVisible] = useState(false);
  const [openedHelp, setOpenedHelp] = useState(false);
  const [appleShapeHint, setAppleShapeHint] = useState(false);
  const [fieldError, setFieldError] = useState<CaldavFieldError | null>(null);
  const [account, setAccount] = useState<CaldavAccount | null>(
    flow.kind === "manage" ? flow.account : null
  );
  const [draft, setDraft] = useState<CalendarDraft>(() =>
    initialCalendarDraft(flow.kind === "manage" ? flow.account.calendars : [])
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  const copy = caldavPresetCopy(preset);
  const isManage = flow.kind === "manage";
  const isPending = connect.isPending || updateCalendars.isPending;

  useEffect(() => {
    if (!open) return;
    const nextPreset: CaldavPreset =
      flow.kind === "manage"
        ? flow.account.preset
        : flow.kind === "icloud"
          ? "icloud"
          : "fastmail";
    setStep(startingStep(flow));
    setPreset(nextPreset);
    // "Other" picks its provider first; choosePreset prefills from there.
    setUsername(flow.kind === "icloud" ? (defaultEmail ?? "") : "");
    setPassword("");
    setServerUrl("");
    setServerVisible(caldavPresetCopy(nextPreset).serverUrl === "required");
    setOpenedHelp(false);
    setAppleShapeHint(false);
    setFieldError(null);
    setSaveError(null);
    setAccount(flow.kind === "manage" ? flow.account : null);
    setDraft(
      initialCalendarDraft(
        flow.kind === "manage" ? flow.account.calendars : []
      )
    );
    if (flow.kind === "icloud" || flow.kind === "other") {
      trackEvent(INTEGRATION_EVENTS.CLICKED_CONNECT, {
        integrationType: "caldav_calendar",
        flow: flow.kind,
      });
    }
    // Reset only when the dialog opens or switches flow, not as the email loads.
  }, [open, flow]);

  const handleOpenChange = (next: boolean) => {
    if (!next && isPending) return;
    if (!next) setPassword("");
    onOpenChange(next);
  };

  const choosePreset = (next: CaldavPreset) => {
    const nextCopy = caldavPresetCopy(next);
    setPreset(next);
    setFieldError(null);
    setServerVisible(nextCopy.serverUrl === "required");
    if (nextCopy.usernameType === "email") {
      if (!username && defaultEmail) setUsername(defaultEmail);
    } else if (username === defaultEmail) {
      setUsername("");
    }
    setStep(nextCopy.steps.length > 0 ? "guide" : "credentials");
  };

  const openHelp = () => {
    if (copy.helpUrl) {
      void window.collabute.shell.openExternal(copy.helpUrl);
      setOpenedHelp(true);
    }
    setStep("credentials");
  };

  const focusField = (field: CaldavFieldError["field"]) => {
    const id =
      field === "username"
        ? usernameId
        : field === "server"
          ? serverId
          : field === "password"
            ? passwordId
            : null;
    if (!id) return;
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };

  const submitCredentials = async () => {
    if (connect.isPending) return;
    const problem = validateCaldavForm(
      preset,
      { username, password, serverUrl },
      { serverFieldVisible: serverVisible }
    );
    if (problem) {
      setFieldError(problem);
      focusField(problem.field);
      return;
    }
    setFieldError(null);
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, {
      integrationType: "caldav_calendar",
      preset,
    });

    try {
      const result = await connect.mutateAsync({
        preset,
        username: username.trim(),
        password: normalizeAppPassword(preset, password),
        serverUrl:
          serverVisible && serverUrl.trim() ? serverUrl.trim() : undefined,
      });

      if (result.success) {
        setPassword("");
        setAccount(result.account);
        setDraft(initialCalendarDraft(result.account.calendars));
        setStep("calendars");
        trackEvent(INTEGRATION_EVENTS.COMPLETED_AUTH, {
          integrationType: "caldav_calendar",
          preset,
          calendarCount: result.account.calendars.length,
        });
        return;
      }

      const reveal =
        copy.serverUrl === "on_demand" &&
        shouldRevealServerUrl(result.error.code);
      if (reveal) setServerVisible(true);
      const error = caldavErrorMessage(preset, result.error, {
        serverFieldVisible: serverVisible || reveal,
      });
      setFieldError(error);
      focusField(error.field);
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "caldav_calendar",
        preset,
        errorCode: result.error.code,
      });
    } catch {
      setFieldError(caldavErrorMessage(preset, { code: "unknown" }));
    }
  };

  const handleCredentialsSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitCredentials();
  };

  const finishCalendars = async () => {
    if (!account || updateCalendars.isPending) return;
    setSaveError(null);
    const changes = computeCalendarChanges(account.calendars, draft);
    if (changes.length === 0) {
      if (isManage) handleOpenChange(false);
      else setStep("done");
      return;
    }
    try {
      const result = await updateCalendars.mutateAsync({
        accountId: account.id,
        changes,
      });
      if (!result.success) {
        setSaveError(
          caldavErrorMessage(account.preset, result.error).message
        );
        return;
      }
      setAccount(result.account);
      trackEvent(INTEGRATION_EVENTS.CONFIGURED_SETTINGS, {
        integrationType: "caldav_calendar",
        preset: account.preset,
      });
      if (isManage) onOpenChange(false);
      else setStep("done");
    } catch {
      setSaveError(
        caldavErrorMessage(account.preset, { code: "unknown" }).message
      );
    }
  };

  const handleCalendarsSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void finishCalendars();
  };

  const stepsInFlow: Step[] = isManage
    ? []
    : copy.steps.length > 0
      ? ["guide", "credentials", "calendars"]
      : ["credentials", "calendars"];
  const stepIndex = stepsInFlow.indexOf(step);
  const showProgress = stepIndex >= 0;

  const accountLabel = account ? caldavAccountLabel(account) : "";
  const calendarName = preset === "icloud" ? "iCloud Calendar" : copy.label;

  const header = (() => {
    switch (step) {
      case "provider":
        return {
          title: t("Connect a calendar"),
          description: t(
            "Pick where your calendar lives. We'll walk you through the rest."
          ),
        };
      case "guide":
        return {
          title:
            preset === "icloud"
              ? t("Create an app-specific password")
              : t("Create an app password"),
          description: t("A one-time step that takes about a minute."),
        };
      case "credentials":
        return {
          title:
            preset === "generic"
              ? t("Connect a CalDAV calendar")
              : t("Connect {name}", { name: calendarName }),
          description:
            preset === "icloud"
              ? t(
                  "Use your Apple ID email and the app-specific password you just made."
                )
              : preset === "generic"
                ? t(
                    "Use the sign-in details your provider gives calendar apps."
                  )
                : t("Use your {provider} sign-in and the app password.", {
                    provider: copy.provider,
                  }),
        };
      case "calendars":
        return {
          title: isManage ? t("Manage calendars") : t("Choose calendars"),
          description: t("Pick what Collabute should see from {account}.", {
            account: accountLabel,
          }),
        };
      case "done":
      default:
        return {
          title: t("You're all set"),
          description: t(
            "Your events will show up in Collabute in about a minute."
          ),
        };
    }
  })();

  const back = (target: Step) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="me-auto text-muted-foreground"
      onClick={() => {
        setFieldError(null);
        setStep(target);
      }}
      disabled={isPending}
    >
      <HugeiconsIcon
        icon={ArrowLeft01Icon}
        className="rtl:-scale-x-100"
        aria-hidden="true"
      />
      {t("Back")}
    </Button>
  );

  const pendingSpinner = (
    <span
      aria-hidden="true"
      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-e-transparent motion-reduce:animate-none"
    />
  );

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (step === "provider") {
    body = (
      <div className="grid grid-cols-2 gap-2">
        {OTHER_CALDAV_PRESETS.map((option, index) => {
          const optionCopy = caldavPresetCopy(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => choosePreset(option)}
              autoFocus={index === 0}
              className={cn(
                "group/provider flex items-center gap-3 rounded-[14px] border border-border bg-card px-3 py-3 text-start outline-none transition-colors duration-[var(--motion-fast)] hover:border-foreground/20 hover:bg-foreground/[0.02] focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
                option === "generic" && "col-span-2"
              )}
            >
              <IntegrationProviderLogo
                src={optionCopy.logoSrc}
                alt=""
                className="mb-0 mt-0"
              />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-foreground">
                  {optionCopy.label}
                </span>
                <span className="block truncate text-[11.5px] text-muted-foreground">
                  {PROVIDER_HINTS[option]()}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (step === "guide") {
    body = (
      <div className="space-y-4">
        <p className="text-[13px] leading-relaxed text-muted-foreground text-pretty">
          {copy.why}
        </p>
        <ol className="space-y-2.5">
          {copy.steps.map((line, index) => (
            <li key={line} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-mono text-[10.5px] font-medium text-foreground"
              >
                {formatNumber(index + 1)}
              </span>
              <span className="text-[13px] leading-5 text-foreground">
                {line}
              </span>
            </li>
          ))}
        </ol>
        {preset === "icloud" ? (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {t(
              "Don't see App-Specific Passwords? Turn on two-factor authentication for your Apple Account first."
            )}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <>
        {flow.kind === "other" ? back("provider") : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setStep("credentials")}
        >
          {copy.helpUrl ? t("I already have one") : t("Continue")}
        </Button>
        {copy.helpUrl ? (
          <Button type="button" size="sm" onClick={openHelp} autoFocus>
            {copy.helpLabel}
            <HugeiconsIcon
              icon={ArrowUpRight01Icon}
              className="rtl:-scale-x-100"
              aria-hidden="true"
            />
          </Button>
        ) : null}
      </>
    );
  }

  if (step === "credentials") {
    const usernameError =
      fieldError?.field === "username" ? fieldError.message : null;
    const passwordError =
      fieldError?.field === "password" ? fieldError.message : null;
    const serverError =
      fieldError?.field === "server" ? fieldError.message : null;
    const formError = fieldError?.field === "form" ? fieldError : null;
    const passwordHelp =
      passwordError ??
      (appleShapeHint
        ? t("App-specific passwords look like xxxx-xxxx-xxxx-xxxx.")
        : copy.passwordHint);

    body = (
      <form
        id={credentialsFormId}
        className="space-y-4"
        onSubmit={handleCredentialsSubmit}
        noValidate
      >
        {openedHelp ? (
          <InlineNotice tone="info">
            {t(
              "We opened {provider} in your browser. Paste the password here when you have it.",
              { provider: copy.provider }
            )}
          </InlineNotice>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={usernameId}
            className="text-xs font-medium text-muted-foreground"
          >
            {copy.usernameLabel}
          </label>
          <Input
            id={usernameId}
            name="caldav-username"
            type={copy.usernameType}
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              if (fieldError?.field === "username") setFieldError(null);
            }}
            placeholder={copy.usernamePlaceholder}
            autoComplete={copy.usernameType === "email" ? "email" : "username"}
            autoCapitalize="off"
            spellCheck={false}
            autoFocus={!username}
            disabled={connect.isPending}
            aria-invalid={usernameError ? true : undefined}
            aria-describedby={usernameError ? usernameErrorId : undefined}
            className="h-9"
          />
          {usernameError ? (
            <p
              id={usernameErrorId}
              role="alert"
              className="text-xs text-destructive"
            >
              {usernameError}
            </p>
          ) : null}
        </div>

        {serverVisible ? (
          <div className="ui-page-enter flex flex-col gap-1.5 motion-reduce:animate-none">
            <label
              htmlFor={serverId}
              className="text-xs font-medium text-muted-foreground"
            >
              {t("Server address")}
            </label>
            <Input
              id={serverId}
              name="caldav-server-url"
              type="url"
              inputMode="url"
              value={serverUrl}
              onChange={(event) => {
                setServerUrl(event.target.value);
                if (fieldError?.field === "server") setFieldError(null);
              }}
              placeholder="https://cloud.example.com"
              autoComplete="url"
              autoCapitalize="off"
              spellCheck={false}
              disabled={connect.isPending}
              aria-invalid={serverError ? true : undefined}
              aria-describedby={serverHelpId}
              className="h-9"
            />
            <p
              id={serverHelpId}
              role={serverError ? "alert" : undefined}
              className={cn(
                "text-xs leading-relaxed",
                serverError ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {serverError ??
                (preset === "nextcloud"
                  ? t("The address you use to open Nextcloud in a browser.")
                  : t(
                      "Your provider lists this as the CalDAV or server address."
                    ))}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={passwordId}
            className="text-xs font-medium text-muted-foreground"
          >
            {copy.passwordLabel}
          </label>
          <CaldavPasswordField
            id={passwordId}
            preset={preset}
            value={password}
            onChange={(value) => {
              setPassword(value);
              setAppleShapeHint(false);
              if (fieldError?.field === "password") setFieldError(null);
            }}
            onBlur={() =>
              setAppleShapeHint(
                preset === "icloud" &&
                  password.trim().length > 0 &&
                  !looksLikeAppleAppPassword(password)
              )
            }
            placeholder={copy.passwordPlaceholder || undefined}
            invalid={Boolean(passwordError)}
            describedBy={passwordHelp ? passwordHelpId : undefined}
            disabled={connect.isPending}
            autoFocus={Boolean(username)}
          />
          {passwordHelp ? (
            <p
              id={passwordHelpId}
              role={passwordError ? "alert" : undefined}
              className={cn(
                "text-xs leading-relaxed",
                passwordError
                  ? "text-destructive"
                  : appleShapeHint
                    ? "text-[var(--tone-sand)]"
                    : "text-muted-foreground"
              )}
            >
              {passwordHelp}
            </p>
          ) : null}
        </div>

        {formError ? (
          <InlineNotice tone="error">
            <span>{formError.message}</span>
            {formError.retryable ? (
              <button
                type="submit"
                className="ms-1.5 font-medium underline underline-offset-2"
              >
                {t("Try again")}
              </button>
            ) : null}
          </InlineNotice>
        ) : null}

        <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
          <HugeiconsIcon
            icon={LockIcon}
            className="mt-0.5 size-3 shrink-0"
            aria-hidden="true"
          />
          <span>
            {preset === "generic"
              ? t(
                  "Collabute only uses this to read and add events on your calendars."
                )
              : t(
                  "Collabute only uses this to read and add events on your calendars. Revoke it anytime from your {provider} account.",
                  { provider: copy.provider }
                )}
          </span>
        </p>
      </form>
    );
    footer = (
      <>
        {copy.steps.length > 0
          ? back("guide")
          : flow.kind === "other"
            ? back("provider")
            : null}
        <Button
          type="submit"
          form={credentialsFormId}
          size="sm"
          disabled={connect.isPending}
          aria-busy={connect.isPending}
        >
          {connect.isPending ? pendingSpinner : null}
          {connect.isPending ? t("Finding your calendars…") : t("Connect")}
        </Button>
      </>
    );
  }

  if (step === "calendars" && account) {
    body = (
      <form
        id={calendarsFormId}
        className="space-y-4"
        onSubmit={handleCalendarsSubmit}
      >
        {!isManage ? (
          <InlineNotice tone="success">
            {t("Connected as {account}.", { account: accountLabel })}
          </InlineNotice>
        ) : null}
        <CaldavCalendarPicker
          calendars={account.calendars}
          draft={draft}
          onChange={setDraft}
          disabled={updateCalendars.isPending}
        />
        {saveError ? (
          <InlineNotice tone="error">{saveError}</InlineNotice>
        ) : null}
      </form>
    );
    footer = (
      <>
        {isManage ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="me-auto text-muted-foreground"
            onClick={() => handleOpenChange(false)}
            disabled={updateCalendars.isPending}
          >
            {t("Cancel")}
          </Button>
        ) : null}
        <Button
          type="submit"
          form={calendarsFormId}
          size="sm"
          disabled={updateCalendars.isPending}
          aria-busy={updateCalendars.isPending}
          autoFocus
        >
          {updateCalendars.isPending ? pendingSpinner : null}
          {updateCalendars.isPending
            ? t("Saving…")
            : isManage
              ? t("Save")
              : t("Done")}
        </Button>
      </>
    );
  }

  if (step === "done" && account) {
    const count = syncingCalendarCount(account);
    body = (
      <div className="flex flex-col items-center px-2 py-3 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tone-mint)_16%,transparent)] text-[var(--tone-mint)] motion-safe:animate-[ui-surface-in_var(--motion-slow)_var(--ease-settle)_both]">
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            className="size-6"
            aria-hidden="true"
          />
        </span>
        <p className="mt-4 font-display text-[22px] leading-tight tracking-[-0.015em] text-foreground">
          {t("Your calendar is connected.")}
        </p>
        <p className="mt-2 max-w-[300px] text-[13px] leading-relaxed text-muted-foreground">
          {count === 1
            ? t("1 calendar from {account} is syncing.", {
                account: accountLabel,
              })
            : t("{count} calendars from {account} are syncing.", {
                count: formatNumber(count),
                account: accountLabel,
              })}
        </p>
      </div>
    );
    footer = (
      <Button
        type="button"
        size="sm"
        onClick={() => handleOpenChange(false)}
        autoFocus
      >
        {t("Done")}
      </Button>
    );
  }

  const headerLogo =
    step === "provider" ? "/caldav-logo.svg" : caldavPresetCopy(preset).logoSrc;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[440px] gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-4 pt-5">
          <div className="flex items-start gap-3 pe-8">
            <IntegrationProviderLogo
              src={headerLogo}
              alt=""
              className="mb-0 mt-0.5"
            />
            <div className="min-w-0 space-y-1">
              {showProgress ? (
                <p className="text-eyebrow">
                  {t("Step {current} of {total}", {
                    current: formatNumber(stepIndex + 1),
                    total: formatNumber(stepsInFlow.length),
                  })}
                </p>
              ) : null}
              <DialogTitle className="text-[15px] font-semibold tracking-tight">
                {header.title}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                {header.description}
              </DialogDescription>
            </div>
          </div>
          {showProgress ? (
            <div className="mt-4 flex gap-1.5" aria-hidden="true">
              {stepsInFlow.map((entry, index) => (
                <span
                  key={entry}
                  className={cn(
                    "h-[3px] flex-1 rounded-full transition-colors duration-[var(--motion-slow)]",
                    index <= stepIndex ? "bg-accent" : "bg-border"
                  )}
                />
              ))}
            </div>
          ) : null}
        </DialogHeader>

        <div
          key={step}
          className="ui-page-enter max-h-[60vh] overflow-y-auto border-t border-border px-5 py-5 motion-reduce:animate-none"
        >
          {body}
        </div>

        {footer ? (
          <DialogFooter className="items-center border-t border-border px-5 py-3.5">
            {footer}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
