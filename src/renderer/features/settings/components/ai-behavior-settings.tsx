import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Refresh01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import type {
  AuthUser,
  AiBehaviorFocusDomain,
  AiBehaviorPreferences,
  AiBehaviorProactivityLevel,
  AiBehaviorResponseStyle,
  BehaviorAdaptationProfile,
  UpdateAiBehaviorPreferencesInput,
} from "@shared/types";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import {
  AI_BEHAVIOR_FOCUS_DOMAIN_OPTIONS,
  AI_BEHAVIOR_PROACTIVITY_OPTIONS,
  AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS,
  DEFAULT_AI_BEHAVIOR_PREFERENCES,
  normalizeAiBehaviorPreferences,
} from "@renderer/features/settings/lib/ai-behavior-preferences";
import {
  formatTrustHeading,
  formatTrustLevel,
  formatTrustPolicy,
  getTrustReasonLines,
} from "@renderer/features/settings/lib/trust-profile";
import {
  useAiBehaviorPreferences,
  useUpdateAiBehaviorPreferences,
} from "@renderer/features/settings/hooks/use-ai-behavior-preferences";
import { useSettingsAutosave } from "@renderer/features/settings/hooks/use-settings-autosave";
import { BrowserAgentSetting } from "@renderer/features/browser";
import { AutosaveError } from "./autosave-error";
import { SettingsChoice, SettingsRow, SettingsSection } from "./settings-ui";

interface AiBehaviorSettingsProps {
  user: AuthUser | null;
}

function toUpdateInput(
  preferences: AiBehaviorPreferences
): UpdateAiBehaviorPreferencesInput {
  return {
    proactivityLevel: preferences.proactivityLevel,
    responseStyle: preferences.responseStyle,
    focusDomains: preferences.focusDomains,
  };
}

