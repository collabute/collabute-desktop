import { useState, type FormEvent } from "react";
import {
  Add01Icon,
  ArrowRight02Icon,
  Delete02Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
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
    <>
      <Input
        dir="auto"
        value={draft.from}
        maxLength={DICTATION_REPLACEMENT_FROM_CHARS}
        autoFocus={autoFocus}
        placeholder={t("When I say… (collab ute)")}
        aria-label={t("When I say")}
        onChange={(event) => onChange({ ...draft, from: event.target.value })}
        className="min-w-0 flex-1"
      />
      <HugeiconsIcon
        icon={ArrowRight02Icon}
        size={14}
        mirrorInRtl
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
      <Input
        dir="auto"
        value={draft.to}
        maxLength={DICTATION_REPLACEMENT_TO_CHARS}
        placeholder={t("Write… (Collabute)")}
        aria-label={t("Write it as")}
        onChange={(event) => onChange({ ...draft, to: event.target.value })}
        className="min-w-0 flex-1"
      />
    </>
  );
}

export function DictationDictionarySection({
  entries,
  onChange,
}: {
  entries: DictationReplacement[];
  /** Stores the whole list; resolves false when it couldn't be saved. */
  onChange: (next: DictationReplacement[]) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const full = entries.length >= DICTATION_DICTIONARY_LIMIT;

  const save = async (next: DictationReplacement[]): Promise<boolean> => {
    setSaving(true);
    const ok = await onChange(next);
    setSaving(false);
    if (!ok) setError(t("The dictionary could not be saved. Try again."));
    return ok;
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const problem = draftProblem(draft, entries, null);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const entry: DictationReplacement = {
      id: crypto.randomUUID(),
      from: draft.from.trim(),
      to: draft.to.trim(),
    };
    if (await save([entry, ...entries])) setDraft(EMPTY_DRAFT);
  };

  const update = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    const problem = draftProblem(editDraft, entries, editingId);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    // Edited by hand, a learned word is the user's own.
    const next = entries.map((entry) =>
      entry.id === editingId
        ? { id: entry.id, from: editDraft.from.trim(), to: editDraft.to.trim() }
        : entry
    );
    if (await save(next)) setEditingId(null);
  };

  return (
    <section
      className="space-y-3"
      aria-labelledby="dictation-dictionary-heading"
    >
      <div>
        <h2 id="dictation-dictionary-heading" className="text-eyebrow">
          {t("Dictionary")}
        </h2>
        <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">
          {t(
            "Names and terms dictation gets wrong. When it hears the first, it types the second. Case doesn't matter; whole words only."
          )}
        </p>
      </div>

      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        <form
          onSubmit={(event) => void add(event)}
          className="flex items-center gap-2 px-4 py-3"
        >
          <DraftFields
            draft={draft}
            onChange={(next) => {
              setDraft(next);
              if (error && !editingId) setError(null);
            }}
          />
          <Button
            type="submit"
            size="sm"
            className="rounded-full"
            disabled={saving || full}
          >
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
            {t("The dictionary holds up to {limit} words.", {
              limit: DICTATION_DICTIONARY_LIMIT,
            })}
          </p>
        ) : null}

        {entries.length === 0 ? (
          <p className="px-4 py-6 text-center text-small text-muted-foreground">
            {t(
              "No words yet. Add a name, a product, or a term you want spelled your way."
            )}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((entry) =>
              entry.id === editingId ? (
                <li key={entry.id}>
                  <form
                    onSubmit={(event) => void update(event)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setEditingId(null);
                        setError(null);
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2.5"
                  >
                    <DraftFields
                      draft={editDraft}
                      onChange={setEditDraft}
                      autoFocus
                    />
                    <Button
                      type="submit"
                      size="sm"
                      className="rounded-full"
                      disabled={saving}
                    >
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
                <li
                  key={entry.id}
                  className="group flex min-h-12 items-center gap-3 px-4 py-2.5"
                >
                  <span
                    dir="auto"
                    className="min-w-0 flex-1 truncate text-small text-muted-foreground"
                  >
                    {entry.from}
                  </span>
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    size={14}
                    mirrorInRtl
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground"
                  />
                  <span
                    dir="auto"
                    className="min-w-0 flex-1 truncate text-small font-medium text-foreground"
                  >
                    {entry.to}
                  </span>
                  {entry.learned ? (
                    <span
                      className="shrink-0 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-meta text-muted-foreground"
                      title={t("Learned from a fix you made after dictating")}
                    >
                      {t("Learned")}
                    </span>
                  ) : null}
                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-full"
                      aria-label={t("Edit {word}", { word: entry.from })}
                      title={t("Edit")}
                      disabled={saving}
                      onClick={() => {
                        setError(null);
                        setEditingId(entry.id);
                        setEditDraft({ from: entry.from, to: entry.to });
                      }}
                    >
                      <HugeiconsIcon icon={PencilEdit02Icon} size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-full hover:text-destructive"
                      aria-label={t("Delete {word}", { word: entry.from })}
                      title={t("Delete")}
                      disabled={saving}
                      onClick={() => {
                        setError(null);
                        void save(
                          entries.filter((item) => item.id !== entry.id)
                        );
                      }}
                    >
                      <HugeiconsIcon icon={Delete02Icon} size={14} />
                    </Button>
                  </div>
                </li>
              )
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
