import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowDown01Icon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import type {
  FillReviewField,
  FillReviewRequest,
  FillReviewResponse,
} from "@shared/types/browser";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Switch } from "@renderer/components/ui/switch";
import { Textarea } from "@renderer/components/ui/textarea";
import { SettingsChoice } from "@renderer/features/settings/components/settings-ui";
import { usesMacShortcuts } from "@renderer/lib/ui/shortcuts";
import { cn } from "@renderer/lib/utils";
import { hostLabel } from "../lib/address-input";
import {
  buildFillReviewResponse,
  choiceOptions,
  countToFill,
  fieldLimits,
  initialDrafts,
  type FillAction,
  type FillDraft,
  type FillDrafts,
} from "../lib/fill-review";

const ACTION_OPTIONS = [
  { id: "fill", label: "Fill" },
  { id: "skip", label: "Skip", description: "Leave this field as it is" },
  {
    id: "ask",
    label: "Ask me",
    description: "Collabute asks you for this answer",
  },
] as const satisfies readonly {
  id: FillAction;
  label: string;
  description?: string;
}[];

export type FillReviewDock = "bottom" | "right";

interface FillReviewPanelProps {
  request: FillReviewRequest;
  /** Reviews queued behind this one. */
  waiting: number;
  dock: FillReviewDock;
  onRespond: (response: FillReviewResponse) => void;
}

/**
 * "Review before Collabute types": every value the agent wants to type, with
 * its source, editable before anything reaches the page. Lives inside the
 * browser pane (beside or below the page, never over it).
 */
