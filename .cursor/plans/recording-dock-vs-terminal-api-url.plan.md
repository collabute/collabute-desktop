---
name: ""
overview: ""
todos: []
isProject: false
---

# Recording works from Terminal but not from Dock — updated plan

## Root cause (unchanged)

When the app is launched from the Dock/Applications, `process.env.COLLABUTE_API_URL` and `process.env.COLLABUTE_WS_URL` are undefined (no shell env), so the app falls back to localhost and recording fails if the backend is remote. When launched from Terminal with the same .app, env can be set in the shell, so it works.

## Your constraints

1. **Dev/env default from build script** — Use the URLs from [build-with-env.sh](build-with-env.sh) (dev/uat/production/local). You expected these to be persisted through the DMG build automatically.
2. **URLs are in the build script** — They are: dev, uat, production, local (see script for exact values).
3. **No Settings UI** — API/WS URL should be set in the background like other apps, not exposed in Settings.

## Current build-time injection

[vite.main.config.ts](vite.main.config.ts) already has:

```ts
define: {
  'process.env.COLLABUTE_API_URL': JSON.stringify(process.env.COLLABUTE_API_URL),
  'process.env.COLLABUTE_WS_URL': JSON.stringify(process.env.COLLABUTE_WS_URL),
},
```

So when you run `./build-with-env.sh <env>`, the script exports those vars and runs `bun run make`. In theory the main process bundle should get the URL strings baked in. If the DMG still uses localhost when opened from Dock, possible causes are:

- The Forge/Vite build step might not see the same env (e.g. subprocess not inheriting).
- The build was sometimes run without the script (`bun run make` directly), so the define saw `undefined`.

## Recommended changes

### 1. Ensure build script env is used by the bundler

- **Option A (verify first):** Build with the script and inspect the main bundle (e.g. in `out/.../resources/app/.vite/build/` or equivalent) for the actual URL string (e.g. `https://api.collabute.com`). If it’s there, then the pipeline is correct and the issue may be that some builds were done without the script; fix is to always use `./build-with-env.sh <env>` for DMG builds.
- **Option B (if env is missing in bundle):** Have the build script pass the URLs explicitly into the make step so the bundler always sees them, e.g.:
  ```bash
  COLLABUTE_API_URL="$COLLABUTE_API_URL" COLLABUTE_WS_URL="$COLLABUTE_WS_URL" bun run make
  ```
  (redundant if the shell already exports them, but makes dependency explicit). Or ensure Electron Forge / Vite is invoked in a process that has those env vars set (no extra subprocess that drops env).

### 2. Runtime fallback (background, no Settings UI)

When the baked-in value is `undefined` at runtime (e.g. old DMG or build without script):

- **Persist base URL on first successful use** (e.g. after login deep link or after a successful session/API call). Store in existing [StorageService](src/main/services/storage.ts) or a small key in the same store (e.g. `api_base_url` / `ws_base_url`).
- **Resolve order:** `process.env.COLLABUTE_*` (baked or from shell) → stored value → default `http://localhost:8080` / `http://localhost:3001` for local dev.
- Use this resolved URL everywhere today that uses `process.env.COLLABUTE_API_URL` / `COLLABUTE_WS_URL` (main process only; no change to renderer if it doesn’t read these).
- No new Settings field; everything is in the background.

### 3. No Backend URL in Settings

As requested: do not add a user-facing “Backend URL” or “API URL” setting.

## Summary

| Item     | Action                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Build    | Use [build-with-env.sh](build-with-env.sh) URLs; verify main bundle actually contains them when building with the script; fix pipeline if env is lost. |
| Runtime  | If baked-in URL is undefined, use stored URL (set on first successful auth/API use). No Settings UI.                                                   |
| Defaults | Keep dev default from build script (local = localhost); production/uat/dev from script.                                                                |

## Unresolved (optional)

- Do you want a single “production” default fallback when both baked-in and stored are missing (e.g. `https://api.collabute.com`) so that any DMG built without the script still points at production? Or keep localhost as the only fallback?
