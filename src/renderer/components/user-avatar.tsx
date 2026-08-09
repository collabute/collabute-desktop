import { Avatar, AvatarFallback, AvatarImage } from "@renderer/components/ui/avatar";
import { cn } from "@renderer/lib/utils";

function getInitials(name: string | null | undefined, email: string): string {
  const source = name?.trim() || email;

  return source
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

interface UserAvatarProps {
  name?: string | null;
  email: string;
  image?: string | null;
  className?: string;
  fallbackClassName?: string;
  size?: "default" | "xs" | "sm" | "lg";
}

export function UserAvatar({
  name,
  email,
  image,
  className,
  fallbackClassName,
  size,
}: UserAvatarProps) {
  const label = name?.trim() || email;

  return (
    <Avatar className={className} size={size}>
      {image ? <AvatarImage src={image} alt={label} /> : null}
      <AvatarFallback className={cn(fallbackClassName)}>
        {getInitials(name, email)}
      </AvatarFallback>
    </Avatar>
  );
}
