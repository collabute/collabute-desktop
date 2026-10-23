# Flow in Chrome: design

**Date:** 2026-10-23
**Status:** Building

## Why

For a quick "send that email" or "do this on that site", Flow has to act where
the user is already signed in: their own Chrome. Today it can't:

- The built-in browser (2026-10-12 browser-agent design) has its own session,
  so the user has to sign in again inside Collabute.
- The cloud browser (M6) means signing in again on a remote computer. That's
  fine for long or parallel jobs, but nobody does it for a two-minute task.

Since Chrome 136, outside tools can't attach to the default Chrome profile over
the DevTools port. An extension is the supported way in.

## Shape

The Collabute Browser Companion (`collabute/collabute-browser-companion`)
becomes **Flow in Chrome**. Its Google Meet capture is removed (phase 4).

```
 Chrome (user's profile)                gateway                     meeting-service
 ─────────────────────────              ─────────────               ─────────────────────────────
 service worker  ── socket.io /ws ───►  WS proxy: Bearer cbc_… ──►  AppWebSocketGateway
   │  (device credential)               → installation → user         room browser-ext:<userId>
   │                                                                  presence in Redis
   ├─ browser:call  ◄────────────────────────────────────────────── ClientToolBridge.call(emit → room)
   ├─ runs the tool in a Flow tab                                     waits on BLPOP (unchanged)
   └─ browser:result ───────────────────────────────────────────────► bridge.acceptResult(userId, body)
```

- **Same tools, same contract.** `browserOpen/Snapshot/Read/Click/Fill/Scroll/
  WaitFor/WaitForUser/ListTabs` and the error codes from the 2026-10-12 spec.
  The model can't tell which executor ran a call; only the "where" changes.
- **Server-side transport.** The extension is its own client of the backend.
  Chat, voice turns and background jobs can all reach it, even when the desktop
  app is closed. Results go back over the same socket. The Redis
  claim-once/BLPOP hand-off in `ClientToolBridge` is unchanged.
- **Executor choice** (in `buildTools`):
  1. Flow in Chrome is online → browser tools run there (the user's logins).
  2. Otherwise, the desktop declared `clientCapabilities.browser` → the
     built-in browser.
  3. Otherwise there are no browser tools; the agent gets `browserSetup`
     (see Handoff), and jobs keep the cloud browser.
- **Presence.** The socket joins `browser-ext:<userId>`. While connected, it
  refreshes `browser-ext:online:<userId>` in Redis (60s TTL) every 20s.
  MV3 service workers stay alive while a WebSocket exchanges messages
  (Chrome 116+), and the socket.io ping every 20s does that.

## In Chrome

- **Flow tabs.** Agent tabs open in the background (`active: false`) in a
  collapsed tab group named "Flow" in the last focused window. Flow never takes
  focus or moves the mouse, except in the handoff below. `browserListTabs`
  lists Flow tabs plus the user's active tab, which is read-only unless the
  user hands it over.
- **Execution.** `chrome.scripting.executeScript` injects the snapshot and
  action script into the tab (isolated world). It's the same script as the
  desktop's `snapshot-script.ts`, bundled for the extension. Refs are
  `data-collabute-ref` attributes.
- **Policy, enforced in the extension and not by the model:** the same rules as
  the built-in browser.
  - Submit-like clicks return `SUBMIT_REQUIRES_USER`.
  - Password, payment and ID fields are never filled.
  - New origins are read-only until the user approves.
  - No `chrome://`, file, or private-network URLs.
- **Permissions:** `tabs`, `tabGroups`, `scripting`, `storage`, `alarms`, and
  host access to all sites, which is needed to inject into any page.
  `chrome.debugger` is not used, so there's no "being debugged" bar. Events
  are synthetic. Sites that ignore them (rare) fall back to asking the user.

## Handoff (the important part)

When Flow needs the user (sign in, captcha, 2FA, a submit only they may press):

1. **Bring the browser up.** `browserWaitForUser` focuses the Chrome window and
   the Flow tab (`windows.update({focused})`, `tabs.update({active})`). This is
   the only time Flow takes focus, because the user asked for this work.
2. **Say what's needed, in place.** An in-page Flow bar (shadow DOM, top of
   the page): "Sign in to Notion. I'll carry on once you're in.", with
   **I'm done** and **Stop**.
3. **Notch / voice.** The server also emits a `waiting_for_user` status, so the
   notch shows "Sign in to Notion in Chrome" with Done and Stop, and Flow says
   it once.
4. **Resume on its own.** For `sign_in`: once the tab leaves the sign-in page
   (same rules as the desktop: a path, query or `#/` change, plus 1.5s idle),
   the bar counts down 3s and the call returns `done`. **I'm done** resolves
   at once.

When Flow in Chrome isn't installed or paired, `browserSetup` returns a
`connect_prompt` with integration type `chrome_extension`:

- **Desktop, notch or chat card:** "Let Flow use your Chrome". Pressing it
  opens the Chrome Web Store page in Chrome. After install, the extension's
  welcome page pairs itself: the desktop creates a pairing code and hands it
  over through `collabute.ai`, which the extension already accepts messages
  from (`externally_connectable`). The desktop polls the status, then the
  agent retries the request.
- **No desktop (web, jobs):** the card links to the Store, and jobs keep using
  the cloud browser.

## Routing (agent prompt)

For anything on the web, in this order:

1. An integration (Gmail, Linear, Slack…).
2. The user's Chrome (Flow in Chrome) for quick tasks and sites they're
   signed in to.
3. The cloud browser for long or parallel jobs, or when Chrome is offline.
4. `browserSetup` / Connect sites when neither is set up.

If a site needs a login: in Chrome, call `browserWaitForUser` (handoff). In the
cloud browser, call `cloudBrowserNeedsSignIn` (Connect sites).

## Phases

1. **Transport + executor.**
   - Gateway: the WS proxy accepts companion credentials.
   - Meeting-service: socket events, presence, executor choice.
   - Extension: socket client and the read, open, click, scroll and list tools.
2. **Handoff.**
   - `browserWaitForUser` with focus, the in-page bar and auto-resume.
   - Notch status.
   - `browserSetup` and the `chrome_extension` connect prompt.
   - Desktop install and pair flow.
3. **Fill and voice/jobs.**
   - `browserFill` with an in-page review panel.
   - Voice turns and background jobs get the browser tools when Chrome is
     online.
4. **Ship.**
   - Remove the Meet capture code from the extension and gateway (endpoints,
     consent receipts after a migration window).
   - Store listing, privacy text, new permission review.
