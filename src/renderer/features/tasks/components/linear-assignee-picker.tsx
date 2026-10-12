import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { User02Icon, CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { LinearTeamMember } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import { AVATAR_TINT_INK, avatarTint } from "@renderer/lib/ui/avatar-tint";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@renderer/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@renderer/components/ui/popover";

const tintStyle = (name: string) => ({
  backgroundColor: avatarTint(name),
  color: AVATAR_TINT_INK,
});

interface LinearAssigneePickerProps {
  members: LinearTeamMember[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  fallbackLabel?: string;
  fallbackAvatarUrl?: string | null;
  errorMessage?: string;
  emptyMembersMessage?: string;
  disabled?: boolean;
  size?: "default" | "toolbar" | "chip";
  triggerClassName?: string;
  contentClassName?: string;
}

const UNASSIGNED_VALUE = "__unassigned__";

export function LinearAssigneePicker({
  members,
  value,
  onValueChange,
  fallbackLabel,
  fallbackAvatarUrl,
  errorMessage,
  emptyMembersMessage,
  disabled = false,
  size = "default",
  triggerClassName,
  contentClassName,
}: LinearAssigneePickerProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const deferredSearchQuery = useDeferredValue(
    searchQuery.trim().toLowerCase()
  );

  const selectedMember =
    value === null
      ? null
      : (members.find((member) => getMemberValue(member) === value) ?? null);
  const activeMembers = members.filter((member) => member.active);
  const filteredMembers = deferredSearchQuery
    ? activeMembers.filter((member) =>
        getMemberSearchText(member).includes(deferredSearchQuery)
      )
    : activeMembers;
  const selectedLabel =
    value === null
      ? t("Unassigned")
      : selectedMember
        ? getMemberDisplayName(selectedMember)
        : (fallbackLabel ?? t("Unassigned"));
  const selectedAvatarUrl =
    value === null
      ? null
      : (selectedMember?.avatarUrl ?? fallbackAvatarUrl ?? null);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
    }
  }, [disabled, open]);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const handleSelect = (nextValue: string | null) => {
    onValueChange(nextValue);
    setOpen(false);
  };

  const emptyStateMessage = errorMessage
    ? errorMessage
    : deferredSearchQuery
      ? t("No assignees match your search.")
      : (emptyMembersMessage ?? t("No assignees found."));
  const isToolbar = size === "toolbar";
  const isChip = size === "chip";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            isToolbar || isChip ? "w-auto max-w-[240px]" : "w-full",
            "disabled:cursor-not-allowed disabled:opacity-50",
            triggerClassName
          )}
        >
          <div
            className={cn(
              "flex min-w-0 items-center",
              isChip
                ? "gap-1.5"
                : isToolbar
                  ? "gap-1.5 px-1.5 py-1"
                  : "gap-2.5 px-2.5 py-1.5"
            )}
          >
            <span
              className={cn(
                "flex shrink-0 items-center justify-center text-muted-foreground",
                isChip ? "h-4 w-4" : isToolbar ? "h-4 w-4" : "h-6 w-6"
              )}
            >
              {value === null ? (
                <HugeiconsIcon
                  icon={User02Icon}
                  size={isChip ? 12 : isToolbar ? 12 : 18}
                />
              ) : selectedAvatarUrl ? (
                <Avatar
                  size={isChip ? "sm" : isToolbar ? "xs" : "sm"}
                  className={isChip ? "rounded-md" : undefined}
                >
                  <AvatarImage src={selectedAvatarUrl} />
                  <AvatarFallback
                    className="font-semibold"
                    style={tintStyle(selectedLabel)}
                  >
                    {getInitials(selectedLabel)}
                  </AvatarFallback>
                </Avatar>
              ) : (
                <Avatar
                  size={isChip ? "sm" : isToolbar ? "xs" : "sm"}
                  className={isChip ? "rounded-md" : undefined}
                >
                  <AvatarFallback
                    className="font-semibold"
                    style={tintStyle(selectedLabel)}
                  >
                    {getInitials(selectedLabel)}
                  </AvatarFallback>
                </Avatar>
              )}
            </span>
            <span
              className={cn(
                "truncate text-foreground",
                isChip
                  ? "text-sm font-normal"
                  : isToolbar
                    ? "text-xs font-medium"
                    : "text-small"
              )}
            >
              {selectedLabel}
            </span>
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className={cn(
          "w-[360px] max-w-[calc(100vw-1rem)] bg-popover p-0 backdrop-blur-none",
          contentClassName
        )}
      >
        <Command shouldFilter={false} className="rounded-[18px] bg-popover">
          <CommandInput
            ref={inputRef}
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder={t("Search assignees...")}
            className="h-10 py-2 text-small"
          />

          <CommandList className="min-h-0 max-h-[320px] p-1.5">
            <CommandItem
              value={UNASSIGNED_VALUE}
              onSelect={() => handleSelect(null)}
              className="min-h-[48px] gap-0 rounded-[14px] px-2 py-2 text-small data-[selected=true]:bg-muted/60"
            >
              <SelectionGutter active={value === null} />
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <HugeiconsIcon icon={User02Icon} size={16} />
                </span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-foreground">
                    {t("Unassigned")}
                  </div>
                </div>
              </div>
            </CommandItem>

            {!errorMessage &&
              filteredMembers.map((member) => {
                const memberValue = getMemberValue(member);
                const displayName = getMemberDisplayName(member);

                return (
                  <CommandItem
                    key={member.id}
                    value={memberValue}
                    onSelect={() => handleSelect(memberValue)}
                    className="min-h-[52px] gap-0 rounded-[14px] px-2 py-2 text-small data-[selected=true]:bg-muted/60"
                  >
                    <SelectionGutter active={value === memberValue} />
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar className="size-8">
                        {member.avatarUrl ? (
                          <AvatarImage src={member.avatarUrl} />
                        ) : null}
                        <AvatarFallback
                          className="font-semibold"
                          style={tintStyle(displayName)}
                        >
                          {getInitials(displayName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {displayName}
                        </div>
                        {member.email ? (
                          <div className="truncate text-caption text-muted-foreground">
                            {member.email}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </CommandItem>
                );
              })}

            {(errorMessage || filteredMembers.length === 0) && (
              <div
                className={cn(
                  "px-3 pb-3 pt-2 text-caption leading-5",
                  errorMessage ? "text-destructive" : "text-muted-foreground"
                )}
              >
                <div className="rounded-[14px] border border-border/70 bg-muted/20 px-3 py-2.5">
                  {emptyStateMessage}
                </div>
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function SelectionGutter({ active }: { active: boolean }) {
  return (
    <span className="me-2 flex h-8 w-4 shrink-0 items-center justify-center text-foreground">
      {active ? (
        <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} weight="fill" />
      ) : null}
    </span>
  );
}

function getMemberValue(member: LinearTeamMember): string {
  return member.externalId ?? member.id;
}

function getMemberDisplayName(member: LinearTeamMember): string {
  return member.displayName ?? member.name;
}

function getMemberSearchText(member: LinearTeamMember): string {
  return [member.displayName ?? "", member.name, member.email]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
