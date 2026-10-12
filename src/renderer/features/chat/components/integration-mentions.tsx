import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type {
  ChatProviderContext,
  IntegrationMentionProvider,
} from "@shared/types";
import {
  filterIntegrationMentionOptions,
  findIntegrationMentionTrigger,
  getIntegrationMentionTextSegments,
  insertIntegrationMentionToken,
  mergeProviderContext,
  reconcileIntegrationMentionsForValue,
  stripIntegrationMentionTokens,
  toIntegrationMention,
  type IntegrationMentionOption,
  type IntegrationMentionTrigger,
} from "@renderer/features/chat/lib/integration-mentions";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { IntegrationMention } from "./types";
import type { PastedTextContext } from "@renderer/features/chat/lib/pasted-text";

export interface ChatSendOptions {
  documentContext?: import("@shared/types/documents").DocumentContext;
  /** Shown on the sent bubble; the server resolves contents from documentContext. */
  attachedDocuments?: Array<{ id: string; name: string }>;
  integrationMentions?: IntegrationMention[];
  providerContext?: ChatProviderContext;
  assistantHint?: string;
  pastedTexts?: PastedTextContext[];
  /** Resume/skip from a connect card — stream without a user bubble. */
  hidden?: boolean;
  dismissConnectPromptId?: string;
}

interface UseIntegrationMentionComposerOptions {
  value: string;
  setValue: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  options: IntegrationMentionOption[];
  disabled?: boolean;
}

export function useIntegrationMentionComposer({
  value,
  setValue,
  textareaRef,
  options,
  disabled = false,
}: UseIntegrationMentionComposerOptions) {
  const [mentions, setMentions] = useState<IntegrationMentionOption[]>([]);
  const [trigger, setTrigger] = useState<IntegrationMentionTrigger | null>(
    null
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const triggerRef = useRef<IntegrationMentionTrigger | null>(null);

  useEffect(() => {
    setMentions((current) =>
      reconcileIntegrationMentionsForValue(value, current)
    );
  }, [value]);

  const activeMentions = useMemo(
    () => reconcileIntegrationMentionsForValue(value, mentions),
    [mentions, value]
  );

  const filteredOptions = useMemo(
    () =>
      trigger
        ? filterIntegrationMentionOptions(
            options,
            trigger.query,
            activeMentions
          )
        : [],
    [activeMentions, options, trigger]
  );

  const updateTrigger = useCallback(
    (nextValue = value, cursorIndex?: number | null) => {
      if (disabled || options.length === 0) {
        triggerRef.current = null;
        setTrigger(null);
        return;
      }

      const textarea = textareaRef.current;
      const cursor =
        cursorIndex ?? textarea?.selectionStart ?? nextValue.length;
      const nextTrigger = findIntegrationMentionTrigger(nextValue, cursor);

      // Same trigger as before (e.g. keyup after arrow-key navigation):
      // keep the current selection instead of snapping back to the first item.
      const prevTrigger = triggerRef.current;
      if (prevTrigger === null && nextTrigger === null) return;
      if (
        prevTrigger &&
        nextTrigger &&
        prevTrigger.start === nextTrigger.start &&
        prevTrigger.end === nextTrigger.end &&
        prevTrigger.query === nextTrigger.query
      ) {
        return;
      }

      triggerRef.current = nextTrigger;
      setTrigger(nextTrigger);
      setSelectedIndex(0);
    },
    [disabled, options.length, textareaRef, value]
  );

  const selectMention = useCallback(
    (option: IntegrationMentionOption) => {
      if (
        activeMentions.some((mention) => mention.provider === option.provider)
      ) {
        setTrigger(null);
        triggerRef.current = null;
        return;
      }

      const activeTrigger = triggerRef.current ?? trigger;
      if (!activeTrigger) return;

      const next = insertIntegrationMentionToken(value, activeTrigger, option);
      setValue(next.value);
      setMentions((current) => [...current, option]);
      setTrigger(null);
      triggerRef.current = null;
      setSelectedIndex(0);

      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        textarea.setSelectionRange(next.cursorIndex, next.cursorIndex);
      });
    },
    [activeMentions, setValue, textareaRef, trigger, value]
  );

  const removeMention = useCallback(
    (provider: IntegrationMentionProvider) => {
      const mention = activeMentions.find((item) => item.provider === provider);
      if (mention) {
        setValue(stripIntegrationMentionTokens(value, [mention]));
      }
      setMentions((current) =>
        current.filter((item) => item.provider !== provider)
      );
    },
    [activeMentions, setValue, value]
  );

  const clearMentions = useCallback(() => {
    setMentions([]);
    setTrigger(null);
    triggerRef.current = null;
    setSelectedIndex(0);
  }, []);

  const handleMentionKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (!trigger || filteredOptions.length === 0) return false;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((current) => (current + 1) % filteredOptions.length);
        return true;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex(
          (current) =>
            (current - 1 + filteredOptions.length) % filteredOptions.length
        );
        return true;
      }

      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const option = filteredOptions[selectedIndex] ?? filteredOptions[0];
        if (option) selectMention(option);
        return true;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setTrigger(null);
        triggerRef.current = null;
        return true;
      }

      return false;
    },
    [filteredOptions, selectMention, selectedIndex, trigger]
  );

  const sendOptions = useMemo<ChatSendOptions | undefined>(() => {
    if (activeMentions.length === 0) return undefined;
    const integrationMentions = activeMentions.map(toIntegrationMention);
    return {
      integrationMentions,
      providerContext: mergeProviderContext(undefined, activeMentions),
    };
  }, [activeMentions]);

  const integrationMentions = useMemo(
    () => activeMentions.map(toIntegrationMention),
    [activeMentions]
  );

  const serializeValue = useCallback(
    (nextValue = value) =>
      stripIntegrationMentionTokens(nextValue, integrationMentions),
    [integrationMentions, value]
  );

  return {
    mentions: activeMentions,
    integrationMentions,
    trigger,
    filteredOptions,
    selectedIndex,
    sendOptions,
    serializeValue,
    updateTrigger,
    selectMention,
    removeMention,
    clearMentions,
    handleMentionKeyDown,
    setSelectedIndex,
  };
}

