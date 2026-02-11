# Collabute Platform Architecture Diagram

> AI-powered meeting intelligence platform for recording, transcription, task extraction, and team collaboration.

## Overview

This document visualizes all Collabute services (gateway, meeting, task, communication), the desktop app, their connections, and data flows using Mermaid diagrams.

---

## Architecture Summary

| Component                 | Port | Connects To                                                                     |
| ------------------------- | ---- | ------------------------------------------------------------------------------- |
| **Desktop App**           | -    | Gateway (HTTP), Meeting Service (WebSocket direct)                              |
| **Gateway**               | 8080 | WorkOS, PostgreSQL, Redis, Neo4j, Meeting/Task/Communication (proxy)            |
| **Meeting Service**       | 3001 | PostgreSQL, Redis, S3, Deepgram, OpenAI, Task/Communication (internal), Gateway |
| **Task Service**          | 3004 | PostgreSQL, Redis, Linear, Claude, Gateway                                      |
| **Communication Service** | 3003 | PostgreSQL, Redis, Slack, Meeting/Task (internal), Gateway                      |

---

## Diagram 1: High-Level Service Topology

```mermaid
flowchart TB
    subgraph Client [Client Layer]
        Desktop[Desktop App - Electron]
    end

    subgraph Gateway [API Gateway - 8080]
        GW[Gateway]
    end

    subgraph Backend [Backend Services]
        Meeting[Meeting Service - 3001]
        Task[Task Service - 3004]
        Comm[Communication Service - 3003]
    end

    subgraph Data [Data Layer]
        PG[(PostgreSQL)]
        Redis[(Redis)]
    end

    subgraph External [External Services]
        WorkOS[WorkOS]
        S3[AWS S3]
        Deepgram[Deepgram]
        OpenAI[OpenAI]
        Linear[Linear]
        Slack[Slack]
        Google[Google Calendar]
    end

    Desktop -->|HTTP REST| GW
    Desktop -->|WebSocket direct| Meeting
    GW -->|Proxy| Meeting
    GW -->|Proxy| Task
    GW -->|Proxy| Comm

    GW --> PG
    GW --> Redis
    Meeting --> PG
    Meeting --> Redis
    Task --> PG
    Task --> Redis
    Comm --> PG
    Comm --> Redis

    GW --> WorkOS
    Meeting --> S3
    Meeting --> Deepgram
    Meeting --> OpenAI
    Meeting --> Google
    Task --> Linear
    Task --> OpenAI
    Comm --> Slack
```

---

## Diagram 2: Desktop App Communication

```mermaid
flowchart LR
    subgraph Desktop [Desktop App]
        Main[Main Process]
        Renderer[Renderer - React]
    end

    subgraph Gateway [Gateway - 8080]
        GW[Auth, Proxy, API]
    end

    subgraph Meeting [Meeting Service - 3001]
        WS[Socket.IO]
    end

    Main -->|HTTP: meetings, auth, calendar, tasks, integrations| GW
    Main -->|WebSocket: audio stream, transcription, notifications| WS
    Main -->|collabute:// deep link| OAuth[OAuth Callbacks]
    GW --> OAuth

    note1[All REST via Gateway]
    note2[Direct WS - Socket.IO does not proxy well]
```

---

## Diagram 3: Gateway Routing and Internal Calls

```mermaid
flowchart TB
    subgraph Gateway [Gateway]
        Auth[Auth Guard]
        Proxy[HttpProxy / WebSocketProxy]
        Routes[Route Registry]
    end

    subgraph Services [Backend Services]
        Meeting[Meeting - 3001]
        Task[Task - 3004]
        Comm[Communication - 3003]
    end

    Request[Incoming Request] --> Auth
    Auth --> Routes
    Routes --> Proxy
    Proxy --> Meeting
    Proxy --> Task
    Proxy --> Comm

    Gateway -->|TASK_SERVICE_URL| Task
    Gateway -->|MEETING_SERVICE_URL| Meeting
    note[Gateway calls Task for build-recommendations cleanup, Meeting for Linear agent OAuth]
```

**Route Mappings** (from `collabute-gateway/src/routing/config/routes.json`):

