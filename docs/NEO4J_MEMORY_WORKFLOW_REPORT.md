# Collabute Gateway Neo4j Memory Workflow Report

## Scope

This report covers only `collabute-gateway`.

It explains:

- how `collabute-gateway` connects to Neo4j
- how memory gets written into Neo4j
- how `collabute-gateway` reads memory back out
- how the public retrieval APIs work
- how the memory analytics APIs work
- how the internal memory injection APIs work
- how the gateway proxy is intended to attach retrieval context to chat/Q&A streams

This report does not cover any other service.

## Core files

The main files involved are:

- `collabute-gateway/src/context-graph/neo4j.service.ts`
- `collabute-gateway/src/context-graph/context-graph.module.ts`
- `collabute-gateway/src/context-graph/services/context-graph-consumer.service.ts`
- `collabute-gateway/src/context-graph/services/org-context.service.ts`
- `collabute-gateway/src/context-graph/services/embedding.service.ts`
- `collabute-gateway/src/context-graph/services/memory-injector.service.ts`
- `collabute-gateway/src/context-graph/services/graph-rag.service.ts`
- `collabute-gateway/src/context-graph/internal-context.controller.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.module.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.controller.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.service.ts`
- `collabute-gateway/src/modules/retrieval/neo4j-retriever.service.ts`
- `collabute-gateway/src/modules/retrieval/query-expansion.service.ts`
- `collabute-gateway/src/modules/retrieval/reranker.service.ts`
- `collabute-gateway/src/modules/retrieval/auth-scope.service.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.types.ts`
- `collabute-gateway/src/insight-engine/insight-engine.controller.ts`
- `collabute-gateway/src/insight-engine/services/memory-analytics.service.ts`
- `collabute-gateway/src/proxy/services/http-proxy.service.ts`

## 1. Neo4j connection and schema

Neo4j is owned by:

- `collabute-gateway/src/context-graph/neo4j.service.ts`

This service does four important things:

1. reads Neo4j credentials from config
2. creates the Neo4j driver
3. exposes `runQuery(...)` and `runWriteQuery(...)`
4. initializes schema on startup

### Environment variables

It expects:

- `NEO4J_URI`
- `NEO4J_USERNAME`
- `NEO4J_PASSWORD`

If those are missing, Neo4j-backed features are effectively disabled.

### Query API

The service exposes:

- `runQuery(cypher, params)` for reads
- `runWriteQuery(cypher, params)` for writes

Every other gateway service that interacts with Neo4j goes through this wrapper.

### Schema initialization

On startup, it creates:

- uniqueness constraints for nodes like `User`, `Organization`, `Meeting`, `Decision`, `Task`, `Topic`, `Outcome`, `Feedback`
- standard indexes for org and lifecycle fields
- full-text index:
  - `memory_fulltext`
- vector indexes:
  - `meeting_embedding`
  - `decision_embedding`
  - `topic_embedding`
  - `message_embedding`
  - `feedback_embedding`

That means the gateway supports:

- graph traversal
- lexical search
- semantic vector search

## 2. The context graph module

The Neo4j memory system is wired together in:

- `collabute-gateway/src/context-graph/context-graph.module.ts`

This module provides the main graph services:

- `Neo4jService`
- `ContextGraphConsumerService`
- `OrgContextService`
- `EmbeddingService`
- `MemoryInjectorService`
- `GraphRAGService`
- `MemoryLifecycleService`
- `UserPreferenceService`

This is the gateway’s memory subsystem.

## 3. How memory gets written into Neo4j

The main write path is:

- `collabute-gateway/src/context-graph/services/context-graph-consumer.service.ts`

This service subscribes to Redis channel:

- `context-graph-events`

It receives domain events and converts them into graph nodes and relationships.

### Event types it processes

Examples include:

- `meeting.completed`
- `decision.extracted`
- `chat.completed`
- `suggestion.reviewed`
- `suggestion.feedback`
- `feedback.processed`
- `user.action`
- `slack.conversation.created`
- `slack.agent.completed`
- `topic.extracted`

### Meeting write flow

When `meeting.completed` is processed, `handleMeetingCompleted(...)`:

- creates or updates a `Meeting` node
- stores:
  - `title`
  - `summary`
  - `status`
  - `startTime`
  - `endTime`
  - `organizationId`
  - `embedding`
  - `memoryWeight`
  - `memoryTier`
  - `expiresAt`
  - `updatedAt`
