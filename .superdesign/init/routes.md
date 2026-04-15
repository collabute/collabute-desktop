# Routes & Pages

The Vercel artifact cards are rendered inline within the AI chat interface, not on dedicated routes. They appear as embedded cards inside chat message bubbles when the AI assistant calls Vercel-related tools.

## Route Structure
- Chat view: `/chat/[conversationId]` — main AI conversation interface
- The cards appear within `ArtifactRenderer` which is embedded in chat messages
- No dedicated routes for Vercel tool call UI — it's always inline in chat

## Rendering Flow
1. `useChat` hook receives streaming tool call/result events
2. Creates `Artifact` objects with type, status, data
3. `ArtifactRenderer` dispatches to correct card component based on `artifact.type`
4. Vercel types (`vercel_deployment_status`, etc.) default to expanded via `isHighSignalOpsArtifact`
5. All wrapped in `CollapsibleToolCall` for expand/collapse