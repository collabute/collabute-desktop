import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";

interface OnboardingGraphProps {
  userName: string;
  companyName: string;
  role: string;
  acceptedLegal: boolean;
}

const TOTAL_PROFILE_FIELDS = 4;
const TICK_COUNT = 64;
const CIRCLE_RADIUS = 130;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

export function OnboardingGraph({
  userName,
  companyName,
  role,
  acceptedLegal,
}: OnboardingGraphProps) {
  const completedFields = [
    userName.trim().length >= 2,
    companyName.trim().length >= 2,
    role.trim().length >= 2,
    acceptedLegal,
  ].filter(Boolean).length;
  const progress = completedFields / TOTAL_PROFILE_FIELDS;
  const isComplete = progress === 1;
  const progressColor = isComplete ? "var(--success)" : "var(--accent)";

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-background">
      <div className="relative aspect-square w-full max-w-[min(76vh,36rem)]">
        <svg
          viewBox="0 0 400 400"
          className="h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <defs>
            <radialGradient
              id="profile-progress-glow"
              cx="50%"
              cy="50%"
              r="50%"
            >
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.16" />
              <stop offset="70%" stopColor="var(--accent)" stopOpacity="0.03" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="url(#profile-progress-glow)"
          />

          {Array.from({ length: TICK_COUNT }, (_, index) => {
            const isActive = index < Math.round(progress * TICK_COUNT);
            const angle = (index / TICK_COUNT) * 360;
            const isMarker = index === 0 || index === TICK_COUNT / 2;

            return (
              <motion.line
                key={index}
                x1="200"
                y1={isMarker ? "30" : "38"}
                x2="200"
                y2={isMarker ? "50" : "48"}
                stroke={isActive ? progressColor : "var(--muted-foreground)"}
                strokeLinecap="round"
                animate={{ opacity: isActive ? 1 : 0.36 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                transform={`rotate(${angle} 200 200)`}
              />
            );
          })}

          <circle
            cx="200"
            cy="200"
            r={CIRCLE_RADIUS}
            fill="none"
            stroke="var(--border)"
            strokeWidth="8"
            opacity="0.65"
          />
          <motion.circle
            cx="200"
            cy="200"
            r={CIRCLE_RADIUS}
            fill="none"
            stroke={progressColor}
            strokeWidth="8"
            strokeLinecap="round"
            initial={false}
            animate={{
              strokeDashoffset: CIRCLE_CIRCUMFERENCE * (1 - progress),
              opacity: progress === 0 ? 0 : 1,
            }}
            transition={{ type: "spring", stiffness: 120, damping: 22 }}
            strokeDasharray={CIRCLE_CIRCUMFERENCE}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.div
            className="flex size-28 items-center justify-center rounded-full border border-border bg-card"
            animate={{
              borderColor: isComplete ? "var(--success)" : "var(--border)",
              boxShadow: isComplete
                ? "0 0 48px color-mix(in srgb, var(--success) 28%, transparent)"
                : "0 0 48px color-mix(in srgb, var(--accent) 14%, transparent)",
            }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
          >
            {isComplete ? (
              <motion.div
                initial={{ scale: 0.65, opacity: 0, rotate: -20 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 18 }}
              >
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  className="size-12 text-success"
                  weight="fill"
                />
              </motion.div>
            ) : (
              <motion.span
                key={completedFields}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="text-2xl font-semibold tabular-nums text-foreground"
              >
                {Math.round(progress * 100)}%
              </motion.span>
            )}
          </motion.div>
          <p className="mt-5 text-xs font-medium text-muted-foreground">
            {isComplete
              ? "Profile complete"
              : `${completedFields} of ${TOTAL_PROFILE_FIELDS} details complete`}
          </p>
        </div>
      </div>
    </div>
  );
}
