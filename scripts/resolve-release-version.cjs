#!/usr/bin/env node

const bump = process.argv[2];
const environment = process.argv[3] ?? "production";
const pkg = require("../package.json");

function parseVersion(value) {
  const match = String(value ?? "")
    .trim()
    .match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return match.slice(1).map(Number);
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function formatVersion(version) {
  return version.join(".");
}

function bumpVersion(version, bumpType) {
  const [major, minor, patch] = version;
  if (bumpType === "skip") return version;
  if (bumpType === "major") return [major + 1, 0, 0];
  if (bumpType === "minor") return [major, minor + 1, 0];
  if (bumpType === "patch") return [major, minor, patch + 1];
  throw new Error(`Invalid version bump: ${bumpType}`);
}

function normalizeBaseUrl(value) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/latest(?:-mac)?\.yml$/i, "").replace(/\/+$/, "");
}

function resolveReleaseBaseUrl() {
  const explicitBase = normalizeBaseUrl(process.env.COLLABUTE_UPDATE_BASE_URL);
  if (explicitBase) return `${explicitBase}/${environment}`;

  const directUrl = normalizeBaseUrl(process.env.COLLABUTE_UPDATE_URL);
  if (!directUrl) return null;
  if (/(\/dev|\/uat|\/production)$/i.test(directUrl)) return directUrl;
  return `${directUrl}/${environment}`;
}

async function fetchManifestVersion(baseUrl, fileName) {
  if (!baseUrl) return null;

  try {
    const response = await fetch(
      `${baseUrl}/${fileName}?release-check=${Date.now()}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const manifest = await response.text();
    const match = manifest.match(/^version:\s*['"]?([^'"\n]+)['"]?\s*$/m);
    return parseVersion(match?.[1]);
  } catch (error) {
    console.error(`Could not read ${fileName}: ${error.message}`);
    return null;
  }
}

async function main() {
  const packageVersion = parseVersion(pkg.version);
  if (!packageVersion) {
    throw new Error(`Invalid package.json version: ${pkg.version}`);
  }

  const releaseBaseUrl = resolveReleaseBaseUrl();
  const publishedVersions = (
    await Promise.all([
      fetchManifestVersion(releaseBaseUrl, "latest-mac.yml"),
      fetchManifestVersion(releaseBaseUrl, "latest.yml"),
    ])
  ).filter(Boolean);

  const baseVersion = [packageVersion, ...publishedVersions].reduce(
    (latest, version) =>
      compareVersions(version, latest) > 0 ? version : latest,
  );

  console.error(`Package version: ${formatVersion(packageVersion)}`);
  if (publishedVersions.length > 0) {
    console.error(
      `Published versions: ${publishedVersions.map(formatVersion).join(", ")}`,
    );
  }
  console.error(`Release base version: ${formatVersion(baseVersion)}`);
  console.log(formatVersion(bumpVersion(baseVersion, bump)));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
