import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowExpand01Icon,
  Copy01Icon,
  Doc01Icon,
  Download01Icon,
  FileAddIcon,
  Image01Icon,
  LinkSquare02Icon,
  Pdf01Icon,
  SourceCodeIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { formatNumber, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type {
  ChatArtifactKind,
  ChatArtifactSummary,
} from "@shared/types/artifacts";
import type {
  Artifact,
  GeneratedFileArtifactData,
} from "@renderer/features/chat/components/types";
import { getGeneratedFileData } from "@renderer/features/chat/lib/generated-file-artifacts";
import {
  ChatCard,
  ChatCardBody,
  ChatCardFooter,
  ChatCardHeader,
  ChatCardNotice,
  ServiceLogo,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";
import { MessageResponse } from "../message";

const KIND_ICON: Record<ChatArtifactKind, IconSvgElement> = {
  html: SourceCodeIcon,
  pdf: Pdf01Icon,
  docx: Doc01Icon,
  image: Image01Icon,
};

function kindLabel(kind: ChatArtifactKind): string {
  if (kind === "docx") return t("Word");
  if (kind === "image") return t("Image");
  return kind.toUpperCase();
}

const DOCX_MARKDOWN_CLASS =
  "chat-markdown max-w-none space-y-0 text-[14px] leading-[22px] text-foreground";
const PREVIEW_FRAME_CLASS =
  "h-[min(420px,60vh)] w-full overflow-hidden rounded-lg border border-border bg-white";
const footerButtonClass = "h-[30px] px-2.5 text-small text-muted-foreground";
// Refresh the live frame at most this often while the file is written.
const LIVE_REFRESH_MS = 500;

/**
 * Agent HTML in a sandboxed frame on the `collabute-artifact:` scheme (no
 * same-origin, no network). Main serves the HTML for a random per-preview
 * token. A new revision loads behind the visible frame and swaps in when it
 * finishes, so live refreshes do not flash.
 */
function ArtifactHtmlFrame({
  html,
  live,
  title,
  className,
}: {
  html: string;
  live: boolean;
  title: string;
  className?: string;
}) {
  const token = useMemo(() => crypto.randomUUID(), []);
  const [revision, setRevision] = useState(0);
  const [shown, setShown] = useState(0);
  const latestRef = useRef(html);
  const lastPushRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  latestRef.current = html;

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      void window.collabute.artifacts.releasePreview(token).catch(() => {});
    };
  }, [token]);

  useEffect(() => {
    if (!html || timerRef.current !== null) return;
    const wait = live
      ? Math.max(0, LIVE_REFRESH_MS - (Date.now() - lastPushRef.current))
      : 0;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      lastPushRef.current = Date.now();
      void window.collabute.artifacts
        .setPreviewHtml(token, latestRef.current)
        .then(() => {
          if (!disposedRef.current) setRevision((value) => value + 1);
        })
        .catch((error) => {
          console.warn("[GeneratedFileCard] Preview update failed:", error);
        });
    }, wait);
  }, [html, live, token]);

  const frames = shown === revision ? [shown] : [shown, revision];
  return (
    <div className={cn("relative", PREVIEW_FRAME_CLASS, className)}>
      {shown === 0 ? (
        <span className="chat-skeleton absolute inset-3 block rounded-md" />
      ) : null}
      {frames
        .filter((value) => value > 0)
        .map((value) => (
          <iframe
            key={value}
            title={title}
            src={`collabute-artifact://${token}/?v=${value}`}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            onLoad={() => {
              if (value === revision) setShown(value);
            }}
            className={cn(
              "absolute inset-0 h-full w-full border-0",
              value !== shown && "invisible"
            )}
          />
        ))}
    </div>
  );
}

