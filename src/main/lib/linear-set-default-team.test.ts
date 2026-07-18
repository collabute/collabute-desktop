import { describe, expect, it, mock } from "bun:test";
import { requestSetLinearDefaultTeam } from "./linear-set-default-team";

// Per the desktop IPC error contract, API mutation handlers must THROW on
// failure so the renderer mutation rejects and the UI can surface the error.
// The old handler returned { success: false }, which React Query treated as
// success — a failing team save looked like it worked and silently reverted.
describe("requestSetLinearDefaultTeam", () => {
  const jsonResponse = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  it("POSTs the teamId to /api/linear/teams/default", async () => {
    const fetchImpl = mock(async () => jsonResponse(200, { isConnected: true }));

    await requestSetLinearDefaultTeam({
      serverUrl: "https://api.example.com",
      teamId: "3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11",
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.com/api/linear/teams/default");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      teamId: "3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11",
    });
  });

  it("resolves { success: true } on a 2xx response", async () => {
    const result = await requestSetLinearDefaultTeam({
      serverUrl: "https://api.example.com",
      teamId: "team-uuid",
      fetchImpl: async () => jsonResponse(200, { isConnected: true }),
    });

    expect(result).toEqual({ success: true });
  });

  it("throws with the server's message on a non-OK response", async () => {
    await expect(
      requestSetLinearDefaultTeam({
        serverUrl: "https://api.example.com",
        teamId: "not-a-linear-uuid",
        fetchImpl: async () =>
          jsonResponse(400, {
            message: "Linear team not found",
            statusCode: 400,
          }),
      })
    ).rejects.toThrow("Linear team not found");
  });

  it("throws a generic message when the error body is not JSON", async () => {
    await expect(
      requestSetLinearDefaultTeam({
        serverUrl: "https://api.example.com",
        teamId: "team-uuid",
        fetchImpl: async () => new Response("Bad Gateway", { status: 502 }),
      })
    ).rejects.toThrow(/failed \(502\)/i);
  });

  it("propagates network errors instead of swallowing them", async () => {
    await expect(
      requestSetLinearDefaultTeam({
        serverUrl: "https://api.example.com",
        teamId: "team-uuid",
        fetchImpl: async () => {
          throw new Error("network down");
        },
      })
    ).rejects.toThrow("network down");
  });
});
