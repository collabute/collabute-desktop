# Desktop Release Runbook

This is the step-by-step guide for building, uploading, and verifying Collabute
Desktop releases for both macOS and Windows.

## Current release policy

- **GitHub CI is production-only**.
- **Local builds** are used for `dev`, `uat`, and `local`.
- A merged PR into `master` triggers the `Desktop Release` workflow
  automatically.
- Auto-releases always use the **production** environment.
- The PR must contain **exactly one** release label before merge:
  - `release:major`
  - `release:minor`
  - `release:patch`
  - `release:skip`
- Manual GitHub runs are still supported for **production** only and ask only
  for the version bump.

If you only need the short version:

### Automatic production release

1. Open your PR.
2. Add exactly one label: `release:major`, `release:minor`, `release:patch`, or
   `release:skip`.
3. Merge the PR into `master`.
4. GitHub Actions automatically builds macOS and Windows production releases.
5. Windows artifacts are signed by Azure Artifact Signing.
6. The workflow uploads and verifies the production manifests.

### Manual production release

1. Make sure the production release secrets exist.
2. Run the `Desktop Release` GitHub Actions workflow.
3. Choose `skip`, `patch`, `minor`, or `major`.
4. Wait for `prepare-release`, `build-macos`, `build-windows`, and
   `verify-release` to finish.
5. Confirm the new files exist under
   `{COLLABUTE_UPDATE_BASE_URL}/production/`.

## Exact Commands

These are the commands developers actually run.

### Build command

Command format:

```bash
./build-with-env.sh <environment> <version_bump>
```

Valid environments:

- `dev`
- `uat`
- `production`
- `local`

Valid version bump values:

- `skip`
- `patch`
- `minor`
- `major`

Examples:

```bash
./build-with-env.sh dev skip
./build-with-env.sh dev patch
./build-with-env.sh uat patch
./build-with-env.sh production minor
RELEASE_VERSION=2026.11.2 ./build-with-env.sh production skip
```

### Upload command

Command format:

```bash
bun run upload-release <environment>
```

Examples:

```bash
bun run upload-release dev
bun run upload-release uat
bun run upload-release production
```

### Verify command

Verify both platforms:

```bash
bun run verify-release <environment>
```

Verify only macOS:

```bash
bun run verify-release <environment> mac
```

Verify only Windows:

```bash
bun run verify-release <environment> win
```

Examples:

```bash
bun run verify-release dev
bun run verify-release dev mac
bun run verify-release dev win
```

## What This Release System Produces

For every environment, the release system publishes both platforms into the same
URL namespace:

```text
{COLLABUTE_UPDATE_BASE_URL}/dev/
{COLLABUTE_UPDATE_BASE_URL}/uat/
{COLLABUTE_UPDATE_BASE_URL}/production/
```

Inside each environment folder:

- macOS uses `latest-mac.yml`, a `.dmg`, a `.zip`, and blockmaps
- Windows uses `latest.yml`, an NSIS `.exe`, and blockmaps

The desktop app uses `electron-updater` on both platforms. It points to the
environment base URL and then automatically requests:

- `latest-mac.yml` on macOS
- `latest.yml` on Windows

## Files You Need To Know

These are the only files most developers need to care about:

- `build-with-env.sh`
  - Main build entrypoint for both macOS and Windows
  - Command: `./build-with-env.sh <environment> <version_bump>`
- `electron-builder.config.cjs`
  - Release packaging config
- `scripts/stage-release.ts`
  - Copies finished artifacts into `out/make/{environment}`
- `scripts/upload-release.ts`
  - Uploads staged artifacts to Blob storage
- `scripts/verify-release.ts`
  - Verifies the published manifests and primary artifacts
- `.github/workflows/release.yml`
  - CI workflow that runs the whole release process

## Before You Start

### Step 1: Install prerequisites

You need:

- Bun
- The repo checked out locally
- Access to the signing secrets if you are doing signed builds
- A shell that can run `build-with-env.sh`

Platform notes:

- macOS releases must be built on macOS
- Windows releases must be built on Windows
- On Windows, run the shell script from Git Bash or another Bash-compatible
  shell

### Step 2: Understand the environments

The build script supports these environments:

- `dev`
- `uat`
- `production`
- `local`

Use `dev`, `uat`, or `production` for real releases.

Use `local` only for local testing against local services. `local` is not a
real hosted release environment.

### Step 3: Set release environment variables

