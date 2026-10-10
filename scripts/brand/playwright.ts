/**
 * Brand asset generators render SVG/HTML in headless Chromium. Playwright is
 * not a dependency of the desktop app, so point PLAYWRIGHT_MODULE at any
 * install (e.g. a sibling repo's node_modules/playwright/index.mjs) or add it
 * as a dev dependency.
 */

/** The slice of Playwright's API the generators use. */
export interface BrandPage {
  setContent(html: string, options?: { waitUntil?: "load" }): Promise<void>;
  screenshot(options: {
    path?: string;
    omitBackground?: boolean;
    type?: "png" | "jpeg";
    quality?: number;
  }): Promise<Buffer>;
  close(): Promise<void>;
}

export interface BrandBrowser {
  newPage(options: {
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
  }): Promise<BrandPage>;
  close(): Promise<void>;
}

export async function launchChromium(): Promise<BrandBrowser> {
  const specifier = process.env.PLAYWRIGHT_MODULE ?? "playwright";
  let mod: { chromium?: { launch: () => Promise<BrandBrowser> } };
  try {
    mod = await import(specifier);
  } catch {
    throw new Error(
      `Couldn't load Playwright from "${specifier}". Set PLAYWRIGHT_MODULE to a playwright/index.mjs path, or install playwright as a dev dependency.`
    );
  }
  if (!mod.chromium) {
    throw new Error(`"${specifier}" doesn't export chromium.`);
  }
  return mod.chromium.launch();
}

/** Renders a fixed-size HTML document to an image at the given pixel density. */
export async function renderImage(
  browser: BrandBrowser,
  html: string,
  size: { width: number; height: number },
  scale: number,
  options: { transparent?: boolean; jpegQuality?: number } = {}
): Promise<Buffer> {
  const page = await browser.newPage({
    viewport: size,
    deviceScaleFactor: scale,
  });
  try {
    await page.setContent(html, { waitUntil: "load" });
    if (options.jpegQuality !== undefined) {
      return await page.screenshot({
        type: "jpeg",
        quality: options.jpegQuality,
      });
    }
    return await page.screenshot({
      type: "png",
      omitBackground: options.transparent ?? false,
    });
  } finally {
    await page.close();
  }
}
