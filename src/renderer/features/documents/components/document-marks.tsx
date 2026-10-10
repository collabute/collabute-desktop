import type { SavedDocument } from "@shared/types/documents";
import { cn } from "@renderer/lib/utils";
import { documentAvailability } from "../lib/use-documents";

const TYPE_TONES: Record<string, string> = {
  PDF: "var(--tone-rose)",
  DOC: "var(--tone-sky)",
  DOCX: "var(--tone-sky)",
  MD: "var(--tone-lilac)",
  TXT: "var(--muted-foreground)",
  CSV: "var(--tone-mint)",
  XLSX: "var(--tone-mint)",
  PPTX: "var(--tone-peach)",
};

export function documentExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0
    ? name
        .slice(dot + 1)
        .toUpperCase()
        .slice(0, 4)
    : "FILE";
}

/** A small paper tile with the file type, tinted per type. */
export function DocumentTypeTile({
  name,
  size = "md",
}: {
  name: string;
  size?: "md" | "lg";
}) {
  const extension = documentExtension(name);
  const tone = TYPE_TONES[extension] ?? "var(--muted-foreground)";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-end justify-center overflow-hidden rounded-[8px] border pb-1 font-mono font-medium tracking-tight",
        size === "lg" ? "h-12 w-10 text-[10px]" : "h-9 w-[30px] text-[8.5px]"
      )}
      style={{
        color: tone,
        borderColor: `color-mix(in srgb, ${tone} 30%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${tone} 9%, transparent)`,
      }}
    >
      <span
        className="absolute right-0 top-0 size-2 rounded-bl-[4px]"
        style={{
          backgroundColor: `color-mix(in srgb, ${tone} 28%, transparent)`,
        }}
      />
      {extension}
    </span>
  );
}

/** AI availability with a status dot. */
export function DocumentAvailability({ doc }: { doc: SavedDocument }) {
  const label = documentAvailability(doc);
  const dot =
    doc.status === "failed"
      ? "bg-warning"
      : doc.status === "processing" || doc.status === "deleting"
        ? "animate-pulse bg-lavender"
        : doc.availableToAi
          ? "bg-success"
          : "bg-muted-foreground/40";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-xs",
        doc.status === "failed"
          ? "text-warning"
          : doc.availableToAi && doc.status === "ready"
            ? "text-foreground"
            : "text-muted-foreground"
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      {label}
    </span>
  );
}
