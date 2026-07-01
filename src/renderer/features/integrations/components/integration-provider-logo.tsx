import { cn } from "@renderer/lib/utils";

type IntegrationProviderLogoProps = {
  src: string;
  alt: string;
  darkSrc?: string;
  className?: string;
  size?: "card" | "tile";
};

export function IntegrationProviderLogo({
  src,
  alt,
  darkSrc,
  className,
  size = "card",
}: IntegrationProviderLogoProps) {
  const isCard = size === "card";

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center border border-border bg-white shadow-sm",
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
            className={cn(
              "object-contain dark:hidden",
              isCard ? "h-5 w-5" : "h-6 w-6"
            )}
          />
          <img
            src={darkSrc}
            alt={alt}
            className={cn(
              "hidden object-contain dark:block",
              isCard ? "h-5 w-5" : "h-6 w-6"
            )}
          />
        </>
      ) : (
        <img
          src={src}
          alt={alt}
          className={cn(
            "object-contain",
            isCard ? "h-5 w-5" : "h-6 w-6"
          )}
        />
      )}
    </div>
  );
}
