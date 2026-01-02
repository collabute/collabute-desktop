# WebSocket Connection Guide

This document describes how the desktop app connects to the meeting service via WebSocket for real-time audio streaming and transcription.

## Architecture Overview

```
Desktop App
    |
    |-- REST API --> Gateway (https://api.your-domain.com)
    |                   |
    |                   +--> Meeting Service (internal)
    |
    |-- WebSocket --> Meeting Service (wss://ws.your-domain.com)
                          |
                          +--> Validates token with Gateway
```

The desktop app connects directly to the meeting service for WebSocket (bypassing the gateway) because Socket.IO doesn't proxy well through standard HTTP proxies. Authentication is still secure because the meeting service validates tokens with the gateway.

## Configuration

### Environment Variables

```bash
# Gateway URL for REST API calls (login, meeting CRUD)
COLLABUTE_API_URL=https://api.your-domain.com

# Meeting service URL for WebSocket connections
COLLABUTE_WS_URL=wss://ws.your-domain.com
```

### Development Defaults

```bash
COLLABUTE_API_URL=http://localhost:8080
COLLABUTE_WS_URL=http://localhost:3001
```

## Authentication Flow

1. **User Login**: Desktop opens browser to `${COLLABUTE_API_URL}/api/auth/desktop/login`
2. **OAuth Flow**: User authenticates via WorkOS
3. **Callback**: Gateway redirects to `collabute://auth/callback?token=...&user=...`
4. **Token Storage**: Desktop stores the access token securely

## WebSocket Connection Flow

```typescript
// 1. Connect to WebSocket with token in auth
const socket = io(`${COLLABUTE_WS_URL}/ws`, {
  transports: ["websocket", "polling"],
  auth: { token: accessToken },
});

// 2. On connect, join the meeting room
socket.on("connect", () => {
  socket.emit("meeting:join", { meetingId });
});

// 3. Wait for confirmation
socket.on("meeting:joined", ({ meetingId }) => {
  console.log("Joined meeting:", meetingId);
});

// 4. Start sending audio chunks
socket.emit("audio:chunk", {
  meetingId,
  sequenceNumber: 0,
  source: "microphone",
  timestamp: Date.now(),
  duration: 0.1,
  sampleRate: 16000,
  channels: 1,
  samples: 1600,
  data: base64AudioData,
});

// 5. Receive transcriptions
socket.on("transcript:realtime", (segment) => {
  console.log(`[${segment.speaker}]: ${segment.text}`);
});
```

## Events Reference

### Sending Events

| Event           | Payload                 | Description                                 |
| --------------- | ----------------------- | ------------------------------------------- |
| `meeting:join`  | `{ meetingId: string }` | Join a meeting room to receive updates      |
| `meeting:leave` | `{ meetingId: string }` | Leave a meeting room                        |
| `audio:chunk`   | See below               | Send audio data for real-time transcription |
| `audio:end`     | `{ meetingId: string }` | Signal end of audio stream                  |

### Audio Chunk Payload

```typescript
interface AudioChunkPayload {
  meetingId: string;
  sequenceNumber: number; // 0, 1, 2, ...
  source: "microphone" | "system";
  timestamp: number; // Date.now()
  duration: number; // chunk duration in seconds
  sampleRate: number; // 16000
  channels: number; // 1
  samples: number; // number of samples
  data: string; // base64 encoded Float32Array
}
```

### Receiving Events

| Event                 | Payload                 | Description                     |
| --------------------- | ----------------------- | ------------------------------- |
| `meeting:joined`      | `{ meetingId: string }` | Confirmation of successful join |
| `transcript:realtime` | See below               | Real-time transcription segment |
| `error`               | `{ message: string }`   | Error notification              |

### Transcript Payload

```typescript
interface TranscriptSegment {
  id: string;
  meetingId: string;
  text: string;
  speaker: "me" | "them" | "unknown";
  startTime: number;
  endTime: number;
  confidence: number;
  isFinal: boolean;
  source: "microphone" | "system";
}
```

## Error Handling

### Connection Errors

```typescript
socket.on("connect_error", (error) => {
  console.error("Connection failed:", error.message);
  // Possible causes:
  // - Invalid token
  // - Meeting service unreachable
  // - Network issues
});
```

### Authentication Errors

If the token is invalid or expired, the server will:

1. Not authenticate the socket
2. Reject `meeting:join` with `{ success: false, error: "Not authenticated" }`

### Reconnection

Socket.IO handles reconnection automatically. After reconnecting:

```typescript
socket.io.on("reconnect", () => {
  // Rejoin the meeting room
  socket.emit("meeting:join", { meetingId });
});
```

## Recording Service Integration

The `RecordingService` manages the complete flow:

```typescript
// Start recording
const result = await recordingService.start({
  title: "My Meeting",
  serverUrl: process.env.COLLABUTE_API_URL,
  token: authService.getTokens()?.accessToken,
  enableStreaming: true,
});

// Audio chunks are automatically streamed to the server
// Transcriptions are broadcast via IPC to renderer

// Stop recording
await recordingService.stop();
```

## Debugging

### Enable Verbose Logging

The `AudioStreamClient` logs connection events:

```
[AudioStreamClient] Connecting to: http://localhost:3001/ws
[AudioStreamClient] Joined meeting: abc123
[AudioStreamClient] Sending chunk: { meetingId, source, sequenceNumber, ... }
```

### Common Issues

1. **"Connection timeout"**: Check if `COLLABUTE_WS_URL` is correct and reachable
2. **"Not authenticated"**: Token may be expired, trigger re-login
3. **No transcriptions**: Check if Deepgram is configured on the server
4. **Chunks dropped**: Check "Stream not connected, dropping chunk" logs

## Related Files

- `src/main/services/websocket/audio-stream-client.ts` - WebSocket client
- `src/main/services/recording.ts` - Recording service orchestration
- `src/main/services/auth.ts` - Authentication handling
- `src/shared/types/index.ts` - Event types and payloads
