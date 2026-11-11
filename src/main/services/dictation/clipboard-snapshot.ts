/**
 * Windows: what was on the clipboard before a dictation, so it can be put
 * back afterwards. Only the formats the clipboard reports are kept: a
 * picture-only clipboard comes back as just the picture, without an empty
 * text entry beside it. Copied files aren't covered (Electron can't write
 * them back).
 *
 * No Electron import here, so it is unit tested with a fake reader.
 */

/** The parts of Electron's clipboard that a snapshot reads. */
export interface ClipboardReader<Image extends { isEmpty: () => boolean }> {
  availableFormats: () => string[];
  readText: () => string;
  readHTML: () => string;
  readRTF: () => string;
  readImage: () => Image;
}

/** The same shape as Electron.Data, for clipboard.write(). */
export interface ClipboardSnapshot<Image> {
  text?: string;
  html?: string;
  rtf?: string;
  image?: Image;
}

export function snapshotClipboard<Image extends { isEmpty: () => boolean }>(
  clipboard: ClipboardReader<Image>
): ClipboardSnapshot<Image> {
  const formats = clipboard.availableFormats();
  const data: ClipboardSnapshot<Image> = {};
  if (formats.includes("text/plain")) data.text = clipboard.readText();
  if (formats.includes("text/html")) data.html = clipboard.readHTML();
  if (formats.includes("text/rtf")) data.rtf = clipboard.readRTF();
  if (formats.some((format) => format.startsWith("image/"))) {
    const image = clipboard.readImage();
    if (!image.isEmpty()) data.image = image;
  }
  return data;
}
