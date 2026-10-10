import { useEffect, useState } from "react";

/** The installed app version; `null` until resolved or if the lookup fails. */
export function useAppVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    window.collabute.app
      .getVersion()
      .then((appVersion) => {
        if (isMounted) setVersion(appVersion);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  return version;
}
