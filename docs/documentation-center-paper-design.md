# Documentation Center - Paper Design Spec

## 1) Product Goal

Create a Documentation Center where users upload organization documents (DOCX, XLSX, PDF, MD, TXT, CSV, and common office formats), and those documents become reliable, cited context for AI answers.

Success means:

- users can upload in seconds
- processing is transparent (status + errors + fixes)
- AI responses show exactly which document section was used
- admins control scope, retention, and access

---

## 2) UX Principles

- **Fast first win**: first upload should feel complete in under 60 seconds.
- **Always explain system state**: queued, parsing, indexed, ready, failed.
- **Trust through citations**: every answer links back to file + section/page.
- **Progressive complexity**: simple upload flow first, advanced controls in side panel.
- **Safe by default**: org boundaries, access checks, clear retention policy.

---

## 3) Information Architecture

Primary nav adds a new top-level view: **Docs**.

Docs page has 3-column layout:

1. **Left Rail**

- Collections
- Filters (type, owner, status, date, scope)
- Saved views (e.g. "Needs attention", "Recently used in AI")

2. **Center Pane**

- Upload CTA
- Search bar
- Document table/list
- Bulk actions (set scope, reprocess, archive)

3. **Right Inspector**

- Document preview metadata
- Parsing health
- Context settings (included/excluded, scope)
- Citation preview ("what AI will see")

---

## 4) Core Screens

### A. Empty State (first visit)

- Large drag-drop target
- "Upload documents" primary CTA
- "Try with sample docs" secondary CTA
- Quick explainer:
  - Upload
  - We parse + index
  - AI cites sources in responses

### B. Upload Modal

- Drag-drop + file picker
- File validation (size/type/security checks)
- Optional metadata:
  - Collection
  - Scope (org/team/project)
  - Language (auto detect by default)
- Per-file row with progress + cancel

### C. Document List

Each row:

- File name + type icon
- Owner
- Scope
- Last indexed
- Status badge: uploaded/processing/ready/failed
- "Used in AI" count

### D. Document Detail Panel

- Original metadata (size/pages/sheets)
- Parse diagnostics (tables extracted, OCR fallback, warnings)
- Context footprint (chunks, token estimate, embeddings version)
- Actions: reprocess, replace, archive

---

## 5) User Flows

### Flow 1: First-time upload

1. User opens Docs.
2. Drops mixed files (docx + xlsx + md).
3. System validates and stores originals.
4. Background parser runs.
5. Row statuses update in-place to Ready.
6. Toast: "Documents are now available in AI context."

### Flow 2: Failed parse recovery

1. Row shows Failed.
2. User opens detail panel.
3. Sees reason (unsupported encoding, encrypted PDF, etc).
4. User retries with suggested fix.

### Flow 3: AI answer with citations

1. User asks question in chat.
2. Retrieval returns document chunks.
3. Answer includes source badges with anchors.
4. Clicking source opens Docs panel + highlighted chunk.

---

## 6) Context-Usability Pipeline

Pipeline:

1. **Ingest**

- MIME sniff + antivirus + checksum
- write original to object storage

2. **Parse**

- format-specific extractor
- normalize to structured JSON:
  - headings
  - paragraphs
  - tables
  - sheet rows
  - page references

3. **Chunk**

- semantic + section-aware chunking
- chunk metadata:
  - docId
  - section/path
  - page/sheet
  - timestamps
  - permissions scope

4. **Embed + Index**

- generate embeddings per chunk
- store in vector index
- optionally link into graph memory nodes

5. **Retrieve + Rerank**

- hybrid search (semantic + keyword)
- rerank by relevance + recency + permission

6. **Grounded Generation**

- send top chunks to model
- output citations mapped to chunk IDs

---

## 7) Format Support (Phase 1)

Supported:

- `.md`, `.txt` -> direct text parse
- `.pdf` -> text extraction, OCR fallback
- `.docx` -> paragraph/heading/table extraction
- `.xlsx`, `.csv` -> sheet/table extraction

Deferred (Phase 2):

- `.pptx` slide-aware extraction
- image-only docs beyond OCR quality threshold
- proprietary file types

---

## 8) Storage Decision

Use object storage (S3 or S3-compatible) for originals.

Keep three layers:

1. **Original files** (immutable, versioned)
2. **Normalized parse output** (JSON)
3. **Chunk + embedding index**

Why keep originals:

- reprocessing when parser improves
- legal/audit traceability
- stronger source verification

Add retention controls:

- default retention policy per org
- optional "parse then delete original"
- hard delete with re-index purge

---

## 9) Security & Permissions

- tenant isolation at storage path + DB row level
- signed URL access for original downloads
- scope-based retrieval enforcement (org/team/project)
- encryption at rest and in transit
- audit logs:
  - upload
  - parse
  - retrieval in answer
  - delete/reprocess

---

## 10) Phase 1 Delivery Plan

### Milestone A - Upload + Processing

- docs UI shell
- drag/drop uploader
- backend upload endpoint
- async parser jobs + statuses

### Milestone B - Retrieval Integration

- document chunk index
- retrieval source integration in memory-first contract
- citation handles in AI responses

### Milestone C - Trust UX

- source badges in chat
- open-source-to-document action
- parse failure diagnostics panel

---

## 11) Metrics

- upload completion rate
- median time: upload -> ready
- parse success rate by file type
- retrieval hit rate for doc-backed answers
- citation click-through rate
- "answer not grounded" feedback rate

---

## 12) Suggested Desktop Page Structure (Collabute)

- Add `Docs` item to sidebar nav
- New `docs-view` with:
  - `docs-upload-dropzone`
  - `docs-list`
  - `docs-detail-panel`
  - `docs-status-pill`
  - `docs-context-toggle`

This keeps behavior consistent with existing patterns (query hooks, status badges, detail panes) while adding a dedicated, intuitive document-to-context workflow.
