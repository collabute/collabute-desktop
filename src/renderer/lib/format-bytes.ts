const BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;

interface ByteParts {
  value: string;
  unit: (typeof BYTE_UNITS)[number];
}

function toByteParts(bytes: number): ByteParts {
  if (!Number.isFinite(bytes) || bytes <= 0) return { value: "0", unit: "B" };

  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    BYTE_UNITS.length - 1
  );
  const scaled = bytes / 1024 ** exponent;
  const fractionDigits = exponent === 0 || scaled >= 100 ? 0 : 1;

  return { value: scaled.toFixed(fractionDigits), unit: BYTE_UNITS[exponent] };
}

/** Formats a byte count for display, e.g. `12.4 MB`. */
export function formatBytes(bytes: number): string {
  const { value, unit } = toByteParts(bytes);
  return `${value} ${unit}`;
}

/** Formats a transfer, sharing the unit when possible, e.g. `12.4 / 86.1 MB`. */
export function formatByteProgress(transferred: number, total: number): string {
  const done = toByteParts(transferred);
  const all = toByteParts(total);
  return done.unit === all.unit
    ? `${done.value} / ${all.value} ${all.unit}`
    : `${formatBytes(transferred)} / ${formatBytes(total)}`;
}
