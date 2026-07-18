import type { FetchWithAuthRetry } from "./fetch-with-auth-retry";

export interface RequestImessageAgentStatusOptions<TStatus> {
  serverUrl: string;
  fetchImpl: FetchWithAuthRetry;
  normalizeStatus: (value: unknown) => TStatus;
  parseError: (response: Response) => Promise<string>;
}

export async function requestImessageAgentStatus<TStatus>({
  serverUrl,
  fetchImpl,
  normalizeStatus,
  parseError,
}: RequestImessageAgentStatusOptions<TStatus>): Promise<TStatus> {
  const response = await fetchImpl(`${serverUrl}/api/imessage/status`);

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return normalizeStatus(await response.json());
}
