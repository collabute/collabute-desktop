import { afterEach, describe, expect, it } from "bun:test";
import { OAuthCallbackServer } from "./oauth-callback-server";

let server: OAuthCallbackServer | null = null;

afterEach(() => {
  server?.stop();
  server = null;
});

describe("OAuthCallbackServer", () => {
  it("starts on a 127.0.0.1 loopback redirect URI with a /callback path", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();

    const parsed = new URL(redirectUri);
    expect(parsed.protocol).toBe("http:");
    expect(parsed.hostname).toBe("127.0.0.1");
    expect(parsed.pathname).toBe("/callback");
    expect(Number(parsed.port)).toBeGreaterThan(0);
  });

  it("exposes the same redirect URI via getRedirectUri after start", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    expect(server.getRedirectUri()).toBe(redirectUri);
  });

  it("returns null from getRedirectUri before start", () => {
    server = new OAuthCallbackServer();
    expect(server.getRedirectUri()).toBeNull();
  });

  it("resolves with the code and state when the provider redirects back", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000);

    const response = await fetch(
      `${redirectUri}?code=auth-code-123&state=state-abc`
    );
    expect(response.status).toBe(200);

    const result = await callback;
    expect(result.code).toBe("auth-code-123");
    expect(result.state).toBe("state-abc");
  });

  it("is reachable on the literal IPv4 loopback (no DNS dual-stack ambiguity)", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    const { port } = new URL(redirectUri);

    const callback = server.waitForCallback(5_000);
    const response = await fetch(
      `http://127.0.0.1:${port}/callback?code=ipv4-code`
    );
    expect(response.status).toBe(200);

    const result = await callback;
    expect(result.code).toBe("ipv4-code");
  });

  it("rejects when the provider returns an error param", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    // Capture the rejection synchronously so it is never an unhandled rejection.
    const callback = server.waitForCallback(5_000).catch((e: unknown) => e);

    await fetch(`${redirectUri}?error=access_denied`);

    const error = await callback;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/access_denied/);
  });

  it("rejects when no authorization code is present", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000).catch((e: unknown) => e);

    await fetch(`${redirectUri}?state=only-state`);

    const error = await callback;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/No authorization code/);
  });

  it("returns 404 for non-callback paths and keeps waiting", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    const { origin } = new URL(redirectUri);

    // The request handler is only attached once waitForCallback is called.
    const callback = server.waitForCallback(5_000);

    const notFound = await fetch(`${origin}/favicon.ico`);
    expect(notFound.status).toBe(404);

    await fetch(`${redirectUri}?code=after-404`);
    const result = await callback;
    expect(result.code).toBe("after-404");
  });

  it("names Microsoft, not Google, on a Microsoft sign-in", async () => {
    server = new OAuthCallbackServer({ provider: "microsoft" });
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000);

    const html = await (await fetch(`${redirectUri}?code=ms-code`)).text();
    await callback;

    expect(html).toContain("Signed in with Microsoft.");
    expect(html).toContain("Outlook Calendar");
    expect(html).not.toContain("Google");
  });

  it("names Microsoft on a failed Microsoft sign-in", async () => {
    server = new OAuthCallbackServer({ provider: "microsoft" });
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000).catch((e: unknown) => e);

    const html = await (
      await fetch(`${redirectUri}?error=server_error`)
    ).text();
    await callback;

    expect(html).toContain("Microsoft didn’t give Collabute access");
    expect(html).toContain("server_error");
    expect(html).not.toContain("Google");
  });

  it("names Google on a Google sign-in", async () => {
    server = new OAuthCallbackServer({ provider: "google" });
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000);

    const html = await (await fetch(`${redirectUri}?code=g-code`)).text();
    await callback;

    expect(html).toContain("Signed in with Google.");
    expect(html).toContain("Google Calendar");
    expect(html).not.toContain("Microsoft");
  });

  it("stays neutral when the provider is unknown", async () => {
    server = new OAuthCallbackServer();
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000);

    const html = await (await fetch(`${redirectUri}?code=any`)).text();
    await callback;

    expect(html).toContain("Signed in.");
    expect(html).not.toContain("Google");
    expect(html).not.toContain("Microsoft");
  });

  it("escapes the provider's error before showing it", async () => {
    server = new OAuthCallbackServer({ provider: "google" });
    const redirectUri = await server.start();
    const callback = server.waitForCallback(5_000).catch((e: unknown) => e);

    const html = await (
      await fetch(
        `${redirectUri}?error=${encodeURIComponent("<script>x</script>")}`
      )
    ).text();
    await callback;

    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
  });

  it("times out when no callback arrives", async () => {
    server = new OAuthCallbackServer();
    await server.start();
    await expect(server.waitForCallback(50)).rejects.toThrow(/timeout/i);
  });
});
