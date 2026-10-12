import {
  ArrowDown01Icon as ArrowDown01Svg,
  ArrowLeft01Icon as ArrowLeft01Svg,
  ArrowRight01Icon as ArrowRight01Svg,
  BalanceScaleIcon as BalanceScaleSvg,
  BarChartIcon as BarChartSvg,
  BrainIcon as BrainSvg,
  BulbIcon as BulbSvg,
  Calendar01Icon as Calendar01Svg,
  Cancel01Icon as Cancel01Svg,
  CancelCircleIcon as CancelCircleSvg,
  Chat01Icon as Chat01Svg,
  ChatIcon as ChatSvg,
  CheckmarkCircle01Icon as CheckmarkCircle01Svg,
  CheckmarkSquare01Icon as CheckmarkSquare01Svg,
  Clock01Icon as Clock01Svg,
  CloudIcon as CloudSvg,
  Download01Icon as Download01Svg,
  File01Icon as File01Svg,
  Folder01Icon as Folder01Svg,
  HashtagIcon as HashtagSvg,
  LinerIcon as LinerSvg,
  Link01Icon as Link01Svg,
  ListViewIcon as ListViewSvg,
  Loading03Icon as Loading03Svg,
  Mail01Icon as Mail01Svg,
  QuestionIcon as QuestionSvg,
  RecordIcon as RecordSvg,
  RotateClockwiseIcon as RotateClockwiseSvg,
  Search01Icon as Search01Svg,
  Share01Icon as Share01Svg,
  SparklesIcon as SparklesSvg,
  TradeUpIcon as TradeUpSvg,
  Upload01Icon as Upload01Svg,
  UserGroupIcon as UserGroupSvg,
  Video01Icon as Video01Svg,
  Video02Icon as VideoCameraAiSvg,
} from "@hugeicons/core-free-icons";
import {
  HugeiconsIcon as BaseHugeiconsIcon,
  type HugeiconsIconProps as BaseHugeiconsIconProps,
  type IconSvgElement,
} from "@hugeicons/react";
import { forwardRef } from "react";
import { cn } from "./utils";

type IconWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";

/**
 * One stroke app-wide: 1.75 on the 24px grid sits between Geist's regular and
 * medium weights, so icons next to 13–15px text don't look thinner than it.
 */
export const DEFAULT_ICON_STROKE_WIDTH = 1.75;

const WEIGHT_TO_STROKE_WIDTH: Record<IconWeight, number> = {
  thin: 1,
  light: 1.25,
  regular: DEFAULT_ICON_STROKE_WIDTH,
  bold: 2,
  fill: 2.25,
  duotone: DEFAULT_ICON_STROKE_WIDTH,
};

export type HugeiconsIconProps = BaseHugeiconsIconProps & {
  weight?: IconWeight;
  /**
   * Flip the glyph horizontally in right-to-left languages. Use for icons
   * that point along the reading direction (back/forward arrows, "next"
   * chevrons, reply). Leave off for up/down arrows, send, external-link,
   * play, checkmarks, and logos.
   */
  mirrorInRtl?: boolean;
};

export type IconProps = Omit<HugeiconsIconProps, "icon">;

// Preserve existing loader layout while replacing the legacy spinning slash glyph.
function normalizeLoadingIcon(icon: IconSvgElement, className?: string) {
  if (icon === LinerSvg && className?.includes("animate-spin")) {
    return Loading03Svg;
  }

  return icon;
}

export const HugeiconsIcon = forwardRef<SVGSVGElement, HugeiconsIconProps>(
  ({ strokeWidth, weight, icon, className, mirrorInRtl, ...props }, ref) => (
    <BaseHugeiconsIcon
      ref={ref}
      icon={normalizeLoadingIcon(icon, className)}
      className={mirrorInRtl ? cn(className, "rtl:-scale-x-100") : className}
      strokeWidth={
        strokeWidth ??
        (weight ? WEIGHT_TO_STROKE_WIDTH[weight] : DEFAULT_ICON_STROKE_WIDTH)
      }
      {...props}
    />
  )
);

