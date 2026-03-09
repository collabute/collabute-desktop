import { net } from "electron";
import { EventEmitter } from "node:events";
import { IPC_CHANNELS } from "../../shared/types";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { timerRegistry } from "../utils/timer-registry";

type NetworkMonitorEvents = {
  online: [];
  offline: [];
  statusChanged: [isOnline: boolean];
};

export class NetworkMonitor extends EventEmitter<NetworkMonitorEvents> {
  private online = true;
  private pollInterval: NodeJS.Timeout | null = null;
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;

    // Poll network status every 30 seconds
    // Note: Electron's app doesn't have online/offline events, so we use polling
    this.pollInterval = timerRegistry.setInterval(() => {
      void this.refreshStatus("poll");
    }, 30_000);

    void this.refreshStatus("startup");
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;

    if (this.pollInterval) {
      timerRegistry.clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  isOnline(): boolean {
    return this.online;
  }

  private async refreshStatus(source: string): Promise<void> {
    try {
      const isOnline = await net.isOnline();
      this.setStatus(isOnline, source);
    } catch (error) {
      console.warn("[NetworkMonitor] Failed to refresh status:", error);
    }
  }

  private setStatus(isOnline: boolean, source: string): void {
    if (this.online === isOnline) return;
    this.online = isOnline;

    console.log(
      `[NetworkMonitor] ${isOnline ? "online" : "offline"} (${source})`
    );
    ipcBroadcaster.broadcast(IPC_CHANNELS.NETWORK_STATUS, isOnline);
    this.emit("statusChanged", isOnline);
    this.emit(isOnline ? "online" : "offline");
  }
}
