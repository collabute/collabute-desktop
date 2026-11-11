import { useState, type FormEvent } from "react";
import {
  Add01Icon,
  Delete02Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { Textarea } from "@renderer/components/ui/textarea";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { dictationShortcutParts } from "@shared/dictation-shortcut";
import {
  BUILT_IN_TRANSFORM_IDS,
  DICTATION_TRANSFORM_INSTRUCTION_CHARS,
  DICTATION_TRANSFORM_NAME_CHARS,
  DICTATION_TRANSFORMS_LIMIT,
  type BuiltInTransformId,
  type DictationTransform,
  type DictationTransformSettings,
} from "@shared/dictation-transforms";

type Draft = { name: string; instruction: string };
type Choices = Omit<DictationTransformSettings, "shortcut">;

const EMPTY_DRAFT: Draft = { name: "", instruction: "" };
const NONE = "none";

function builtInName(id: BuiltInTransformId): string {
  return id === "polish" ? t("Polish") : t("Prompt engineer");
}

function builtInDescription(id: BuiltInTransformId): string {
  return id === "polish"
    ? t("Fixes grammar and punctuation and cuts filler, in your own voice.")
    : t("Turns a rough request into a clear prompt for an AI assistant.");
}

/** An English message for `t()`, or null when the draft can be saved. */
function draftProblem(
  draft: Draft,
  transforms: readonly DictationTransform[],
  editingId: string | null
): string | null {
  if (!draft.name.trim() || !draft.instruction.trim()) {
    return t("Give the transform a name and an instruction.");
  }
  const name = draft.name.trim().toLocaleLowerCase();
  if (
    transforms.some(
      (item) => item.id !== editingId && item.name.toLocaleLowerCase() === name
    )
  ) {
    return t("A transform with that name already exists.");
  }
  return null;
}

function DraftFields({
  draft,
  onChange,
  autoFocus,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <Input
        dir="auto"
        value={draft.name}
        maxLength={DICTATION_TRANSFORM_NAME_CHARS}
        autoFocus={autoFocus}
        placeholder={t("Name (Formal email)")}
        aria-label={t("Transform name")}
        onChange={(event) => onChange({ ...draft, name: event.target.value })}
      />
      <Textarea
        dir="auto"
        value={draft.instruction}
        maxLength={DICTATION_TRANSFORM_INSTRUCTION_CHARS}
        rows={3}
        placeholder={t("Instruction (Rewrite it as a short, friendly, formal email.)")}
        aria-label={t("Instruction")}
        onChange={(event) =>
          onChange({ ...draft, instruction: event.target.value })
        }
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        className="min-h-20 resize-y"
      />
    </div>
  );
}

function TransformPicker({
  label,
  value,
  custom,
  withNone,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  custom: readonly DictationTransform[];
  withNone?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="h-9 w-[190px] rounded-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {withNone ? <SelectItem value={NONE}>{t("None")}</SelectItem> : null}
        {BUILT_IN_TRANSFORM_IDS.map((id) => (
          <SelectItem key={id} value={id}>
            {builtInName(id)}
          </SelectItem>
        ))}
        {custom.map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DictationTransformsSection({
  settings,
  onChange,
}: {
  settings: DictationTransformSettings;
  /** Stores the list and choices; resolves false when they couldn't be saved. */
  onChange: (next: Choices) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { custom } = settings;
  const full = custom.length >= DICTATION_TRANSFORMS_LIMIT;
  const keys = dictationShortcutParts(settings.shortcut).join(" ");

  const save = async (next: Partial<Choices>): Promise<boolean> => {
    setSaving(true);
    const ok = await onChange({
      custom: next.custom ?? custom,
      shortcutTransformId: next.shortcutTransformId ?? settings.shortcutTransformId,
      afterDictationId:
        next.afterDictationId === undefined
          ? settings.afterDictationId
          : next.afterDictationId,
    });
    setSaving(false);
    if (!ok) setError(t("Transforms could not be saved. Try again."));
    return ok;
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const problem = draftProblem(draft, custom, null);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const transform: DictationTransform = {
      id: crypto.randomUUID(),
      name: draft.name.trim(),
      instruction: draft.instruction.trim(),
    };
    if (await save({ custom: [...custom, transform] })) setDraft(EMPTY_DRAFT);
  };

  const update = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    const problem = draftProblem(editDraft, custom, editingId);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const next = custom.map((item) =>
      item.id === editingId
        ? { ...item, name: editDraft.name.trim(), instruction: editDraft.instruction.trim() }
        : item
    );
    if (await save({ custom: next })) setEditingId(null);
  };

  const remove = (id: string) => {
    setError(null);
    void save({
      custom: custom.filter((item) => item.id !== id),
      shortcutTransformId:
        settings.shortcutTransformId === id ? "polish" : settings.shortcutTransformId,
      afterDictationId: settings.afterDictationId === id ? null : settings.afterDictationId,
    });
  };

  return (
    <section className="space-y-3" aria-labelledby="dictation-transforms-heading">
      <div>
        <h2 id="dictation-transforms-heading" className="text-eyebrow">
          {t("Transforms")}
        </h2>
        <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">
          {t(
            "Select text in any app and press {keys}. It's rewritten in place. Change the shortcut in Settings › Dictation.",
            { keys }
          )}
        </p>
      </div>

      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-small font-medium text-foreground">
              {t("{keys} runs", { keys })}
            </p>
          </div>
          <TransformPicker
            label={t("{keys} runs", { keys })}
            value={settings.shortcutTransformId}
            custom={custom}
            disabled={saving}
            onChange={(value) => {
              setError(null);
              void save({ shortcutTransformId: value });
            }}
          />
        </div>
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-small font-medium text-foreground">
              {t("Run after every dictation")}
            </p>
            <p className="mt-0.5 text-meta text-muted-foreground">
              {t(
                "Rewrites each dictation before it's pasted, before snippets. If it takes more than 4 seconds, the dictation pastes as it is."
              )}
            </p>
          </div>
          <TransformPicker
            label={t("Run after every dictation")}
            value={settings.afterDictationId ?? NONE}
            custom={custom}
            withNone
            disabled={saving}
            onChange={(value) => {
              setError(null);
              void save({ afterDictationId: value === NONE ? null : value });
            }}
          />
        </div>

        <ul className="divide-y divide-border">
          {BUILT_IN_TRANSFORM_IDS.map((id) => (
            <li key={id} className="flex min-h-12 items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-small font-medium text-foreground">
                  {builtInName(id)}
                </p>
                <p className="truncate text-meta text-muted-foreground">
                  {builtInDescription(id)}
                </p>
              </div>
              <span className="shrink-0 text-meta text-muted-foreground">
                {t("Built in")}
              </span>
            </li>
          ))}
          {custom.map((item) =>
            item.id === editingId ? (
              <li key={item.id}>
                <form
                  onSubmit={(event) => void update(event)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setEditingId(null);
                      setError(null);
                    }
                  }}
                  className="flex items-start gap-2 px-4 py-2.5"
                >
                  <DraftFields
                    draft={editDraft}
                    onChange={(next) => {
                      setEditDraft(next);
                      if (error) setError(null);
                    }}
                    autoFocus
                  />
                  <Button type="submit" size="sm" className="rounded-full" disabled={saving}>
                    {t("Save")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                    disabled={saving}
                    onClick={() => {
                      setEditingId(null);
                      setError(null);
                    }}
                  >
                    {t("Cancel")}
                  </Button>
                </form>
              </li>
            ) : (
              <li key={item.id} className="group flex min-h-12 items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-small font-medium text-foreground">
                    {item.name}
                  </p>
                  <p
                    dir="auto"
                    title={item.instruction}
                    className="truncate text-meta text-muted-foreground"
                  >
                    {item.instruction}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label={t("Edit {word}", { word: item.name })}
                    title={t("Edit")}
                    disabled={saving}
                    onClick={() => {
                      setError(null);
                      setEditingId(item.id);
                      setEditDraft({ name: item.name, instruction: item.instruction });
                    }}
                  >
                    <HugeiconsIcon icon={PencilEdit02Icon} size={14} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full hover:text-destructive"
                    aria-label={t("Delete {word}", { word: item.name })}
                    title={t("Delete")}
                    disabled={saving}
                    onClick={() => remove(item.id)}
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={14} />
                  </Button>
                </div>
              </li>
            )
          )}
        </ul>

        <form onSubmit={(event) => void add(event)} className="flex items-start gap-2 px-4 py-3">
          <DraftFields
            draft={draft}
            onChange={(next) => {
              setDraft(next);
              if (error && !editingId) setError(null);
            }}
          />
          <Button type="submit" size="sm" className="rounded-full" disabled={saving || full}>
            <HugeiconsIcon icon={Add01Icon} size={14} />
            {t("Add")}
          </Button>
        </form>

        {error ? (
          <div className="px-4 py-3">
            <InlineNotice tone="error" role="alert">
              {error}
            </InlineNotice>
          </div>
        ) : full ? (
          <p className="px-4 py-3 text-meta text-muted-foreground">
            {t("You can keep up to {limit} custom transforms.", {
              limit: DICTATION_TRANSFORMS_LIMIT,
            })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
