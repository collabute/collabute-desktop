import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useState } from "react";
import { getToolIcon, getToolLabel } from "./artifacts/types";
import { formatToolArgsPreview } from "../lib/chat-tool-parts";
import type { ToolWorkCall, ToolWorkGroup } from "../lib/tool-work-group";

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <span className="font-mono text-[11px] leading-4 uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </span>
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-background p-3 font-mono text-[12px] leading-[18px] text-muted-foreground">
        {value}
      </pre>
    </div>
  );
}

function WorkCallDetails({ call }: { call: ToolWorkCall }) {
  const input = formatToolArgsPreview(call.args);
  const output = call.resultPreview ?? null;

  return (
    <div className="space-y-3">
      {call.error ? (
        <pre className="whitespace-pre-wrap rounded-xl border border-destructive/20 bg-destructive/10 p-3 font-mono text-[12px] leading-[18px] text-destructive">
          {call.error}
        </pre>
      ) : null}
      {input ? <DetailBlock label="Input" value={input} /> : null}
      {output && output !== call.error ? (
        <DetailBlock label="Output" value={output} />
      ) : null}
      {!input && !output && !call.error ? (
        <p className="text-[12px] leading-4 text-muted-foreground">No details</p>
      ) : null}
    </div>
  );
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
  const { icon: Icon } = getToolIcon(call.toolName);
  const state = call.status === "active" ? "active" : call.status;

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggle(key)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-left text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:text-foreground focus-visible:outline-none active:scale-[0.995]"
        aria-expanded={open}
      >
        <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center">
          <Icon className="h-[15px] w-[15px] text-muted-foreground" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[14px] leading-5 tracking-[-0.25px]">
          {getToolLabel(call.toolName, state)}
        </span>
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={13}
          className={`flex-shrink-0 text-muted-foreground/70 transition-transform duration-150 ease-out ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open ? (
        <div className="ml-8 mt-1 rounded-2xl border border-border/70 bg-muted/45 p-3">
          <WorkCallDetails call={call} />
        </div>
      ) : null}
    </div>
  );
}

export function ToolWorkRow({ group }: { group: ToolWorkGroup }) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const open = expandedKeys.has(group.key);
  const { icon: Icon } = getToolIcon(group.iconToolName);

  const onToggle = useCallback((key: string) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  return (
    <div className="group -ml-0.5" data-slot="tool-work-row">
      <button
        type="button"
        onClick={() => onToggle(group.key)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-left text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:text-foreground focus-visible:outline-none active:scale-[0.995]"
        aria-expanded={open}
      >
        <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center">
          <Icon className="h-[15px] w-[15px] text-muted-foreground" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2 text-[14px] leading-5 tracking-[-0.25px]">
            <span className="min-w-0 truncate">{group.label}</span>
            {group.hasError ? (
              <span className="flex-shrink-0 rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-destructive">
                Error
              </span>
            ) : null}
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={13}
              className={`flex-shrink-0 text-muted-foreground/70 transition-transform duration-150 ease-out ${open ? "rotate-90" : ""}`}
            />
          </span>
          {group.detailLines.length > 0 ? (
            <span className="mt-1 block truncate font-mono text-[12px] leading-4 text-muted-foreground/70">
              {group.detailLines.join(" · ")}
            </span>
          ) : null}
        </span>
      </button>
      {open ? (
        group.calls.length === 1 ? (
          <div className="ml-8 mt-1 space-y-3 rounded-2xl border border-border/70 bg-muted/45 p-3">
            <WorkCallDetails call={group.calls[0]} />
          </div>
        ) : (
          <div className="ml-8 mt-1 space-y-1">
            {group.calls.map((call) => (
              <NestedWorkCallRow
                key={call.toolCallId}
                call={call}
                open={expandedKeys.has(`call-${call.toolCallId}`)}
                onToggle={onToggle}
              />
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
