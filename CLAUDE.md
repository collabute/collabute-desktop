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

## gstack

Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.

Available skills: `/office-hours`, `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/design-consultation`, `/design-shotgun`, `/design-html`, `/review`, `/ship`, `/land-and-deploy`, `/canary`, `/benchmark`, `/browse`, `/connect-chrome`, `/qa`, `/qa-only`, `/design-review`, `/setup-browser-cookies`, `/setup-deploy`, `/retro`, `/investigate`, `/document-release`, `/codex`, `/cso`, `/autoplan`, `/plan-devex-review`, `/devex-review`, `/careful`, `/freeze`, `/guard`, `/unfreeze`, `/gstack-upgrade`, `/learn`.

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.
The skill has specialized workflows that produce better results than ad-hoc answers.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review
- Save progress, checkpoint, resume → invoke checkpoint
- Code quality, health check → invoke health
