/**
 * Whether Flow can control this Mac, for request bodies: the server offers
 * Flow's Mac tools only to a client that says so (`clientCapabilities.mac`).
 * The app sets the probe at startup (the notch helper runs); never on Windows.
 */
let probe: () => boolean = () => false;

export function setMacControlProbe(next: () => boolean): void {
  probe = next;
}

export function macControlAvailable(
  platform: NodeJS.Platform = process.platform
): boolean {
  if (platform !== "darwin") return false;
  try {
    return probe();
  } catch {
    return false;
  }
}

/** What request bodies carry when Mac control is available. */
export type MacClientCapability = { version: 1 };
export const MAC_CLIENT_CAPABILITY: MacClientCapability = { version: 1 };