For local release work, create a `.env.release` file in the repo root.

Minimum example:

```bash
COLLABUTE_UPDATE_BASE_URL=https://your-public-blob-base-url
BLOB_READ_WRITE_TOKEN=your-vercel-blob-token
VITE_POSTHOG_API_KEY=your-posthog-key
VITE_POSTHOG_HOST=https://us.i.posthog.com
```

For signed macOS releases, also set:

```bash
MAC_CSC_LINK=base64-or-file-reference-to-mac-certificate
MAC_CSC_KEY_PASSWORD=certificate-password
APPLE_ID=your-apple-id
APPLE_APP_SPECIFIC_PASSWORD=your-app-specific-password
APPLE_TEAM_ID=your-apple-team-id
```

For signed Windows releases, also set:

```bash
WIN_CSC_LINK=base64-or-file-reference-to-windows-certificate
WIN_CSC_KEY_PASSWORD=certificate-password
```

### Step 4: Know the GitHub secrets used by CI

The GitHub Actions workflow expects these secrets:

| Secret | Used by | Purpose |
| --- | --- | --- |
| `COLLABUTE_UPDATE_BASE_URL` | macOS, Windows, verify | Base public URL for hosted updater files |
| `BLOB_READ_WRITE_TOKEN` | macOS, Windows | Upload token for Vercel Blob |
| `VITE_POSTHOG_API_KEY` | macOS, Windows | Analytics config |
| `VITE_POSTHOG_HOST` | macOS, Windows | Analytics host |
| `MAC_CSC_LINK` | macOS | macOS signing certificate |
| `MAC_CSC_KEY_PASSWORD` | macOS | macOS signing password |
| `APPLE_ID` | macOS | Apple notarization login |
| `APPLE_APP_SPECIFIC_PASSWORD` | macOS | Apple notarization password |
| `APPLE_TEAM_ID` | macOS | Apple team identifier |
| `AZURE_CLIENT_ID` | Windows | Azure OIDC application client ID |
| `AZURE_TENANT_ID` | Windows | Azure tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Windows | Azure subscription ID |

The Windows CI job also expects these repository variables:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `AZURE_ARTIFACT_SIGNING_ENDPOINT` | Windows | Azure Artifact Signing regional endpoint |
| `AZURE_ARTIFACT_SIGNING_ACCOUNT_NAME` | Windows | Azure Artifact Signing account name |
| `AZURE_ARTIFACT_SIGNING_CERT_PROFILE_NAME` | Windows | Azure Artifact Signing certificate profile |

## Local Release: macOS

Use this flow if you want to build and optionally publish a macOS release from
your machine.

### Step 1: Open the repo root

```bash
cd /path/to/collabute-desktop
```

### Step 2: Choose a version strategy

Run one of these exact commands.

If you want the script to bump the version automatically:

```bash
./build-with-env.sh dev patch
```

If you want to keep the current version:

```bash
./build-with-env.sh dev skip
```

If you want to force an exact version:

```bash
RELEASE_VERSION=2026.11.2 ./build-with-env.sh dev skip
```

### Step 3: Wait for the build to finish

The script does all of this for you:

1. Loads `.env.release` if it exists
2. Sets the correct backend URLs for the chosen environment
3. Builds the Electron app bundles into `app-build/`
4. Builds the native macOS audio binary
5. Packages the release with `electron-builder`
6. Stages the release files into `out/make/{environment}`

### Step 4: Check the staged files

After a successful macOS build, check:

```bash
ls -la out/make/dev
```

You should see the macOS subset of files, for example:

- `latest-mac.yml`
- `Collabute-macOS-arm64-<version>-Dev.dmg`
- `Collabute-macOS-arm64-<version>-Dev.zip`
- blockmap files

### Step 5: Upload the staged files

```bash
bun run upload-release dev
```

The uploader sends immutable, versioned installer payloads first and updater
manifests last. Existing installer paths cannot be overwritten. This prevents
clients from receiving cached bytes that do not match the manifest checksum.

### Step 6: Verify the published macOS release

```bash
bun run verify-release dev mac
```

This checks:

1. `latest-mac.yml` exists
2. The manifest contains a primary artifact path
3. That primary artifact is downloadable

## Local Release: Windows

Use this flow if you want to build and optionally publish a Windows release
from a Windows machine.

### Step 1: Open Git Bash on Windows

The build entrypoint is a shell script, so use Git Bash or another
Bash-compatible shell.

