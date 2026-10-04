import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AiBrain04Icon,
  CheckmarkCircle01Icon,
  Refresh01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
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
import { Card, CardContent } from "@renderer/components/ui/card";
import { Badge } from "@renderer/components/ui/badge";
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
  formatTrustPolicy,
  getTrustReasonLines,
} from "@renderer/features/settings/lib/trust-profile";
import {
  useAiBehaviorPreferences,
  useUpdateAiBehaviorPreferences,
} from "@renderer/features/settings/hooks/use-ai-behavior-preferences";
import { useSettingsAutosave } from "@renderer/features/settings/hooks/use-settings-autosave";
import { AutosaveError } from "./autosave-error";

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
    { fallbackError: "Failed to save AI behavior preferences" }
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
        Not signed in
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-label">AI Behavior</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Personalize how Collabute answers, suggests, and prioritizes.
        </p>
      </div>

      <AutosaveError message={autosave.error} onRetry={autosave.retry} />

      {isError && (
        <Card className="border-destructive/30 bg-destructive/5 py-0">
          <CardContent className="p-4 text-xs text-destructive">
            {error instanceof Error
              ? error.message
              : "Unable to load AI behavior preferences."}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        <h3 className="text-label">Proactivity Level</h3>
        <div
          className="grid grid-cols-1 gap-1 rounded-xl border border-border bg-muted/40 p-1 sm:grid-cols-3"
          role="radiogroup"
          aria-label="AI proactivity level"
        >
          {AI_BEHAVIOR_PROACTIVITY_OPTIONS.map((option) => {
            const isActive = draft.proactivityLevel === option.id;

            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setProactivity(option.id)}
                disabled={isLoading}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-left transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  isActive
                    ? "border-transparent bg-foreground text-background shadow-sm"
                    : "border-transparent text-muted-foreground hover:border-border/70 hover:bg-background/70 hover:text-foreground"
                )}
              >
                <span className="block text-sm font-medium">
                  {option.label}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-[11px] leading-snug",
                    isActive ? "text-background/70" : "text-muted-foreground"
                  )}
                >
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label">Default Response Style</h3>
        <div
          className="grid grid-cols-1 gap-1 rounded-xl border border-border bg-muted/40 p-1 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Default AI response style"
        >
          {AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS.map((option) => {
            const isActive = draft.responseStyle === option.id;

            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setResponseStyle(option.id)}
                disabled={isLoading}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-left transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  isActive
                    ? "border-transparent bg-foreground text-background shadow-sm"
                    : "border-transparent text-muted-foreground hover:border-border/70 hover:bg-background/70 hover:text-foreground"
                )}
              >
                <span className="block text-sm font-medium">
                  {option.label}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-[11px] leading-snug",
                    isActive ? "text-background/70" : "text-muted-foreground"
                  )}
                >
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label">Role-Specific AI Focus</h3>
        <p className="text-xs text-muted-foreground">
          Pre-meeting prep stays on until you choose focuses and leave it off.
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                  "flex min-h-[74px] items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  isSelected
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background"
                  )}
                >
                  {isSelected && (
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      weight="regular"
                      className="h-3 w-3"
                    />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label">AI Autonomy</h3>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <HugeiconsIcon
                  icon={trust ? AiBrain04Icon : SparklesIcon}
                  weight="regular"
                  className="h-5 w-5"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  {trust
                    ? formatTrustHeading(trust)
                    : "Collabute's confidence with you: Learning - here's why."}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {trust
                    ? `${trust.score}/100 - ${formatTrustPolicy(trust.policy)}`
                    : isTrustLoading
                      ? "Loading your review history."
                      : "Review suggestions in chat and task previews to build a score."}
                </div>
              </div>
              {trust ? (
                <Badge variant="secondary" className="shrink-0 border-0">
                  {trust.level}
                </Badge>
              ) : (
                <HugeiconsIcon
                  icon={Refresh01Icon}
                  weight="regular"
                  className={cn(
                    "mt-1 h-4 w-4 shrink-0 text-muted-foreground",
                    isTrustLoading && "animate-spin"
                  )}
                />
              )}
            </div>

            {trust && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      Accepted
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.accepted}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">Edited</div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.edited}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      Dismissed
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      {trust.outcomes.dismissed}
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {trustReasons.map((reason) => (
                    <div
                      key={reason}
                      className="flex gap-2 text-xs text-muted-foreground"
                    >
                      <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                      <span>{reason}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
