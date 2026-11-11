/**
 * Rollup/Vite module ids always use forward slashes, but on Windows
 * path.resolve() returns backslashes. Compare file paths with module ids
 * through these helpers so the build matches the same module on every OS.
 */
export function toModuleIdPath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

/** Whether `moduleIds` contains the module at `filePath` (any separators). */
export function includesModule(
  moduleIds: Iterable<string>,
  filePath: string
): boolean {
  const target = toModuleIdPath(filePath);
  for (const id of moduleIds) {
    if (toModuleIdPath(id) === target) return true;
  }
  return false;
}
