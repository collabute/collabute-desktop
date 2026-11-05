export const FEATURE_INTRO_RAIL_STYLES = [
  "numbered-features",
  "bullets",
  "title-description",
] as const;

export type FeatureIntroRailStyle = (typeof FEATURE_INTRO_RAIL_STYLES)[number];

export interface FeatureIntroItem {
  title: string;
  description: string;
  image: string;
}

export interface FeatureIntro {
  id: string;
  version: string;
  title: string;
  description: string;
  railStyle: FeatureIntroRailStyle;
  eyebrow?: string;
  items?: FeatureIntroItem[];
  image?: string;
  /** Its text or pictures show Mac keys, so other platforms skip it. */
  macOnly?: boolean;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFeatureIntroItem(value: unknown): value is FeatureIntroItem {
  if (value === null || typeof value !== "object") return false;
  const item = value as Partial<FeatureIntroItem>;
  return (
    isNonEmptyString(item.title) &&
    isNonEmptyString(item.description) &&
    isNonEmptyString(item.image)
  );
}

export function isFeatureIntroRailStyle(
  value: unknown
): value is FeatureIntroRailStyle {
  return (
    typeof value === "string" &&
    FEATURE_INTRO_RAIL_STYLES.includes(value as FeatureIntroRailStyle)
  );
}

export function validateFeatureIntro(value: unknown): string[] {
  if (value === null || typeof value !== "object") {
    return ["intro must be an object"];
  }

  const intro = value as Partial<FeatureIntro>;
  const errors: string[] = [];

  if (!isNonEmptyString(intro.id)) errors.push("id is required");
  if (!isNonEmptyString(intro.version)) errors.push("version is required");
  if (!isNonEmptyString(intro.title)) errors.push("title is required");
  if (!isNonEmptyString(intro.description)) {
    errors.push("description is required");
  }
  if (!isFeatureIntroRailStyle(intro.railStyle)) {
    errors.push("railStyle is invalid");
    return errors;
  }

  if (intro.eyebrow !== undefined && !isNonEmptyString(intro.eyebrow)) {
    errors.push("eyebrow must be a non-empty string");
  }

  if (intro.railStyle === "numbered-features") {
    if (!Array.isArray(intro.items) || intro.items.length === 0) {
      errors.push("numbered-features requires items");
    } else if (!intro.items.every(isFeatureIntroItem)) {
      errors.push("numbered-features items are invalid");
    }
    return errors;
  }

  if (!isNonEmptyString(intro.image)) {
    errors.push(`${intro.railStyle} requires image`);
  }

  if (intro.items !== undefined) {
    if (!Array.isArray(intro.items) || !intro.items.every(isFeatureIntroItem)) {
      errors.push("items are invalid");
    }
  }

  return errors;
}

export function isFeatureIntro(value: unknown): value is FeatureIntro {
  return validateFeatureIntro(value).length === 0;
}
