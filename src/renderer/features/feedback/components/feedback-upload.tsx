import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
  File01Icon,
  LinerIcon,
  Upload01Icon,
  UserWarning01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useCallback } from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { useDropzone } from "react-dropzone";
import { useUploadFeedback } from "@renderer/features/feedback/hooks/use-feedback-queries";

type FeedbackSourceType = "interview" | "survey" | "support_ticket" | "manual";

interface UploadedFile {
  file: File;
  preview?: string;
}

interface FeedbackUploadProps {
  onUploadComplete?: () => void;
}

const SOURCE_TYPES: { value: FeedbackSourceType; label: string }[] = [
  { value: "interview", label: t("User Interview") },
  { value: "survey", label: t("Survey Response") },
  { value: "support_ticket", label: t("Support Ticket") },
  { value: "manual", label: t("Manual Entry") },
];

export function FeedbackUpload({ onUploadComplete }: FeedbackUploadProps) {
  const [sourceType, setSourceType] = useState<FeedbackSourceType>("manual");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploadStatus, setUploadStatus] = useState<
    "idle" | "success" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const uploadMutation = useUploadFeedback();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles.map((file) => ({
      file,
      preview: file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : undefined,
    }));
    setFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "audio/*": [".mp3", ".wav", ".m4a", ".ogg"],
      "application/pdf": [".pdf"],
      "text/*": [".txt", ".md"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        [".docx"],
    },
    maxSize: 50 * 1024 * 1024, // 50MB
  });

  const removeFile = (index: number) => {
    setFiles((prev) => {
      const newFiles = [...prev];
      if (newFiles[index].preview) {
        URL.revokeObjectURL(newFiles[index].preview!);
      }
      newFiles.splice(index, 1);
      return newFiles;
    });
  };

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) {
      setErrorMessage(t("Title and content are required"));
      return;
    }

    setUploadStatus("idle");
    setErrorMessage(null);

    try {
      await uploadMutation.mutateAsync({
        sourceType,
        title,
        content,
        files: files.map((f) => f.file),
      });

      setUploadStatus("success");
      setTitle("");
      setContent("");
      setFiles([]);
      onUploadComplete?.();

      // Reset success status after 3 seconds
      setTimeout(() => setUploadStatus("idle"), 3000);
    } catch (error) {
      console.error("Upload error:", error);
      setUploadStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : t("Upload failed")
      );
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          {t("Upload Feedback")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("Add user interviews, surveys, or support tickets to analyze")}
        </p>
      </div>

      {/* Source Type */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-foreground">
          {t("Feedback Type")}
        </label>
        <div className="flex gap-2 flex-wrap">
          {SOURCE_TYPES.map((type) => (
            <button
              key={type.value}
              onClick={() => setSourceType(type.value)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                sourceType === type.value
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              )}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Title */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-foreground">
          {t("Title")}
        </label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("e.g., User interview with John from Acme Corp")}
          className="bg-background border-border"
        />
      </div>

      {/* Content */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-foreground">
          {t("Content")}
        </label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t(
            "Paste the interview transcript, survey response, or ticket content..."
          )}
          rows={8}
          className="w-full rounded-md bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent resize-none"
        />
      </div>

      {/* File Upload */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-foreground">
          {t("Attachments (optional)")}
        </label>
        <div
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
            isDragActive
              ? "border-accent bg-accent/10"
              : "border-border hover:border-muted-foreground"
          )}
        >
          <input {...getInputProps()} />
          <HugeiconsIcon
            icon={Upload01Icon}
            className="w-8 h-8 mx-auto mb-2 text-muted-foreground"
          />
          <p className="text-sm text-muted-foreground">
            {isDragActive
              ? t("Drop files here...")
              : t("Drag & drop files, or click to select")}
          </p>
          <p className="text-xs text-muted-foreground/70 mt-1">
            {t("Supports audio, PDF, Word, and text files (max 50MB)")}
          </p>
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="flex flex-col gap-2 mt-2">
            {files.map((f, index) => (
              <div
                key={index}
                className="flex items-center gap-3 p-2 rounded-md bg-muted"
              >
                <HugeiconsIcon
                  icon={File01Icon}
                  className="w-4 h-4 text-muted-foreground"
                />
                <span
                  dir="auto"
                  className="text-sm text-foreground flex-1 truncate"
                >
                  {f.file.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("{size} MB", {
                    size: Math.round((f.file.size / 1024 / 1024) * 10) / 10,
                  })}
                </span>
                <button
                  onClick={() => removeFile(index)}
                  className="p-1 hover:bg-muted/80 rounded"
                  aria-label={t("Remove file")}
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    className="w-4 h-4 text-muted-foreground"
                  />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/30">
          <HugeiconsIcon
            icon={UserWarning01Icon}
            className="w-4 h-4 text-destructive"
          />
          <span className="text-sm text-destructive">{errorMessage}</span>
        </div>
      )}

      {/* Success Message */}
      {uploadStatus === "success" && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-[var(--tone-mint)]/10 border border-[var(--tone-mint)]/30">
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            className="w-4 h-4 text-[var(--tone-mint)]"
          />
          <span className="text-sm text-[var(--tone-mint)]">
            {t(
              "Feedback uploaded successfully! Processing will begin shortly."
            )}
          </span>
        </div>
      )}

      {/* Submit Button */}
      <div className="flex justify-end">
        <Button
          onClick={handleSubmit}
          disabled={
            uploadMutation.isPending || !title.trim() || !content.trim()
          }
          className="min-w-[120px]"
        >
          {uploadMutation.isPending ? (
            <>
              <HugeiconsIcon
                icon={LinerIcon}
                className="w-4 h-4 me-2 animate-spin"
              />
              {t("Uploading...")}
            </>
          ) : (
            t("Upload Feedback")
          )}
        </Button>
      </div>
    </div>
  );
}
