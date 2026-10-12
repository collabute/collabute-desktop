import { describe, expect, it } from "bun:test";
import {
  artifactFileExtension,
  buildArtifactFileName,
  sanitizeArtifactFileName,
} from "./artifact-filename";

// Spelled out so formatters cannot turn them into invisible literals.
const RLO = String.fromCodePoint(0x202e);
const ZWNJ = String.fromCodePoint(0x200c);

describe("sanitizeArtifactFileName", () => {
  it("replaces path separators and reserved characters", () => {
    expect(sanitizeArtifactFileName("../../etc/passwd")).toBe("etc passwd");
    expect(sanitizeArtifactFileName('Q3: "Plan" <draft>?')).toBe(
      "Q3 Plan draft"
    );
  });

  it("strips control and bidi override characters but keeps ZWNJ", () => {
    expect(sanitizeArtifactFileName(`report${RLO}fdp.exe`)).toBe(
      "reportfdp.exe"
    );
    expect(sanitizeArtifactFileName("a\u0000b\nc")).toBe("abc");
    expect(sanitizeArtifactFileName(`گزارش${ZWNJ}ها`)).toBe(`گزارش${ZWNJ}ها`);
  });

  it("trims dots and spaces, and avoids hidden or reserved names", () => {
    expect(sanitizeArtifactFileName("  .hidden.  ")).toBe("hidden");
    expect(sanitizeArtifactFileName("CON")).toBe("_CON");
    expect(sanitizeArtifactFileName("   ")).toBe("Untitled");
    expect(sanitizeArtifactFileName("///", "File")).toBe("File");
  });

  it("caps the length by characters", () => {
    expect(Array.from(sanitizeArtifactFileName("ب".repeat(300)))).toHaveLength(
      120
    );
  });
});

describe("buildArtifactFileName", () => {
  it("adds the extension for each kind", () => {
    expect(buildArtifactFileName("One pager", "html")).toBe("One pager.html");
    expect(buildArtifactFileName("Report", "pdf")).toBe("Report.pdf");
    expect(buildArtifactFileName("Letter", "docx")).toBe("Letter.docx");
    expect(buildArtifactFileName("Logo", "image")).toBe("Logo.png");
  });

  it("uses the image mime type when it is known", () => {
    expect(artifactFileExtension("image", "image/jpeg")).toBe("jpg");
    expect(artifactFileExtension("image", "image/x-unknown")).toBe("png");
  });
});
