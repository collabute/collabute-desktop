import { useState, type ClipboardEvent } from "react";
import { ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { Input } from "@renderer/components/ui/input";
import { Button } from "@renderer/components/ui/button";
import { normalizeAppPassword } from "@renderer/features/integrations/lib/caldav-form";
import type { CaldavPreset } from "@shared/types";

interface CaldavPasswordFieldProps {
  id: string;
  preset: CaldavPreset;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onBlur?: () => void;
}

/**
 * Paste-friendly app password input. Pasting normalizes the provider's
 * grouping (spaces or dashes), and the value never leaves component state
 * except through `onChange`.
 */
export function CaldavPasswordField({
  id,
  preset,
  value,
  onChange,
  placeholder,
  invalid,
  describedBy,
  disabled,
  autoFocus,
  onBlur,
}: CaldavPasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text");
    if (!pasted) return;
    const input = event.currentTarget;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? value.length;
    // A full replace is the common case: normalize the whole paste.
    if (start === 0 && end === value.length) {
      event.preventDefault();
      onChange(normalizeAppPassword(preset, pasted));
    }
  };

  return (
    <div className="relative">
      <Input
        id={id}
        name="caldav-app-password"
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPaste={handlePaste}
        onBlur={onBlur}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className="h-9 pe-10 font-mono tracking-[0.02em] placeholder:font-sans placeholder:tracking-normal"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="absolute end-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? t("Hide password") : t("Show password")}
        aria-pressed={visible}
        aria-controls={id}
        disabled={disabled}
      >
        <HugeiconsIcon
          icon={visible ? ViewOffSlashIcon : ViewIcon}
          className="size-3.5"
          aria-hidden="true"
        />
      </Button>
    </div>
  );
}
