#!/usr/bin/env bun

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const appPath = process.argv[2];
const runtimeRequire = createRequire(import.meta.url);

if (!appPath) {
  console.error("Usage: verify-packaged-os-bridge.ts <path-to-app>");
  process.exit(1);
}

const packageName = `os-bridge-darwin-${process.arch}`;
const packagePath = path.join(appPath, "Contents", "Resources", packageName);
const binaryPath = path.join(
  packagePath,
  `os-bridge.darwin-${process.arch}.node`
);

if (!existsSync(binaryPath)) {
  console.error(`Packaged notification bridge is missing: ${binaryPath}`);
  process.exit(1);
}

try {
  const bridge = runtimeRequire(packagePath) as {
    getNotificationPermissionStatus?: unknown;
    requestMacNotificationPermission?: unknown;
  };

  if (
    typeof bridge.getNotificationPermissionStatus !== "function" ||
    typeof bridge.requestMacNotificationPermission !== "function"
  ) {
    throw new Error("native package does not expose the notification APIs");
  }
} catch (error) {
  console.error(`Packaged notification bridge cannot load: ${packagePath}`);
  console.error(error);
  process.exit(1);
}

console.log(`Verified packaged notification bridge: ${binaryPath}`);