- links the meeting to `Organization`
- creates `ATTENDED` relationships from `User`
- creates `TranscriptSegment` nodes connected with `HAS_SEGMENT`

Important memory-specific write fields:

- `memoryWeight`
- `memoryTier`
- `expiresAt`

So every memory object is written with:

- importance
- short-term vs long-term status
- expiry/retention behavior

### Decision write flow

When `decision.extracted` is processed, `handleDecisionExtracted(...)`:

- creates or updates a `Decision` node
- stores:
  - `title`
  - `description`
  - `decisionType`
  - `confidence`
  - `status`
  - `madeAt`
  - `organizationId`
  - `embedding`
  - `sourceType`
  - `sourceId`
  - `memoryWeight`
  - `memoryTier`
  - `expiresAt`
  - `updatedAt`
- links it to `Organization`
- links it to its source `Meeting` via `MADE_DURING` if available

The decision’s confidence contributes directly to:

- `memoryWeight`
- `memoryTier`

### Why this matters

This write path is the reason retrieval works at all.

The gateway is not only storing facts in Neo4j. It is storing:

- graph relationships
- vector embeddings
- confidence
- retention tier
- expiry

That makes later retrieval much more structured than simple keyword search.

## 4. Org-level learned memory

The gateway also maintains summarized organizational memory in:

- `collabute-gateway/src/context-graph/services/org-context.service.ts`

This service manages an `OrganizationContext` node.

### What it stores

It stores learned org-level properties such as:

- `terminology`
- `commonTopics`
- `decisionFramework`
- `communicationPreferences`
- `teamPatterns`
- `priorityBias`

### How it is updated

It does not update on every event. Instead it uses thresholds:

- after enough meetings
- after enough reviews
- after enough decisions

When thresholds are hit, it recalculates.

### Recalculation flows

#### Topics and terminology

`recalculateTopicsAndTerminology(...)`:

- looks at `Topic` nodes connected to meetings
- counts topic mentions
- stores top topic names into:
  - `terminology`
  - `commonTopics`

#### Communication preferences

`recalculateCommunicationPreferences(...)`:

- analyzes `Outcome` nodes
- measures approval vs rejection / skipping behavior
- computes:
  - approval rate
  - modification rate
  - per-rule effectiveness
  - `priorityBias`
- writes that into `communicationPreferences`

#### Decision framework

`recalculateDecisionFramework(...)`:

- analyzes `Decision` nodes by type and confidence
- stores the distribution into `decisionFramework`

### Why this matters

This is the gateway’s “summary memory” layer.

Instead of retrieving only raw nodes, the gateway can also retrieve:

- learned org vocabulary
- learned behavioral patterns
- learned decision patterns

## 5. Embeddings

Embeddings are handled by:

- `collabute-gateway/src/context-graph/services/embedding.service.ts`

This service:

- uses OpenAI `text-embedding-3-large`
- uses 1536 dimensions
- caches embeddings in Redis

Methods:

- `embedBatch(...)`
- `embed(...)`

This is used by retrieval flows whenever semantic search is needed.

Without this service:

- vector retrieval would not work

## 6. Public memory analytics APIs

The public analytics endpoints live in:

- `collabute-gateway/src/insight-engine/insight-engine.controller.ts`

The logic is in:

- `collabute-gateway/src/insight-engine/services/memory-analytics.service.ts`

### Endpoints

- `GET /api/insights/memory`
- `GET /api/insights/memory/profile`
- `GET /api/insights/memory/health`
- `GET /api/insights/memory/feedback`
- `GET /api/insights/memory/drift`

These are analytics-style endpoints, not search endpoints.

### `getOrgMemoryProfile(...)`

This method:

- loads `OrganizationContext`
- reads `updatedAt` from Neo4j
- returns:
  - terminology
  - common topics
  - decision framework
  - communication preferences
  - priority bias
  - last updated

### `getMemoryHealth(...)`

This method reads memory-health metrics from Neo4j:

- total nodes
- nodes by type
- memory tier distribution
- expiring in 7 days
- embedding coverage

It scans across graph node types like:

- `Meeting`
- `Decision`
- `Task`
- `Topic`
- `Outcome`
- `TranscriptSegment`
- `AITrace`
- `ToolCall`
- `Action`

### `getFeedbackStats(...)`

This method reads `Outcome` nodes and computes:

- total outcomes
- overall acceptance rate
- per-rule acceptance stats

### `getPreferenceDrift(...)`

This method compares older vs recent outcomes and computes:

