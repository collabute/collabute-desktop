import { useState, type FormEvent } from "react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import {
  DICTATION_DICTIONARY_LIMIT,
  DICTATION_REPLACEMENT_FROM_CHARS,
  DICTATION_REPLACEMENT_TO_CHARS,
  type DictationReplacement,
} from "@shared/dictation-dictionary";
import {
  EntrySheet,
  ListEmpty,
  ListRow,
  ListSection,
  RowActions,
  RowTag,
  SheetField,
} from "./dictation-list-ui";

type Draft = { from: string; to: string };

const EMPTY_DRAFT: Draft = { from: "", to: "" };

function sameForm(a: string, b: string): boolean {
  const fold = (value: string) =>
    value.replace(/\s+/gu, " ").trim().toLocaleLowerCase();
  return fold(a) === fold(b);
}

/** An English message for `t()`, or null when the draft can be saved. */
function draftProblem(
  draft: Draft,
  entries: readonly DictationReplacement[],
  editingId: string | null
): string | null {
  if (!draft.from.trim() || !draft.to.trim()) {
    return t("Fill in both what you say and how to write it.");
  }
  if (
    entries.some(
      (entry) => entry.id !== editingId && sameForm(entry.from, draft.from)
    )
  ) {
    return t("That word is already in your dictionary.");
  }
  return null;
}

/** The sheet is closed, adding, or editing one entry. */
type Sheet = { mode: "add" } | { mode: "edit"; id: string } | null;

export function DictationDictionarySection({
  entries,
  onChange,
}: {
  entries: DictationReplacement[];
  /** Stores the whole list; resolves false when it couldn't be saved. */
  onChange: (next: DictationReplacement[]) => Promise<boolean>;
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const full = entries.length >= DICTATION_DICTIONARY_LIMIT;
  const editingId = sheet?.mode === "edit" ? sheet.id : null;

  const save = async (next: DictationReplacement[]): Promise<boolean> => {
    setSaving(true);
    const ok = await onChange(next);
    setSaving(false);
    return ok;
  };

  const open = (next: Sheet, value: Draft) => {
    setPageError(null);
    setSheetError(null);
    setDraft(value);
    setSheet(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = draftProblem(draft, entries, editingId);
    if (problem) {
      setSheetError(problem);
      return;
    }
    const from = draft.from.trim();
    const to = draft.to.trim();
    // Edited by hand, a learned word is the user's own.
    const next = editingId
      ? entries.map((entry) => (entry.id === editingId ? { id: entry.id, from, to } : entry))
      : [{ id: crypto.randomUUID(), from, to }, ...entries];
    if (await save(next)) setSheet(null);
    else setSheetError(t("The dictionary could not be saved. Try again."));
  };

  const remove = async (id: string) => {
    setPageError(null);
    if (!(await save(entries.filter((item) => item.id !== id)))) {
      setPageError(t("The dictionary could not be saved. Try again."));
    }
  };

  return (
    <ListSection
      id="dictation-dictionary-heading"
      title={t("Dictionary")}
      description={t(
        "Names and terms dictation gets wrong. When it hears the first, it types the second. Case doesn't matter; whole words only."
      )}
      actionLabel={t("+ Add word")}
      actionDisabled={saving || full}
      onAction={() => open({ mode: "add" }, EMPTY_DRAFT)}
      notice={
        pageError ? (
          <InlineNotice tone="error" role="alert">
            {pageError}
          </InlineNotice>
        ) : full ? (
          <p className="text-meta text-muted-foreground">
            {t("The dictionary holds up to {limit} words.", {
              limit: DICTATION_DICTIONARY_LIMIT,
            })}
          </p>
        ) : null
      }
    >
      {entries.length === 0 ? (
        <ListEmpty>
          {t("No words yet. Add a name, a product, or a term you want spelled your way.")}
        </ListEmpty>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <ListRow>
                <span className="flex min-w-0 flex-1 items-center gap-2.5 text-small">
                  <span dir="auto" className="min-w-0 truncate text-muted-foreground">
                    {entry.from}
                  </span>
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    size={13}
                    mirrorInRtl
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground/60"
                  />
                  <span dir="auto" className="min-w-0 truncate text-foreground">
                    {entry.to}
                  </span>
                </span>
                <RowActions
                  name={entry.from}
                  disabled={saving}
                  onEdit={() => open({ mode: "edit", id: entry.id }, { from: entry.from, to: entry.to })}
                  onDelete={() => void remove(entry.id)}
                />
                {entry.learned ? (
                  <RowTag title={t("Learned from a fix you made after dictating")}>
                    {t("Learned")}
                  </RowTag>
                ) : null}
              </ListRow>
            </li>
          ))}
        </ul>
      )}

      <EntrySheet
        open={sheet !== null}
        title={editingId ? t("Edit word") : t("New word")}
        error={sheetError}
        saving={saving}
        onClose={() => setSheet(null)}
        onSubmit={(event) => void submit(event)}
      >
        <SheetField label={t("When I say")}>
          <Input
            dir="auto"
            autoFocus
            value={draft.from}
            maxLength={DICTATION_REPLACEMENT_FROM_CHARS}
            placeholder={t("collab ute")}
            onChange={(event) => {
              setDraft({ ...draft, from: event.target.value });
              setSheetError(null);
            }}
          />
        </SheetField>
        <SheetField label={t("Write it as")}>
          <Input
            dir="auto"
            value={draft.to}
            maxLength={DICTATION_REPLACEMENT_TO_CHARS}
            placeholder={t("Collabute")}
            onChange={(event) => {
              setDraft({ ...draft, to: event.target.value });
              setSheetError(null);
            }}
          />
        </SheetField>
      </EntrySheet>
    </ListSection>
  );
}
