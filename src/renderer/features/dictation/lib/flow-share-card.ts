export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

export interface ShareCardContent {
  title: string;
  stats: { label: string; value: string }[];
  footer: string;
  rtl: boolean;
}

/** Draws the 1200×630 Flow share card offscreen and returns it as PNG bytes. No network. */
export async function renderShareCard(content: ShareCardContent): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const pad = 80;
  const x = (left: number) => (content.rtl ? SHARE_CARD_WIDTH - left : left);

  const background = ctx.createLinearGradient(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  background.addColorStop(0, "#14120f");
  background.addColorStop(1, "#2a241c");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  ctx.direction = content.rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#f4efe6";
  ctx.font = `600 34px ${font}`;
  ctx.fillText("Collabute", x(pad), pad + 20);
  ctx.fillStyle = "rgba(244,239,230,0.6)";
  ctx.font = `400 26px ${font}`;
  ctx.fillText(content.title, x(pad), pad + 64);

  const column = (SHARE_CARD_WIDTH - pad * 2) / Math.max(1, content.stats.length);
  content.stats.forEach((stat, index) => {
    const left = pad + column * index;
    ctx.fillStyle = "#f4efe6";
    ctx.font = `500 92px ${font}`;
    ctx.fillText(stat.value, x(left), 380, column - 24);
    ctx.fillStyle = "rgba(244,239,230,0.6)";
    ctx.font = `400 26px ${font}`;
    ctx.fillText(stat.label, x(left), 428, column - 24);
  });

  ctx.fillStyle = "#e8a54b";
  ctx.fillRect(content.rtl ? SHARE_CARD_WIDTH - pad - 64 : pad, 500, 64, 4);
  ctx.fillStyle = "rgba(244,239,230,0.6)";
  ctx.font = `400 24px ${font}`;
  ctx.fillText(content.footer, x(pad), 556);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't draw the card");
  return new Uint8Array(await blob.arrayBuffer());
}
