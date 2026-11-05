/**
 * Whether a build was made with COLLABUTE_NO_UPDATE_FEED=1 (the private
 * Windows test build). Vite bakes the value into the main bundle; anything
 * but "1" (unset in every release build) leaves updates on.
 */
export function isNoUpdateFeedBuild(bakedValue: string | undefined): boolean {
  return bakedValue?.trim() === "1";
}