### Step 2: Run the Windows build

Run one of these exact commands.

Automatic version bump:

```bash
./build-with-env.sh dev patch
```

No version bump:

```bash
./build-with-env.sh dev skip
```

Exact version:

```bash
RELEASE_VERSION=2026.11.2 ./build-with-env.sh dev skip
```

### Step 3: Check the staged files

After a successful Windows build, check:

```bash
ls -la out/make/dev
```

You should see the Windows subset of files, for example:

- `latest.yml`
- `Collabute-windows-x64-Setup.exe`
- `Collabute-windows-x64-Setup.exe.blockmap`

### Step 4: Upload the staged files

```bash
bun run upload-release dev
```

### Step 5: Verify the published Windows release

```bash
bun run verify-release dev win
```

This checks:

1. `latest.yml` exists
2. The manifest contains a primary artifact path
3. That primary artifact is downloadable

## CI Release: Exact Step-by-Step

Use this flow when you want GitHub Actions to build both platforms.

### Step 1: Confirm the required GitHub secrets exist

See the secrets table above. If a required signing secret is missing, that
platform job will fail.

### Step 2: Open the workflow

Go to:

1. GitHub
2. Actions
3. `Desktop Release`
4. `Run workflow`

### Step 3: Choose the inputs

The workflow asks for:

- `environment`
  - choose `dev`, `uat`, or `production`
- `version_bump`
  - choose `skip`, `patch`, `minor`, or `major`

### Step 4: Understand what each CI job does

`prepare-release`

1. Reads the current version from `package.json`
2. Computes the final version once
3. Exposes that exact version as `RELEASE_VERSION`

`build-macos`

1. Checks out the repo
2. Installs Bun
3. Runs `./build-with-env.sh "${{ inputs.environment }}" skip`
4. Builds and stages the macOS release
5. Uploads the staged files to Blob storage

`build-windows`

1. Checks out the repo
2. Installs Bun
3. Runs `./build-with-env.sh "${{ inputs.environment }}" skip`
4. Builds and stages the Windows release
5. Uploads the staged files to Blob storage

`verify-release`

1. Fetches the published manifests from the environment URL
2. Verifies `latest-mac.yml`
3. Verifies `latest.yml`
4. Verifies the main artifact referenced by each manifest

### Step 5: Confirm success

The workflow is successful only when all of these are true:

1. `prepare-release` succeeds
2. `build-macos` succeeds
3. `build-windows` succeeds
4. `verify-release` succeeds

### Step 6: Confirm the published files

At the end, the environment URL should contain both platforms under the same
folder:

```text
{COLLABUTE_UPDATE_BASE_URL}/dev/
{COLLABUTE_UPDATE_BASE_URL}/uat/
{COLLABUTE_UPDATE_BASE_URL}/production/
```

## What `build-with-env.sh` Actually Does

This is the exact behavior of the build entrypoint:

Command format:

```bash
./build-with-env.sh <environment> <version_bump>
```

Example:

```bash
./build-with-env.sh dev patch
```

1. Detects whether it is running on macOS or Windows
2. Loads `.env.release` if present
3. Resolves the selected environment
4. Sets:
   - `COLLABUTE_API_URL`
   - `COLLABUTE_WS_URL`
   - `COLLABUTE_RELEASE_ENV`
   - `COLLABUTE_UPDATE_BASE_URL`
   - `COLLABUTE_UPDATE_URL`
5. Sets production build variables for Vite
6. Applies either:
   - a computed version bump
   - or the exact `RELEASE_VERSION`
7. Runs `bun install --frozen-lockfile`
8. Builds the production Electron bundles into `app-build/`
9. Runs platform packaging:
   - macOS: native audio build + `electron-builder --mac`
   - Windows: `electron-builder --win`
10. Stages release files into `out/make/{environment}`

## Folder Guide

Use this section when you need to know where files go.

| Folder | Purpose |
| --- | --- |
| `app-build/` | Production Electron app bundle used for packaging |
| `out/release/` | Raw output from `electron-builder` |
| `out/make/{environment}/` | Clean staged release folder used for upload |

## Expected Files By Platform

### macOS

Expected staged files:

- `latest-mac.yml`
- `Collabute-macOS-<arch>-<version>-<environment>.dmg`
- `Collabute-macOS-<arch>-<version>-<environment>.zip`
- corresponding `.blockmap` files

### Windows

Expected staged files:

