Target Outcome
Make both Home chat and Meeting-detail chat run on a shared memory-first retrieval policy backed by Neo4j, with explicit fallbacks and evidence traceability.

Scope

Desktop app (collabute-desktop)
Gateway (/api/chat/_, /api/qa/_, /api/insights/memory/\*)
Meeting service (meeting-context retrieval + transcript fallback)
Task service (recommendations + task context fallback)
Context graph pipeline (Redis pub/sub -> Neo4j ingest/index)
Plan (End-to-End)

Define Retrieval Contract (Week 1)
Add a shared contract used by chat + QA:
retrievalMode: "memory_first"
contextScope: "home" | "meeting"
meetingId?: string
query: string
Define standard retrieval result:
items[] with id, type, text, score, source, timestamp, metadata
trace[] for provenance (nodeId, relationPath, whySelected)
fallbackUsed: boolean
Define decision thresholds:
minScoreToAnswer
minItemsToSkipFallback
Output spec for model usage:
model gets memoryContext, fallbackContext, and citationHandles.
Backend Memory Retrieval Layer (Week 1-2)
Build a reusable retrieval service in backend (gateway or dedicated shared package):
query expansion (entities, aliases, org terminology)
Neo4j retrieval by semantic + graph neighborhood
reranking (recency, relation distance, confidence)
Add scoped retrieval modes:
home: org/user long-term memory first
meeting: meeting node neighborhood first, then org memory
Add API:
POST /api/insights/memory/search
GET /api/insights/memory/meetings/:id/connections (real implementation, no placeholder)
Chat/QA Orchestrator Changes (Week 2)
In /api/chat/stream and QA stream path:
always run memory retrieval first
if below threshold, run fallback retrievers in fixed order
Recommended fallback order:
meeting transcript summary/search
recent decisions/actions
tasks/Linear context
feedback/insights/recommendations
Enforce response policy:
no claims without evidence
if weak evidence: answer with uncertainty + ask clarifying question
Emit retrieval metadata in tool events:
retrieval_summary, sources_used, fallback_used.
Service Integrations (Week 2-3)
Meeting service:
expose concise retrieval endpoint for meeting transcript snippets + decisions.
Task service:
expose recommendation evidence endpoint with source references.
separate “recommendation generation” from “chat answer synthesis”.
Gateway:
central orchestrator for memory-first logic.
normalize all service payloads to retrieval contract.
Desktop App Changes (Week 2-3)
collabute-desktop:
implement IPC for memory.search and real memory:get-meeting-connections.
Home path (use-chat.ts): pass retrievalMode/contextScope.
Meeting path (meeting-detail.tsx): pass retrievalMode/contextScope=meeting.
UI transparency:
show “Memory used” section and source traces.
show “Fallback used” badge when non-memory sources were used.
Prompt/Policy Updates (Week 3)
System instruction updates:
“Use memory evidence first.”
“Do not invent recommendation engine state.”
“Cite source category and confidence.”
Add safe templates:
high-confidence answer
low-confidence / insufficient-memory answer
conflict-between-sources answer.
Data Pipeline & Neo4j Quality (Week 3-4)
Ensure ingest completeness:
meetings, decisions, tasks, feedback, outcomes, owners, timestamps.
Add graph hygiene jobs:
dedupe entities
alias normalization
stale-node decay or archival.
Add embeddings refresh job for new/changed nodes.
Evaluation & Guardrails (Week 4)
Offline eval set:
Home questions
Meeting-specific questions
recommendation-origin questions like your screenshot case.
Metrics:
memory hit rate
fallback rate
groundedness/citation coverage
hallucination regression
latency p50/p95
Block release if:
groundedness below threshold
fallback over expected baseline
latency regression beyond SLO.
Rollout Strategy (Week 5)
Feature flags:
memory_first_home_chat
memory_first_meeting_chat
memory_trace_ui
Rollout:
internal org -> 10% -> 50% -> 100%
Live monitoring dashboard:
retrieval errors, empty-memory responses, quality score drift.
Post-Launch Hardening (Week 6)
Tune thresholds and reranker weights.
Add learning loop from user feedback:
“useful / not useful / wrong source”.
Add automatic incident fallback:
if Neo4j/search degraded, switch to legacy retrieval with explicit warning.
Critical Implementation Notes

Keep retrieval orchestration centralized (Gateway) to avoid Home vs Meeting drift.
Keep recommendation generation distinct from response synthesis; chat can quote recommendations but should not imply engine state without tool evidence.
Make every substantive claim traceable to memory or fallback source.
Deliverables Checklist

Retrieval contract + typed schemas merged.
Memory search + meeting connections endpoints live.
Chat/QA memory-first orchestration live behind flags.
Desktop request/context updates merged.
Trace UI merged.
Eval dashboard + rollout playbook ready.
