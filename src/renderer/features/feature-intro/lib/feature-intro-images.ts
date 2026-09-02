const imageModules = import.meta.glob("../../../assets/feature-intros/*.png", {
  eager: true,
  import: "default",
}) as Record<string, string>;

export function resolveFeatureIntroImage(filename: string): string | undefined {
  const suffix = `/${filename}`;
  for (const [path, src] of Object.entries(imageModules)) {
    if (path.endsWith(suffix)) return src;
  }
  return undefined;
}
