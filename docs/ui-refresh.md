# Collabute UI refresh

Implemented locally on September 5, 2026. The visual direction is softer and warmer, with refinements inside the existing layouts. Scope also includes animation, keyboard shortcuts, copy, loading states, and responsive behavior. Navigation destinations and core workflows remain the same.

## Visual system

- Warm charcoal and ivory themes, quieter borders, and restrained blue accents.
- Shared typography, spacing, and component treatments for buttons, inputs, cards, tabs, menus, dialogs, empty states, and loading states.
- Role-based radii: 10px controls, 14px panels, and 18px dialogs.
- Theme tokens replace hardcoded light surfaces in the recording prompts and several fallback states.
- Token contrast checks cover primary and secondary text, status colors, input boundaries, and focus indicators in both themes. These checks do not establish accessibility compliance for every rendered screen or every opacity combination.

## Animation

Button feedback uses 120ms transitions. Pages and floating surfaces enter over 180ms; closing surfaces fade over 120ms. These transitions do not wait before enabling interaction. Loading placeholders breathe without implying measured progress. Reduced motion disables ongoing animation and the compact sidebar spring.

## Keyboard behavior

Use Command on macOS and Control on other platforms:

| Shortcut        | Action                        |
| --------------- | ----------------------------- |
| Mod + K         | Search meetings               |
| Mod + Shift + O | Start a new chat              |
| Mod + L         | Focus the visible message box |
| Mod + ,         | Open settings                 |
| Mod + [         | Go back                       |
| Mod + /         | Open shortcut help            |

Help is also available from the main header. Closing help restores the previous keyboard focus. Global shortcuts pause behind dialogs and menus, ignore repeated/composing key events, and leave Back alone while editing. Tab groups support arrow keys, Home, End, and wrapping, moving both focus and selection. Enter does not submit a chat message during IME composition.

## Responsive behavior

- Below 1024px window width, the existing sidebar uses its compact mode.
- Meeting columns respond to the content container, with additional columns at 600px and 800px. Filenames and meeting titles retain priority.
- Routine galleries use two columns at 480px content width and three at 720px.
- Dialogs and popovers are constrained to available viewport width and height; tabs can scroll horizontally.
- Documents retain their existing full-width detail view with Back on narrow windows.
- Native recording window dimensions remain unchanged.

## Loading and copy

Initial page loads use reserved skeleton rows with descriptive status text. Background errors do not replace cached Documents or Routines lists. Inbox failures show an error and Retry instead of looking empty. Search avoids showing an empty result while a request is pending or has failed. Connection copy describes a service interruption without claiming the device is offline.

Recording actions use “Not now” and “Keep recording” to clarify their existing effects. Failed recording starts preserve feedback and allow retry. Upload progress and processing semantics remain owned by the existing Documents implementation.

## Verification and review

- 78 targeted tests passed across seven files, including shortcut matching, theme contrast, and existing Documents, chat, meetings, and routine behavior.
- ESLint passed for all 38 TypeScript files changed in this UI pass.
- Renderer, main, and preload builds passed.
- The full TypeScript check still reports pre-existing errors in `assistant-generation.tsx` and `task-detail.tsx`.
- Browser checks at 1280×800 and 800×600 exercised actual Meetings, Documents, Routines, recording prompt, and shared UI components through mocked IPC. Checked compact layouts, document preview and availability controls, keyboard focus, shortcut overlay boundaries, loading and error states, reduced motion, and recording failure feedback. No uncaught browser errors were reported in the final verification session.

The browser fixture uses a simplified sidebar and a component gallery in place of Home. Its screenshots demonstrate visual components and representative feature views, not a complete authenticated Electron session. Native window focus, OS shortcut conflicts, recording hardware, and every authenticated settings/onboarding state still need a native app pass before release. This UI work has not been pushed or deployed.

Review artifacts:

- [Light shared components](../test-results/ui-refresh/after-light.png)
- [Dark shared components](../test-results/ui-refresh/after-dark.png)
- [Meetings, wide](../test-results/ui-refresh/meetings-wide.png)
- [Meetings, compact](../test-results/ui-refresh/meetings-compact.png)
- [Documents, wide](../test-results/ui-refresh/documents-wide.png)
- [Document preview, compact](../test-results/ui-refresh/documents-compact.png)
- [Keyboard shortcuts](../test-results/ui-refresh/shortcuts.png)
- [Recording prompts](../test-results/ui-refresh/recording-prompts.png)
- [Loading state](../test-results/ui-refresh/loading.png)

The local browser fixture is `test-results/ui-refresh/index.html` with `preview.tsx`. It uses `?state=loading` and `?state=error` for Meetings and Documents request states.
