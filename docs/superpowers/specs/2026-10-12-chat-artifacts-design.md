# Chat Artifacts — Design

**Date:** 2026-10-12
**Status:** Phase 1 in build

## Problem

The agent can only answer in Markdown. Users ask for things they want to keep,
send, or print — a one-pager, a report as a PDF, a Word doc to edit, an image
for a slide — and today they have to copy text out of chat and build the file
themselves.

## Goal

The agent can create **image, HTML, PDF and DOCX** files in chat. Each file:

- previews in the chat as it is written;
- can be saved, opened, and added to Documents;
- can be revised ("make the title bigger") as a new version of the same file;
- outlives the 3-session chat history.

## Discovery (what exists today)

- **Agent loop:** meeting-service, `streamText` on `anthropic/claude-haiku-5.5`
  via OpenRouter, hand-written SSE (`ChatStreamEvent`,
  `src/chat/chat.types.ts:225`). Tools are built in `ChatService.buildTools()`
  and wrapped by `wrapWithSpan`. `openrouter-provider.ts` forces the chat model.
- **Desktop:** tool results become typed `Artifact`s
  (`lib/artifact-registry.ts`, `artifacts/artifact-renderer.tsx`). Chat
  Markdown is Streamdown. No iframes; the renderer CSP has no `frame-src`
  (`src/main/index.ts:3100`).
- **Storage:** meeting-service already has an S3 client
  (`src/audio/audio-storage.service.ts`, `S3_*` env, presigned GETs).
- **History:** `home_chat_messages.display_parts` jsonb; only the last 3
  sessions are kept.
- **Images:** gateway already calls `generateImage` through `@ai-sdk/gateway`
  (`xai/grok-imagine-image-2.0`, `AI_GATEWAY_API_KEY`). meeting-service has
  `@ai-sdk/gateway` installed but unused.
- **No** sandbox, Chromium, LibreOffice, docx or pdf libraries server-side.

## Design

### Source of truth per kind

| Kind | Agent writes | Stored file | Chat preview |
|---|---|---|---|
| `html` | self-contained HTML | `.html` | sandboxed frame |
| `pdf` | print-ready HTML | `.pdf` (Gotenberg) + `.html` source | sandboxed frame |
| `docx` | Markdown (GFM) | `.docx` (built with `docx`) + `.md` source | Markdown |
| `image` | prompt | as returned (`mimeType`, usually PNG) | `<img>` |

PDFs are rendered server-side by Gotenberg (`GOTENBERG_URL`). If it is not
configured, the artifact is stored with only its HTML source and
`fileKey = null`; the desktop prints it to PDF locally on save
(`webContents.printToPDF`). Phase 2 makes Gotenberg required.

### Generation runs out of the main loop

The chat agent calls one tool, `createArtifact`. The tool runs a **separate**
generation call on a stronger model (`ARTIFACT_MODEL`, default
`anthropic/claude-sonnet-5.5`, via OpenRouter) so the chat loop stays on Haiku,
the long source never enters the conversation context, and generation can
stream its own progress. Only a short summary goes back to the agent.

### Phase 1 contract (binding for all three repos)

#### Database (gateway owns; meeting-service copies the schema file)

`chat_artifacts` in `src/database/schema/chat-artifacts.ts`:

| column | type | notes |
|---|---|---|
| `id` | text pk | `art_` + cuid2 |
| `organization_id` | text not null | |
| `user_id` | text not null | owner; only the owner can read it in Phase 1 |
| `conversation_id` | text null | no FK — must outlive chat retention |
| `tool_call_id` | text null | |
| `parent_id` | text null | first version's id; null on v1 |
| `version` | integer not null default 1 | |
| `kind` | text not null | `'html' \| 'pdf' \| 'docx' \| 'image'` |
| `title` | text not null | |
| `mime_type` | text not null | mime of the deliverable |
| `file_key` | text null | S3 key of the deliverable; null for PDF awaiting client render |
| `source_key` | text null | S3 key of HTML/Markdown source; null for image |
| `size_bytes` | integer null | |
| `status` | text not null | `'ready' \| 'error'` |
| `error` | text null | |
| `created_at` | timestamptz not null default now | |

Indexes: `(user_id, created_at)`, `(conversation_id)`, `(parent_id)`.

#### Agent tool (meeting-service)

```ts
createArtifact({
  kind: 'html' | 'pdf' | 'docx' | 'image',
  title: string,            // ≤ 120 chars, used as the file name
  brief: string,            // everything the file must contain: facts, data, structure, tone
  reviseArtifactId?: string // set to revise an earlier artifact; creates the next version
  style?: string            // optional visual direction
})
// → to the model:
{ artifactId, kind, title, version, status: 'ready' | 'error', error? }
```

