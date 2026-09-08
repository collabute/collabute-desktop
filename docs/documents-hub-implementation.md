# Documents hub implementation

Documents are saved once per owner and workspace, then referenced by stable IDs in chats. The desktop sidebar, document list, extracted-text preview, sharing and availability controls all use the authenticated gateway API. Chat attachments offer Upload files and Choose from Documents. Selected documents appear above the composer; Sources controls automatic search and exclusions for subsequent messages.

## Gateway and storage

The implementation lives in the sibling `collabute-gateway-develop` checkout under `src/product/documents`. It uses the existing AWS Memgraph connection for document metadata, extracted sections, semantic vectors, and per-user conversation source preferences. Private document nodes use dedicated `HubDocument` and `HubDocumentSection` labels, separate from the workspace-wide context graph retrieval paths. Every document read, mutation, and lexical/vector retrieval enforces workspace and owner/share access on the gateway.

Originals use the existing S3 adapter with a separate **private** `S3_DOCUMENTS_BUCKET`. Configure `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `S3_DOCUMENTS_BUCKET` on the gateway. The credentials need object read/write/delete permission in that bucket. Keep public access blocked and encryption at rest enabled. `S3_PUBLIC_URL` is never used for documents; downloads are authenticated gateway responses. The AWS Memgraph configuration was verified read-only in Railway DEV. No storage bucket, credentials, deployment, or live data was changed during implementation.

Deploy the gateway before releasing the desktop build. Graph constraints and the document vector index are created through the existing graph startup initialization. This feature has no PostgreSQL migration. The upload button stays unavailable until graph and original storage are configured. Existing chats can open against an older gateway without Documents endpoints.

## Supported behavior

- Formats advertised by the actual parser: searchable PDF, DOCX, UTF-8 TXT, Markdown, CSV; up to 10 MB per file, five selections per chat. Scanned PDFs need a text layer; extraction warnings are visible.
- Uploads are private and available to AI by default. Byte-identical uploads reuse the same owner's document in the same workspace.
- Availability off stops automatic retrieval; explicit selection still works. Chat exclusions override both modes. Revoking sharing blocks other members' subsequent access. Deletion first blocks retrieval, then removes the original and sections, and only reports success after storage acknowledges deletion.
- Owner manages private documents; owner/admin manages shared documents; only the owner changes sharing. Workspace members can read and use shared documents.
- Gateway `/api/chat/stream` resolves IDs into relevant excerpts, with access enforced at retrieval. It passes excerpts through the meeting service's existing attached-text transport, preserving document references rather than copying extracted text into user-message history. Answers can cite exact section URLs, which open the authenticated document preview.
- Processing failures preserve the composer draft, with retry and send-without-file actions. Background upload progress uses Electron's real transfer counters. Interrupted processing can be retried from the saved original after its lease expires.
- Original PDF/DOCX rendering, OCR, folders, version history, and connector imports are outside this version. Previews show extracted text, with PDF page labels and citation section scrolling.

## Verification

Desktop: document state/citation tests, chat transport and attachment tests, renderer/main/preload production builds. Gateway: parser fixtures, proxy forwarding tests, and integration tests against an isolated local Memgraph instance cover privacy, explicit versus automatic selection, exclusions, sharing revocation, duplicate uploads, extraction failures, interrupted processing recovery, semantic filtering, and acknowledged/retryable deletion.

The actual React Documents components were exercised in a browser fixture with mock IPC data: search, selection, preview, availability with Undo, Ask AI, Sources, deletion confirmation, and narrow-window detail navigation. Screenshots are in `test-results/documents-hub`. This is UI verification, not a live authenticated Electron-to-Railway upload or grounded model-answer test. Complete that final acceptance flow after storage configuration and deployment, including two real workspace accounts.

Full repository typechecks currently report existing errors in desktop `assistant-generation.tsx` / `task-detail.tsx` and gateway `memory-injector.service.ts`; targeted feature checks and builds are separate from those failures.
