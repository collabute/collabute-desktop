import { describe, expect, it } from "bun:test";
import {
  decryptStored,
  isEncryptedValue,
  type StoredCrypto,
} from "./storage-crypto";

/** Like safeStorage: "v10" + reversed text; unusable until the app is ready. */
function fakeSafeStorage(ready: boolean): StoredCrypto & {
  encrypt(value: string): string;
} {
  return {
    isEncryptionAvailable: () => ready,
    decryptString: (buffer) => {
      if (!ready)
        throw new Error("safeStorage cannot be used before app is ready");
      return [...buffer.subarray(3).toString("utf-8")].reverse().join("");
    },
    encrypt: (value) =>
      Buffer.concat([
        Buffer.from("v10"),
        Buffer.from([...value].reverse().join("")),
      ]).toString("base64"),
  };
}

describe("decryptStored", () => {
  const stored = fakeSafeStorage(true).encrypt(
    '{"dictationShortcut":"control"}'
  );

  it("refuses an encrypted value before the app is ready instead of returning ciphertext", () => {
    expect(() => decryptStored(stored, fakeSafeStorage(false))).toThrow(
      "Secure storage isn't available yet."
    );
  });

  it("decrypts it once the app is ready", () => {
    expect(JSON.parse(decryptStored(stored, fakeSafeStorage(true)))).toEqual({
      dictationShortcut: "control",
    });
  });

  it("reads plain base64 from hosts without a keychain at any time", () => {
    const plain = Buffer.from("https://api.collabute.ai").toString("base64");
    expect(decryptStored(plain, fakeSafeStorage(false))).toBe(
      "https://api.collabute.ai"
    );
  });
});

describe("isEncryptedValue", () => {
  it("knows OSCrypt's v10 and v11 prefixes", () => {
    expect(isEncryptedValue(Buffer.from("v10abc"))).toBe(true);
    expect(isEncryptedValue(Buffer.from("v11abc"))).toBe(true);
    expect(isEncryptedValue(Buffer.from('{"a":1}'))).toBe(false);
    expect(isEncryptedValue(Buffer.from("v10"))).toBe(false);
  });
});