- Only `artifact`-intent runs get the tool (EN/FA/AR detector plus the LLM
  classifier route file requests there). It is kept out of `general` because
  it forces long stream timeouts on the whole run, and a stalled general chat
  should still time out in 45s. Tool description tells the agent to call
  it only when the user asks for a file/document/page/image, to put every fact
  in `brief` (the generator sees nothing else), and to reply with one short
  line after it — never repeat the content in chat.
- The generator writes in the user's language and sets `dir="rtl"` for
  Persian/Arabic.
- HTML rules for the generator: one self-contained file, inline CSS, no
  external URLs (fonts, scripts, images) — the preview has no network; inline
  SVG for charts and icons. PDFs add `@page` size and print CSS.
- Revisions: the generator gets the previous source plus the brief.
- Limits: 2 MB source, 25 MB file, 3 min generation timeout.
- Storage keys: `artifacts/{organizationId}/{artifactId}/{file|source}.{ext}`
  in `S3_ARTIFACTS_BUCKET` (falls back to `S3_BUCKET`).

#### Stream events (meeting-service → desktop)

The tool still produces the usual `tool_call` / `tool_result`. In between, one
new event type carries progress:

```ts
{
  type: 'artifact',
  artifact: {
    toolCallId: string,
    artifactId?: string,         // set on 'ready' / 'error' (the row is written then)
    kind: 'html' | 'pdf' | 'docx' | 'image',
    title: string,
    version: number,
    status: 'generating' | 'ready' | 'error',
    delta?: string,              // appended source text (html/pdf: HTML; docx: Markdown)
    error?: string,
  }
}
```

Deltas are throttled to at most ~10 events/second. During image generation and
PDF rendering a bare `generating` event (no delta) is sent every 15s as a
keepalive. `tool_result.result` for
`createArtifact` is a `ChatArtifactSummary`:

```ts
interface ChatArtifactSummary {
  artifactId: string; kind: ArtifactKind; title: string; version: number;
  mimeType: string; sizeBytes: number | null; status: 'ready' | 'error';
  error?: string; hasFile: boolean; // false → PDF needs client render
}
```

#### History

The assistant message's `display_parts` gets one part per artifact:

```ts
{ type: 'generated_artifact', artifactId, kind, title, version, mimeType }
```

Session-history responses include these parts; the desktop rebuilds the card
from them and fetches the content on demand.

#### REST (meeting-service, under the existing `/api/chat*` proxy)

- `GET /api/chat/artifacts/:id` → `{ artifact: ChatArtifactSummary, source: string | null, fileUrl: string | null }`
  — `source` inline (HTML/Markdown), `fileUrl` presigned for 15 min.
- `GET /api/chat/artifacts/:id/versions` → `ChatArtifactSummary[]` (all versions, oldest first).
- 404 unless the caller is the owner in the same organization.

#### Desktop

- `ArtifactType` gains `generated_file`; `createArtifact` maps to it with role
  `answer`.
- `use-chat` handles the `artifact` event and accumulates `delta` into the live
  source so the preview fills in while it is written.
- **HTML/PDF preview:** a frame on a dedicated `collabute-artifact://` scheme
  served by main from an in-memory map, response CSP
  `default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'`
  — cross-origin to the app, no network. The renderer CSP adds
  `frame-src collabute-artifact:`. While generating, the frame refreshes on a
  short throttle.
- **DOCX preview:** the Markdown source in Streamdown.
- **Image preview:** bytes fetched by main and shown as a `blob:` URL.
- **Actions:** Open full view, Save… (`showSaveDialog`; PDF without a file is
  printed locally in a hidden, network-blocked window), Open in default app,
  Copy (image), Add to Documents (PDF/DOCX, via the existing documents upload).
  Version switcher when `version > 1`.
- All strings in en/fa/ar.

### Security

Agent HTML is untrusted: it can carry text injected from web pages, email, or
MCP results. The preview frame is a separate origin with no network and no
navigation; the hidden print window blocks every request except
`collabute-artifact:`; Gotenberg runs on the private network with no outbound
fetches (`--chromium-deny-list=^.*$` except `file://`). Filenames are
sanitized; the owner check runs on every read.

## Phases

1. **This build.** Contract above: table, `createArtifact` (html/pdf/docx/
   image), streaming preview, Gotenberg when configured, desktop card and
   actions, history.
2. Gotenberg required; thumbnails; artifacts list in Documents; scheduled
   routines can create artifacts (Inngest jobs).
3. Code sandbox for spreadsheets, decks and data charts; sharing links.

## Deploy notes

- Gateway first (migration `0126_chat_artifacts`, plus a 15-minute proxy
  budget for `/api/chat/agent-stream`), then meeting-service, then desktop.
- meeting-service env: `AI_GATEWAY_API_KEY` (images), optional
  `S3_ARTIFACTS_BUCKET`, optional `GOTENBERG_URL`, optional `ARTIFACT_MODEL`.
- Gotenberg on Railway: service from image `gotenberg/gotenberg:8`, private
  networking only.