- current rate
- previous rate
- direction of drift
- volume

### Why this matters

This part of the gateway does not answer “what memory matches this query?”

It answers:

- “what does the org’s memory look like?”
- “how healthy is the memory graph?”
- “what patterns are emerging?”

## 7. Public retrieval module

This is the main explicit memory retrieval path for client-facing API calls.

Files:

- `collabute-gateway/src/modules/retrieval/retrieval.module.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.controller.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.service.ts`
- `collabute-gateway/src/modules/retrieval/neo4j-retriever.service.ts`
- `collabute-gateway/src/modules/retrieval/query-expansion.service.ts`
- `collabute-gateway/src/modules/retrieval/reranker.service.ts`
- `collabute-gateway/src/modules/retrieval/auth-scope.service.ts`
- `collabute-gateway/src/modules/retrieval/retrieval.types.ts`

### Public endpoints

- `POST /api/insights/memory/search`
- `GET /api/insights/memory/meetings/:id/connections`

## 8. Request and type model for retrieval

Defined in:

- `collabute-gateway/src/modules/retrieval/retrieval.types.ts`

Key types:

- `RetrievalSearchRequest`
- `RetrievalSearchResponse`
- `RetrievalItem`
- `RetrievalTrace`
- `MeetingConnectionsResponse`
- `CandidateNode`

Important retrieval constants:

- `mode = 'memory_first'`
- `memoryTopK = 12`
- `fallbackTopK = 8`
- `vectorTopKRaw = 40`

The retrieval system explicitly tracks item sources:

- `neo4j_memory`
- `meeting_transcript`
- `task_service`
- `feedback_store`

## 9. Public search flow: `POST /api/insights/memory/search`

### Controller layer

`RetrievalController.search(...)` in:

- `collabute-gateway/src/modules/retrieval/retrieval.controller.ts`

This method:

1. gets a request ID
2. ensures the user has an active organization
3. validates the incoming payload
4. fills in defaults like `topK`
5. calls `RetrievalService.search(...)`

### Service orchestration layer

`RetrievalService.search(...)` in:

- `collabute-gateway/src/modules/retrieval/retrieval.service.ts`

This method runs the full retrieval pipeline:

1. scope validation
2. query expansion
3. embedding generation
4. candidate retrieval
5. reranking
6. fallback retrieval
7. trace construction
8. metrics logging

## 10. Scope and visibility validation

Handled by:

- `collabute-gateway/src/modules/retrieval/auth-scope.service.ts`

### `requireOrganization(...)`

This ensures the user has an active org context.

### `assertMeetingScope(...)`

For meeting-scoped retrieval, this validates:

- `meetingId` exists
- Neo4j is available
- the meeting exists in that org
- the user is allowed to access it

It checks meeting attendance unless the user has an admin-like role.

### `buildVisibilityPredicate(...)`

This constructs the Cypher visibility rule used in retrieval:

- organization must match
- then either:
  - visibility is org/public
  - or the node is directly user-owned/created

This is the main guardrail preventing cross-user memory leakage.

## 11. Query expansion

Handled by:

- `collabute-gateway/src/modules/retrieval/query-expansion.service.ts`

### What it does

It takes the original query and:

- normalizes it
- checks Redis cache
- loads org terminology from `OrgContextService`
- creates deterministic expansions from tokens and terminology
- optionally asks OpenAI for better expansion terms and entity hints
- merges the results
- caches the final expansion

### Why it exists

Users may ask for:

- shorthand
- internal jargon
- ticket IDs
- vague phrases

This service turns that into a broader search-friendly query.

## 12. Candidate retrieval from Neo4j

Handled by:

- `collabute-gateway/src/modules/retrieval/neo4j-retriever.service.ts`

This is the core read layer.

### `retrieveCandidates(...)`

This merges two candidate streams:

- vector candidates
- meeting neighborhood candidates

After merging it:

- deduplicates by `type:id`
- applies optional filters

### `vectorCandidates(...)`

This is the main semantic search path.

It queries Neo4j vector indexes for:

- meetings
- decisions
- topics
- feedback

It filters by:

- `organizationId`
- visibility predicate
- memory tier restrictions for some scopes

It returns normalized candidate objects containing:

- id
- type
- title
- text snippet
- source
- date
- semantic score
- memory metadata

### `meetingNeighborhoodCandidates(...)`

This is the graph-local retrieval path used for meeting context.

It starts from a meeting and pulls directly related nodes such as:

