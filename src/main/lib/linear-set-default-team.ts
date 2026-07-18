type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Persist the Linear default team via the gateway.
 *
 * Throws on any failure (per the IPC error contract) so the renderer
 * mutation rejects and the UI can surface the error instead of silently
 * reverting the selection.
 */
export async function requestSetLinearDefaultTeam(options: {
  serverUrl: string;
  teamId: string;
  fetchImpl: FetchLike;
}): Promise<{ success: true }> {
  const { serverUrl, teamId, fetchImpl } = options;

  const response = await fetchImpl(`${serverUrl}/api/linear/teams/default`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ teamId }),
  });

  if (!response.ok) {
    const raw = await response.text().catch(() => "");
    let message = "";
    try {
      const parsed = JSON.parse(raw) as { message?: unknown };
      if (typeof parsed.message === "string") message = parsed.message;
    } catch {
      // non-JSON error body — fall through to the generic message
    }
    throw new Error(
      message || `Setting Linear default team failed (${response.status})`
    );
  }

  return { success: true };
}
