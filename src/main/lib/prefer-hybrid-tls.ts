import tls from "node:tls";

/**
 * Groups for Node TLS (main-process `fetch`, socket.io). Hybrid
 * X25519MLKEM768 is offered first. X25519, P-256, and P-384 stay in the
 * list so a peer without ML-KEM still completes the handshake.
 */
export const PREFERRED_TLS_GROUPS = "X25519MLKEM768:X25519:P-256:P-384";

function runtimeAcceptsPreferredGroups(): boolean {
  try {
    tls.createSecureContext({ ecdhCurve: PREFERRED_TLS_GROUPS });
    return true;
  } catch {
    return false;
  }
}

/**
 * Prefer the hybrid group on Node's TLS stack. `fetch` and socket.io call
 * `tls.connect` without their own curve, so they inherit this default.
 * A runtime that rejects the hybrid name keeps `auto` and still connects.
 */
export function preferHybridTlsKeyExchange(): void {
  if (!runtimeAcceptsPreferredGroups()) return;
  tls.DEFAULT_ECDH_CURVE = PREFERRED_TLS_GROUPS;
}

preferHybridTlsKeyExchange();
