import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { afterAll, describe, expect, it } from "bun:test";
import {
  PREFERRED_TLS_GROUPS,
  preferHybridTlsKeyExchange,
} from "./prefer-hybrid-tls";

function groupName(info: object | null): string | null {
  if (!info || !("name" in info)) return null;
  const name = (info as { name?: unknown }).name;
  return typeof name === "string" ? name : null;
}

function selfSignedCert(): { key: string; cert: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hybrid-tls-"));
  const keyPath = path.join(dir, "key.pem");
  const certPath = path.join(dir, "cert.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-nodes",
      "-subj",
      "/CN=localhost",
    ],
    { stdio: "ignore" }
  );
  return {
    key: fs.readFileSync(keyPath, "utf8"),
    cert: fs.readFileSync(certPath, "utf8"),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function connect(
  creds: { key: string; cert: string },
  serverGroups: string
): Promise<{ protocol: string; group: string | null }> {
  return new Promise((resolve, reject) => {
    const server = tls.createServer(
      {
        key: creds.key,
        cert: creds.cert,
        ecdhCurve: serverGroups,
      },
      (socket) => {
        socket.end();
      }
    );
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Test server has no port"));
        return;
      }
      const socket = tls.connect(
        {
          host: "127.0.0.1",
          port: address.port,
          servername: "localhost",
          rejectUnauthorized: false,
        },
        () => {
          const group = groupName(socket.getEphemeralKeyInfo());
          const protocol = socket.getProtocol() ?? "";
          socket.end();
          server.close();
          resolve({ protocol, group });
        }
      );
      socket.on("error", (error) => {
        server.close();
        reject(error);
      });
    });
  });
}

let material: { key: string; cert: string; cleanup: () => void } | undefined;

describe("preferHybridTlsKeyExchange", () => {
  it("offers the hybrid group first and keeps classical groups", () => {
    expect(PREFERRED_TLS_GROUPS.split(":")).toEqual([
      "X25519MLKEM768",
      "X25519",
      "P-256",
      "P-384",
    ]);
  });

  it("selects that list when the runtime accepts the hybrid name", () => {
    const before = tls.DEFAULT_ECDH_CURVE;
    tls.DEFAULT_ECDH_CURVE = "auto";
    preferHybridTlsKeyExchange();
    let accepted = true;
    try {
      tls.createSecureContext({ ecdhCurve: PREFERRED_TLS_GROUPS });
    } catch {
      accepted = false;
    }
    expect(tls.DEFAULT_ECDH_CURVE).toBe(
      accepted ? PREFERRED_TLS_GROUPS : before
    );
  });

  it("negotiates the hybrid group and still falls back to a classical group", async () => {
    preferHybridTlsKeyExchange();
    if (tls.DEFAULT_ECDH_CURVE !== PREFERRED_TLS_GROUPS) return;

    material = selfSignedCert();
    const hybrid = await connect(material, PREFERRED_TLS_GROUPS);
    expect(hybrid.protocol).toBe("TLSv1.3");
    expect(hybrid.group === null || hybrid.group === "X25519MLKEM768").toBe(
      true
    );
    expect(hybrid.group).not.toBe("X25519");
    expect(hybrid.group).not.toBe("P-256");

    const classical = await connect(material, "X25519");
    expect(classical.protocol).toBe("TLSv1.3");
    expect(classical.group).toBe("X25519");

    const p384 = await connect(material, "P-384");
    expect(p384.group === "secp384r1" || p384.group === "P-384").toBe(true);
  });
});

afterAll(() => {
  tls.DEFAULT_ECDH_CURVE = "auto";
  material?.cleanup();
});
