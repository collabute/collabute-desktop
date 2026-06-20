const { execFileSync } = require("node:child_process");

let trustedSigningModuleReady = false;
const signedFiles = new Set();

function escapePowerShellSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

function resolveAzureSignConfig() {
  const endpoint = process.env.AZURE_ARTIFACT_SIGNING_ENDPOINT?.trim();
  const codeSigningAccountName =
    process.env.AZURE_ARTIFACT_SIGNING_ACCOUNT_NAME?.trim();
  const certificateProfileName =
    process.env.AZURE_ARTIFACT_SIGNING_CERT_PROFILE_NAME?.trim();

  if (!endpoint || !codeSigningAccountName || !certificateProfileName) {
    return null;
  }

  return {
    endpoint,
    codeSigningAccountName,
    certificateProfileName,
    timestampRfc3161:
      process.env.AZURE_ARTIFACT_SIGNING_TIMESTAMP_URL?.trim() ||
      "http://timestamp.acs.microsoft.com",
    fileDigest: process.env.AZURE_ARTIFACT_SIGNING_FILE_DIGEST?.trim() || "SHA256",
    timestampDigest:
      process.env.AZURE_ARTIFACT_SIGNING_TIMESTAMP_DIGEST?.trim() || "SHA256",
  };
}

function runPowerShell(command) {
  execFileSync(
    "powershell",
    ["-NoProfile", "-NonInteractive", "-Command", command],
    { stdio: "inherit" }
  );
}

function ensureTrustedSigningModule() {
  if (trustedSigningModuleReady) {
    return;
  }

  runPowerShell(
    [
      "$ErrorActionPreference = 'Stop'",
      "if (-not (Get-PackageProvider -Name NuGet -ErrorAction SilentlyContinue)) {",
      "  Install-PackageProvider -Name NuGet -MinimumVersion 2.8.5.201 -Force -Scope CurrentUser",
      "}",
      "if (-not (Get-Module -ListAvailable -Name TrustedSigning)) {",
      "  Install-Module -Name TrustedSigning -MinimumVersion 0.5.0 -Force -Repository PSGallery -Scope CurrentUser",
      "}",
    ].join("; ")
  );

  trustedSigningModuleReady = true;
}

function buildInvokeTrustedSigningCommand(config, filePath) {
  const params = [
    ["-Endpoint", `'${escapePowerShellSingleQuoted(config.endpoint)}'`],
    [
      "-CertificateProfileName",
      `'${escapePowerShellSingleQuoted(config.certificateProfileName)}'`,
    ],
    [
      "-CodeSigningAccountName",
      `'${escapePowerShellSingleQuoted(config.codeSigningAccountName)}'`,
    ],
    [
      "-TimestampRfc3161",
      `'${escapePowerShellSingleQuoted(config.timestampRfc3161)}'`,
    ],
    ["-TimestampDigest", `'${escapePowerShellSingleQuoted(config.timestampDigest)}'`],
    ["-FileDigest", `'${escapePowerShellSingleQuoted(config.fileDigest)}'`],
    ["-Files", `'${escapePowerShellSingleQuoted(filePath)}'`],
  ];

  return params.map(([flag, value]) => `${flag} ${value}`).join(" ");
}

/**
 * electron-builder custom Windows sign hook.
 * Signs during packaging via Azure Trusted Signing (OIDC-compatible after azure/login).
 *
 * @param {import('app-builder-lib/out/codeSign/windowsCodeSign').WindowsSignOptions & { hash?: string, isNest?: boolean }} configuration
 */
module.exports = async function signWithAzureTrustedSigning(configuration) {
  const azureConfig = resolveAzureSignConfig();
  if (!azureConfig) {
    console.log(
      "[windows-azure-trusted-sign] Azure signing env not configured; skipping"
    );
    return;
  }

  const filePath = configuration.path;
  if (!filePath) {
    throw new Error("[windows-azure-trusted-sign] Missing file path to sign");
  }

  if (signedFiles.has(filePath)) {
    return;
  }

  ensureTrustedSigningModule();

  const invokeCommand = buildInvokeTrustedSigningCommand(azureConfig, filePath);
  console.log(`[windows-azure-trusted-sign] Signing ${filePath}`);
  runPowerShell(`Invoke-TrustedSigning ${invokeCommand}`);
  signedFiles.add(filePath);
};
