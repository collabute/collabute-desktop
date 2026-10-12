import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Switch } from "@renderer/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  useActivityLog,
  useMyPermissions,
  useOrgSettings,
  useUpdateOrgSettings,
} from "@renderer/features/settings/hooks/use-org-settings";
import { useSettingsAutosave } from "@renderer/features/settings/hooks/use-settings-autosave";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import {
  getDeviceTimezone,
  getTimezoneOptions,
} from "@renderer/features/settings/lib/timezone";
import {
  OrgPermission,
  type OrgSettings,
  type TaskDestination,
} from "@shared/types";
import { AutosaveError } from "./autosave-error";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { SettingsChoice, SettingsRow, SettingsSection } from "./settings-ui";

const AUTOMATIC_TIMEZONE_VALUE = "__automatic_timezone__";
type TimezoneMode = "automatic" | "manual";

function getTimezoneModeStorageKey(organizationId: string) {
  return `collabute:organization-timezone-mode:${organizationId}`;
}

function readTimezoneMode(
  settings: OrgSettings,
  deviceTimezone: string
): TimezoneMode {
  try {
    const saved = window.localStorage.getItem(
      getTimezoneModeStorageKey(settings.organizationId)
    );
    if (saved === "automatic" || saved === "manual") {
      return saved;
    }
  } catch {
    // Fall back to the server value when renderer storage is unavailable.
  }

  return !settings.timezone ||
    (settings.timezone === "UTC" && deviceTimezone !== "UTC")
    ? "automatic"
    : "manual";
}

function writeTimezoneMode(organizationId: string, mode: TimezoneMode) {
  try {
    window.localStorage.setItem(
      getTimezoneModeStorageKey(organizationId),
      mode
    );
  } catch {
    // The selected timezone itself is still persisted by the API.
  }
}

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString(getIntlLocale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatActorName(actorName: string | null, actorEmail: string | null) {
  if (actorName) return actorName;
  if (actorEmail) return actorEmail;
  return t("System");
}

const ROLE_LABELS: Record<string, string> = {
  owner: t("Owner"),
  admin: t("Admin"),
  pm: t("PM"),
  member: t("Member"),
};

/** Server activity actions ("member:invited") → readable labels. */
const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  "member:invited": t("Member invited"),
  "member:invite_requested": t("Invite requested"),
  "member:invite_approved": t("Invite approved"),
  "member:invite_rejected": t("Invite declined"),
  "member:invitation_revoked": t("Invitation removed"),
  "member:role_updated": t("Member role changed"),
  "member:removed": t("Member removed"),
  "org:settings_updated": t("Organization settings updated"),
  "integration:connected": t("Integration connected"),
  "integration:disconnected": t("Integration disconnected"),
  "integration:settings_created": t("Integration settings added"),
  "integration:settings_updated": t("Integration settings updated"),
};

const ACTIVITY_RESOURCE_LABELS: Record<string, string> = {
  member: t("Member"),
  invitation: t("Invitation"),
  integration: t("Integration"),
  settings: t("Settings"),
  organization: t("Organization"),
};

function formatActivityAction(action: string) {
  return (
    ACTIVITY_ACTION_LABELS[action.toLowerCase()] ??
    action.replaceAll("_", " ").toLowerCase()
  );
}

function formatActivityResource(resourceType: string) {
  return (
    ACTIVITY_RESOURCE_LABELS[resourceType.toLowerCase()] ??
    resourceType.toLowerCase()
  );
}

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *    0ms   page contents fade in, y 8 → 0
 *  150ms   (no stagger — settings is compact; single entrance)
 * ───────────────────────────────────────────────────────── */

const SPRING = {
  pageEntrance: { type: "spring" as const, stiffness: 300, damping: 30 },
};

function OrganizationSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="h-6 w-48 bg-muted rounded" />
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-24 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4 space-y-4">
          <div className="space-y-2">
            <div className="h-3 w-20 bg-muted rounded" />
            <div className="h-9 w-full bg-muted rounded" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-16 bg-muted rounded" />
            <div className="h-9 w-full bg-muted rounded" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-16 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4 space-y-6">
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 bg-muted rounded" />
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-[75%] bg-muted rounded" />
            </div>
            <div className="h-6 w-11 bg-muted rounded shrink-0" />
          </div>
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 bg-muted rounded" />
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-4/5 bg-muted rounded" />
            </div>
            <div className="h-6 w-11 bg-muted rounded shrink-0" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-24 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4">
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col gap-1 py-3">
                <div className="flex justify-between">
                  <div className="h-3 w-24 bg-muted rounded" />
                  <div className="h-3 w-20 bg-muted rounded" />
                </div>
                <div className="h-3 w-32 bg-muted rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrganizationSettings() {
  const shouldReduceMotion = useReducedMotion();
  const { data: settings, isLoading: settingsLoading } = useOrgSettings();
  const updateSettings = useUpdateOrgSettings();
  const { data: permissions } = useMyPermissions();
  const { data: teamMembers = [], isLoading: teamMembersLoading } =
    useTeamMembers();

  const canUpdateOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const canUpdatePolicies =
    permissions?.permissions?.includes(OrgPermission.POLICY_UPDATE) ?? false;
  const canViewActivity =
    permissions?.permissions?.includes(OrgPermission.ACTIVITY_VIEW) ?? false;
  const isAdmin =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canEditOrg = canUpdateOrg || isAdmin;
  const canEditPolicies = canUpdatePolicies || isAdmin;

  const [draft, setDraft] = useState<OrgSettings | null>(null);
  const [timezoneMode, setTimezoneMode] = useState<TimezoneMode>("automatic");
  const timezoneModeRef = useRef<TimezoneMode>("automatic");
  const initializedSettingsIdRef = useRef<string | null>(null);
  const syncedAutomaticTimezoneRef = useRef<string | null>(null);
  const deviceTimezone = useMemo(getDeviceTimezone, []);
  const timezoneOptions = useMemo(
    () => getTimezoneOptions(deviceTimezone),
    [deviceTimezone]
  );
  const [activityLimit, setActivityLimit] = useState(20);
  const { data: activityLog = [], isLoading: activityLoading } = useActivityLog(
    {
      limit: activityLimit,
    }
  );

  const autosave = useSettingsAutosave<Partial<OrgSettings>>(
    (updates) => updateSettings.mutateAsync(updates),
    {
      debounceMs: 500,
      fallbackError: t("Failed to save organization settings"),
      mergePending: (current, next) => ({ ...current, ...next }),
    }
  );

  useEffect(() => {
    if (!settings || initializedSettingsIdRef.current === settings.id) return;

    const mode = readTimezoneMode(settings, deviceTimezone);
    initializedSettingsIdRef.current = settings.id;
    timezoneModeRef.current = mode;
    setTimezoneMode(mode);
    setDraft({
      ...settings,
      defaultTaskDestination: settings.defaultTaskDestination ?? "COLLABUTE",
      timezone:
        mode === "automatic"
          ? deviceTimezone
          : (settings.timezone ?? deviceTimezone),
    });
  }, [deviceTimezone, settings]);

  useEffect(() => {
    if (
      !settings ||
      !canEditOrg ||
      timezoneModeRef.current !== "automatic" ||
      settings.timezone === deviceTimezone ||
      syncedAutomaticTimezoneRef.current === settings.id
    ) {
      return;
    }

    syncedAutomaticTimezoneRef.current = settings.id;
    writeTimezoneMode(settings.organizationId, "automatic");
    autosave.saveNow({ timezone: deviceTimezone });
  }, [autosave, canEditOrg, deviceTimezone, settings, timezoneMode]);

  const handleDisplayNameChange = (displayName: string) => {
    setDraft((current) => (current ? { ...current, displayName } : current));
    autosave.saveSoon({ displayName });
  };

  const handleTimezoneChange = (value: string) => {
    if (!draft) return;

    const mode: TimezoneMode =
      value === AUTOMATIC_TIMEZONE_VALUE ? "automatic" : "manual";
    const timezone = mode === "automatic" ? deviceTimezone : value;
    timezoneModeRef.current = mode;
    setTimezoneMode(mode);
    writeTimezoneMode(draft.organizationId, mode);
    setDraft((current) => (current ? { ...current, timezone } : current));
    autosave.saveNow({ timezone });
  };

  const handlePolicyChange = (
    updates: Pick<
      Partial<OrgSettings>,
      "allowMemberInvites" | "requireAdminApproval" | "defaultTaskDestination"
    >
  ) => {
    setDraft((current) => (current ? { ...current, ...updates } : current));
    autosave.saveNow(updates);
  };

  const handleTaskDestinationChange = (
    defaultTaskDestination: TaskDestination
  ) => {
    handlePolicyChange({ defaultTaskDestination });
  };

  const handleMeetingAccessEnabled = (enabled: boolean) => {
    const meetingAutoShareMode = enabled
      ? draft?.meetingAutoShareUserIds.length
        ? draft.meetingAutoShareMode === "selected"
          ? "selected"
          : "organization"
        : "organization"
      : "off";
    setDraft((current) =>
      current ? { ...current, meetingAutoShareMode } : current
    );
    autosave.saveNow({ meetingAutoShareMode });
  };

  const handleMeetingAccessMode = (value: "organization" | "selected") => {
    if (!draft) return;
    setDraft((current) =>
      current ? { ...current, meetingAutoShareMode: value } : current
    );
    if (value === "organization" || draft.meetingAutoShareUserIds.length > 0) {
      autosave.saveNow({ meetingAutoShareMode: value });
    }
  };

  const toggleMeetingRecipient = (userId: string) => {
    if (!draft) return;
    const selected = draft.meetingAutoShareUserIds.includes(userId);
    if (selected && draft.meetingAutoShareUserIds.length === 1) return;
    const meetingAutoShareUserIds = selected
      ? draft.meetingAutoShareUserIds.filter((id) => id !== userId)
      : [...draft.meetingAutoShareUserIds, userId];
    setDraft((current) =>
      current
        ? {
            ...current,
            meetingAutoShareMode: "selected",
            meetingAutoShareUserIds,
          }
        : current
    );
    autosave.saveNow({
      meetingAutoShareMode: "selected",
      meetingAutoShareUserIds,
    });
  };

  if (settingsLoading) {
    return <OrganizationSettingsSkeleton />;
  }

  if (!draft) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("No organization settings found.")}
      </p>
    );
  }

  const adminOnly = t("Only admins can change this.");

  return (
    <motion.div
      className="space-y-10"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : SPRING.pageEntrance}
    >
      <AutosaveError message={autosave.error} onRetry={autosave.retry} />

      <SettingsSection
        label={t("Profile")}
        description={canEditOrg ? undefined : adminOnly}
      >
        <SettingsRow
          title={t("Name")}
          control={
            <Input
              value={draft.displayName ?? ""}
              onChange={(event) => handleDisplayNameChange(event.target.value)}
              onBlur={autosave.flush}
              placeholder={t("Organization name")}
              disabled={!canEditOrg}
              aria-label={t("Organization name")}
              className="h-9 w-64 rounded-full px-4"
            />
          }
        />
        <SettingsRow
          title={t("Timezone")}
          description={t("Used for digests and reminders.")}
          control={
            <Select
              value={
                timezoneMode === "automatic"
                  ? AUTOMATIC_TIMEZONE_VALUE
                  : (draft.timezone ?? deviceTimezone)
              }
              onValueChange={handleTimezoneChange}
              disabled={!canEditOrg}
            >
              <SelectTrigger
                className="h-9 w-64 rounded-full"
                aria-label={t("Timezone")}
              >
                <SelectValue placeholder={t("Select timezone")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTOMATIC_TIMEZONE_VALUE}>
                  {t("Automatic ({timezone})", { timezone: deviceTimezone })}
                </SelectItem>
                {timezoneOptions.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("Action items")}
        description={canEditPolicies ? undefined : adminOnly}
      >
        <SettingsRow
          title={t("Where approved tasks go")}
          description={t(
            "Follow-ups people approve are filed here unless they pick another place."
          )}
          control={
            <Select
              value={draft.defaultTaskDestination ?? "COLLABUTE"}
              onValueChange={(value) =>
                handleTaskDestinationChange(value as TaskDestination)
              }
              disabled={!canEditPolicies}
            >
              <SelectTrigger
                className="h-9 w-48 rounded-full"
                aria-label={t("Default task destination")}
              >
                <SelectValue placeholder={t("Select destination")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="COLLABUTE">Collabute</SelectItem>
                <SelectItem value="LINEAR">Linear</SelectItem>
                <SelectItem value="JIRA">Jira</SelectItem>
              </SelectContent>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("Meeting context")}
        description={canEditPolicies ? undefined : adminOnly}
      >
        <SettingsRow
          title={t("Share meeting context with teammates")}
          description={t(
            "Teammates can ask the agent about meetings they missed. Applies to past and future meetings."
          )}
          control={
            <Switch
              checked={draft.meetingAutoShareMode !== "off"}
              onCheckedChange={handleMeetingAccessEnabled}
              disabled={!canEditPolicies}
              aria-label={t("Share meeting context with teammates")}
            />
          }
        />
        {draft.meetingAutoShareMode !== "off" ? (
          <SettingsRow
            title={t("Who gets access")}
            control={
              <SettingsChoice
                options={[
                  { id: "organization", label: t("Everyone") },
                  { id: "selected", label: t("Chosen people") },
                ]}
                value={
                  draft.meetingAutoShareMode === "selected"
                    ? "selected"
                    : "organization"
                }
                onChange={(value) => handleMeetingAccessMode(value)}
                ariaLabel={t("Who gets meeting context")}
                disabled={!canEditPolicies}
              />
            }
          >
            {draft.meetingAutoShareMode === "selected" ? (
              <div className="mt-4 space-y-2">
                <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-[14px] border border-border">
                  {teamMembersLoading ? (
                    <p className="px-4 py-3 text-small text-muted-foreground">
                      {t("Loading teammates…")}
                    </p>
                  ) : teamMembers.length === 0 ? (
                    <p className="px-4 py-3 text-small text-muted-foreground">
                      {t("No teammates yet.")}
                    </p>
                  ) : (
                    teamMembers.map((member) => {
                      const selected = draft.meetingAutoShareUserIds.includes(
                        member.userId
                      );
                      return (
                        <button
                          key={member.id}
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-start transition-colors hover:bg-foreground/[0.04] disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => toggleMeetingRecipient(member.userId)}
                          disabled={!canEditPolicies}
                          aria-pressed={selected}
                        >
                          <span className="min-w-0 flex-1">
                            <span
                              dir="auto"
                              className="block truncate text-[14px] text-foreground"
                            >
                              {member.name || member.email}
                            </span>
                            <span className="block truncate text-meta text-muted-foreground">
                              {member.name
                                ? member.email
                                : (ROLE_LABELS[member.role] ?? member.role)}
                            </span>
                          </span>
                          <HugeiconsIcon
                            icon={CheckmarkCircle01Icon}
                            className={cn(
                              "size-4",
                              selected
                                ? "text-lavender"
                                : "text-muted-foreground/30"
                            )}
                          />
                        </button>
                      );
                    })
                  )}
                </div>
                {draft.meetingAutoShareUserIds.length === 0 ? (
                  <p className="text-small text-[var(--tone-sand)]">
                    {t("Choose at least one person to turn this on.")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </SettingsRow>
        ) : null}
      </SettingsSection>

      <SettingsSection
        label={t("Invites")}
        description={canEditPolicies ? undefined : adminOnly}
      >
        <SettingsRow
          title={t("Members can invite")}
          description={t("Let anyone in the organization invite new people.")}
          control={
            <Switch
              checked={draft.allowMemberInvites}
              onCheckedChange={(allowMemberInvites) =>
                handlePolicyChange({ allowMemberInvites })
              }
              disabled={!canEditPolicies}
              aria-label={t("Members can invite")}
            />
          }
        />
        <SettingsRow
          title={t("Admins approve invites")}
          description={
            !draft.allowMemberInvites && draft.requireAdminApproval
              ? t("Has no effect while members can’t invite.")
              : t("Invites from members wait for an admin before they’re sent.")
          }
          control={
            <Switch
              checked={draft.requireAdminApproval}
              onCheckedChange={(requireAdminApproval) =>
                handlePolicyChange({ requireAdminApproval })
              }
              disabled={!canEditPolicies || !draft.allowMemberInvites}
              aria-label={t("Admins approve invites")}
            />
          }
        />
      </SettingsSection>

      {canViewActivity ? (
        <SettingsSection label={t("Activity")}>
          {activityLoading ? (
            <SettingsRow
              title={
                <span className="text-muted-foreground">
                  {t("Loading activity…")}
                </span>
              }
            />
          ) : activityLog.length === 0 ? (
            <SettingsRow
              title={t("Nothing yet")}
              description={t(
                "Joins, invites and settings changes show up here."
              )}
            />
          ) : (
            activityLog.map((entry) => (
              <SettingsRow
                key={entry.id}
                className="py-3"
                title={
                  <span className="text-[14px] first-letter:uppercase">
                    {formatActivityAction(entry.action)}
                  </span>
                }
                description={`${formatActorName(entry.actorName, entry.actorEmail)} · ${formatActivityResource(entry.resourceType)}`}
                control={
                  <span className="font-mono text-meta text-muted-foreground">
                    {formatTimestamp(entry.createdAt)}
                  </span>
                }
              />
            ))
          )}
          {activityLog.length >= activityLimit ? (
            <div className="px-5 py-3">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setActivityLimit((prev) => prev + 20)}
              >
                {t("Show {count} more", { count: 20 })}
              </Button>
            </div>
          ) : null}
        </SettingsSection>
      ) : null}
    </motion.div>
  );
}
