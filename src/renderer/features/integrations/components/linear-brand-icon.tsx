import { cn } from "@renderer/lib/utils";

export const LINEAR_LOGO_ON_LIGHT_BG = "/linear-icon.png";
export const LINEAR_LOGO_ON_DARK_BG = "/linear-dark.webp";

type LinearBrandIconProps = {
  className?: string;
  alt?: string;
  /** Primary buttons and dark badges in light mode */
  variant?: "onBrandButton" | "onSurface";
};

export function LinearBrandIcon({
  className,
  alt = "",
  variant = "onSurface",
}: LinearBrandIconProps) {
  const onDarkBackground = variant === "onBrandButton";

  return (
    <>
      <img
        src={onDarkBackground ? LINEAR_LOGO_ON_DARK_BG : LINEAR_LOGO_ON_LIGHT_BG}
        alt={alt}
        className={cn(className, "object-contain dark:hidden")}
      />
      <img
        src={onDarkBackground ? LINEAR_LOGO_ON_LIGHT_BG : LINEAR_LOGO_ON_DARK_BG}
        alt={alt}
        className={cn(className, "hidden object-contain dark:block")}
      />
    </>
  );
}