HugeiconsIcon.displayName = "HugeiconsIcon";

function createIconComponent(icon: IconSvgElement, displayName: string) {
  const IconComponent = forwardRef<SVGSVGElement, IconProps>((props, ref) => (
    <HugeiconsIcon ref={ref} icon={icon} {...props} />
  ));

  IconComponent.displayName = displayName;

  return IconComponent;
}

export { type IconSvgElement };

export const ArrowClockwiseIcon = createIconComponent(
  RotateClockwiseSvg,
  "ArrowClockwiseIcon"
);
export const CaretDownIcon = createIconComponent(
  ArrowDown01Svg,
  "CaretDownIcon"
);
export const CaretLeftIcon = createIconComponent(
  ArrowLeft01Svg,
  "CaretLeftIcon"
);
export const CaretRightIcon = createIconComponent(
  ArrowRight01Svg,
  "CaretRightIcon"
);
export const CalendarIcon = createIconComponent(Calendar01Svg, "CalendarIcon");
export const ChartBarIcon = createIconComponent(BarChartSvg, "ChartBarIcon");
export const ChatCircleIcon = createIconComponent(Chat01Svg, "ChatCircleIcon");
export const ChatIcon = createIconComponent(ChatSvg, "ChatIcon");
export const CheckCircleIcon = createIconComponent(
  CheckmarkCircle01Svg,
  "CheckCircleIcon"
);
export const CheckSquareIcon = createIconComponent(
  CheckmarkSquare01Svg,
  "CheckSquareIcon"
);
export const ClockIcon = createIconComponent(Clock01Svg, "ClockIcon");
export const CloudIcon = createIconComponent(CloudSvg, "CloudIcon");
export const DownloadIcon = createIconComponent(Download01Svg, "DownloadIcon");
export const EnvelopeIcon = createIconComponent(Mail01Svg, "EnvelopeIcon");
export const FileTextIcon = createIconComponent(File01Svg, "FileTextIcon");
export const FolderIcon = createIconComponent(Folder01Svg, "FolderIcon");
export const HashIcon = createIconComponent(HashtagSvg, "HashIcon");
export const LightbulbIcon = createIconComponent(BulbSvg, "LightbulbIcon");
export const LinkIcon = createIconComponent(Link01Svg, "LinkIcon");
export const ListBulletsIcon = createIconComponent(
  ListViewSvg,
  "ListBulletsIcon"
);
export const ListChecksIcon = createIconComponent(
  CheckmarkCircle01Svg,
  "ListChecksIcon"
);
export const MagnifyingGlassIcon = createIconComponent(
  Search01Svg,
  "MagnifyingGlassIcon"
);
export const QuestionIcon = createIconComponent(QuestionSvg, "QuestionIcon");
export const RecordIcon = createIconComponent(RecordSvg, "RecordIcon");
export const ScalesIcon = createIconComponent(BalanceScaleSvg, "ScalesIcon");
export const ShareIcon = createIconComponent(Share01Svg, "ShareIcon");
export const SparkleIcon = createIconComponent(SparklesSvg, "SparkleIcon");
export const SpinnerGapIcon = createIconComponent(
  Loading03Svg,
  "SpinnerGapIcon"
);
export const SpinnerIcon = createIconComponent(Loading03Svg, "SpinnerIcon");
export const TrendUpIcon = createIconComponent(TradeUpSvg, "TrendUpIcon");
export const UploadIcon = createIconComponent(Upload01Svg, "UploadIcon");
export const UsersIcon = createIconComponent(UserGroupSvg, "UsersIcon");
export const VideoCameraIcon = createIconComponent(
  VideoCameraAiSvg,
  "VideoCameraIcon"
);
export const VideoIcon = createIconComponent(Video01Svg, "VideoIcon");
export const XCircleIcon = createIconComponent(CancelCircleSvg, "XCircleIcon");
export const XIcon = createIconComponent(Cancel01Svg, "XIcon");
export const BrainIcon = createIconComponent(BrainSvg, "BrainIcon");
