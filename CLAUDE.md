---
description:
alwaysApply: true
---

# Collabute Desktop

## Project Overview

This is the macOS Electron app for Collabute - handles meeting recording, audio capture, and real-time transcription display.

## Microservice Architecture

All services are located in `/Users/behroozshahabedin/Documents/builds/`:

| Service                   | Directory                           | Description                                 |
| ------------------------- | ----------------------------------- | ------------------------------------------- |
| **API Gateway**           | `collabute-gateway`                 | Auth, session management, request routing   |
| **Meeting Service**       | `collabute-meeting-service`         | Meetings, audio, transcription, calendar    |
| **Task Service**          | `collabute-task-management-service` | Task management, Linear integration         |
| **Communication Service** | `collabute-communication-service`   | Notifications, Slack integration            |
| **Desktop App**           | `collabute-desktop`                 | macOS Electron app for recording (THIS APP) |

## Architecture

```
src/
├── main/           # Electron main process
│   ├── services/   # Audio capture, notifications, integrations
│   ├── ipc/        # IPC handlers
│   └── index.ts    # Main entry point
├── preload/        # Preload scripts (bridge to renderer)
├── renderer/       # React UI
│   ├── components/ # React components
│   └── App.tsx     # Main React app
└── shared/         # Shared types between main/renderer
```

## Communication with Backend

- **HTTP API**: Via gateway (`collabute-gateway`) for REST endpoints
- **WebSocket**: Direct to meeting-service for real-time events
- **Deep Links**: `collabute://` protocol for OAuth callbacks

## Database / migrations

This app does not own database schema. All PostgreSQL migrations are generated in **`collabute-gateway`** and applied **automatically** on gateway Railway deploy (`preDeployCommand` → `bun run migrate:deploy`).

Agents: do not add migration steps to desktop PRs or tell users to run manual SQL/`migrate:prod`. See `collabute-gateway/AGENTS.md`.

## Tech Stack

- **Framework**: Electron + React
- **Build**: electron-vite
- **Audio**: macOS native audio capture
- **Package Manager**: bun

## Common Commands

```bash
bun install          # Install dependencies
bun run dev          # Start development (with hot reload)
bun run build        # Build for production
bun run build:mac    # Build macOS app
```

## Key Features

- System + microphone audio capture
- Real-time transcription display
- Meeting recording controls
- Calendar integration (Google Calendar)
- Native macOS notifications
- Settings panel (profile, integrations)
