import { cn } from "@renderer/lib/utils";

type IntegrationProviderLogoProps = {
  src: string;
  alt: string;
  darkSrc?: string;
  className?: string;
  size?: "card" | "tile";
  /** App-icon logos (Cursor, Tembo, Devin) carry their own background, so they fill the frame. */
  fill?: boolean;
};

export function IntegrationProviderLogo({
  src,
  alt,
  darkSrc,
  className,
  size = "card",
  fill = false,
}: IntegrationProviderLogoProps) {
  const isCard = size === "card";
  const imageSize = fill
    ? "h-full w-full object-cover"
    : cn("object-contain", isCard ? "h-5 w-5" : "h-6 w-6");

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden border border-border shadow-sm",
        fill ? "bg-transparent" : "bg-white",
        isCard
          ? "h-8 w-8 rounded-lg"
          : "h-10 w-10 rounded-full",
        className
      )}
    >
      {darkSrc ? (
        <>
          <img
            src={src}
            alt={alt}
            className={cn(imageSize, "dark:hidden")}
          />
          <img
            src={darkSrc}
            alt={alt}
            className={cn(imageSize, "hidden dark:block")}
          />
        </>
      ) : (
        <img src={src} alt={alt} className={imageSize} />
      )}
    </div>
  );
}
