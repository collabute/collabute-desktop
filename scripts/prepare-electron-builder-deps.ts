#!/usr/bin/env bun

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type PackageJson = {
  name?: string;
  dependencies?: Record<string, string>;
};

const rootDir = process.cwd();
const rootPackage = JSON.parse(
  readFileSync(join(rootDir, "package.json"), "utf8")
) as { overrides?: Record<string, string> };

const lodashEsOverride = rootPackage.overrides?.["lodash-es"];
if (!lodashEsOverride) {
  process.exit(0);
}

const packagesToNormalize = [
  "node_modules/chevrotain/package.json",
  "node_modules/@chevrotain/cst-dts-gen/package.json",
  "node_modules/@chevrotain/gast/package.json",
];

let changed = 0;

for (const relativePath of packagesToNormalize) {
  const packagePath = join(rootDir, relativePath);
  if (!existsSync(packagePath)) {
    continue;
  }

  const packageJson = JSON.parse(
    readFileSync(packagePath, "utf8")
  ) as PackageJson;
  const current = packageJson.dependencies?.["lodash-es"];

  if (!current || current === lodashEsOverride) {
    continue;
  }

  packageJson.dependencies = {
    ...packageJson.dependencies,
    "lodash-es": lodashEsOverride,
  };
  writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);
  console.log(
    `Normalized ${packageJson.name ?? relativePath} lodash-es ${current} -> ${lodashEsOverride}`
  );
  changed += 1;
}

if (changed === 0) {
  console.log("Electron Builder dependency metadata already normalized");
}
