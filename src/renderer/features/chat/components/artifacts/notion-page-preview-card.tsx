import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
  CheckmarkCircle02Icon,
  LinkSquare02Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { NotionPagePreviewArtifactData, ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import { connectPromptFromProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { TaskExecutionProgress } from "./task-execution-progress";
import { ConnectPromptCard } from "./connect-prompt-card";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";

interface NotionPagePreviewCardProps {
  data: NotionPagePreviewArtifactData;
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  embeddedInTray?: boolean;
  onStateChange?: (
    state: "pending" | "executing" | "done" | "cancelled" | "failed"
  ) => void;
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: { projectId?: string }
  ) => Promise<void> | void;
  onSkipConnect?: (data: ConnectPromptArtifactData) => Promise<void> | void;
}

const MARKDOWN_SNIPPET_LIMIT = 800;

function actionHeading(data: NotionPagePreviewArtifactData): string {
  switch (data.action) {
    case "append":
      return "Append to Notion page";
    case "update_properties":
      return "Update Notion page properties";
    case "create":
    default:
      return data.page?.parent?.kind === "data_source"
        ? "Add row to Notion database"
        : "Create Notion page";
  }
}

function targetLabel(data: NotionPagePreviewArtifactData): string | null {
  const page = data.page;
  if (!page) return null;
  if (data.action === "create" || page.parent) {
    const kind = page.parent?.kind === "data_source" ? "database" : "page";
    const parentName = page.parent?.name ?? page.parent?.id;
    return parentName ? `In ${kind} “${parentName}”` : `In a Notion ${kind}`;
  }
  const target = page.pageTitle ?? page.pageId;
  return target ? `Page: ${target}` : null;
}

export function NotionPagePreviewCard({
  data,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  embeddedInTray = false,
  onStateChange,
  onConfirm,
  onConnectIntegration,
  onSkipConnect,
}: NotionPagePreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;

  const handleConfirm = async () => {
    if (!data.pendingId) return;
    setLocalError(null);
    try {
      const res = await onConfirm(data.pendingId, true);
      if (!res.success) {
        setLocalError(res.error ?? "Failed to write to Notion");
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError("Failed to cancel Notion action");
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;

  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    if (!autoSubmitNonce || state !== "pending") return;
    void handleConfirmRef.current();
  }, [autoSubmitNonce, state]);

  useEffect(() => {
    if (!autoCancelNonce || state !== "pending") return;
    void handleCancelRef.current();
  }, [autoCancelNonce, state]);

  useConfirmationHotkeys(
    state === "pending",
    () => handleConfirmRef.current(),
    () => handleCancelRef.current()
  );

  if (data.error) {
    return (
      <Card className="border-destructive/40 py-0 overflow-hidden">
        <CardContent className="p-3">
          <p className="text-xs text-destructive">{data.error}</p>
        </CardContent>
      </Card>
    );
  }

  if (data.notConnected) {
    const connectData = connectPromptFromProvider(
      "notion",
      "Notion",
      (data as unknown as { message?: string }).message ??
        "I can help with that, but Notion isn't connected yet. Connect it and I'll continue."
    );
    return (
      <ConnectPromptCard
        integrationType="notion"
        integrationName="Notion"
        toolName="prepareCreateNotionPage"
        hasPrecedingText={false}
        message={connectData.message}
        onConnect={
          onConnectIntegration
            ? (options) => onConnectIntegration("notion", connectData, options)
            : undefined
        }
        onSkip={onSkipConnect ? () => onSkipConnect(connectData) : undefined}
      />
    );
  }

  if (state === "executing") {
    return <TaskExecutionProgress message="Writing to Notion..." />;
  }

  if (state === "done") {
    const written = result as
      | { url?: string; title?: string; error?: string }
      | null;
    if (written?.error) {
      return (
        <Card className="border-destructive/40 py-0 overflow-hidden">
          <CardContent className="p-3">
            <p className="text-xs text-destructive">{written.error}</p>
          </CardContent>
        </Card>
      );
    }
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-border py-0 overflow-hidden">
          <CardContent className="p-3 flex items-center gap-2">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              className="text-green-500 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate">
                {written?.title ?? data.page?.title ?? "Notion page updated"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {data.action === "create"
                  ? "Created in Notion"
                  : data.action === "append"
                    ? "Content appended in Notion"
                    : "Properties updated in Notion"}
              </p>
            </div>
            {written?.url ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void window.collabute.shell.openExternal(written.url!);
                }}
                className="shrink-0"
              >
                <HugeiconsIcon icon={LinkSquare02Icon} />
                Open
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (state === "cancelled") {
    return (
      <Card className="border-border py-0 overflow-hidden opacity-70">
        <CardContent className="p-3">
          <p className="text-xs text-muted-foreground">
            Notion action cancelled.
          </p>
        </CardContent>
      </Card>
    );
  }

  const page = data.page;
  const markdown = page?.markdown ?? "";
  const truncatedMarkdown =
    markdown.length > MARKDOWN_SNIPPET_LIMIT
      ? `${markdown.slice(0, MARKDOWN_SNIPPET_LIMIT)}…`
      : markdown;
  const properties = page?.properties ?? null;
  const target = targetLabel(data);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          {!embeddedInTray ? (
            <div>
              <p className="text-xs font-semibold">{actionHeading(data)}</p>
              {target ? (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {target}
                </p>
              ) : null}
            </div>
          ) : null}

          {page?.title && data.action === "create" ? (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Title
              </label>
              <p className="text-xs font-medium">{page.title}</p>
            </div>
          ) : null}

          {truncatedMarkdown ? (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Content
              </label>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-[var(--radius)] border border-border bg-muted/30 p-2.5 text-[11px] leading-relaxed">
                {truncatedMarkdown}
              </pre>
            </div>
          ) : null}

          {properties && Object.keys(properties).length > 0 ? (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Properties
              </label>
              <div className="space-y-1">
                {Object.entries(properties).map(([name, value]) => (
                  <div key={name} className="flex gap-2 text-[11px]">
                    <span className="font-medium shrink-0">{name}:</span>
                    <span className="text-muted-foreground truncate">
                      {Array.isArray(value)
                        ? value.map(String).join(", ")
                        : String(value ?? "—")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {page?.archived === true ? (
            <p className="text-[11px] text-muted-foreground">
              This page will be archived.
            </p>
          ) : null}

          {error && <p className="text-xs text-destructive">{error}</p>}

          {!embeddedInTray ? (
            <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={state !== "pending"}
              className="flex-1"
            >
              <HugeiconsIcon icon={CheckmarkCircle01Icon} />
              Confirm
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={state !== "pending"}
              className="flex-1"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
              Cancel
            </Button>
          </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}
