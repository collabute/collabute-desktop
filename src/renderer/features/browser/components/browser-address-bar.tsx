import { forwardRef, useEffect, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Globe02Icon,
  LockIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { displayAddress } from "../lib/address-input";

interface BrowserAddressBarProps {
  url: string;
  placeholder?: string;
  onSubmit: (text: string) => void;
  className?: string;
  autoFocus?: boolean;
}

/** Address field: a URL, a bare host, or words to search for. */
export const BrowserAddressBar = forwardRef<
  HTMLInputElement,
  BrowserAddressBarProps
>(function BrowserAddressBar(
  {
    url,
    placeholder = t("Search or enter a website"),
    onSubmit,
    className,
    autoFocus,
  },
  ref
) {
  const shown = displayAddress(url);
  const [draft, setDraft] = useState(shown);
  const [editing, setEditing] = useState(false);

  // Follow navigation unless the user is mid-edit.
  useEffect(() => {
    if (!editing) setDraft(shown);
  }, [editing, shown]);

  const secure = !editing && shown.startsWith("https://");
  const icon =
    editing || !shown ? Search01Icon : secure ? LockIcon : Globe02Icon;

  return (
    <form
      role="search"
      className={cn(
        "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border border-transparent bg-chat-inset px-3 transition-colors",
        "focus-within:border-chat-border-strong focus-within:bg-card",
        className
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.trim()) return;
        onSubmit(draft);
        setEditing(false);
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <HugeiconsIcon
        icon={icon}
        size={14}
        className="shrink-0 text-muted-foreground"
      />
      <input
        ref={ref}
        value={draft}
        autoFocus={autoFocus}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label={t("Address")}
        // URLs read left to right in every language.
        dir="ltr"
        placeholder={placeholder}
        onFocus={(event) => {
          setEditing(true);
          event.currentTarget.select();
        }}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setDraft(shown);
            event.currentTarget.blur();
          }
        }}
        onChange={(event) => setDraft(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-small text-foreground outline-none placeholder:text-muted-foreground rtl:placeholder-shown:text-right"
      />
    </form>
  );
});
