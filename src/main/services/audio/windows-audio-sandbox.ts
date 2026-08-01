/**
 * Browser-safe Float32 encoder used by the sandboxed Windows capture renderer.
 * Keep this function free of Node globals because its source is injected into
 * an Electron renderer with nodeIntegration disabled.
 */
export function float32ToBase64(floatData: Float32Array): string {
  const bytes = new Uint8Array(
    floatData.buffer,
    floatData.byteOffset,
    floatData.byteLength
  );
  let binary = "";
  const batchSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += batchSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + batchSize)
    );
  }
  return btoa(binary);
}
