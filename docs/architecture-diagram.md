# Collabute Platform Architecture Diagram

> AI-powered meeting intelligence platform for recording, transcription, and team collaboration.

## Overview

This document visualizes the Collabute services (gateway, meeting), the desktop app, their connections, and data flows using Mermaid diagrams.

The task and communication services are retired. Slack, Teams, Jira and iMessage integrations are gone; Linear is a per-user remote MCP connector served by the gateway (`/api/mcp-connectors`).

---

## Architecture Summary

| Component           | Port | Connects To                                                     |
| ------------------- | ---- | --------------------------------------------------------------- |
| **Desktop App**     | -    | Gateway (HTTP), Meeting Service (WebSocket direct)              |
| **Gateway**         | 8080 | WorkOS, PostgreSQL, Redis, Neo4j, Linear (MCP), Meeting (proxy) |
| **Meeting Service** | 3001 | PostgreSQL, Redis, S3, Deepgram, OpenAI, Gateway                |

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
        Linear[Linear MCP]
        Google[Google Calendar]
    end

    Desktop -->|HTTP REST| GW
    Desktop -->|WebSocket direct| Meeting
    GW -->|Proxy| Meeting

    GW --> PG
    GW --> Redis
    Meeting --> PG
    Meeting --> Redis

    GW --> WorkOS
    GW --> Linear
    Meeting --> S3
    Meeting --> Deepgram
    Meeting --> OpenAI
    Meeting --> Google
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

    Main -->|HTTP: meetings, auth, calendar, inbox, integrations| GW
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
    end

    Request[Incoming Request] --> Auth
    Auth --> Routes
    Routes --> Proxy
    Proxy --> Meeting

    Gateway -->|MEETING_SERVICE_URL| Meeting
```

**Route Mappings** (from `collabute-gateway/src/routing/config/routes.json`):

- `/api/meetings*`, `/api/audio*`, `/api/transcriptions*`, `/api/calendar*`, `/api/chat*` -> Meeting
- `/ws/meetings*` -> Meeting (WebSocket)

Everything else the desktop calls (auth, inbox, notification preferences, MCP connectors, billing, and so on) is served by the gateway itself.

---

## Diagram 4: Service-to-Service Internal Calls

```mermaid
flowchart TB
    subgraph Meeting [Meeting Service]
        Calendar[Calendar Sync]
        Gmail[Gmail]
    end

    subgraph Gateway [Gateway]
        GW[Gateway]
    end

    Calendar -->|API_GATEWAY_URL| GW
    Gmail -->|API_GATEWAY_URL| GW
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

    subgraph Gateway [Gateway]
        FP[feedback.processing]
        IS[integration.sync]
        RG[recommendation.generate]
    end

    Meeting --> Inngest
    Gateway --> Inngest
```

---

## Diagram 8: External Integrations by Service

```mermaid
flowchart TB
    subgraph Gateway [Gateway]
        G[WorkOS, OAuth, Linear MCP]
    end

    subgraph Meeting [Meeting Service]
        M[Deepgram, OpenAI, S3, Google Calendar, Gmail]
    end

    G --> WorkOS[WorkOS]
    G --> Linear[Linear MCP]
    M --> Deepgram[Deepgram]
    M --> OpenAI[OpenAI]
    M --> S3[AWS S3]
    M --> Google[Google APIs]
```
