import type { WeeklyReceipt } from "./weekly-receipt";

/**
 * Draws the receipt to a PNG with the 2D canvas: no DOM capture and no extra
 * dependency. Mirrors the on-screen receipt (and collabute.ai's): pearl paper,
 * plum ink, mono rows with dotted leaders, a serif total and a torn edge.
 */

const PAPER = "#efe8f2";
const INK = "#2b2333";
const MUTED = "#7a6f85";
const RULE = "rgb(43 35 51 / 0.32)";
const LEADER = "rgb(43 35 51 / 0.35)";
const MONO = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';
const SERIF = '"Fraunces Variable", "New York", Georgia, serif';

const WIDTH = 400;
const PAD_X = 30;
const PAD_TOP = 36;
const ROW_HEIGHT = 30;
const TOOTH = 9;

export interface DurationPart {
  value: string;
  unit: string;
}

/** 275 → [{4,h},{35,m}]; 45 → [{45,min}]. Units are set small and italic. */
export function splitDuration(minutes: number): DurationPart[] {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return [{ value: String(rounded), unit: "min" }];
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  const parts = [{ value: String(hours), unit: "h" }];
  if (rest > 0) parts.push({ value: String(rest), unit: "m" });
  return parts;
}

async function loadFonts() {
  if (!document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`500 13px ${MONO}`),
    document.fonts.load(`700 13px ${MONO}`),
    document.fonts.load(`500 40px ${SERIF}`),
    document.fonts.load(`italic 400 17px ${SERIF}`),
  ]).catch(() => undefined);
}

function dashedRule(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save();
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(PAD_X, y);
  ctx.lineTo(WIDTH - PAD_X, y);
  ctx.stroke();
  ctx.restore();
}

function paperPath(ctx: CanvasRenderingContext2D, height: number) {
  const bottom = height - TOOTH;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(WIDTH, 0);
  ctx.lineTo(WIDTH, bottom);
  // Zigzag torn edge, right to left.
  const teeth = Math.round(WIDTH / (TOOTH * 2));
  const step = WIDTH / teeth;
  for (let index = teeth; index > 0; index -= 1) {
    const x = index * step;
    ctx.lineTo(x - step / 2, height);
    ctx.lineTo(x - step, bottom);
  }
  ctx.closePath();
}

export async function renderWeeklyReceiptImage(
  receipt: WeeklyReceipt,
  { name, scale = 2 }: { name?: string; scale?: number } = {}
): Promise<Blob> {
  await loadFonts();

  const rowsHeight = receipt.lines.length * ROW_HEIGHT;
  const height =
    PAD_TOP + 50 + 24 + rowsHeight + 24 + 60 + 30 + 52 + TOOTH + 18;

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  ctx.scale(scale, scale);

  paperPath(ctx, height);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.clip();

  let y = PAD_TOP;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = `700 14px ${MONO}`;
  ctx.letterSpacing = "4.5px";
  ctx.fillText("COLLABUTE", WIDTH / 2 + 2, y + 12);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = MUTED;
  ctx.font = `500 11.5px ${MONO}`;
  ctx.fillText(
    [name, receipt.range].filter(Boolean).join(" · "),
    WIDTH / 2,
    y + 32
  );
  y += 50;

  dashedRule(ctx, y);
  y += 24;

  ctx.font = `500 13px ${MONO}`;
  for (const line of receipt.lines) {
    const baseline = y + 16;
    const count = String(line.count);
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.fillText(line.label, PAD_X, baseline);
    ctx.textAlign = "right";
    ctx.fillText(count, WIDTH - PAD_X, baseline);

    const from = PAD_X + ctx.measureText(line.label).width + 8;
    const to = WIDTH - PAD_X - ctx.measureText(count).width - 8;
    if (to > from) {
      ctx.save();
      ctx.strokeStyle = LEADER;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([1.5, 3.5]);
      ctx.beginPath();
      ctx.moveTo(from, baseline - 3);
      ctx.lineTo(to, baseline - 3);
      ctx.stroke();
      ctx.restore();
    }
    y += ROW_HEIGHT;
  }
  y += 6;

  dashedRule(ctx, y);
  y += 24;

  // Total: label left, serif duration right.
  const totalBaseline = y + 36;
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.font = `700 13px ${MONO}`;
  ctx.letterSpacing = "2px";
  ctx.fillText("RECORDED", PAD_X, totalBaseline);
  ctx.letterSpacing = "0px";

  ctx.textAlign = "left";
  const parts = splitDuration(receipt.recordedMinutes);
  const big = `500 40px ${SERIF}`;
  const small = `italic 400 17px ${SERIF}`;
  let width = 0;
  parts.forEach((part, index) => {
    ctx.font = big;
    width += ctx.measureText(part.value).width + 2;
    ctx.font = small;
    width +=
      ctx.measureText(part.unit).width + (index < parts.length - 1 ? 9 : 0);
  });
  let x = WIDTH - PAD_X - width;
  parts.forEach((part, index) => {
    ctx.font = big;
    ctx.fillText(part.value, x, totalBaseline);
    x += ctx.measureText(part.value).width + 2;
    ctx.font = small;
    ctx.fillText(part.unit, x, totalBaseline);
    x += ctx.measureText(part.unit).width + (index < parts.length - 1 ? 9 : 0);
  });
  y += 60;

  ctx.textAlign = "center";
  ctx.fillStyle = MUTED;
  ctx.font = `500 11.5px ${MONO}`;
  ctx.fillText("Counted, not estimated.", WIDTH / 2, y + 12);
  y += 30;

  // Barcode: the same rhythm as the site's repeating gradient.
  ctx.fillStyle = INK;
  const pattern = [2, 3, 1, 4, 3, 3];
  let barX = PAD_X;
  let bar = 0;
  while (barX < WIDTH - PAD_X) {
    const size = pattern[bar % pattern.length];
    if (bar % 2 === 0) {
      ctx.fillRect(barX, y, Math.min(size, WIDTH - PAD_X - barX), 34);
    }
    barX += size;
    bar += 1;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Export failed"))),
      "image/png"
    );
  });
}