export function IntegrationMentionChip({
  mention,
  onRemove,
  className,
}: {
  mention: IntegrationMention;
  onRemove?: () => void;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "integration-mention-glass inline-flex h-7 max-w-[220px] items-center gap-1.5 rounded-lg px-2 text-sm text-foreground",
        className
      )}
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-white p-[2px] ring-1 ring-black/5">
        <img
          src={mention.iconSrc}
          alt=""
          className="h-full w-full object-contain"
          draggable={false}
        />
      </span>
      <span className="truncate font-medium">{mention.label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ms-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-chat-raised hover:text-foreground"
          aria-label={t("Remove {name}", { name: mention.label })}
        >
          <HugeiconsIcon icon={Cancel01Icon} size={11} />
        </button>
      )}
    </span>
  );
}

export function IntegrationMentionChipGroup({
  mentions,
  onRemove,
  className,
  chipClassName,
}: {
  mentions: IntegrationMention[];
  onRemove?: (provider: IntegrationMentionProvider) => void;
  className?: string;
  chipClassName?: string;
}) {
  if (mentions.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {mentions.map((mention) => (
        <IntegrationMentionChip
          key={mention.provider}
          mention={mention}
          className={chipClassName}
          onRemove={onRemove ? () => onRemove(mention.provider) : undefined}
        />
      ))}
    </div>
  );
}

export function IntegrationMentionInlineOverlay({
  value,
  mentions,
  placeholder,
  active = mentions.length > 0,
  scrollTop = 0,
  scrollLeft = 0,
  singleLine = false,
  className,
  chipClassName,
}: {
  value: string;
  mentions: IntegrationMention[];
  placeholder?: string;
  active?: boolean;
  scrollTop?: number;
  scrollLeft?: number;
  singleLine?: boolean;
  className?: string;
  chipClassName?: string;
}) {
  if (!active) return null;

  const segments = getIntegrationMentionTextSegments(value, mentions);

  return (
    <div
      aria-hidden="true"
      dir="auto"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden text-foreground",
        className
      )}
    >
      <div
        className={cn(
          "min-h-full",
          singleLine ? "whitespace-nowrap" : "whitespace-pre-wrap break-words"
        )}
        style={{
          transform: singleLine
            ? `translateX(${-scrollLeft}px)`
            : `translate(${-scrollLeft}px, ${-scrollTop}px)`,
        }}
      >
        {value ? (
          segments.map((segment, index) =>
            segment.type === "mention" ? (
              <IntegrationMentionChip
                key={`${segment.mention.provider}-${index}`}
                mention={segment.mention}
                className={cn(
                  "mx-0.5 h-6 max-w-[190px] align-middle text-sm",
                  chipClassName
                )}
              />
            ) : (
              <span key={`text-${index}`}>{segment.text}</span>
            )
          )
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </div>
    </div>
  );
}

export function IntegrationMentionPicker({
  options,
  selectedIndex,
  onSelect,
  onHover,
}: {
  options: IntegrationMentionOption[];
  selectedIndex: number;
  onSelect: (option: IntegrationMentionOption) => void;
  onHover?: (index: number) => void;
}) {
  if (options.length === 0) return null;

  return (
    <div className="absolute bottom-full start-0 z-40 mb-2 w-[min(22rem,calc(100vw-3rem))] overflow-hidden rounded-lg border border-border/70 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl">
      {options.map((option, index) => (
        <button
          key={option.provider}
          type="button"
          onMouseEnter={() => onHover?.(index)}
          onMouseDown={(event) => {
            event.preventDefault();
            onSelect(option);
          }}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-start transition-colors",
            index === selectedIndex
              ? "bg-muted/70 text-foreground"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
          )}
        >
          <span className="integration-mention-glass flex h-7 w-7 shrink-0 items-center justify-center rounded-md">
            <span className="flex h-[22px] w-[22px] items-center justify-center rounded-[5px] bg-white p-[2px] ring-1 ring-black/5">
              <img
                src={option.iconSrc}
                alt=""
                className="h-full w-full object-contain"
                draggable={false}
              />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {option.label}
            </span>
            {option.subtitle && (
              <span className="block truncate text-xs text-muted-foreground">
                {option.subtitle}
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