/** Object URL for a stored image; revoked when the card unmounts or changes. */
function useArtifactImageUrl(artifactId: string | undefined) {
  const [state, setState] = useState<{
    url?: string;
    error?: string;
  }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!artifactId) return;
    let cancelled = false;
    let url: string | undefined;
    setState({});
    window.collabute.artifacts
      .fetchFile(artifactId)
      .then((bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes]));
        setState({ url });
      })
      .catch((error) => {
        if (!cancelled) setState({ error: cleanIpcErrorMessage(error) });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [artifactId, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

/** Source of a finished artifact, loaded on demand (history, other versions). */
function useArtifactSource(artifactId: string | undefined) {
  const [state, setState] = useState<{
    source?: string | null;
    error?: string;
  }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!artifactId) return;
    let cancelled = false;
    setState({});
    window.collabute.artifacts
      .get(artifactId)
      .then((content) => {
        if (!cancelled) setState({ source: content.source });
      })
      .catch((error) => {
        if (!cancelled) setState({ error: cleanIpcErrorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [artifactId, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

function useArtifactVersions(artifactId: string | undefined, enabled: boolean) {
  const [versions, setVersions] = useState<ChatArtifactSummary[]>([]);

  useEffect(() => {
    if (!artifactId || !enabled) return;
    let cancelled = false;
    window.collabute.artifacts
      .versions(artifactId)
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setVersions(list);
      })
      .catch((error) => {
        console.warn("[GeneratedFileCard] Versions failed to load:", error);
      });
    return () => {
      cancelled = true;
    };
  }, [artifactId, enabled]);

  return versions;
}

function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <ChatCardNotice tone="danger" role="alert" className="mt-0">
      <span>{message}</span>{" "}
      <button
        type="button"
        onClick={onRetry}
        className="font-medium underline underline-offset-2"
      >
        {t("Try again")}
      </button>
    </ChatCardNotice>
  );
}

function ArtifactPreview({
  kind,
  title,
  artifactId,
  streamedSource,
  generating,
  frameClassName,
}: {
  kind: ChatArtifactKind;
  title: string;
  artifactId?: string;
  /** Source from the stream; when absent, the source loads by id. */
  streamedSource?: string;
  generating: boolean;
  frameClassName?: string;
}) {
  const needsSource =
    kind !== "image" && !generating && streamedSource === undefined;
  const loaded = useArtifactSource(needsSource ? artifactId : undefined);
  const image = useArtifactImageUrl(
    kind === "image" && !generating ? artifactId : undefined
  );
  const source = streamedSource ?? loaded.source ?? undefined;
  const frameTitle = t("Preview of {title}", { title });

  if (kind === "image") {
    if (image.error)
      return <LoadError message={image.error} onRetry={image.retry} />;
    if (!image.url)
      return (
        <span
          aria-busy="true"
          aria-label={
            generating ? t("Generating image…") : t("Loading preview…")
          }
          className={cn(
            "chat-skeleton block aspect-square max-h-[min(420px,60vh)] w-full rounded-lg",
            frameClassName
          )}
        />
      );
    return (
      <img
        src={image.url}
        alt={title}
        className={cn(
          "max-h-[min(420px,60vh)] w-full rounded-lg bg-chat-inset object-contain",
          frameClassName
        )}
      />
    );
  }

  if (loaded.error && !source)
    return <LoadError message={loaded.error} onRetry={loaded.retry} />;

  if (kind === "docx") {
    if (!source)
      return (
        <div aria-busy="true" className="space-y-2 py-1">
          <span className="chat-skeleton block h-3 w-3/5" />
          <span className="chat-skeleton block h-2.5 w-11/12" />
          <span className="chat-skeleton block h-2.5 w-2/3" />
        </div>
      );
    return (
      <div
        className={cn(
          "max-h-[min(420px,60vh)] overflow-y-auto rounded-lg border border-border bg-chat-inset px-4 py-3",
          frameClassName
        )}
      >
        <MessageResponse
          className={DOCX_MARKDOWN_CLASS}
          isStreaming={generating}
          showCaret={false}
        >
          {source}
        </MessageResponse>
      </div>
    );
  }

  return (
    <ArtifactHtmlFrame
      html={source ?? ""}
      live={generating}
      title={frameTitle}
      className={frameClassName}
    />
  );
}

type ActionKey = "save" | "open" | "copy" | "documents";

function FooterButton({
  icon,
  label,
  busy,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className={footerButtonClass}
      disabled={busy}
      aria-busy={busy || undefined}
      onClick={onClick}
    >
      <HugeiconsIcon icon={icon} className="size-3.5" aria-hidden="true" />
      {label}
    </Button>
  );
}

export function GeneratedFileCard({ artifact }: { artifact: Artifact }) {
  const data: GeneratedFileArtifactData = getGeneratedFileData(artifact) ?? {
    kind: "html",
    title: "",
    version: 1,
    status: artifact.status === "error" ? "error" : "generating",
  };
  const failed = artifact.status === "error" || data.status === "error";
  const generating = !failed && artifact.status === "loading";
  const ready = !failed && !generating && Boolean(data.artifactId);
  const title = data.title.trim() || t("Untitled file");

  const versions = useArtifactVersions(
    data.artifactId,
    ready && data.version > 1
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    selectedId && selectedId !== data.artifactId
      ? versions.find((version) => version.artifactId === selectedId)
      : undefined;
  const activeId = selected?.artifactId ?? data.artifactId;
  const activeKind = selected?.kind ?? data.kind;
  const activeVersion = selected?.version ?? data.version;

  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState<ActionKey | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null)
        window.clearTimeout(noticeTimerRef.current);
    },
    []
  );

  const run = useCallback(
    async (
      key: ActionKey,
      action: (id: string) => Promise<unknown>,
      done?: string
    ) => {
      if (!activeId || busy) return;
      setBusy(key);
      setNotice(null);
      try {
        const result = await action(activeId);
        // Save resolves false when the dialog is cancelled.
        if (done && result !== false) {
          setNotice({ tone: "success", text: done });
          if (noticeTimerRef.current !== null)
            window.clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = window.setTimeout(
            () => setNotice(null),
            2500
          );
        }
      } catch (error) {
        setNotice({ tone: "danger", text: cleanIpcErrorMessage(error) });
      } finally {
        setBusy(null);
      }
    },
    [activeId, busy]
  );

  const versionLabel =
    activeVersion > 1
      ? t("v{number}", { number: formatNumber(activeVersion) })
      : undefined;

  const header = (
    <ChatCardHeader
      logo={<ServiceLogo icon={KIND_ICON[data.kind] ?? SourceCodeIcon} />}
      verb={<span dir="auto">{title}</span>}
      target={versionLabel}
      status={
        failed ? (
          <StatusPill tone="danger">{t("Failed")}</StatusPill>
        ) : generating ? (
          <StatusPill tone="running">
            {data.kind === "image" ? t("Generating image…") : t("Writing…")}
          </StatusPill>
        ) : (
          <span className="inline-flex h-[22px] shrink-0 items-center rounded-md bg-chat-raised px-2 text-xs font-medium text-muted-foreground">
            {kindLabel(activeKind)}
          </span>
        )
      }
    />
  );

  if (failed) {
    return (
      <ChatCard state="failed" data-slot="generated-file-card">
        {header}
        <ChatCardBody>
          <ChatCardNotice tone="danger" role="alert" className="mt-0">
            <span dir="auto">
              {data.error ||
                artifact.error ||
                t("This file couldn't be created.")}
            </span>
            <span className="mt-0.5 block text-muted-foreground">
              {t("Ask me to try again, or change the request.")}
            </span>
          </ChatCardNotice>
        </ChatCardBody>
      </ChatCard>
    );
  }

  // The streamed source belongs to this card's own version only.
  const streamedSource = selected ? undefined : data.source;
  const preview = (frameClassName?: string) => (
    <ArtifactPreview
      key={selected?.artifactId ?? "own"}
      kind={activeKind}
      title={title}
      artifactId={activeId}
      streamedSource={streamedSource}
      generating={generating}
      frameClassName={frameClassName}
    />
  );

  let versionSwitcher: ReactNode = null;
  if (ready && versions.length > 1) {
    versionSwitcher = (
      <div
        role="group"
        aria-label={t("Versions")}
        className="flex flex-wrap items-center gap-1"
      >
        {versions.map((version) => {
          const active = version.artifactId === activeId;
          return (
            <button
              key={version.artifactId}
              type="button"
              aria-pressed={active}
              aria-label={t("Version {number}", {
                number: formatNumber(version.version),
              })}
              disabled={version.status !== "ready"}
              onClick={() => setSelectedId(version.artifactId)}
              className={cn(
                "h-6 min-w-7 rounded-md px-1.5 text-xs font-medium tabular-nums outline-none [transition:color_150ms_ease,background-color_150ms_ease] focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40",
                active
                  ? "bg-chat-raised text-foreground"
                  : "text-chat-faint hover:text-foreground"
              )}
            >
              {t("v{number}", { number: formatNumber(version.version) })}
            </button>
          );
        })}
      </div>
    );
  }

  const canAddToDocuments = activeKind === "pdf" || activeKind === "docx";

  return (
    <ChatCard
      state={generating ? "running" : "idle"}
      aria-busy={generating || undefined}
      data-slot="generated-file-card"
    >
      {header}
      <ChatCardBody>{preview()}</ChatCardBody>
      {ready ? (
        <ChatCardFooter
          hint={
            notice ? (
              <p
                role={notice.tone === "danger" ? "alert" : "status"}
                className={cn(
                  "text-small leading-5",
                  notice.tone === "danger" ? "text-destructive" : "text-success"
                )}
              >
                {notice.text}
              </p>
            ) : (
              versionSwitcher
            )
          }
        >
          <FooterButton
            icon={ArrowExpand01Icon}
            label={t("Expand")}
            onClick={() => setExpanded(true)}
          />
          <FooterButton
            icon={Download01Icon}
            label={t("Save…")}
            busy={busy === "save"}
            onClick={() =>
              void run("save", window.collabute.artifacts.save, t("Saved"))
            }
          />
          <FooterButton
            icon={LinkSquare02Icon}
            label={t("Open")}
            busy={busy === "open"}
            onClick={() => void run("open", window.collabute.artifacts.open)}
          />
          {activeKind === "image" ? (
            <FooterButton
              icon={Copy01Icon}
              label={t("Copy")}
              busy={busy === "copy"}
              onClick={() =>
                void run(
                  "copy",
                  window.collabute.artifacts.copyImage,
                  t("Copied")
                )
              }
            />
          ) : null}
          {canAddToDocuments ? (
            <FooterButton
              icon={FileAddIcon}
              label={t("Add to Documents")}
              busy={busy === "documents"}
              onClick={() =>
                void run(
                  "documents",
                  window.collabute.artifacts.addToDocuments,
                  t("Added to Documents")
                )
              }
            />
          ) : null}
        </ChatCardFooter>
      ) : null}

      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="flex h-[calc(100dvh-4rem)] max-w-[min(1100px,calc(100vw-4rem))] flex-col gap-3 p-4">
          <DialogTitle dir="auto" className="pe-8">
            {title}
            {versionLabel ? (
              <span className="ms-2 text-sm font-normal text-chat-faint">
                {versionLabel}
              </span>
            ) : null}
          </DialogTitle>
          {expanded ? (
            <div className="min-h-0 flex-1">{preview("h-full max-h-none")}</div>
          ) : null}
        </DialogContent>
      </Dialog>
    </ChatCard>
  );
}
