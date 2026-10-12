import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { AlertCircleIcon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useState } from "react";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { getToolIcon, getToolLabel } from "./artifacts/types";
import { ChatSpinner } from "./chat-card";
import { formatToolArgsPreview } from "../lib/chat-tool-parts";
import type { ToolWorkCall, ToolWorkGroup } from "../lib/tool-work-group";

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <span className="text-xs leading-4 text-chat-faint">{label}</span>
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-chat-inset px-2.5 py-2 font-mono text-xs leading-5 text-muted-foreground">
        {value}
      </pre>
    </div>
  );
}

function WorkCallDetails({ call }: { call: ToolWorkCall }) {
  const input = formatToolArgsPreview(call.args);
  const output = call.resultPreview ?? null;

  return (
    <div className="space-y-2">
      {call.error ? (
        <pre className="whitespace-pre-wrap rounded-lg bg-destructive/10 px-2.5 py-2 font-mono text-xs leading-5 text-destructive">
          {call.error}
        </pre>
      ) : null}
      {input ? <DetailBlock label={t("Input")} value={input} /> : null}
      {output && output !== call.error ? (
        <DetailBlock label={t("Output")} value={output} />
      ) : null}
      {!input && !output && !call.error ? (
        <p className="text-xs text-chat-faint">{t("No details")}</p>
      ) : null}
    </div>
  );
}

function ToolIcon({
  toolName,
  className,
}: {
  toolName: string;
  className?: string;
}) {
  const { icon: Icon } = getToolIcon(toolName);
  return <Icon className={cn("shrink-0 text-chat-faint", className)} />;
}

function NestedWorkCallRow({
  call,
  open,
  onToggle,
}: {
  call: ToolWorkCall;
  open: boolean;
  onToggle: (key: string) => void;
}) {
  const key = `call-${call.toolCallId}`;
  const state = call.status === "active" ? "active" : call.status;

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggle(key)}
        className="group/call flex w-full cursor-pointer items-center gap-2 rounded-md py-0.5 text-start text-small leading-5 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-expanded={open}
      >
        {call.status === "active" ? (
          <ChatSpinner className="size-3" />
        ) : call.status === "error" ? (
          <HugeiconsIcon
            icon={AlertCircleIcon}
            className="size-3.5 shrink-0 text-destructive"
          />
        ) : (
          <ToolIcon toolName={call.toolName} className="size-3.5" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {getToolLabel(call.toolName, state)}
        </span>
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          className={cn(
            "size-3 shrink-0 text-chat-faint opacity-0 transition-[transform,opacity] duration-150 ease-out group-hover/call:opacity-100 group-focus-visible/call:opacity-100",
            open ? "rotate-90 opacity-100" : "rtl:-scale-x-100"
          )}
        />
      </button>
      {open ? (
        <div className="mb-2 ms-5 mt-1">
          <WorkCallDetails call={call} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * One quiet line above the answer that summarises the agent's tool work and
 * expands into the individual steps.
 */
export function ToolWorkRow({ group }: { group: ToolWorkGroup }) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const open = expandedKeys.has(group.key);
  const running = group.calls.some((call) => call.status === "active");

  const onToggle = useCallback((key: string) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  return (
    <div className="min-w-0" data-slot="tool-work-row">
      <button
        type="button"
        onClick={() => onToggle(group.key)}
        className="-ms-1 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-start text-small leading-5 text-chat-faint transition-colors duration-150 ease-out hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-expanded={open}
      >
        {running ? (
          <ChatSpinner className="size-3" />
        ) : (
          <ToolIcon toolName={group.iconToolName} className="size-3.5" />
        )}
        <span className={cn("min-w-0 truncate", running && "thinking-shimmer")}>
          {group.label}
        </span>
        {group.calls.length > 1 ? (
          <span className="shrink-0">
            · {t("{count} steps", { count: group.calls.length })}
          </span>
        ) : null}
        {group.hasError ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="size-3.5" />
            {t("Error")}
          </span>
        ) : null}
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          className={cn(
            "size-3.5 shrink-0 transition-transform duration-200 ease-out",
            open ? "rotate-90" : "rtl:-scale-x-100"
          )}
        />
      </button>
      {open ? (
        <div className="ms-[5px] mt-1.5 space-y-1 border-s border-border ps-3.5">
          {group.detailLines.length > 0 ? (
            <p className="truncate text-xs leading-4 text-chat-faint">
              {group.detailLines.join(" · ")}
            </p>
          ) : null}
          {group.calls.length === 1 ? (
            <WorkCallDetails call={group.calls[0]} />
          ) : (
            group.calls.map((call) => (
              <NestedWorkCallRow
                key={call.toolCallId}
                call={call}
                open={expandedKeys.has(`call-${call.toolCallId}`)}
                onToggle={onToggle}
              />
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
