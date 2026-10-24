/**
 * Decides when the user is talking over Flow, from mic levels (0–1, one per
 * 40ms frame) while Flow speaks.
 *
 * Speech dips between syllables, so it counts loud frames in a short window
 * rather than needing every frame loud. Through speakers, "loud" means
 * clearly above Flow's own echo on the mic, which it measures as Flow talks:
 * macOS echo cancellation also turns the user down then, so a fixed bar was
 * never reached.
 */
export interface BargeInDetectorOptions {
  headphones: boolean;
}

const WINDOW = 6;
const LOUD_FRAMES = 4;
const WINDOW_HEADPHONES = 4;
const LOUD_FRAMES_HEADPHONES = 3;
/** The quietest level that counts as the user talking over Flow. */
const FLOOR = 0.12;
const FLOOR_HEADPHONES = 0.1;
/** The user must be this many times louder than Flow's echo. */
const ECHO_MARGIN = 2.2;
/** Echo estimate before any is measured. */
const ECHO_START = 0.06;
/**
 * The first frames of each reply teach it Flow's echo (all of them count),
 * before it can stop Flow: loud speakers would otherwise stop it at once.
 */
const WARM_UP_FRAMES = 8;

export class BargeInDetector {
  private window: boolean[] = [];
  private echo = ECHO_START;
  private frames = 0;

  constructor(private readonly options: BargeInDetectorOptions) {}

  get headphones(): boolean {
    return this.options.headphones;
  }

  /** The current bar a frame must reach to count as the user. */
  get bar(): number {
    return this.options.headphones ? FLOOR_HEADPHONES : Math.max(FLOOR, this.echo * ECHO_MARGIN);
  }

  get echoLevel(): number {
    return this.echo;
  }

  /** One mic frame while Flow talks; true once the user is talking over it. */
  push(level: number): boolean {
    this.frames += 1;
    if (!this.options.headphones && this.frames <= WARM_UP_FRAMES) {
      this.echo = this.frames === 1 ? Math.max(this.echo, level) : this.echo * 0.75 + level * 0.25;
      return false;
    }
    const loud = level >= this.bar;
    // Quiet frames are Flow's echo (or the room): learn its level.
    if (!loud) this.echo = this.echo * 0.92 + level * 0.08;
    this.window.push(loud);
    const size = this.options.headphones ? WINDOW_HEADPHONES : WINDOW;
    if (this.window.length > size) this.window.shift();
    const needed = this.options.headphones ? LOUD_FRAMES_HEADPHONES : LOUD_FRAMES;
    return this.window.filter(Boolean).length >= needed;
  }

  /** A new reply (or the user cut in): start the window over, keep the echo. */
  reset(): void {
    this.window = [];
    this.frames = 0;
  }
}
