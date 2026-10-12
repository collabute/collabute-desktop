import { useRef, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Globe02Icon } from "@hugeicons/core-free-icons";
import { t } from "@renderer/lib/i18n";
import { BrowserAddressBar } from "./browser-address-bar";

const SUGGESTIONS = [
  {
    label: t("Open a form you want filled"),
    placeholder: t("Paste the form's link"),
  },
  { label: t("Paste a link from an email"), placeholder: t("Paste a link") },
  { label: t("Search the web"), placeholder: t("Search Google") },
];

interface BrowserEmptyStateProps {
  onOpen: (text: string) => void;
}

export function BrowserEmptyState({ onOpen }: BrowserEmptyStateProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [placeholder, setPlaceholder] = useState(
    t("Search or enter a website")
  );

  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-[420px] text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-chat-inset text-muted-foreground">
          <HugeiconsIcon icon={Globe02Icon} size={18} />
        </span>
        <h2 className="mt-4 font-display text-[24px] leading-tight tracking-[-0.02em] text-foreground">
          {t("Open a page for Collabute")}
        </h2>
        <p className="mt-2 text-small leading-relaxed text-muted-foreground">
          {t(
            "It can read the page and fill in forms. You review every answer before it's typed, and you press Submit."
          )}
        </p>
        <BrowserAddressBar
          ref={inputRef}
          url=""
          placeholder={placeholder}
          onSubmit={onOpen}
          className="mt-5 h-10 border-border bg-card"
        />
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion.label}
              type="button"
              onClick={() => {
                setPlaceholder(suggestion.placeholder);
                inputRef.current?.focus();
              }}
              className="inline-flex h-[30px] items-center rounded-full border border-border px-3 text-small text-muted-foreground transition-colors hover:border-chat-border-strong hover:bg-chat-inset hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {suggestion.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
