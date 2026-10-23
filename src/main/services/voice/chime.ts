import { spawn } from "node:child_process";

const CHIME = "/System/Library/Sounds/Tink.aiff";

/** A soft system sound for "a job needs you" while the user is busy typing. */
export function playSoftChime(): void {
  if (process.platform !== "darwin") return;
  try {
    const player = spawn("afplay", ["-v", "0.4", CHIME], { stdio: "ignore" });
    player.on("error", () => {
      // No sound is fine; the notch card still shows.
    });
    player.unref();
  } catch {
    // As above.
  }
}
