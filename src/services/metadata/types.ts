import type { MetadataState, Station, TrackMetadata } from "../../types/radio";

export type MetadataCallbacks = {
  onMetadata: (metadata: TrackMetadata) => void;
  onStateChange: (state: MetadataState) => void;
  onUnavailable: (message: string) => void;
};

export interface MetadataAdapter {
  readonly id: string;
  connect(
    station: Station,
    callbacks: MetadataCallbacks,
  ): Promise<(() => void) | null>;
}
