// Any IPC call not listed resolves to undefined; its result also works as an
// unsubscribe function, since event subscriptions return one.
const settled = () => {
  const unsubscribe = () => {};
  const promise = Promise.resolve(undefined);
  return Object.assign(unsubscribe, {
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  });
};

export type IpcOverrides = Record<string, Record<string, unknown>>;

const shellDefaults: IpcOverrides = {
  team: { getMembers: async () => [] },
  homeChat: { listSessions: async () => [] },
  folders: { list: async () => [], getItemFolders: async () => [] },
  updates: {
    getStatus: async () => ({ status: "not-available" }),
    onStatus: () => () => {},
  },
  googleCalendar: { getStatus: async () => ({ connected: true }) },
};

export function installIpcMock(overrides: IpcOverrides) {
  const merged: IpcOverrides = { ...shellDefaults };
  for (const [ns, methods] of Object.entries(overrides)) {
    merged[ns] = { ...merged[ns], ...methods };
  }
  (window as unknown as { collabute: unknown }).collabute = new Proxy(
    {},
    {
      get: (_t, ns: string) =>
        new Proxy(
          {},
          { get: (_x, method: string) => merged[ns]?.[method] ?? settled }
        ),
    }
  );
}
