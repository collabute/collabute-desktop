import { t } from "@renderer/lib/i18n";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { GranolaImportJob, GranolaImportPreview } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { Tabs } from "@renderer/components/ui/tabs";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { showPaywallForError } from "@renderer/features/paywall/lib/paywall-bus";
import {
  useConnectGranola,
  useDisconnectGranola,
  useGranolaImportJob,
  useGranolaStatus,
  usePreviewGranolaCsvImport,
  usePreviewGranolaImport,
  useStartGranolaImport,
} from "../hooks/use-granola-queries";
import {
  GRANOLA_API_KEYS_URL,
  formatGranolaJobDetail,
  formatGranolaJobHeadline,
  formatGranolaPreviewCount,
  formatGranolaPreviewRange,
  granolaJobPercent,
  isGranolaJobActive,
  isGranolaJobResumable,
  resolveGranolaDialogStep,
  validateGranolaCsvFile,
} from "../lib/granola-import-state";
import { IntegrationProviderLogo } from "./integration-provider-logo";

type ConnectTab = "api" | "csv";

const CONNECT_TABS: Array<{ id: ConnectTab; label: string }> = [
  { id: "api", label: t("API key") },
  { id: "csv", label: t("CSV export") },
];

/**
 * One dialog for the whole Granola flow: connect (key or CSV) → preview →
 * confirm → progress. The gateway owns the job, so closing mid-import is safe.
 */
