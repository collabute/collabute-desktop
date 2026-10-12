import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AlertCircleIcon,
  CheckmarkCircle01Icon,
  CustomerSupportIcon,
  LinerIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import { HELP_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { sendPostHogSupportMessage } from "@renderer/lib/posthog";
import { cn } from "@renderer/lib/utils";
import type { AuthUser } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Switch } from "@renderer/components/ui/switch";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  buildSupportMessage,
  SUPPORT_ERROR_COPY,
  SUPPORT_TOPICS,
  type SupportSubmitState,
  type SupportTopic,
} from "../lib/support-form";

interface SupportRequestFormProps {
  user: AuthUser | null;
  surface: string;
  onViewRequests?: () => void;
}

export function SupportRequestForm({
  surface,
  user,
  onViewRequests,
}: SupportRequestFormProps) {
  const [topicId, setTopicId] = useState<SupportTopic>("bug");
  const [message, setMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitState, setSubmitState] = useState<SupportSubmitState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [appVersion, setAppVersion] = useState<string | null>(null);

  const selectedTopic = useMemo(
    () =>
      SUPPORT_TOPICS.find((topic) => topic.id === topicId) ?? SUPPORT_TOPICS[0],
    [topicId]
  );
  const canSubmit = message.trim().length >= 8 && submitState !== "submitting";
  const followUpCopy = user?.email
    ? t("We'll use {email} for follow-up if needed.", { email: user.email })
    : t("We'll follow up if we need more details.");

  useEffect(() => {
    let isMounted = true;

    void window.collabute.app
      .getVersion()
      .then((version) => {
        if (isMounted) {
          setAppVersion(version);
        }
      })
      .catch(() => {
        if (isMounted) {
          setAppVersion(null);
        }
      });

    trackEvent(HELP_EVENTS.HELP_OPENED, {
      feature: "support",
      surface,
    });

    return () => {
      isMounted = false;
    };
  }, [surface]);

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }

    setSubmitState("submitting");
    setErrorMessage(null);

    const supportMessage = buildSupportMessage({
      appVersion,
      includeDiagnostics,
      message,
      surface,
      topic: selectedTopic,
      user,
    });

    const result = await sendPostHogSupportMessage(supportMessage, {
      email: user?.email,
      name: user?.name ?? undefined,
    });

    if (!result.ok) {
      setSubmitState("error");
      setErrorMessage(SUPPORT_ERROR_COPY[result.reason]);
      return;
    }

    const eventName =
      topicId === "bug"
        ? HELP_EVENTS.HELP_REPORTED_BUG
        : topicId === "feature"
          ? HELP_EVENTS.HELP_REQUESTED_FEATURE
          : HELP_EVENTS.HELP_CONTACT_SUPPORT;

    trackEvent(eventName, {
      feature: "support",
      includeDiagnostics,
      surface,
      supportTopic: topicId,
      ticketId: result.ticketId ?? undefined,
    });

    setSubmitState("submitted");
    setTicketId(result.ticketId);
    setMessage("");
  };

  const handleMessageChange = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    if (submitState === "submitted") {
      setSubmitState("idle");
      setTicketId(null);
    }

    setMessage(event.target.value);
  };

  return (
    <Card className="border-border py-0">
      <CardContent className="flex flex-col gap-5 p-4">
        {submitState === "submitted" && (
          <div className="flex items-start gap-3 rounded-lg border border-success/30 bg-success/5 p-3 text-success">
            <HugeiconsIcon
              icon={CheckmarkCircle01Icon}
              className="mt-0.5 h-4 w-4"
            />
            <div className="space-y-2 text-xs">
              <div className="space-y-1">
                <p className="font-medium">{t("Support request sent")}</p>
                <p className="text-success/80">
                  {followUpCopy}
                  {ticketId
                    ? ` ${t("Reference ID: {id}.", { id: ticketId })}`
                    : ""}
                </p>
              </div>
              {onViewRequests && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-success/30 bg-background/80 text-success hover:bg-success/10 hover:text-success"
                  onClick={onViewRequests}
                >
                  {t("View in My requests")}
                </Button>
              )}
            </div>
          </div>
        )}

        {submitState === "error" && errorMessage && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 h-4 w-4" />
            <p className="text-xs leading-5">{errorMessage}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {SUPPORT_TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => setTopicId(topic.id)}
              className={cn(
                "rounded-lg border p-3 text-start transition-colors",
                topicId === topic.id
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground"
              )}
            >
              {/* Labels stay English in the request sent to support; shown translated. */}
              <span className="block text-sm font-medium">
                {t(topic.label)}
              </span>
              <span className="mt-0.5 block text-xs leading-4">
                {t(topic.description)}
              </span>
            </button>
          ))}
        </div>

        <label htmlFor="support-message" className="flex flex-col gap-3">
          <span className="text-sm font-medium text-foreground">
            {t("What happened?")}
          </span>
          <Textarea
            id="support-message"
            value={message}
            onChange={handleMessageChange}
            placeholder={t(
              "Tell us what you were trying to do and what went wrong."
            )}
            className="min-h-[120px] resize-none text-sm leading-5"
            disabled={submitState === "submitting"}
          />
        </label>

        <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
          <div className="flex min-w-0 items-start gap-3">
            <HugeiconsIcon
              icon={SparklesIcon}
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
            />
            <div>
              <p className="text-sm font-medium text-foreground">
                {t("Include diagnostics")}
              </p>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {t(
                  "Adds app version, current area, session ID, and replay link."
                )}
              </p>
            </div>
          </div>
          <Switch
            checked={includeDiagnostics}
            onCheckedChange={setIncludeDiagnostics}
            disabled={submitState === "submitting"}
            aria-label={t("Include diagnostics")}
          />
        </div>

        <div className="flex items-center justify-end border-t border-border pt-4">
          <Button type="button" onClick={handleSubmit} disabled={!canSubmit}>
            {submitState === "submitting" ? (
              <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
            ) : (
              <HugeiconsIcon icon={CustomerSupportIcon} />
            )}
            {t("Send to support")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
