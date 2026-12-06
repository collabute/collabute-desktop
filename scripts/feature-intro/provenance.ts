/**
 * Feature-intro images must be real captures of the shipped UI, made by
 * scripts/generate-feature-intro-image.ts. The script stamps each PNG with a
 * tEXt chunk; catalog/intros.test.ts rejects intro images without it, so a
 * hand-drawn or AI-drawn stand-in fails CI instead of slipping into review.
 */
const KEYWORD = "collabute:capture";
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface CaptureStamp {
  id: string;
  slide: string;
  background: string;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const typeAndData = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, crc]);
}

/** Returns the PNG with a capture stamp inserted before IEND. */
export function stampCapture(png: Buffer, stamp: CaptureStamp): Buffer {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  const iend = png.lastIndexOf(Buffer.from("IEND", "latin1")) - 4;
  if (iend < 8) throw new Error("PNG has no IEND chunk");
  const text = chunk(
    "tEXt",
    Buffer.from(`${KEYWORD}\0${JSON.stringify(stamp)}`, "latin1")
  );
  return Buffer.concat([png.subarray(0, iend), text, png.subarray(iend)]);
}

/** The capture stamp of a PNG, or null when it has none (or a bad CRC). */
export function readCapture(png: Buffer): CaptureStamp | null {
  if (!png.subarray(0, 8).equals(SIGNATURE)) return null;
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("latin1", offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "tEXt") {
      const crc = png.readUInt32BE(offset + 8 + length);
      const sep = data.indexOf(0);
      if (
        crc === crc32(png.subarray(offset + 4, offset + 8 + length)) &&
        data.toString("latin1", 0, sep) === KEYWORD
      ) {
        try {
          return JSON.parse(data.toString("latin1", sep + 1)) as CaptureStamp;
        } catch {
          return null;
        }
      }
    }
    if (type === "IEND") return null;
    offset += 12 + length;
  }
  return null;
}
