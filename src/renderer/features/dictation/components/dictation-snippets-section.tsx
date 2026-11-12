import { useState, type FormEvent } from "react";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import { t } from "@renderer/lib/i18n";
import {
  cueWords,
  DICTATION_SNIPPET_CUE_CHARS,
  DICTATION_SNIPPET_TEXT_CHARS,
  DICTATION_SNIPPETS_LIMIT,
  type DictationSnippet,
} from "@shared/dictation-snippets";
import {
  EntrySheet,
  ListEmpty,
  ListRow,
  ListSection,
  RowActions,
  SheetField,
  submitOnModEnter,
} from "./dictation-list-ui";

type Draft = { cue: string; text: string };

const EMPTY_DRAFT: Draft = { cue: "", text: "" };

function sameCue(a: string, b: string): boolean {
  const fold = (value: string) => cueWords(value).join(" ").toLocaleLowerCase();
  return fold(a) === fold(b);
}

/** An English message for `t()`, or null when the draft can be saved. */
function draftProblem(
  draft: Draft,
  snippets: readonly DictationSnippet[],
  editingId: string | null
): string | null {
  if (cueWords(draft.cue).length === 0 || !draft.text.trim()) {
    return t("Fill in both what you say and the text to paste.");
  }
  if (
    snippets.some(
      (snippet) => snippet.id !== editingId && sameCue(snippet.cue, draft.cue)
    )
  ) {
    return t("That cue is already a snippet.");
  }
  return null;
}

/** The sheet is closed, adding, or editing one snippet. */
type Sheet = { mode: "add" } | { mode: "edit"; id: string } | null;

export function DictationSnippetsSection({
  snippets,
  onChange,
}: {
  snippets: DictationSnippet[];
  /** Stores the whole list; resolves false when it couldn't be saved. */
  onChange: (next: DictationSnippet[]) => Promise<boolean>;
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const full = snippets.length >= DICTATION_SNIPPETS_LIMIT;
  const editingId = sheet?.mode === "edit" ? sheet.id : null;

  const save = async (next: DictationSnippet[]): Promise<boolean> => {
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
    const problem = draftProblem(draft, snippets, editingId);
    if (problem) {
      setSheetError(problem);
      return;
    }
    const cue = draft.cue.trim();
    const text = draft.text.trim();
    const next = editingId
      ? snippets.map((snippet) => (snippet.id === editingId ? { ...snippet, cue, text } : snippet))
      : [{ id: crypto.randomUUID(), cue, text }, ...snippets];
    if (await save(next)) setSheet(null);
    else setSheetError(t("Snippets could not be saved. Try again."));
  };

  const remove = async (id: string) => {
    setPageError(null);
    if (!(await save(snippets.filter((item) => item.id !== id)))) {
      setPageError(t("Snippets could not be saved. Try again."));
    }
  };

  return (
    <ListSection
      id="dictation-snippets-heading"
      title={t("Snippets")}
      description={t(
        "Text you type often, like a link or an intro. Say the cue and the full text is pasted in its place. Case and punctuation don't matter."
      )}
      actionLabel={t("+ New snippet")}
      actionDisabled={saving || full}
      onAction={() => open({ mode: "add" }, EMPTY_DRAFT)}
      notice={
        pageError ? (
          <InlineNotice tone="error" role="alert">
            {pageError}
          </InlineNotice>
        ) : full ? (
          <p className="text-meta text-muted-foreground">
            {t("You can keep up to {limit} snippets.", {
              limit: DICTATION_SNIPPETS_LIMIT,
            })}
          </p>
        ) : null
      }
    >
      {snippets.length === 0 ? (
        <ListEmpty>
          {t("No snippets yet. Add a link, an address, or an intro you type often.")}
        </ListEmpty>
      ) : (
        <ul>
          {snippets.map((snippet) => (
            <li key={snippet.id}>
              <ListRow>
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-small text-foreground">
                    {snippet.cue}
                  </p>
                  <p
                    dir="auto"
                    title={snippet.text}
                    className="mt-0.5 truncate text-meta text-muted-foreground"
                  >
                    {snippet.text}
                  </p>
                </div>
                <RowActions
                  name={snippet.cue}
                  disabled={saving}
                  onEdit={() =>
                    open({ mode: "edit", id: snippet.id }, { cue: snippet.cue, text: snippet.text })
                  }
                  onDelete={() => void remove(snippet.id)}
                />
              </ListRow>
            </li>
          ))}
        </ul>
      )}

      <EntrySheet
        open={sheet !== null}
        title={editingId ? t("Edit snippet") : t("New snippet")}
        error={sheetError}
        saving={saving}
        onClose={() => setSheet(null)}
        onSubmit={(event) => void submit(event)}
      >
        <SheetField label={t("When I say")}>
          <Input
            dir="auto"
            autoFocus
            value={draft.cue}
            maxLength={DICTATION_SNIPPET_CUE_CHARS}
            placeholder={t("my calendar link")}
            onChange={(event) => {
              setDraft({ ...draft, cue: event.target.value });
              setSheetError(null);
            }}
          />
        </SheetField>
        <SheetField label={t("Paste this instead")}>
          <Textarea
            dir="auto"
            rows={4}
            value={draft.text}
            maxLength={DICTATION_SNIPPET_TEXT_CHARS}
            placeholder={t("https://cal.com/you")}
            onKeyDown={submitOnModEnter}
            onChange={(event) => {
              setDraft({ ...draft, text: event.target.value });
              setSheetError(null);
            }}
            className="min-h-24 resize-y"
          />
        </SheetField>
      </EntrySheet>
    </ListSection>
  );
}
