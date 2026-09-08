# Task detail review

The task detail redesign follows desktop commit `dc3cf23`, which was pushed to `origin/develop` before this work began. The redesign is a separate local change.

## Implementation

- A content-first workspace with a 640px maximum reading column and compact properties on the right above 860px of available task space.
- Below that width, properties appear above the description in two columns (one below 480px).
- A wrapping, automatically sized title editor; quiet property controls; labeled toolbar actions; lighter checklist presentation.
- Initial loading skeletons, persistent validation and retry feedback, and a save status.
- Autosave watches draft changes rather than every render. An earlier save response cannot replace newer edits.
- Invalid assignee-avatar fallback URLs use the existing safe URL normalization.

## Verification

60 targeted tests pass. Changed-file ESLint and the renderer build pass. The full typecheck still has existing errors in `assistant-generation.tsx`; the former task-detail nullability error is fixed.

Browser checks used the actual TaskDetail component with mocked IPC in this directory. The surrounding navigation is a fixture, not the complete app. Verified:

- 1280×800 and 800×600 layouts, both themes, no horizontal overflow, and long titles without clipping.
- Status and title changes reach the update API mock.
- Failed saves preserve edits and display a persistent Retry action. Retry succeeds when the mock recovers.
- A held first save followed by a newer edit preserves the newer text and persists both updates in order.
- Whitespace-only titles show persistent validation.
- Checklist changes persist, and description edits retain checklist entries.
- Initial loading does not show an error; failed loads offer Retry.
- Reduced-motion loading placeholders do not animate continuously.
- The final fresh normal-load session reported no browser errors. The fault-injection session also exercised intentional request failures.

Native Electron/provider integration behavior has not been revalidated end to end in this UI pass.

## Preview

- [Dark](dark.png)
- [Light](light.png)
- [Compact](compact.png)
- [Loading](loading.png)

Serve the repository with the existing Vite renderer configuration, then open `/test-results/task-detail/index.html`. Add `?checklist=1`, `?state=loading`, `?state=error`, or `?state=save-error` for the corresponding fixture. `window.failSave = false` allows retrying a simulated failed save.