export function GranolaImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const statusQuery = useGranolaStatus();
  const connect = useConnectGranola();
  const disconnect = useDisconnectGranola();
  const previewApi = usePreviewGranolaImport();
  const previewCsv = usePreviewGranolaCsvImport();
  const startImport = useStartGranolaImport();

  const [preview, setPreview] = useState<GranolaImportPreview | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const jobQuery = useGranolaImportJob(activeJobId);

  const status = statusQuery.data;
  const latestJob = status?.latestJob ?? null;

  // Wait until status has loaded so a running job is not missed, then snapshot
  // once. Later refetches must not yank the user off progress when it finishes.
  const initializedRef = useRef(false);
  const statusReady = statusQuery.isFetched;
  useEffect(() => {
    if (!open) {
      initializedRef.current = false;
      return;
    }
    if (!statusReady || initializedRef.current) return;
    initializedRef.current = true;
    setPreview(null);
    setError(null);
    setActiveJobId(
      latestJob && isGranolaJobActive(latestJob) ? latestJob.id : null
    );
  }, [open, statusReady, latestJob]);

  const step = resolveGranolaDialogStep({ status, preview, activeJobId });
  const busy =
    connect.isPending ||
    previewApi.isPending ||
    previewCsv.isPending ||
    startImport.isPending ||
    disconnect.isPending;

  const fail = (source: string) => (caught: unknown) => {
    if (showPaywallForError(caught, source)) return;
    setError(cleanIpcErrorMessage(caught));
  };

  const runApiPreview = () => {
    setError(null);
    previewApi.mutate(undefined, {
      onSuccess: setPreview,
      onError: fail("granola-preview"),
    });
  };

  const handleConnect = (apiKey: string) => {
    setError(null);
    connect.mutate(apiKey, {
      onSuccess: runApiPreview,
      onError: fail("granola-connect"),
    });
  };

  const handleCsv = async (file: File) => {
    const invalid = validateGranolaCsvFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    previewCsv.mutate(await file.text(), {
      onSuccess: setPreview,
      onError: fail("granola-preview-csv"),
    });
  };

  const enqueueJob = (jobId: string) => {
    setError(null);
    startImport.mutate(jobId, {
      onSuccess: (job) => {
        setPreview(null);
        setActiveJobId(job.id);
      },
      onError: fail("granola-start"),
    });
  };

  const handleStart = () => {
    if (!preview) return;
    enqueueJob(preview.jobId);
  };

  const handleResume = () => {
    if (!latestJob || !isGranolaJobResumable(latestJob)) return;
    enqueueJob(latestJob.id);
  };

  const handleDisconnect = () => {
    setError(null);
    disconnect.mutate(undefined, {
      onSuccess: () => onOpenChange(false),
      onError: fail("granola-disconnect"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-2 pt-4">
          <div className="flex items-start gap-3 pe-8">
            <IntegrationProviderLogo
              src="/granola-logo.png"
              alt="Granola"
              className="mb-0 mt-0.5 h-8 w-8"
            />
            <div className="min-w-0">
              <DialogTitle className="text-sm font-semibold tracking-tight">
                {step === "progress"
                  ? t("Importing from Granola")
                  : t("Import from Granola")}
              </DialogTitle>
              <DialogDescription>
                {t(
                  "Bring your Granola summaries and notes into the company brain so the AI can use them."
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 px-5 py-5">
          {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}

          {step === "connect" ? (
            <ConnectStep
              busy={busy}
              onConnect={handleConnect}
              onCsv={handleCsv}
              onCancel={() => onOpenChange(false)}
            />
          ) : null}

          {step === "ready" ? (
            <ReadyStep
              keyLastFour={status?.keyLastFour ?? null}
              latestJob={latestJob}
              busy={busy}
              onImport={runApiPreview}
              onResume={handleResume}
              onCsv={handleCsv}
              onDisconnect={handleDisconnect}
              disconnecting={disconnect.isPending}
            />
          ) : null}

          {step === "preview" && preview ? (
            <PreviewStep
              preview={preview}
              busy={busy}
              onBack={() => setPreview(null)}
              onConfirm={handleStart}
            />
          ) : null}

          {step === "progress" ? (
            <ProgressStep
              job={jobQuery.data ?? null}
              onDone={() => onOpenChange(false)}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConnectStep({
  busy,
  onConnect,
  onCsv,
  onCancel,
}: {
  busy: boolean;
  onConnect: (apiKey: string) => void;
  onCsv: (file: File) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<ConnectTab>("api");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const apiKeyId = useId();
  const errorId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setFieldError(t("Paste your Granola API key to connect."));
      document.getElementById(apiKeyId)?.focus();
      return;
    }
    setFieldError(null);
    onConnect(trimmed);
  };

  return (
    <div className="space-y-4">
      <Tabs
        tabs={CONNECT_TABS}
        activeTab={tab}
        onChange={setTab}
        ariaLabel={t("Granola import method")}
      />

      {tab === "api" ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-2">
            <label
              htmlFor={apiKeyId}
              className="text-xs font-medium text-muted-foreground"
            >
              {t("API key")}
            </label>
            <div className="relative">
              <Input
                id={apiKeyId}
                name="granola-api-key"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  if (fieldError) setFieldError(null);
                }}
                placeholder="grn_…"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? errorId : undefined}
                className="pe-14"
              />
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                onClick={() => setShowKey((current) => !current)}
              >
                {showKey ? t("Hide") : t("Show")}
              </Button>
            </div>
            {fieldError ? (
              <p id={errorId} className="text-xs text-destructive" role="alert">
                {fieldError}
              </p>
            ) : null}
            <button
              type="button"
              className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline"
              onClick={() =>
                void window.collabute.shell.openExternal(GRANOLA_API_KEYS_URL)
              }
            >
              <bdi dir="ltr">Granola → Settings → Connectors → API keys</bdi>
            </button>
          </div>
          <p className="text-xs text-muted-foreground text-pretty">
            {t(
              "Requires a Granola Business plan. Only summaries and your private notes are imported — never transcripts. The key is encrypted and deleted when you disconnect."
            )}
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              disabled={busy}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" size="sm" disabled={busy} aria-busy={busy}>
              {busy ? <Spinner /> : null}
              {busy ? t("Connecting…") : t("Connect Granola")}
            </Button>
          </DialogFooter>
        </form>
      ) : (
        <div className="space-y-4">
          <CsvPicker busy={busy} onFile={onCsv} />
          <p className="text-xs text-muted-foreground text-pretty">
            {t(
              "No Business plan needed. In Granola open Settings → Profile → Generate CSV; the file arrives by email within 24 hours and includes only notes you own. Granola allows one export per day."
            )}
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              disabled={busy}
            >
              {t("Cancel")}
            </Button>
          </DialogFooter>
        </div>
      )}
    </div>
  );
}

function ReadyStep({
  keyLastFour,
  latestJob,
  busy,
  disconnecting,
  onImport,
  onResume,
  onCsv,
  onDisconnect,
}: {
  keyLastFour: string | null;
  latestJob: GranolaImportJob | null;
  busy: boolean;
  disconnecting: boolean;
  onImport: () => void;
  onResume: () => void;
  onCsv: (file: File) => void;
  onDisconnect: () => void;
}) {
  const resumable = isGranolaJobResumable(latestJob);
  return (
    <div className="space-y-4">
      {keyLastFour ? (
        <p className="text-xs text-muted-foreground">
          {t(
            "Connected with key ending in {lastFour}. This connection is personal to you.",
            { lastFour: keyLastFour }
          )}
        </p>
      ) : null}
      {latestJob ? (
        <InlineNotice tone={latestJob.status === "failed" ? "warning" : "info"}>
          {t(
            "Last import: {status}. Re-importing only adds new or changed notes.",
            {
              status: formatGranolaJobDetail(latestJob)
                ? `${formatGranolaJobHeadline(latestJob)} (${formatGranolaJobDetail(latestJob)})`
                : formatGranolaJobHeadline(latestJob),
            }
          )}
        </InlineNotice>
      ) : null}
      <div className="flex flex-col gap-2">
        <Button
          size="sm"
          onClick={resumable ? onResume : onImport}
          disabled={busy}
          aria-busy={busy}
        >
          {busy && !disconnecting ? <Spinner /> : null}
          {busy && !disconnecting
            ? resumable
              ? t("Resuming…")
              : t("Reading your notes…")
            : resumable
              ? t("Resume import")
              : t("Import notes from Granola")}
        </Button>
        <CsvPicker busy={busy} onFile={onCsv} compact />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs font-medium text-muted-foreground">
          {t("Danger zone")}
        </span>
        <Button
          variant="destructive"
          size="sm"
          onClick={onDisconnect}
          disabled={busy}
          className="shrink-0 border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
        >
          {disconnecting ? t("Disconnecting…") : t("Disconnect")}
        </Button>
      </div>
    </div>
  );
}

function PreviewStep({
  preview,
  busy,
  onBack,
  onConfirm,
}: {
  preview: GranolaImportPreview;
  busy: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const range = formatGranolaPreviewRange(preview);
  const folders = preview.folders.slice(0, 6);
  const extraFolders = preview.folders.length - folders.length;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-3">
        <p className="text-sm font-medium">
          {formatGranolaPreviewCount(preview)}
        </p>
        {range ? (
          <p className="text-xs text-muted-foreground">{range}</p>
        ) : null}
        {folders.length > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {extraFolders > 0
              ? t("Folders: {names} +{count} more", {
                  names: folders.join(", "),
                  count: extraFolders,
                })
              : t("Folders: {names}", { names: folders.join(", ") })}
          </p>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground text-pretty">
        {preview.noteCountIsPartial
          ? `${t("Granola has more notes than we sampled; the import will fetch all of them.")} `
          : ""}
        {t(
          "Each note becomes a searchable company brain source visible to your workspace. Notes without a summary are skipped."
        )}
      </p>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          disabled={busy}
        >
          {t("Back")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={onConfirm}
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? <Spinner /> : null}
          {busy
            ? t("Starting…")
            : t("Import {count}", {
                count: formatGranolaPreviewCount(preview),
              })}
        </Button>
      </DialogFooter>
    </div>
  );
}

function ProgressStep({
  job,
  onDone,
}: {
  job: GranolaImportJob | null;
  onDone: () => void;
}) {
  if (!job) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Spinner /> {t("Checking import status…")}
      </p>
    );
  }
  const active = isGranolaJobActive(job);
  const detail = formatGranolaJobDetail(job);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium">{formatGranolaJobHeadline(job)}</p>
          <span className="text-xs tabular-nums text-muted-foreground">
            {granolaJobPercent(job)}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={granolaJobPercent(job)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${granolaJobPercent(job)}%` }}
          />
        </div>
        {detail ? (
          <p className="text-xs text-muted-foreground">{detail}</p>
        ) : null}
      </div>

      {job.failures.length > 0 ? (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border px-3 py-2">
          {job.failures.map((failure) => (
            <p key={failure.externalId} className="text-xs">
              <span className="font-medium" dir="auto">
                {failure.title}
              </span>
              <span className="text-muted-foreground"> — {failure.error}</span>
            </p>
          ))}
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground text-pretty">
        {active
          ? t("You can close this window; the import keeps running.")
          : t(
              "Imported notes are now part of the company brain and show up in AI chat."
            )}
      </p>
      <DialogFooter>
        <Button
          type="button"
          size="sm"
          variant={active ? "outline" : "default"}
          onClick={onDone}
        >
          {active ? t("Close") : t("Done")}
        </Button>
      </DialogFooter>
    </div>
  );
}

function CsvPicker({
  busy,
  onFile,
  compact = false,
}: {
  busy: boolean;
  onFile: (file: File) => void;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onFile(file);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleChange}
        data-testid="granola-csv-input"
      />
      <Button
        type="button"
        variant={compact ? "ghost" : "outline"}
        size="sm"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className={compact ? "text-muted-foreground" : "w-full"}
      >
        {compact
          ? t("Import a CSV export instead")
          : t("Choose Granola CSV export…")}
      </Button>
    </>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-e-transparent"
    />
  );
}
