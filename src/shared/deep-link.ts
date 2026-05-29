const DEFAULT_PROTOCOL_SCHEME = "collabute";

function readProtocolScheme(): string {
  if (typeof import.meta !== "undefined") {
    const rendererScheme = (
      import.meta as ImportMeta & { env?: { VITE_COLLABUTE_PROTOCOL_SCHEME?: string } }
    ).env?.VITE_COLLABUTE_PROTOCOL_SCHEME;
    if (rendererScheme) {
      return rendererScheme;
    }
  }

  if (typeof process !== "undefined" && process.env.COLLABUTE_PROTOCOL_SCHEME) {
    return process.env.COLLABUTE_PROTOCOL_SCHEME;
  }

  return DEFAULT_PROTOCOL_SCHEME;
}

export function getProtocolScheme(): string {
  return readProtocolScheme();
}

export function deepLinkUrl(path: string): string {
  const normalizedPath = path.replace(/^\/+/, "");
  return `${getProtocolScheme()}://${normalizedPath}`;
}
