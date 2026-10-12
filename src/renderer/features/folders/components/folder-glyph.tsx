import { useId, type CSSProperties } from "react";
import { DEFAULT_ICON_STROKE_WIDTH } from "@renderer/lib/hugeicons";
import { folderDisplayColor } from "@renderer/features/folders/lib/folder-colors";
import {
  folderIconOption,
  type FolderIconOption,
} from "@renderer/features/folders/lib/folder-icons";

interface FolderGlyphProps {
  /** The folder's stored icon key; empty draws the plain folder. */
  icon?: string | null;
  /** The folder's stored color; empty draws the default color. */
  color?: string | null;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * A folder's icon, filled in its color. Hugeicons only ships outlines, so the
 * outline is turned into a mask: filled shapes show, cut-out details don't.
 */
export function FolderGlyph({
  icon,
  color,
  size = 16,
  className,
  style,
}: FolderGlyphProps) {
  return (
    <FilledIcon
      option={folderIconOption(icon)}
      size={size}
      className={className}
      style={{ color: folderDisplayColor(color), ...style }}
    />
  );
}

export function FilledIcon({
  option,
  size = 16,
  className,
  style,
}: {
  option: FolderIconOption;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const maskId = `folder-glyph-${useId().replace(/:/g, "")}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0, ...style }}
    >
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x="-2"
        y="-2"
        width="28"
        height="28"
      >
        <rect x="-2" y="-2" width="28" height="28" fill="black" />
        {option.svg.map(([tag, attrs], index) => {
          const { key: _key, ...rest } = attrs as Record<string, unknown>;
          const filled = option.fill === "solid" || index === 0;
          const Tag = tag as "path";
          return (
            <Tag
              key={index}
              {...rest}
              fill={filled ? "white" : "none"}
              stroke={filled ? "white" : "black"}
              strokeWidth={DEFAULT_ICON_STROKE_WIDTH}
            />
          );
        })}
      </mask>
      <rect
        x="-2"
        y="-2"
        width="28"
        height="28"
        fill="currentColor"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
}
