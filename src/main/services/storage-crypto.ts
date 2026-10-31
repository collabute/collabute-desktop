/** Chromium's OSCrypt marks what safeStorage encrypts with "v10" or "v11". */
export function isEncryptedValue(buffer: Buffer): boolean {
  return (
    buffer.length > 3 &&
    buffer[0] === 0x76 && // v
    buffer[1] === 0x31 && // 1
    (buffer[2] === 0x30 || buffer[2] === 0x31) // 0 or 1
  );
}

export type StoredCrypto = {
  isEncryptionAvailable(): boolean;
  decryptString(buffer: Buffer): string;
};

/**
 * Reads one stored value (base64). Plain base64 from a host without a
 * keychain is returned as text. An encrypted value needs safeStorage, which
 * macOS reports unavailable until the app is ready: reading it as text then
 * returned the ciphertext, so preferences fell back to defaults on every
 * launch. It throws instead, and the caller treats the value as missing.
 */
export function decryptStored(encrypted: string, crypto: StoredCrypto): string {
  const buffer = Buffer.from(encrypted, "base64");
  if (!isEncryptedValue(buffer)) return buffer.toString("utf-8");
  if (!crypto.isEncryptionAvailable()) {
    throw new Error("Secure storage isn't available yet.");
  }
  return crypto.decryptString(buffer);
}
