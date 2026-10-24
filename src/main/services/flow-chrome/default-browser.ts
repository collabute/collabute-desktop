/**
 * The default browser's bundle id ("at.studio.AsideBrowser",
 * "com.google.Chrome"…) from Launch Services' https handler, or null.
 */
export function parseDefaultBrowser(lsHandlers: string): string | null {
  for (const block of lsHandlers.split(/\}\s*,?/)) {
    if (!/LSHandlerURLScheme\s*=\s*"?https"?;/.test(block)) continue;
    const match = /LSHandlerRoleAll\s*=\s*"?([^";\s]+)"?;/.exec(block);
    if (match) return match[1];
  }
  return null;
}