- `/api/meetings*`, `/api/audio*`, `/api/transcriptions*`, `/api/calendar*`, `/api/chat*` -> Meeting
- `/ws/meetings*` -> Meeting (WebSocket)
- `/api/tasks*`, `/api/suggestions*`, `/api/external-tasks*`, `/api/linear*` -> Task
- `/api/slack*`, `/api/notifications*` -> Communication
- `/ws/notifications*` -> Communication (WebSocket)

---

## Diagram 4: Service-to-Service Internal Calls

```mermaid
flowchart TB
    subgraph Meeting [Meeting Service]
        Chat[Chat Service]
        Calendar[Calendar Sync]
        Gmail[Gmail]
    end

    subgraph Task [Task Service]
        LinearAPI[Linear API]
    end

    subgraph Comm [Communication Service]
        SlackAPI[Slack API]
    end

    subgraph Gateway [Gateway]
        GW[Gateway]
    end

    Chat -->|TASK_SERVICE_URL| Task
    Chat -->|COMMUNICATION_SERVICE_URL| Comm
    Calendar -->|API_GATEWAY_URL| GW
    Gmail -->|API_GATEWAY_URL| GW
    Comm -->|MEETING_SERVICE_URL| Meeting
    GW -->|TASK_SERVICE_URL| Task
```

---

## Diagram 5: Data Flow - Recording and Transcription

```mermaid
sequenceDiagram
    participant D as Desktop
    participant G as Gateway
    participant M as Meeting Service
    participant R as Redis
    participant PG as PostgreSQL
    participant S3 as S3
    participant DG as Deepgram
    participant I as Inngest

    D->>G: POST /api/meetings (create)
    G->>M: Proxy
    M-->>D: meetingId

    D->>M: WebSocket connect (auth via Gateway)
    D->>M: audio:chunk (stream)
    M->>S3: Upload chunks
    M->>DG: Stream to Deepgram
    DG-->>M: Transcript segments
    M->>R: Store transcript (real-time)
    M-->>D: transcript:realtime

    D->>G: POST /api/meetings/:id/end
    M->>I: meeting.process
    I->>M: Process transcript
    M->>PG: Persist to DB via Inngest
```

---

## Diagram 6: Context Graph (Redis Pub/Sub + Neo4j)

```mermaid
flowchart LR
    subgraph Publishers [Event Publishers]
        MeetingPub[Meeting Service]
        CommPub[Communication Service]
    end

    subgraph Redis [Redis Pub/Sub]
        Channel[context-graph channel]
    end

    subgraph Gateway [Gateway]
        Consumer[ContextGraphConsumerService]
    end

    subgraph Neo4j [Neo4j Aura]
        Graph[Knowledge Graph]
    end

    MeetingPub -->|meeting.completed, decision.extracted, chat.completed| Channel
    CommPub -->|chat.completed| Channel
    Channel --> Consumer
    Consumer --> Graph
```

---

## Diagram 7: Inngest Background Jobs

```mermaid
flowchart TB
    subgraph Inngest [Inngest - /api/inngest]
        Dev[Inngest Dev]
    end

    subgraph Meeting [Meeting Service]
        MP[meeting.process]
        TC[transcription.cleanup]
        CS[calendar.sync]
    end

    subgraph Task [Task Service]
        SG[suggestions.generate]
        LS[linear.sync]
    end

    subgraph Comm [Communication Service]
        NS[notification.send]
        SM[slack.message]
        MB[message.buffer]
    end

    subgraph Gateway [Gateway]
        FP[feedback.processing]
        IS[integration.sync]
        RG[recommendation.generate]
    end

    Meeting --> Inngest
    Task --> Inngest
    Comm --> Inngest
    Gateway --> Inngest
```

---

## Diagram 8: External Integrations by Service

```mermaid
flowchart TB
    subgraph Gateway [Gateway]
        G[WorkOS, OAuth]
    end

    subgraph Meeting [Meeting Service]
        M[Deepgram, OpenAI, S3, Google Calendar, Gmail]
    end

    subgraph Task [Task Service]
        T[Linear, Claude, Langfuse]
    end

    subgraph Comm [Communication Service]
        C[Slack]
    end

    G --> WorkOS[WorkOS]
    M --> Deepgram[Deepgram]
    M --> OpenAI[OpenAI]
    M --> S3[AWS S3]
    M --> Google[Google APIs]
    T --> Linear[Linear API]
    T --> Claude[Anthropic]
    C --> Slack[Slack API]
```