- `latest.yml`
- `Collabute-windows-<arch>-Setup.exe`
- corresponding `.blockmap` files

## How Auto-Update Works

This is the full update path from build to app runtime:

1. `build-with-env.sh` sets the release environment and update base URL
2. `electron-builder` generates the updater manifest for the current platform
3. `scripts/stage-release.ts` copies the platform output into
   `out/make/{environment}`
4. `scripts/upload-release.ts` uploads the staged files to
   `{COLLABUTE_UPDATE_BASE_URL}/{environment}/`
5. The app starts and resolves its update base URL
6. `electron-updater` requests:
   - `latest-mac.yml` on macOS
   - `latest.yml` on Windows
7. The updater downloads the installer referenced by that manifest

## Troubleshooting

### Problem: `latest-mac.yml` or `latest.yml` is missing

Check these in order:

1. Did `./build-with-env.sh` finish successfully?
2. Did `electron-builder` run for the correct platform?
3. Did `scripts/stage-release.ts` populate `out/make/{environment}`?

### Problem: Upload completed but the app does not detect an update

Check these in order:

1. Is `COLLABUTE_UPDATE_BASE_URL` correct?
2. Is the app built for the same environment you uploaded to?
3. Does the hosted folder contain the expected manifest name?
4. Does `bun run verify-release <environment>` pass?

### Problem: macOS signing or notarization fails

Check these in order:

1. `MAC_CSC_LINK`
2. `MAC_CSC_KEY_PASSWORD`
3. `APPLE_ID`
4. `APPLE_APP_SPECIFIC_PASSWORD`
5. `APPLE_TEAM_ID`

### Problem: Windows signing fails

Check these in order:

1. `AZURE_CLIENT_ID`
2. `AZURE_TENANT_ID`
3. `AZURE_SUBSCRIPTION_ID`
4. `AZURE_ARTIFACT_SIGNING_ENDPOINT`
5. `AZURE_ARTIFACT_SIGNING_ACCOUNT_NAME`
6. `AZURE_ARTIFACT_SIGNING_CERT_PROFILE_NAME`

### Problem: Windows local build fails before packaging starts

Check these in order:

1. Are you on Windows?
2. Are you running from Git Bash or another Bash-compatible shell?
3. Did `bun install --frozen-lockfile` succeed?

## Daily Use Cheat Sheet

Build a macOS release without bumping the version:

```bash
./build-with-env.sh dev skip
```

Build a release and bump the patch version:

```bash
./build-with-env.sh dev patch
```

Build a release for an exact version:

```bash
RELEASE_VERSION=2026.11.2 ./build-with-env.sh dev skip
```

Upload a staged release:

```bash
bun run upload-release dev
```

Verify the published release:

```bash
bun run verify-release dev
```

## Release Collabute Dev for testers (macOS)

Use this when testers need **Collabute Dev** installed **alongside** production
**Collabute** on the same Mac.

### Prerequisites

1. `.env.release` in the repo root with:
   - `BLOB_READ_WRITE_TOKEN`
   - `COLLABUTE_UPDATE_BASE_URL`
   - `MAC_CSC_LINK`
   - `MAC_CSC_KEY_PASSWORD` (or `MAC_CSC_PASSWORD`)
   - `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`
2. Apple Developer App ID registered: `com.collabute.desktop.dev`
   (no capability checkboxes required)
3. Deploy **collabute-gateway** with `desktop-dev` OAuth support before testers
   sign in to Collabute Dev (callbacks use `collabute-dev://`)

### One-command release

From the repo root on macOS:

```bash
bun run release:dev:mac
```

This always creates the next patch version. Use an explicit larger bump when
needed:

```bash
bun run release:dev:mac:minor
bun run release:dev:mac:major
```

This builds **Collabute Dev** (`com.collabute.desktop.dev`), signs and
notarizes the DMG, uploads to `{COLLABUTE_UPDATE_BASE_URL}/dev/`, verifies
`latest-mac.yml`, and prints the public DMG download URL.

### What testers get

| | Production | Collabute Dev |
| --- | --- | --- |
| App name | Collabute | Collabute Dev |
| Bundle ID | `com.collabute.desktop` | `com.collabute.desktop.dev` |
| API | `api.collabute.ai` | `api-dev.collabute.ai` |
| Updates | `/production/` | `/dev/` |
| Deep links | `collabute://` | `collabute-dev://` |

Both apps can run at the same time with separate data directories.
