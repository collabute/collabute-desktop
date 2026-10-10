import { cn } from "@renderer/lib/utils";

interface MemoryPreviewCardProps {
  name: string;
  companyName: string;
  role: string;
  acceptedLegal: boolean;
}

function sentence({ name, companyName, role }: MemoryPreviewCardProps): string {
  const first = name.trim().split(/\s+/)[0];
  const who = first || "You";
  const roleText = role
    .trim()
    .split(/\s+/)
    .map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(" ");
  const company = companyName.trim();
  if (roleText && company)
    return `${who} is ${article(roleText)} ${roleText} at ${company}.`;
  if (roleText) return `${who} is ${article(roleText)} ${roleText}.`;
  if (company) return `${who} works at ${company}.`;
  return first
    ? `${who} is setting up Collabute.`
    : "Tell us who you are, and it stays with you.";
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/**
 * The profile step's live preview: what Collabute will remember, written as
 * the person types, on a small stack of paper cards.
 */
export function MemoryPreviewCard(props: MemoryPreviewCardProps) {
  const filled = [
    props.name.trim().length >= 2,
    props.companyName.trim().length >= 2,
    props.role.trim().length >= 2,
    props.acceptedLegal,
  ].filter(Boolean).length;

  return (
    <div className="relative ml-auto w-[300px]">
      <div className="absolute inset-0 -translate-x-2 translate-y-2.5 -rotate-[5deg] rounded-[14px] bg-[#e4dce7]" />
      <div className="absolute inset-0 -translate-x-3.5 translate-y-5 -rotate-[8deg] rounded-[14px] bg-[#d9d0dd]" />
      <div className="relative rotate-[2deg] rounded-[14px] bg-[#efe8f2] p-5 text-[#2b2333] shadow-[0_28px_60px_-18px_rgb(43_35_51/0.45)]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6b3fa0]">
          Collabute remembers
        </p>
        <p
          key={sentence(props)}
          className="font-display mt-2.5 text-[19px] leading-snug tracking-[-0.01em] animate-[ui-fade-in_240ms_ease-out]"
        >
          {sentence(props)}
        </p>
        <div className="mt-4 flex items-center justify-between font-mono text-[10.5px] text-[#7a6f85]">
          <span>from your profile · just now</span>
          <span className="flex gap-1" aria-label={`${filled} of 4 details`}>
            {[0, 1, 2, 3].map((index) => (
              <span
                key={index}
                className={cn(
                  "size-1.5 rounded-full transition-colors duration-300",
                  index < filled ? "bg-[#6b3fa0]" : "bg-[#2b2333]/15"
                )}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}
