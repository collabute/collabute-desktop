import { t } from "@renderer/lib/i18n";
import { useState, useRef } from "react";
import type {
  NotionPagePreviewArtifactData,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import { connectPromptFromProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { TaskExecutionProgress } from "./task-execution-progress";
import { ConnectPromptCard } from "./connect-prompt-card";
import { ApprovalCard } from "./approval-card";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";
import {
  ChatCardLink,
  PropChip,
  PropList,
} from "@renderer/features/chat/components/chat-card";

interface NotionPagePreviewCardProps {
  data: NotionPagePreviewArtifactData;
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

function targetLabel(data: NotionPagePreviewArtifactData): string | null {
  const page = data.page;
  if (!page) return null;
  if (data.action === "create" || page.parent) {
    const isDatabase = page.parent?.kind === "data_source";
    const parentName = page.parent?.name ?? page.parent?.id;
    if (parentName) {
      return isDatabase
        ? t("In database “{name}”", { name: parentName })
        : t("In page “{name}”", { name: parentName });
    }
    return isDatabase ? t("In a Notion database") : t("In a Notion page");
  }
  const target = page.pageTitle ?? page.pageId;
  return target ? t("Page: {title}", { title: target }) : null;
}

export function NotionPagePreviewCard({
  data,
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
        setLocalError(res.error ?? t("Failed to write to Notion"));
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("Unknown error"));
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError(t("Failed to cancel Notion action"));
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;

  const header: ActionHeaderInfo = {
    provider: "notion",
    verb:
      data.action === "append"
        ? t("Append to page")
        : data.action === "update_properties"
          ? t("Update properties")
          : data.page?.parent?.kind === "data_source"
            ? t("Add row")
            : t("Create page"),
    target: "Notion",
  };

  if (data.error) {
    return (
      <ActionStateCard
        header={header}
        state="failed"
        title={data.page?.title}
        message={data.error}
      />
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
    return (
      <TaskExecutionProgress
        header={header}
        title={data.page?.title}
        message={t("Writing to Notion…")}
      />
    );
  }

  if (state === "done") {
    const written = result as {
      url?: string;
      title?: string;
      error?: string;
    } | null;
    if (written?.error) {
      return (
        <ActionStateCard
          header={header}
          state="failed"
          title={data.page?.title}
          message={written.error}
        />
      );
    }
    return (
      <ActionStateCard
        header={header}
        state="succeeded"
        title={written?.title ?? data.page?.title ?? t("Notion page updated")}
        message={
          data.action === "create"
            ? t("Created in Notion")
            : data.action === "append"
              ? t("Content appended in Notion")
              : t("Properties updated in Notion")
        }
        actions={
          written?.url ? (
            <ChatCardLink href={written.url}>
              {t("Open in Notion")}
            </ChatCardLink>
          ) : null
        }
      />
    );
  }

  if (state === "cancelled") {
    return (
      <ActionStateCard
        header={header}
        state="cancelled"
        title={data.page?.title}
        message={t("Notion action cancelled.")}
      />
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
    <ApprovalCard
      header={header}
      pendingId={data.pendingId}
      title={page?.title ?? t("Untitled page")}
      description={target ?? undefined}
      error={error}
      approveLabel={
        data.action === "create"
          ? t("Create page")
          : data.action === "append"
            ? t("Append")
            : t("Update")
      }
      approveDisabled={state !== "pending"}
      busy={state !== "pending"}
      onApprove={() => void handleConfirm()}
      onCancel={() => void handleCancel()}
    >
      {truncatedMarkdown ? (
        <pre
          dir="auto"
          className="mt-2.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-border bg-chat-inset px-3 py-2 font-sans text-small leading-5 text-muted-foreground"
        >
          {truncatedMarkdown}
        </pre>
      ) : null}
      {properties && Object.keys(properties).length > 0 ? (
        <dl className="mt-2.5 grid grid-cols-[minmax(4.5rem,auto)_1fr] gap-x-3 gap-y-1 text-small leading-5">
          {Object.entries(properties).map(([name, value]) => (
            <div key={name} className="contents">
              <dt dir="auto" className="text-chat-faint">
                {name}
              </dt>
              <dd dir="auto" className="min-w-0 truncate text-foreground">
                {Array.isArray(value)
                  ? value.map(String).join(", ")
                  : String(value ?? "—")}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {page?.archived === true ? (
        <PropList>
          <PropChip tone="warning">{t("This page will be archived")}</PropChip>
        </PropList>
      ) : null}
    </ApprovalCard>
  );
}
