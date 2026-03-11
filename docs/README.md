# Collabute Desktop Documentation

Technical documentation for the Collabute Desktop application.

## Table of Contents

- [Authentication](./AUTHENTICATION.md) - OAuth 2.0 flow, token storage, session management
- [Release Pipeline](./release-pipeline.md) - step-by-step macOS + Windows release runbook

## Architecture Overview

Collabute Desktop is an Electron application that provides meeting recording and transcription capabilities. It consists of three main processes:

```
┌─────────────────────────────────────────────────────────────────┐
│                     Collabute Desktop                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐   IPC   ┌─────────────────────────────┐   │
│  │    Renderer     │◄───────►│         Main Process        │   │
│  │    (React)      │         │         (Node.js)           │   │
│  │                 │         │                             │   │
│  │  - UI/UX        │         │  - AuthService              │   │
│  │  - Chat         │         │  - StorageService           │   │
│  │  - Recording UI │         │  - RecordingService         │   │
│  │                 │         │  - PermissionsService       │   │
│  └────────┬────────┘         │  - API Clients              │   │
│           │                  │  - WebSocket Client         │   │
│           │                  │  - Tray Manager             │   │
│  ┌────────▼────────┐         └──────────────┬──────────────┘   │
│  │    Preload      │                        │                  │
│  │    (Bridge)     │                        │                  │
│  │                 │                        │                  │
│  │  window.collabute                        │                  │
│  └─────────────────┘                        │                  │
│                                             │                  │
└─────────────────────────────────────────────┼──────────────────┘
                                              │
                              ┌───────────────▼───────────────┐
                              │        Backend Services       │
                              │                               │
                              │  - Gateway (Port 8080)        │
                              │  - Meeting Service (WS 3001)  │
                              │  - WorkOS AuthKit             │
                              └───────────────────────────────┘
```

## Key Concepts

### Process Separation

| Process      | Purpose                                               | Security                  |
| ------------ | ----------------------------------------------------- | ------------------------- |
| **Main**     | Node.js runtime, native APIs, file system, networking | Full access               |
| **Preload**  | Bridge between main and renderer                      | Limited, context-isolated |
| **Renderer** | React UI, user interaction                            | Sandboxed, no Node.js     |

### IPC Communication

All communication between renderer and main process uses Electron's IPC (Inter-Process Communication):

- **`ipcRenderer.invoke()`** - Request/response pattern
- **`ipcRenderer.on()`** - Event subscriptions
- **`ipcRenderer.send()`** - Fire-and-forget messages

### External Services

| Service    | URL                     | Purpose                       |
| ---------- | ----------------------- | ----------------------------- |
| Gateway    | `http://localhost:8080` | API proxy, authentication     |
| Meeting WS | `http://localhost:3001` | WebSocket for audio streaming |
| WorkOS     | External                | Identity provider             |

## Directory Structure

```
src/
├── main/                    # Main process
│   ├── index.ts            # App entry point
│   ├── ipc/                # IPC handlers
│   │   └── handlers.ts
│   ├── services/           # Core services
│   │   ├── auth.ts         # Authentication
│   │   ├── storage.ts      # Secure storage
│   │   ├── recording.ts    # Recording orchestration
│   │   ├── permissions.ts  # OS permissions
│   │   ├── api/           # HTTP clients
│   │   ├── audio/         # Audio capture
│   │   └── websocket/     # WebSocket client
│   └── tray/              # System tray
│
├── preload/                # Preload scripts
│   └── index.ts           # Context bridge
│
├── renderer/              # Renderer process
│   ├── index.tsx         # React entry
│   ├── App.tsx           # Main component
│   ├── components/       # UI components
│   └── hooks/            # React hooks
│
└── shared/               # Shared code
    └── types/            # TypeScript interfaces
        ├── index.ts      # Core types
        └── preload.ts    # API types
```

## Development

### Prerequisites

- Node.js 18+
- Bun package manager

### Setup

```bash
# Install dependencies
bun install

# Start development
bun run start
```

### Environment Variables

```bash
# .env
COLLABUTE_API_URL=http://localhost:8080    # Gateway API URL
COLLABUTE_WS_URL=http://localhost:3001     # WebSocket URL
```

## Related Documentation

- [Authentication Flow](./AUTHENTICATION.md)
- [Release Pipeline](./release-pipeline.md)
