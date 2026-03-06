# Windows Backend Next Phase

This note captures backend work needed after the desktop Windows v1 capture/permission rollout.

## 1. Ingestion Compatibility

- Confirm `/audio:chunk` ingestion accepts Windows-produced PCM float32 chunks (`sampleRate`, `channels`, `samples`) without schema changes.
- Validate that chunk metadata from Windows (`source: "system" | "microphone"`) is handled identically to macOS.
- Add explicit contract tests for mixed-source sessions where system and microphone chunks interleave.

## 2. Stream Robustness

- Harden WebSocket ingestion for variable chunk cadence and mild timestamp jitter seen on Windows devices.
- Add bounded tolerance for chunk duration variance so transcription does not fail on timing drift.
- Verify reconnection/resume behavior preserves source attribution and ordering guarantees.

## 3. Processing and Quality Parity

- Run transcription quality comparison (macOS vs Windows) on real meeting samples.
- Validate diarization/speaker heuristics when both system and microphone audio are present from Windows clients.
- Tune preprocessing thresholds if Windows noise-floor or gain characteristics reduce transcript accuracy.

## 4. Observability and Alerting

- Add platform-tagged metrics: chunk drop rate, ingest latency, transcription latency, and stream disconnect rate.
- Add platform-specific error counters for Windows capture ingest/parse failures.
- Create dashboards and alerts with initial thresholds for elevated Windows failure rates after rollout.

## 5. Rollout Controls

- Add backend feature flag targeting for Windows ingestion path if platform-specific safeguards are needed.
- Stage rollout by org cohort (internal -> pilot -> broader release).
- Define rollback criteria (error rate, failed transcription rate, or reconnect instability).
