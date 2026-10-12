import { getIntlLocale, t } from "@renderer/lib/i18n";

const BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;

type ByteUnit = (typeof BYTE_UNITS)[number];

interface ByteParts {
  value: string;
  unit: ByteUnit;
}

function formatNumber(value: number, fractionDigits: number): string {
  return new Intl.NumberFormat(getIntlLocale(), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    useGrouping: false,
  }).format(value);
}

function toByteParts(bytes: number): ByteParts {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return { value: formatNumber(0, 0), unit: "B" };
  }

  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    BYTE_UNITS.length - 1
  );
  const scaled = bytes / 1024 ** exponent;
  const fractionDigits = exponent === 0 || scaled >= 100 ? 0 : 1;

  return {
    value: formatNumber(scaled, fractionDigits),
    unit: BYTE_UNITS[exponent],
  };
}

function withUnit(value: string, unit: ByteUnit): string {
  switch (unit) {
    case "B":
      return t("{value} B", { value });
    case "KB":
      return t("{value} KB", { value });
    case "MB":
      return t("{value} MB", { value });
    case "GB":
      return t("{value} GB", { value });
  }
}

/** Formats a byte count for display, e.g. `12.4 MB`. */
export function formatBytes(bytes: number): string {
  const { value, unit } = toByteParts(bytes);
  return withUnit(value, unit);
}

/** Formats a transfer, sharing the unit when possible, e.g. `12.4 / 86.1 MB`. */
export function formatByteProgress(transferred: number, total: number): string {
  const done = toByteParts(transferred);
  const all = toByteParts(total);
  return done.unit === all.unit
    ? `${done.value} / ${withUnit(all.value, all.unit)}`
    : `${formatBytes(transferred)} / ${formatBytes(total)}`;
}