- `Decision`
- `Topic`
- `Task`
- `Outcome`
- `Feedback`
- `TranscriptSegment`

These are given:

- relation-based relevance
- relation path
- a `whySelected` explanation

This is important because a memory can be relevant even if semantic similarity alone is weak.

### `retrieveFallbackCandidates(...)`

This runs lexical fallback when semantic evidence is weak.

It first tries:

- `db.index.fulltext.queryNodes('memory_fulltext', ...)`

If that fails, it falls back again to:

- `MATCH ... WHERE title/summary/description/name CONTAINS query`

This gives the gateway a lower-quality but still usable fallback path.

### `applyCandidateFilters(...)`

Optional filters can constrain results by:

- item type
- `since`
- `until`

## 13. Reranking

Handled by:

- `collabute-gateway/src/modules/retrieval/reranker.service.ts`

This does not trust raw vector score alone.

It computes a reranked score using:

- semantic similarity
- recency
- relation proximity
- source confidence

Approximate weighting:

- semantic: 55%
- recency: 20%
- relation proximity: 15%
- source confidence: 10%

Default source confidence is strongest for:

- `neo4j_memory`

and lower for:

- `meeting_transcript`
- `feedback_store`
- `task_service`

This is how the gateway decides which memory items are strongest.

## 14. Building the final retrieval response

Back in:

- `collabute-gateway/src/modules/retrieval/retrieval.service.ts`

After reranking, the service:

- takes top memory items
- calculates `maxScore`
- decides whether fallback is needed
- generates traces from top candidates
- returns:
  - `memory.items`
  - `memory.traces`
  - `memory.maxScore`
  - `fallback.used`
  - `fallback.reason`
  - `fallback.items`
  - diagnostics and stage timings

The fallback triggers when:

- there are no memory items
- top score is below threshold
- not enough memory items were found

This is the gateway’s main “memory retrieval” response shape.

## 15. Meeting connections flow

Endpoint:

- `GET /api/insights/memory/meetings/:id/connections`

Flow:

- `RetrievalController.getMeetingConnections(...)`
- `RetrievalService.getMeetingConnections(...)`
- `Neo4jRetrieverService.getMeetingConnections(...)`

### What it does

It is not generic search.

It loads one specific meeting, then queries its 1 to 2 hop neighborhood.

It returns:

- the meeting
- related nodes
- graph edges
- paths
- summary stats

The related node types can include:

- `Meeting`
- `Decision`
- `Topic`
- `Task`
- `Outcome`
- `Feedback`

This is the gateway’s graph-neighborhood inspection API.

## 16. Internal memory injection API

Separate from the public retrieval API, the gateway also has an internal prompt-enrichment API.

Controller:

- `collabute-gateway/src/context-graph/internal-context.controller.ts`

Endpoint:

- `POST /internal/context/memory`

Main service:

- `collabute-gateway/src/context-graph/services/memory-injector.service.ts`

Request/response types:

- `collabute-gateway/src/context-graph/interfaces/memory-injection.interface.ts`

### What this path is for

This path is not "search API for clients".

It is "assemble organizational memory into a prompt/context package for internal AI workflows".

### Supported intent types

Examples:

- `chat`
- `qa`
- `summary`
- `title`
- `topic_extraction`
- `decision_extraction`
- `suggestion_ai`
- `suggestion_generation`
- `triage`
- `message_evaluation`
- `calendar_reminder`
- `cross_domain_general`

### Injection flow

`MemoryInjectorService.inject(...)` does:

1. load cached org context
2. generate an embedding if query exists but embedding was not supplied
3. select an intent-specific handler
4. fetch meetings/decisions/topics/tasks/patterns relevant to that intent
5. format a `systemPromptAddendum`
6. return:
   - `structuredContext`
   - `confidence`
   - `sources`
   - `traces`

### Data fetchers inside `MemoryInjectorService`

It can retrieve:

- recent long-term decisions
- semantic decisions
- semantic meetings
- recent meetings
- recent meeting titles
- top topics
- user tasks
- org tasks
- meeting attendee tasks
- user behavior patterns

So this is a second Neo4j-backed retrieval layer, but for internal AI orchestration rather than public API search.

## 17. Internal GraphRAG retrieval path

There is also another internal Neo4j retrieval abstraction:

- `collabute-gateway/src/context-graph/services/graph-rag.service.ts`

This service powers internal endpoints in:

- `collabute-gateway/src/context-graph/internal-context.controller.ts`

