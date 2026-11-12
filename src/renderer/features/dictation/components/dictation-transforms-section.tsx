import { useState, type FormEvent } from "react";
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
import {
  EntrySheet,
  ListRow,
  ListSection,
  RowActions,
  RowTag,
  SheetField,
  submitOnModEnter,
} from "./dictation-list-ui";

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
      <SelectTrigger className="w-[170px] shrink-0" aria-label={label}>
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

/** The sheet is closed, adding, or editing one custom transform. */
type Sheet = { mode: "add" } | { mode: "edit"; id: string } | null;

export function DictationTransformsSection({
  settings,
  onChange,
}: {
  settings: DictationTransformSettings;
  /** Stores the list and choices; resolves false when they couldn't be saved. */
  onChange: (next: Choices) => Promise<boolean>;
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { custom } = settings;
  const full = custom.length >= DICTATION_TRANSFORMS_LIMIT;
  const keys = dictationShortcutParts(settings.shortcut).join(" ");
  const editingId = sheet?.mode === "edit" ? sheet.id : null;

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
    return ok;
  };

  /** Saves a change made on the page itself; a failure shows under the description. */
  const saveFromPage = async (next: Partial<Choices>) => {
    setPageError(null);
    if (!(await save(next))) setPageError(t("Transforms could not be saved. Try again."));
  };

  const open = (next: Sheet, value: Draft) => {
    setPageError(null);
    setSheetError(null);
    setDraft(value);
    setSheet(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = draftProblem(draft, custom, editingId);
    if (problem) {
      setSheetError(problem);
      return;
    }
    const name = draft.name.trim();
    const instruction = draft.instruction.trim();
    const next = editingId
      ? custom.map((item) => (item.id === editingId ? { ...item, name, instruction } : item))
      : [...custom, { id: crypto.randomUUID(), name, instruction }];
    if (await save({ custom: next })) setSheet(null);
    else setSheetError(t("Transforms could not be saved. Try again."));
  };

  const remove = (id: string) =>
    void saveFromPage({
      custom: custom.filter((item) => item.id !== id),
      shortcutTransformId:
        settings.shortcutTransformId === id ? "polish" : settings.shortcutTransformId,
      afterDictationId: settings.afterDictationId === id ? null : settings.afterDictationId,
    });

  return (
    <ListSection
      id="dictation-transforms-heading"
      title={t("Transforms")}
      description={t(
        "Select text in any app and press {keys}. It's rewritten in place. Change the shortcut in Settings › Dictation.",
        { keys }
      )}
      actionLabel={t("+ New transform")}
      actionDisabled={saving || full}
      onAction={() => open({ mode: "add" }, EMPTY_DRAFT)}
      notice={
        pageError ? (
          <InlineNotice tone="error" role="alert">
            {pageError}
          </InlineNotice>
        ) : full ? (
          <p className="text-meta text-muted-foreground">
            {t("You can keep up to {limit} custom transforms.", {
              limit: DICTATION_TRANSFORMS_LIMIT,
            })}
          </p>
        ) : null
      }
    >
      <ListRow>
        <p className="min-w-0 flex-1 text-small text-foreground">{t("{keys} runs", { keys })}</p>
        <TransformPicker
          label={t("{keys} runs", { keys })}
          value={settings.shortcutTransformId}
          custom={custom}
          disabled={saving}
          onChange={(value) => void saveFromPage({ shortcutTransformId: value })}
        />
      </ListRow>
      <ListRow>
        <div className="min-w-0 flex-1">
          <p className="text-small text-foreground">{t("Run after every dictation")}</p>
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
          onChange={(value) =>
            void saveFromPage({ afterDictationId: value === NONE ? null : value })
          }
        />
      </ListRow>

      <ul>
        {BUILT_IN_TRANSFORM_IDS.map((id) => (
          <li key={id}>
            <ListRow>
              <div className="min-w-0 flex-1">
                <p className="truncate text-small text-foreground">{builtInName(id)}</p>
                <p className="mt-0.5 truncate text-meta text-muted-foreground">
                  {builtInDescription(id)}
                </p>
              </div>
              <RowTag>{t("Built in")}</RowTag>
            </ListRow>
          </li>
        ))}
        {custom.map((item) => (
          <li key={item.id}>
            <ListRow>
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-small text-foreground">
                  {item.name}
                </p>
                <p
                  dir="auto"
                  title={item.instruction}
                  className="mt-0.5 truncate text-meta text-muted-foreground"
                >
                  {item.instruction}
                </p>
              </div>
              <RowActions
                name={item.name}
                disabled={saving}
                onEdit={() =>
                  open({ mode: "edit", id: item.id }, { name: item.name, instruction: item.instruction })
                }
                onDelete={() => remove(item.id)}
              />
            </ListRow>
          </li>
        ))}
      </ul>

      <EntrySheet
        open={sheet !== null}
        title={editingId ? t("Edit transform") : t("New transform")}
        error={sheetError}
        saving={saving}
        onClose={() => setSheet(null)}
        onSubmit={(event) => void submit(event)}
      >
        <SheetField label={t("Name")}>
          <Input
            dir="auto"
            autoFocus
            value={draft.name}
            maxLength={DICTATION_TRANSFORM_NAME_CHARS}
            placeholder={t("Formal email")}
            onChange={(event) => {
              setDraft({ ...draft, name: event.target.value });
              setSheetError(null);
            }}
          />
        </SheetField>
        <SheetField label={t("Instruction")}>
          <Textarea
            dir="auto"
            rows={4}
            value={draft.instruction}
            maxLength={DICTATION_TRANSFORM_INSTRUCTION_CHARS}
            placeholder={t("Rewrite it as a short, friendly, formal email.")}
            onKeyDown={submitOnModEnter}
            onChange={(event) => {
              setDraft({ ...draft, instruction: event.target.value });
              setSheetError(null);
            }}
            className="min-h-24 resize-y"
          />
        </SheetField>
      </EntrySheet>
    </ListSection>
  );
}