export function FillReviewPanel({
  request,
  waiting,
  dock,
  onRespond,
}: FillReviewPanelProps) {
  const [drafts, setDrafts] = useState<FillDrafts>(() =>
    initialDrafts(request)
  );
  const panelRef = useRef<HTMLElement>(null);
  const fillCount = countToFill(request, drafts);
  const mac = usesMacShortcuts();

  const updateDraft = useCallback((ref: string, patch: Partial<FillDraft>) => {
    setDrafts((current) => {
      const existing = current[ref] ?? { value: "", action: "fill" as const };
      return { ...current, [ref]: { ...existing, ...patch } };
    });
  }, []);

  const respond = useCallback(
    (decision: FillReviewResponse["decision"]) => {
      onRespond(buildFillReviewResponse(request, drafts, decision));
    },
    [drafts, onRespond, request]
  );

  // ⌘↵ approves from inside the panel, or when nothing else has focus.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
      const target = event.target as Node | null;
      const inPanel = Boolean(target && panelRef.current?.contains(target));
      if (!inPanel && target !== document.body) return;
      event.preventDefault();
      respond("approve");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [respond]);

  const fieldCount = request.fields.length;

  return (
    <section
      ref={panelRef}
      aria-label="Review before Collabute types"
      className={cn(
        "flex min-h-0 flex-col bg-card animate-fade-in",
        dock === "right"
          ? "w-[380px] shrink-0 border-l border-border"
          : // Bottom dock (narrow pane): up to 60% of the pane; the field
            // list scrolls between a fixed header and footer.
            "max-h-[60%] min-h-[240px] shrink-0 border-t border-border"
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Review before Collabute types
          </p>
          <p className="mt-0.5 truncate text-meta text-muted-foreground">
            {hostLabel(request.url)} · {fieldCount}{" "}
            {fieldCount === 1 ? "field" : "fields"}
            {waiting > 0 ? ` · ${waiting} more waiting` : ""}
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ul className="divide-y divide-border/60">
          {request.fields.map((field) => (
            <FillReviewRow
              key={field.ref}
              field={field}
              draft={
                drafts[field.ref] ?? { value: field.proposed, action: "fill" }
              }
              onChange={(patch) => updateDraft(field.ref, patch)}
            />
          ))}
        </ul>
        {request.refused.length > 0 ? (
          <RefusedFields refused={request.refused} />
        ) : null}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
        <span className="hidden text-meta text-muted-foreground sm:inline">
          You press Submit on the page.
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={() => respond("decline")}
          >
            Decline
          </Button>
          <Button
            size="sm"
            className="rounded-full px-3"
            onClick={() => respond("approve")}
            title={mac ? "⌘↵" : "Ctrl+Enter"}
          >
            {fillCount === 0
              ? "Continue"
              : `Fill ${fillCount} ${fillCount === 1 ? "field" : "fields"}`}
            <kbd className="ml-1 font-sans text-meta opacity-70">
              {mac ? "⌘↵" : "Ctrl↵"}
            </kbd>
          </Button>
        </div>
      </footer>
    </section>
  );
}

function FillReviewRow({
  field,
  draft,
  onChange,
}: {
  field: FillReviewField;
  draft: FillDraft;
  onChange: (patch: Partial<FillDraft>) => void;
}) {
  const inputId = useId();
  const filling = draft.action === "fill";
  const limits = fieldLimits(field, draft.value);
  const replaces =
    field.current.trim() && field.current !== draft.value
      ? field.current.trim()
      : null;

  return (
    <li className="space-y-2 px-4 py-3.5">
      {/* The action switch wraps under the label when the pane is narrow. */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <label
          htmlFor={inputId}
          className="min-w-[12rem] flex-1 pt-1 text-small font-medium leading-snug text-foreground"
        >
          {field.label || "Untitled field"}
          {field.required ? (
            <span className="ml-1.5 inline-flex h-[18px] items-center rounded-full bg-warning/13 px-1.5 align-[1px] text-caption font-medium text-warning">
              Required
            </span>
          ) : null}
        </label>
        <SettingsChoice
          options={ACTION_OPTIONS}
          value={draft.action}
          onChange={(action) => onChange({ action })}
          ariaLabel={`What to do with ${field.label || "this field"}`}
          className="shrink-0 [&>button]:h-6 [&>button]:px-2.5"
        />
      </div>

      <div className={cn("transition-opacity", !filling && "opacity-50")}>
        <FieldEditor
          id={inputId}
          field={field}
          value={draft.value}
          disabled={!filling}
          invalid={limits.overChars || limits.overWords}
          onChange={(value) => onChange({ value })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground">
        {field.source ? (
          <span className="inline-flex h-5 max-w-full items-center truncate rounded-full border border-border bg-chat-inset px-2 text-caption">
            {field.source}
          </span>
        ) : null}
        {replaces ? (
          <span className="min-w-0 truncate" title={replaces}>
            Replaces: {replaces}
          </span>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-2 tabular-nums">
          {field.wordLimit != null ? (
            <span
              className={cn(limits.overWords && "font-medium text-destructive")}
            >
              {limits.words}/{field.wordLimit} words
            </span>
          ) : null}
          {field.maxLength != null ? (
            <span
              className={cn(limits.overChars && "font-medium text-destructive")}
            >
              {limits.chars}/{field.maxLength}
            </span>
          ) : null}
        </span>
      </div>
    </li>
  );
}

function FieldEditor({
  id,
  field,
  value,
  disabled,
  invalid,
  onChange,
}: {
  id: string;
  field: FillReviewField;
  value: string;
  disabled: boolean;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  if (field.kind === "checkbox") {
    const checked = value === "true";
    return (
      <span className="flex items-center gap-2">
        <Switch
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => onChange(next ? "true" : "false")}
        />
        <span className="text-small text-muted-foreground">
          {checked ? "Checked" : "Unchecked"}
        </span>
      </span>
    );
  }

  if (field.kind === "select" || field.kind === "radio") {
    // Native select: its menu is drawn by macOS, above the page view.
    return (
      <span className="relative block">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-full appearance-none rounded-[var(--radius-control)] border border-input bg-card pl-3 pr-8 text-small text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:cursor-not-allowed"
        >
          {value ? null : <option value="">Choose…</option>}
          {choiceOptions(field, value).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={14}
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
      </span>
    );
  }

  if (field.kind === "textarea") {
    return (
      <Textarea
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        // Grows with the answer up to ~6 lines, then scrolls.
        className="min-h-[72px] max-h-[9.75rem] resize-none overflow-y-auto text-small leading-relaxed field-sizing-content"
      />
    );
  }

  return (
    <Input
      id={id}
      value={value}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function RefusedFields({ refused }: { refused: FillReviewRequest["refused"] }) {
  return (
    <details className="group border-t border-border/60 px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-meta text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <HugeiconsIcon icon={SquareLock02Icon} size={14} />
        {refused.length === 1
          ? "1 field you'll fill yourself"
          : `${refused.length} fields you'll fill yourself`}
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={12}
          className="transition-transform group-open:rotate-180"
        />
      </summary>
      <ul className="mt-2 space-y-1.5">
        {refused.map((item) => (
          <li key={item.ref} className="text-meta leading-snug">
            <span className="block text-foreground">
              {item.label || "Untitled field"}
            </span>
            <span className="block text-muted-foreground">
              You&apos;ll fill this one — {item.reason}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
