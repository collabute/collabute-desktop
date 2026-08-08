import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Building01Icon,
  CheckmarkCircle01Icon,
  Refresh01Icon,
  Share01Icon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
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
import { OrgPermission, type OrgSettings, type TaskDestination } from "@shared/types";
import { AutosaveError } from "./autosave-error";
import { PermissionNotice } from "./permission-notice";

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
  return new Date(value).toLocaleString("en-US", {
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
  return "System";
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
      fallbackError: "Failed to save organization settings",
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

  const handleTaskDestinationChange = (defaultTaskDestination: TaskDestination) => {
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
        No organization settings found.
      </p>
    );
  }

  const sectionHeading = "text-label";

  return (
    <motion.div
      className="flex flex-col gap-6"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : SPRING.pageEntrance}
    >
      <h2 className={sectionHeading}>Organization</h2>
      <AutosaveError message={autosave.error} onRetry={autosave.retry} />
      {/* Org Profile */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Building01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Organization Profile</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Display name
              </label>
              <Input
                value={draft.displayName ?? ""}
                onChange={(event) =>
                  handleDisplayNameChange(event.target.value)
                }
                onBlur={autosave.flush}
                placeholder="Organization name"
                disabled={!canEditOrg}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Timezone
              </label>
              <Select
                value={
                  timezoneMode === "automatic"
                    ? AUTOMATIC_TIMEZONE_VALUE
                    : (draft.timezone ?? deviceTimezone)
                }
                onValueChange={handleTimezoneChange}
                disabled={!canEditOrg}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select timezone" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTOMATIC_TIMEZONE_VALUE}>
                    Automatic ({deviceTimezone})
                  </SelectItem>
                  {timezoneOptions.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {timezoneMode === "automatic"
                  ? "Detected from this Mac. Choose a timezone to override it."
                  : "Custom timezone. Select Automatic to follow this Mac."}
              </p>
            </div>
            {!canEditOrg && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Task destination */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Approved Action Items</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-2">
            <label className="text-xs font-medium text-muted-foreground">
              Default task destination
            </label>
            <Select
              value={draft.defaultTaskDestination ?? "COLLABUTE"}
              onValueChange={(value) =>
                handleTaskDestinationChange(value as TaskDestination)
              }
              disabled={!canEditPolicies}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select destination" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="COLLABUTE">Collabute (built-in)</SelectItem>
                <SelectItem value="LINEAR">Linear</SelectItem>
                <SelectItem value="JIRA">Jira</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Where approved meeting action items are created. Linear and Jira
              require a connected integration; otherwise items stay in Collabute.
            </p>
            {!canEditPolicies && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Meeting context access */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Share01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Meeting Context Access</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Share meeting context with teammates
                </p>
                <p className="text-xs text-muted-foreground">
                  Lets approved teammates ask the agent about meeting summaries,
                  decisions, action items, and transcripts—even when they did not
                  attend.
                </p>
              </div>
              <Switch
                checked={draft.meetingAutoShareMode !== "off"}
                onCheckedChange={handleMeetingAccessEnabled}
                disabled={!canEditPolicies}
                aria-label="Share meeting context with teammates"
              />
            </div>

            {draft.meetingAutoShareMode !== "off" && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground">
                    Who gets access
                  </label>
                  <Select
                    value={draft.meetingAutoShareMode}
                    onValueChange={(value) =>
                      handleMeetingAccessMode(
                        value as "organization" | "selected"
                      )
                    }
                    disabled={!canEditPolicies}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="organization">
                        Everyone in the organization
                      </SelectItem>
                      <SelectItem value="selected">
                        Selected teammates
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {draft.meetingAutoShareMode === "selected" && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Teammates with ongoing access
                    </p>
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                      {teamMembersLoading ? (
                        <p className="px-3 py-4 text-xs text-muted-foreground">
                          Loading teammates...
                        </p>
                      ) : teamMembers.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-muted-foreground">
                          No teammates are available.
                        </p>
                      ) : (
                        teamMembers.map((member) => {
                          const selected =
                            draft.meetingAutoShareUserIds.includes(member.userId);
                          return (
                            <button
                              key={member.id}
                              type="button"
                              className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60"
                              onClick={() =>
                                toggleMeetingRecipient(member.userId)
                              }
                              disabled={!canEditPolicies}
                              aria-pressed={selected}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {member.name || member.email}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {member.name ? member.email : member.role}
                                </p>
                              </div>
                              <HugeiconsIcon
                                icon={CheckmarkCircle01Icon}
                                className={
                                  selected
                                    ? "h-4 w-4 text-primary"
                                    : "h-4 w-4 text-muted-foreground/30"
                                }
                              />
                            </button>
                          );
                        })
                      )}
                    </div>
                    {draft.meetingAutoShareUserIds.length === 0 && (
                      <p className="text-xs text-warning">
                        Select at least one teammate to activate this option.
                      </p>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-muted-foreground">
                  This applies immediately to existing and future meetings.
                  Participants and people with direct shares keep their access.
                </p>
              </div>
            )}
            {!canEditPolicies && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Policies */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Shield01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Policies</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Allow members to invite
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, team members can send invitations to new people.
                  Admins and owners can always invite regardless of this
                  setting.
                </p>
              </div>
              <Switch
                checked={draft.allowMemberInvites}
                onCheckedChange={(allowMemberInvites) =>
                  handlePolicyChange({ allowMemberInvites })
                }
                disabled={!canEditPolicies}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Require admin approval
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, member invitations become requests that an admin
                  or owner must approve before the invite is sent. Admin/owner
                  invites are sent immediately.
                </p>
              </div>
              <Switch
                checked={draft.requireAdminApproval}
                onCheckedChange={(requireAdminApproval) =>
                  handlePolicyChange({ requireAdminApproval })
                }
                disabled={!canEditPolicies || !draft.allowMemberInvites}
              />
            </div>
            {!draft.allowMemberInvites && draft.requireAdminApproval && (
              <p className="text-xs text-warning">
                "Require admin approval" has no effect when member invites are
                disabled.
              </p>
            )}
            {!canEditPolicies && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Activity Log */}
      {canViewActivity && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={Refresh01Icon}
              weight="regular"
              className="h-4 w-4 text-muted-foreground"
            />
            <h3 className={sectionHeading}>Activity Log</h3>
          </div>
          <Card className="border-border py-0">
            <CardContent className="p-0">
              {activityLoading ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  Loading activity...
                </p>
              ) : activityLog.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm font-medium text-foreground mb-1">
                    No recent activity
                  </p>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Activity will appear here when members join, invite others,
                    or change settings.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {activityLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-1 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="font-medium text-foreground">
                          {entry.action.replaceAll("_", " ")}
                        </span>
                        <span className="text-muted-foreground shrink-0">
                          {formatTimestamp(entry.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span>
                          {formatActorName(entry.actorName, entry.actorEmail)}
                        </span>
                        <span className="text-[10px] uppercase tracking-wide">
                          {entry.resourceType}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {activityLog.length >= activityLimit && (
                <div className="border-t border-border px-4 py-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActivityLimit((prev) => prev + 20)}
                  >
                    Load 20 more
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </motion.div>
  );
}
