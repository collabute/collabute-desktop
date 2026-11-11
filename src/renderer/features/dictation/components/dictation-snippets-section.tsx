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
import { Textarea } from "@renderer/components/ui/textarea";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import {
  cueWords,
  DICTATION_SNIPPET_CUE_CHARS,
  DICTATION_SNIPPET_TEXT_CHARS,
  DICTATION_SNIPPETS_LIMIT,
  type DictationSnippet,
} from "@shared/dictation-snippets";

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
        value={draft.cue}
        maxLength={DICTATION_SNIPPET_CUE_CHARS}
        autoFocus={autoFocus}
        placeholder={t("When I say… (my calendar link)")}
        aria-label={t("When I say")}
        onChange={(event) => onChange({ ...draft, cue: event.target.value })}
      />
      <Textarea
        dir="auto"
        value={draft.text}
        maxLength={DICTATION_SNIPPET_TEXT_CHARS}
        rows={3}
        placeholder={t("Paste… (https://cal.com/you)")}
        aria-label={t("Paste this instead")}
        onChange={(event) => onChange({ ...draft, text: event.target.value })}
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

export function DictationSnippetsSection({
  snippets,
  onChange,
}: {
  snippets: DictationSnippet[];
  /** Stores the whole list; resolves false when it couldn't be saved. */
  onChange: (next: DictationSnippet[]) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const full = snippets.length >= DICTATION_SNIPPETS_LIMIT;

  const save = async (next: DictationSnippet[]): Promise<boolean> => {
    setSaving(true);
    const ok = await onChange(next);
    setSaving(false);
    if (!ok) setError(t("Snippets could not be saved. Try again."));
    return ok;
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const problem = draftProblem(draft, snippets, null);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const snippet: DictationSnippet = {
      id: crypto.randomUUID(),
      cue: draft.cue.trim(),
      text: draft.text.trim(),
    };
    if (await save([snippet, ...snippets])) setDraft(EMPTY_DRAFT);
  };

  const update = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    const problem = draftProblem(editDraft, snippets, editingId);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const next = snippets.map((snippet) =>
      snippet.id === editingId
        ? { ...snippet, cue: editDraft.cue.trim(), text: editDraft.text.trim() }
        : snippet
    );
    if (await save(next)) setEditingId(null);
  };

  return (
    <section
      className="space-y-3"
      aria-labelledby="dictation-snippets-heading"
    >
      <div>
        <h2 id="dictation-snippets-heading" className="text-eyebrow">
          {t("Snippets")}
        </h2>
        <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">
          {t(
            "Text you type often, like a link or an intro. Say the cue and the full text is pasted in its place. Case and punctuation don't matter."
          )}
        </p>
      </div>

      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        <form
          onSubmit={(event) => void add(event)}
          className="flex items-start gap-2 px-4 py-3"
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
            {t("You can keep up to {limit} snippets.", {
              limit: DICTATION_SNIPPETS_LIMIT,
            })}
          </p>
        ) : null}

        {snippets.length === 0 ? (
          <p className="px-4 py-6 text-center text-small text-muted-foreground">
            {t(
              "No snippets yet. Add a link, an address, or an intro you type often."
            )}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {snippets.map((snippet) =>
              snippet.id === editingId ? (
                <li key={snippet.id}>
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
                  key={snippet.id}
                  className="group flex min-h-12 items-center gap-3 px-4 py-2.5"
                >
                  <span
                    dir="auto"
                    className="min-w-0 flex-1 truncate text-small text-muted-foreground"
                  >
                    {snippet.cue}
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
                    title={snippet.text}
                    className="min-w-0 flex-1 truncate text-small font-medium text-foreground"
                  >
                    {snippet.text}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-full"
                      aria-label={t("Edit {word}", { word: snippet.cue })}
                      title={t("Edit")}
                      disabled={saving}
                      onClick={() => {
                        setError(null);
                        setEditingId(snippet.id);
                        setEditDraft({ cue: snippet.cue, text: snippet.text });
                      }}
                    >
                      <HugeiconsIcon icon={PencilEdit02Icon} size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-full hover:text-destructive"
                      aria-label={t("Delete {word}", { word: snippet.cue })}
                      title={t("Delete")}
                      disabled={saving}
                      onClick={() => {
                        setError(null);
                        void save(
                          snippets.filter((item) => item.id !== snippet.id)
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