Examples:

- `POST /internal/context/retrieve`
- `POST /internal/context/user`
- `POST /internal/context/suggestions`
- `POST /internal/context/existing-decisions`
- `POST /internal/context/auto-assign`

### How `GraphRAGService.retrieveContext(...)` works

It runs a 3-step flow:

1. vector similarity search for seed nodes
2. graph traversal around those seeds
3. scoring/ranking of the expanded context

This is another gateway-only memory retrieval path.

It is older and more generic than the dedicated public retrieval module.

## 18. Proxy integration for chat and Q&A streams

The gateway proxy layer is:

- `collabute-gateway/src/proxy/services/http-proxy.service.ts`

This service recognizes streaming endpoints:

- `/api/chat/stream`
- `/api/meetings/:id/qa/stream`

It contains a retrieval preflight flow:

- `runChatQaRetrievalPreflight(...)`

### What that preflight is designed to do

It is designed to:

- inspect the incoming user query
- infer scope (`home` vs `meeting`)
- run `RetrievalService.search(...)`
- add fallback stages
- normalize fallback evidence
- build `gatewayRetrieval` metadata
- emit SSE metadata events such as:
  - `retrieval_summary`
  - `sources_used`
  - `fallback_used`

### Important current behavior

In the live SSE proxy path, retrieval preflight is currently disabled.

Inside `proxySSERequest(...)`, the code sets:

- `const preflight = null;`

So:

- the retrieval preflight implementation exists
- the SSE event emission code exists
- but the live stream path is not currently using it

That is an important current-state fact in `collabute-gateway`.

## 19. End-to-end workflow summary

### Write path

1. A domain event is published to Redis
2. `ContextGraphConsumerService` receives it
3. It writes nodes and relationships into Neo4j
4. It assigns:
   - embeddings
   - memory weight
   - memory tier
   - expiry
5. `OrgContextService` may refresh org-level learned memory

### Public retrieval path

1. Client calls `POST /api/insights/memory/search`
2. `RetrievalController` validates request
3. `RetrievalService` orchestrates retrieval
4. `AuthScopeService` validates visibility
5. `QueryExpansionService` expands the query
6. `EmbeddingService` embeds the query
7. `Neo4jRetrieverService` gets semantic + graph candidates
8. `RerankerService` reranks them
9. lexical fallback runs if needed
10. response returns memory items, traces, fallback, diagnostics

### Meeting connections path

1. Client calls `GET /api/insights/memory/meetings/:id/connections`
2. gateway validates access
3. Neo4j neighborhood query runs
4. response returns nodes, edges, paths, and summary

### Public analytics path

1. Client calls memory analytics endpoints
2. `MemoryAnalyticsService` reads graph-level and org-context-level summaries
3. response returns profile/health/dashboard information

### Internal prompt enrichment path

1. Internal caller hits `POST /internal/context/memory`
2. `MemoryInjectorService` gathers memory context from Neo4j
3. response returns prompt-ready context and traces

### Internal GraphRAG path

1. Internal caller hits a GraphRAG endpoint
2. gateway performs vector seed search
3. gateway expands around seed nodes in the graph
4. ranked context is returned

## 20. What is live vs not live in the gateway

### Live today

- Neo4j connection and schema initialization
- event-driven memory ingestion into Neo4j
- org context learning
- embedding generation and caching
- memory analytics endpoints
- public retrieval search endpoint
- public meeting connections endpoint
- internal memory injection endpoint
- internal GraphRAG context endpoints

### Implemented but currently disabled in the live SSE proxy flow

- retrieval preflight on `/api/chat/stream`
- retrieval preflight on `/api/meetings/:id/qa/stream`
- SSE emission of retrieval metadata from the gateway proxy

## 21. Plain-English summary

Inside `collabute-gateway`, the memory system works like this:

1. Product events are turned into graph memory in Neo4j.
2. Those memories are enriched with embeddings, importance, tier, and expiry.
3. The gateway learns org-wide patterns and stores them in `OrganizationContext`.
4. When the client explicitly asks for memory, the gateway:
   - expands the query
   - embeds it
   - searches Neo4j semantically
   - supplements with graph-neighborhood results
   - reranks the results
   - falls back to lexical search if needed
5. When internal AI workflows need memory, the gateway assembles prompt-ready context using the same graph.
6. The gateway proxy also has a chat/Q&A retrieval preflight layer, but that layer is currently disabled in the live SSE path.

