import { useState, useCallback } from "react";
import {
  Upload,
  File,
  X,
  Spinner,
  CheckCircle,
  Warning,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useDropzone } from "react-dropzone";

type FeedbackSourceType =
  | "interview"
  | "survey"
  | "support_ticket"
  | "manual";

interface UploadedFile {
  file: File;
  preview?: string;
}

interface FeedbackUploadProps {
  onUploadComplete?: () => void;
}

const SOURCE_TYPES: { value: FeedbackSourceType; label: string }[] = [
  { value: "interview", label: "User Interview" },
  { value: "survey", label: "Survey Response" },
  { value: "support_ticket", label: "Support Ticket" },
  { value: "manual", label: "Manual Entry" },
];

export function FeedbackUpload({ onUploadComplete }: FeedbackUploadProps) {
  const [sourceType, setSourceType] = useState<FeedbackSourceType>("manual");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<
    "idle" | "success" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
      setErrorMessage("Title and content are required");
      return;
    }

    setIsUploading(true);
    setUploadStatus("idle");
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("sourceType", sourceType);
      formData.append("title", title);
      formData.append("content", content);

      files.forEach((f) => {
        formData.append("files", f.file);
      });

      const response = await fetch(
        `${import.meta.env.VITE_API_URL}/api/feedback/upload`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
          },
          body: formData,
        }
      );

      if (!response.ok) {
        throw new Error("Failed to upload feedback");
      }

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
        error instanceof Error ? error.message : "Upload failed"
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-100">Upload Feedback</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Add user interviews, surveys, or support tickets to analyze
        </p>
      </div>

      {/* Source Type */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-300">
          Feedback Type
        </label>
        <div className="flex gap-2 flex-wrap">
          {SOURCE_TYPES.map((type) => (
            <button
              key={type.value}
              onClick={() => setSourceType(type.value)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                sourceType === type.value
                  ? "bg-violet-600 text-white"
                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
              )}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Title */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-300">Title</label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., User interview with John from Acme Corp"
          className="bg-zinc-900 border-zinc-700"
        />
      </div>

      {/* Content */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-300">Content</label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste the interview transcript, survey response, or ticket content..."
          rows={8}
          className="w-full rounded-md bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
        />
      </div>

      {/* File Upload */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-300">
          Attachments (optional)
        </label>
        <div
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
            isDragActive
              ? "border-violet-500 bg-violet-500/10"
              : "border-zinc-700 hover:border-zinc-600"
          )}
        >
          <input {...getInputProps()} />
          <Upload className="w-8 h-8 mx-auto mb-2 text-zinc-500" />
          <p className="text-sm text-zinc-400">
            {isDragActive
              ? "Drop files here..."
              : "Drag & drop files, or click to select"}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Supports audio, PDF, Word, and text files (max 50MB)
          </p>
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="flex flex-col gap-2 mt-2">
            {files.map((f, index) => (
              <div
                key={index}
                className="flex items-center gap-3 p-2 rounded-md bg-zinc-800"
              >
                <File className="w-4 h-4 text-zinc-400" />
                <span className="text-sm text-zinc-300 flex-1 truncate">
                  {f.file.name}
                </span>
                <span className="text-xs text-zinc-500">
                  {(f.file.size / 1024 / 1024).toFixed(1)} MB
                </span>
                <button
                  onClick={() => removeFile(index)}
                  className="p-1 hover:bg-zinc-700 rounded"
                >
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-red-900/20 border border-red-800">
          <Warning className="w-4 h-4 text-red-400" />
          <span className="text-sm text-red-400">{errorMessage}</span>
        </div>
      )}

      {/* Success Message */}
      {uploadStatus === "success" && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-green-900/20 border border-green-800">
          <CheckCircle className="w-4 h-4 text-green-400" />
          <span className="text-sm text-green-400">
            Feedback uploaded successfully! Processing will begin shortly.
          </span>
        </div>
      )}

      {/* Submit Button */}
      <div className="flex justify-end">
        <Button
          onClick={handleSubmit}
          disabled={isUploading || !title.trim() || !content.trim()}
          className="min-w-[120px]"
        >
          {isUploading ? (
            <>
              <Spinner className="w-4 h-4 mr-2 animate-spin" />
              Uploading...
            </>
          ) : (
            "Upload Feedback"
          )}
        </Button>
      </div>
    </div>
  );
}