export function AiBehaviorSettings({ user }: AiBehaviorSettingsProps) {
  const {
    data: preferences,
    isLoading,
    isError,
    error,
  } = useAiBehaviorPreferences();
  const updatePreferences = useUpdateAiBehaviorPreferences();
  const [draft, setDraft] = useState<AiBehaviorPreferences>(
    DEFAULT_AI_BEHAVIOR_PREFERENCES
  );
  const [behaviorProfile, setBehaviorProfile] =
    useState<BehaviorAdaptationProfile | null>(null);
  const [isTrustLoading, setIsTrustLoading] = useState(true);
  const initializedRef = useRef(false);
  const autosave = useSettingsAutosave<UpdateAiBehaviorPreferencesInput>(
    (input) => updatePreferences.mutateAsync(input),
    { fallbackError: t("Failed to save AI behavior preferences") }
  );

  useEffect(() => {
    if (preferences && !initializedRef.current) {
      initializedRef.current = true;
      setDraft(normalizeAiBehaviorPreferences(preferences));
    }
  }, [preferences]);

  useEffect(() => {
    let mounted = true;
    setIsTrustLoading(true);
    void window.collabute.behavior
      .getProfile()
      .then((profile) => {
        if (mounted) {
          setBehaviorProfile(profile);
        }
      })
      .catch(() => {
        if (mounted) {
          setBehaviorProfile(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsTrustLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const trust = behaviorProfile?.trust ?? null;
  const trustReasons = trust ? getTrustReasonLines(trust) : [];

  const setProactivity = (proactivityLevel: AiBehaviorProactivityLevel) => {
    if (draft.proactivityLevel === proactivityLevel) return;
    const next = { ...draft, proactivityLevel };
    setDraft(next);
    autosave.saveNow(toUpdateInput(next));
  };

  const setResponseStyle = (responseStyle: AiBehaviorResponseStyle) => {
    if (draft.responseStyle === responseStyle) return;
    const next = { ...draft, responseStyle };
    setDraft(next);
    autosave.saveNow(toUpdateInput(next));
  };

  const toggleFocusDomain = (domain: AiBehaviorFocusDomain) => {
    if (domain === "pre-meeting-briefing" && draft.focusDomains.length === 0) {
      return;
    }
    const hasDomain = draft.focusDomains.includes(domain);
    const next = {
      ...draft,
      focusDomains: hasDomain
        ? draft.focusDomains.filter((item) => item !== domain)
        : [...draft.focusDomains, domain],
    };
    setDraft(next);
    autosave.saveNow(toUpdateInput(next));
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        {t("Not signed in")}
      </div>
    );
  }

  const activeProactivity = AI_BEHAVIOR_PROACTIVITY_OPTIONS.find(
    (option) => option.id === draft.proactivityLevel
  );
  const activeStyle = AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS.find(
    (option) => option.id === draft.responseStyle
  );

  return (
    <div className="space-y-10">
      <AutosaveError message={autosave.error} onRetry={autosave.retry} />

      {isError ? (
        <InlineNotice tone="error">
          {error instanceof Error
            ? error.message
            : t("Unable to load AI behavior preferences.")}
        </InlineNotice>
      ) : null}

      <SettingsSection label={t("How it works with you")}>
        <SettingsRow
          title={t("Speaking up")}
          description={activeProactivity?.description}
          control={
            <SettingsChoice
              options={AI_BEHAVIOR_PROACTIVITY_OPTIONS}
              value={draft.proactivityLevel}
              onChange={setProactivity}
              ariaLabel={t("AI proactivity level")}
              disabled={isLoading}
            />
          }
        />
        <SettingsRow
          title={t("Answers")}
          description={activeStyle?.description}
          control={
            <SettingsChoice
              options={AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS}
              value={draft.responseStyle}
              onChange={setResponseStyle}
              ariaLabel={t("Default AI response style")}
              disabled={isLoading}
            />
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("What to focus on")}
        description={t(
          "Pre-meeting prep stays on until you pick your own focuses."
        )}
      >
        <div className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2">
          {AI_BEHAVIOR_FOCUS_DOMAIN_OPTIONS.map((option) => {
            const isSelected =
              option.id === "pre-meeting-briefing" &&
              draft.focusDomains.length === 0
                ? true
                : draft.focusDomains.includes(option.id);

            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleFocusDomain(option.id)}
                disabled={isLoading}
                className={cn(
                  "flex items-start gap-3 rounded-[14px] px-3 py-3 text-start transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "bg-lavender/[0.08]"
                    : "hover:bg-foreground/[0.04]"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors",
                    isSelected
                      ? "border-lavender bg-lavender text-background"
                      : "border-foreground/25"
                  )}
                >
                  {isSelected ? (
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      strokeWidth={2.5}
                      className="size-2.5"
                    />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-foreground">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-meta leading-snug text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection label={t("How much Collabute does on its own")}>
        <SettingsRow
          title={
            trust
              ? formatTrustHeading(trust)
              : t("Collabute's confidence with you: {level} — here's why.", {
                  level: formatTrustLevel("learning"),
                })
          }
          description={
            trust
              ? t("{score}/100 · {policy}", {
                  score: trust.score,
                  policy: formatTrustPolicy(trust.policy),
                })
              : isTrustLoading
                ? t("Loading your review history.")
                : t(
                    "Review suggestions in chat and task previews to build a score."
                  )
          }
          control={
            trust ? (
              <span className="rounded-full bg-lavender/15 px-2.5 py-1 text-caption font-semibold uppercase tracking-[0.1em] text-lavender">
                {formatTrustLevel(trust.level)}
              </span>
            ) : isTrustLoading ? (
              <HugeiconsIcon
                icon={Refresh01Icon}
                weight="regular"
                className="size-4 animate-spin text-muted-foreground"
              />
            ) : undefined
          }
        />
        {trust ? (
          <div className="grid grid-cols-3 divide-x divide-border">
            {(
              [
                [t("Accepted"), trust.outcomes.accepted],
                [t("Edited"), trust.outcomes.edited],
                [t("Dismissed"), trust.outcomes.dismissed],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="px-5 py-4">
                <div className="font-display text-[28px] leading-none text-foreground">
                  {value}
                </div>
                <div className="mt-1.5 text-meta text-muted-foreground">
                  {label}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {trust && trustReasons.length > 0 ? (
          <ul className="space-y-1.5 px-5 py-4">
            {trustReasons.map((reason) => (
              <li
                key={reason}
                className="flex gap-2.5 text-small leading-relaxed text-muted-foreground"
              >
                <span
                  aria-hidden="true"
                  className="mt-[9px] size-1 shrink-0 rounded-full bg-lavender/70"
                />
                <span dir="auto">{reason}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </SettingsSection>

      <SettingsSection label={t("Built-in browser")}>
        <BrowserAgentSetting />
      </SettingsSection>
    </div>
  );
}
