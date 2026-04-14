import type { Station } from "../../types/radio";
import type { MetadataAdapter, MetadataCallbacks } from "./types";

export class MetadataController {
  private cleanup: (() => void) | null = null;
  private sessionId = 0;

  constructor(private readonly adapters: MetadataAdapter[]) {}

  async connect(station: Station, callbacks: MetadataCallbacks) {
    this.sessionId += 1;
    const currentSessionId = this.sessionId;

    this.cleanup?.();
    this.cleanup = null;

    for (const adapter of this.adapters) {
      const cleanup = await adapter.connect(station, callbacks);

      if (currentSessionId !== this.sessionId) {
        cleanup?.();
        return false;
      }

      if (cleanup) {
        this.cleanup = cleanup;
        return true;
      }
    }

    if (currentSessionId === this.sessionId) {
      callbacks.onUnavailable("Metadata is temporarily unavailable.");
    }

    return false;
  }

  disconnect() {
    this.sessionId += 1;
    this.cleanup?.();
    this.cleanup = null;
  }
}
