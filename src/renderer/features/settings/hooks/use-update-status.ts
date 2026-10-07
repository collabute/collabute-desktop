import { useEffect, useState, useCallback } from "react";
import type { UpdateStatus } from "@shared/types";

const defaultStatus: UpdateStatus = { status: "idle" };

export function useUpdateStatus() {
  const [status, setStatus] = useState<UpdateStatus>(defaultStatus);

  useEffect(() => {
    let isMounted = true;
    let hasLiveStatus = false;

    const unsubscribe = window.collabute.updates.onStatusChanged(
      (nextStatus) => {
        if (!isMounted) return;
        hasLiveStatus = true;
        setStatus(nextStatus);
      }
    );

    // The initial snapshot must not overwrite a newer pushed status.
    window.collabute.updates
      .getStatus()
      .then((currentStatus) => {
        if (isMounted && !hasLiveStatus) setStatus(currentStatus);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const download = useCallback(() => window.collabute.updates.download(), []);
  const install = useCallback(() => window.collabute.updates.install(), []);

  const check = useCallback(() => window.collabute.updates.check(), []);

  return { status, check, download, install };
}
